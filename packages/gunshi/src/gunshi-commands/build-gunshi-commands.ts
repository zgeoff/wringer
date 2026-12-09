import { WringerError, parseDataPath, parseExpectedData } from '@wringer/core';
import type { CommandInfo, DataPath, ExpectedData, Wringer } from '@wringer/core';
import type { Command, CommandContext } from 'gunshi';
import { z } from 'zod';
import { buildGunshiArgs } from './build-gunshi-args.ts';
import type { GunshiArgs } from './build-gunshi-args.ts';
import { buildPositionalArgs } from './build-positional-args.ts';
import { buildRawArgs } from './build-raw-args.ts';
import { collectBooleanFlagsWithValue } from './collect-boolean-flags-with-value.ts';
import { collectFlagsWithoutValue } from './collect-flags-without-value.ts';
import { collectRepeatedFlags } from './collect-repeated-flags.ts';
import { keepFlagText } from './keep-flag-text.ts';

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

// gunshi parses the words; the command runs only after gunshi returns, so every failure, from
// gunshi or from the command, reaches the one place that writes the envelope.
export function buildGunshiCommands(
  wringer: Wringer,
  onInvoke: (result: InvokeResult) => void,
): Record<string, Command> {
  const root = buildTree([...wringer.commands.values()].map((command) => command.info));

  return Object.fromEntries(
    [...root.children].map(([name, node]) => [name, toGunshiCommand([name], node, onInvoke)]),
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

const globalArgs: GunshiArgs = {
  target: {
    type: 'string',
    parse: keepFlagText,
    description: 'The target to run on, for this command only',
  },
  feature: {
    type: 'string',
    parse: keepFlagText,
    description: 'The feature to record evidence under',
  },
  timeoutMs: { type: 'number', description: 'The deadline of the command, in milliseconds' },
  get: {
    type: 'string',
    parse: keepFlagText,
    description: "Print the value at a path of the command's data, such as rows[0].id",
  },
  expectData: {
    type: 'string',
    parse: keepFlagText,
    description: 'Fail the command unless its data matches this JSON',
  },
  human: { type: 'boolean', description: 'Print text for a person' },
  json: { type: 'boolean', description: 'Print the JSON envelope' },
  brief: { type: 'boolean', description: 'Print one short line for an agent' },
};

function toGunshiCommand(
  path: readonly string[],
  node: CommandNode,
  onInvoke: (result: InvokeResult) => void,
): Command {
  const commandArgs: GunshiArgs = {
    ...(node.info === null ? {} : buildGunshiArgs(node.info)),
    ...buildPositionalArgs(node.info),
  };

  // gunshi assigns positionals in key order, and a spread keeps an overridden key where it first
  // appeared, so a command's own `target` drops the global one rather than taking its place.
  const args: GunshiArgs = {
    ...Object.fromEntries(
      Object.entries(globalArgs).filter(([name]) => !Object.hasOwn(commandArgs, name)),
    ),
    ...commandArgs,
  };

  const subCommands = Object.fromEntries(
    [...node.children].map(([name, child]) => [
      name,
      toGunshiCommand([...path, name], child, onInvoke),
    ]),
  );

  return {
    name: path.at(-1) ?? '',
    description: buildDescription(node),
    args,
    toKebab: true,
    ...(node.children.size === 0 ? {} : { subCommands }),
    run: (ctx: CommandContext) => {
      onInvoke(pickInvokeResult({ path, args, commandArgs, ctx }));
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

interface InvokeRequest {
  readonly path: readonly string[];
  readonly args: GunshiArgs;
  readonly commandArgs: GunshiArgs;
  readonly ctx: Pick<CommandContext, 'tokens' | 'values' | 'explicit' | 'rest'>;
}

// Words that gunshi parsed but the command cannot take are a usage failure, not an exception.
function pickInvokeResult(request: InvokeRequest): InvokeResult {
  const bareFlags = collectFlagsWithoutValue(request.ctx.tokens, request.args);

  if (bareFlags.length > 0) {
    return {
      kind: 'refused',
      error: new WringerError('usage', {
        message: `Give a value after ${bareFlags.join(', ')}.`,
        hint: "Write `''` after a flag to pass an empty value.",
      }),
    };
  }

  const valuedBooleans = collectBooleanFlagsWithValue(request.ctx.tokens, request.args);

  if (valuedBooleans.length > 0) {
    return {
      kind: 'refused',
      error: new WringerError('usage', {
        message: `${valuedBooleans.join(', ')} takes no value.`,
        hint: 'Write the flag alone to turn it on, or `--no-<flag>` to turn it off.',
      }),
    };
  }

  const repeated = collectRepeatedFlags(request.ctx.tokens, request.args);

  if (repeated.length > 0) {
    return {
      kind: 'refused',
      error: new WringerError('usage', {
        message: `Give ${repeated.join(', ')} once.`,
        hint: 'Only a flag that takes a list can repeat.',
      }),
    };
  }

  const built = buildRawArgs(request.commandArgs, request.ctx);

  if (!built.ok) {
    return { kind: 'refused', error: built.error };
  }

  const globals = parseGlobalFlags(request.commandArgs, request.ctx);

  if (globals instanceof WringerError) {
    return { kind: 'refused', error: globals };
  }

  return { kind: 'invoked', invocation: { path: request.path, raw: built.raw, globals } };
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
  commandArgs: GunshiArgs,
  ctx: Pick<CommandContext, 'values' | 'explicit'>,
): GlobalFlags | WringerError {
  const given = Object.fromEntries(
    Object.keys(globalFlagsSchema.shape).flatMap((name) =>
      Object.hasOwn(commandArgs, name) || ctx.explicit[name] !== true
        ? []
        : [[name, ctx.values[name]] as const],
    ),
  );

  const parsed = globalFlagsSchema.safeParse(given);

  if (!parsed.success) {
    return new WringerError('usage', { message: z.prettifyError(parsed.error) });
  }

  const { get, expectData, ...rest } = parsed.data;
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
