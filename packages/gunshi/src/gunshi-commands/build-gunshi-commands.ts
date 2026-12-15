import { WringerError, parseDataPath, parseExpectedData } from '@wringer/core';
import type { CommandInfo, DataPath, ExpectedData, Wringer } from '@wringer/core';
import { buildGunshiFlags, readFlagInput } from '@zgeoff/gunshi-schema';
import type { GunshiFlags, ParsedFlags } from '@zgeoff/gunshi-schema';
import type { Command, CommandContext } from 'gunshi';
import { kebabnize } from 'gunshi/utils';
import invariant from 'tiny-invariant';
import { z } from 'zod';
import { buildUsageError } from '../invocation/build-usage-error.ts';
import { toAdvisedIssues } from '../invocation/to-advised-issues.ts';
import type { CommandFlags } from './build-command-flags.ts';
import { globalArgs } from './constants.ts';

interface GlobalFlags {
  readonly target?: string | undefined;
  readonly feature?: string | undefined;
  readonly timeoutMs?: number | undefined;
  readonly get?: DataPath | undefined;
  readonly expectData?: ExpectedData | undefined;
}

export interface Invocation {
  readonly path: readonly string[];
  readonly raw: Readonly<Record<string, unknown>>;
  readonly globals: GlobalFlags;
}

export type InvokeResult =
  | { readonly kind: 'invoked'; readonly invocation: Invocation }
  | { readonly kind: 'refused'; readonly error: WringerError };

interface CommandParts {
  readonly cliName: string;
  readonly flags: CommandFlags;
  readonly onInvoke: (result: InvokeResult) => void;
}

// gunshi parses the words; the command runs only after gunshi returns, so every failure, from
// gunshi or from the command, reaches the one place that writes the envelope.
export function buildGunshiCommands(
  wringer: Wringer,
  flags: CommandFlags,
  onInvoke: (result: InvokeResult) => void,
): Record<string, Command> {
  const root = buildTree([...wringer.commands.values()].map((command) => command.info));
  const parts: CommandParts = { cliName: wringer.name, flags, onInvoke };

  return Object.fromEntries(
    [...root.children].map(([name, node]) => [name, toGunshiCommand([name], node, parts)]),
  );
}

interface CommandNode {
  readonly info: CommandInfo | null;
  readonly children: Map<string, CommandNode>;
}

function buildTree(infos: readonly CommandInfo[]): CommandNode {
  const root: CommandNode = { info: null, children: new Map<string, CommandNode>() };

  for (const info of infos) {
    const parent = info.path.slice(0, -1).reduce((node, word) => resolveChild(node, word), root);
    const name = info.path.at(-1) ?? '';
    const children = parent.children.get(name)?.children ?? new Map<string, CommandNode>();

    parent.children.set(name, { info, children });
  }

  return root;
}

// The node for a path word that only groups commands, such as `action`, is made on first use.
function resolveChild(node: CommandNode, name: string): CommandNode {
  const existing = node.children.get(name);

  if (existing !== undefined) {
    return existing;
  }

  const created: CommandNode = { info: null, children: new Map<string, CommandNode>() };

  node.children.set(name, created);

  return created;
}

// A word that only groups commands, such as `action`, takes no flags of its own.
const groupFlags = buildGunshiFlags({ type: 'object' });

function toGunshiCommand(path: readonly string[], node: CommandNode, parts: CommandParts): Command {
  const own = node.info === null ? groupFlags : parts.flags.get(path.join(' '));

  invariant(own, 'A command of the registry has no flags.');

  const flags = mergeGlobalFlags(own);

  const subCommands = Object.fromEntries(
    [...node.children].map(([name, child]) => [
      name,
      toGunshiCommand([...path, name], child, parts),
    ]),
  );

  return {
    name: path.at(-1) ?? '',
    description: buildDescription(node),
    args: flags.args,
    toKebab: true,
    ...(node.children.size === 0 ? {} : { subCommands }),
    run: async (ctx: CommandContext) => {
      const result = await resolveInvokeResult({ cliName: parts.cliName, path, flags }, ctx);

      parts.onInvoke(result);
    },
  };
}

// A command's own flag drops the global one of its name, in kebab case, so `use --target` sets the
// target for later commands. gunshi assigns positionals in key order, so the command's come last.
export function mergeGlobalFlags(own: GunshiFlags): GunshiFlags {
  const ownNames = new Set(Object.keys(own.args).map((name) => kebabnize(name)));

  return {
    fields: own.fields,
    args: {
      ...Object.fromEntries(
        Object.entries(globalArgs).filter(([name]) => !ownNames.has(kebabnize(name))),
      ),
      ...own.args,
    },
  };
}

// The help marks each command as a read or a write, so a reader of a read-only target sees which
// commands it refuses before running one. A command that decides by its arguments may be either.
function buildDescription(node: CommandNode): string {
  const below = collectCommandPaths(node, []);
  const commands = below.length === 0 ? '' : `Commands: ${below.join(', ')}`;

  if (node.info === null) {
    return commands;
  }

  const effect =
    node.info.decideEffect === undefined ? (node.info.effect ?? 'write') : 'read or write';

  const summary = `${node.info.summary} [${effect}]`;

  return commands === '' ? summary : `${summary}. ${commands}`;
}

// A node with commands under it, such as `browser`, lists each one by the rest of its path, so the
// top-level help names every command.
function collectCommandPaths(node: CommandNode, prefix: readonly string[]): string[] {
  const paths: string[] = [];

  for (const [name, child] of node.children) {
    const path = [...prefix, name];

    if (child.info !== null) {
      paths.push(path.join(' '));
    }

    paths.push(...collectCommandPaths(child, path));
  }

  return paths;
}

export interface InvokeRequest {
  readonly cliName: string;
  readonly path: readonly string[];

  // The command's own flags with the global flags beside them.
  readonly flags: GunshiFlags;
}

// Words that gunshi parsed but the command cannot take are a usage failure, not an exception.
// `parsed` holds gunshi's own refusals too, when it refused the line before the command ran.
export async function resolveInvokeResult(
  request: InvokeRequest,
  parsed: ParsedFlags,
): Promise<InvokeResult> {
  const hint = `Run \`${[request.cliName, ...request.path].join(' ')} --help\` to see its arguments.`;

  const read = await readFlagInput(request.flags, parsed, {
    // No flag of a command reads a file.
    readTextFile: () => Promise.reject(new Error('No flag reads a file.')),
  });

  if (read.kind === 'usage') {
    return {
      kind: 'refused',
      error: buildUsageError(toAdvisedIssues(read.issues, parsed.validationError), hint),
    };
  }

  const globals = parseGlobalFlags(request.flags, parsed, hint);

  if (globals instanceof WringerError) {
    return { kind: 'refused', error: globals };
  }

  return { kind: 'invoked', invocation: { path: request.path, raw: read.input, globals } };
}

const globalFlagsSchema = z.strictObject({
  target: z.string().min(1).optional(),
  feature: z.string().min(1).optional(),

  // A longer delay overflows the 32 bits a timer keeps, and the deadline then fires at once.
  timeoutMs: z.number().int().positive().max(2_147_483_647).optional(),
  get: z.string().optional(),
  expectData: z.string().optional(),
});

// A command that declares its own `--target` or `--feature`, such as `use`, keeps it as an
// argument; the global flag applies to every other command.
function parseGlobalFlags(
  flags: GunshiFlags,
  parsed: Pick<ParsedFlags, 'values' | 'explicit'>,
  hint: string,
): GlobalFlags | WringerError {
  const own = new Set(flags.fields.map((field) => field.flag));

  const given = Object.fromEntries(
    Object.keys(globalFlagsSchema.shape).flatMap((name) =>
      own.has(kebabnize(name)) || parsed.explicit[name] !== true
        ? []
        : [[name, parsed.values[name]] as const],
    ),
  );

  const checked = globalFlagsSchema.safeParse(given);

  if (!checked.success) {
    return buildUsageError(
      checked.error.issues.map((issue) => ({
        flag: `--${kebabnize(String(issue.path[0]))}`,
        message: issue.message,
      })),
      hint,
    );
  }

  const { get, expectData, ...rest } = checked.data;
  const path = get === undefined ? undefined : parseDataPath(get);
  const expected = expectData === undefined ? undefined : parseExpectedData(expectData);

  if (path instanceof WringerError) {
    return path;
  }

  if (expected instanceof WringerError) {
    return expected;
  }

  return { ...rest, get: path, expectData: expected };
}
