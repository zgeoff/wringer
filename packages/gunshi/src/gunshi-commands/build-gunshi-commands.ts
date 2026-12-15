import type { CommandInfo, DataPath, ExpectedData, Wringer, WringerError } from '@wringer/core';
import { buildGunshiFlags } from '@zgeoff/gunshi-schema';
import type { Command, CommandContext } from 'gunshi';
import invariant from 'tiny-invariant';
import type { CommandFlags } from './build-command-flags.ts';
import { mergeGlobalFlags } from './merge-global-flags.ts';
import { resolveInvokeResult } from './resolve-invoke-result.ts';

export interface GlobalFlags {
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
