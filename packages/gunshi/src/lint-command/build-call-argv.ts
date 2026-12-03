import { parseArgProperties } from '@wringer/core';
import type { ArgProperty, Wringer } from '@wringer/core';
import type { CallWord } from './collect-script-findings.ts';

// A CLI call's words as the CLI parser takes them. A word that holds one quoted variable takes a
// value that passes the checks of what it fills: 1 for a number, as a deadline must be above 0, an
// enum's first choice, JSON `null` for `--expect-data`, and its own text elsewhere.
export function buildCallArgv(wringer: Wringer, words: readonly CallWord[]): readonly string[] {
  const texts = words.map((word) => word.text);
  const path = findCommandPath(wringer, texts);
  const info = path === null ? null : wringer.commands.get(path.join(' '))?.info;
  const properties = info === null || info === undefined ? {} : parseArgProperties(info);
  const positionals = info?.positionals ?? [];
  const start = path?.length ?? 0;
  const argv = texts.slice(0, start);
  let pending: string | null = null;
  let positionalIndex = 0;

  for (const word of words.slice(start)) {
    const flag = /^--(?<name>[a-z][a-z0-9-]*)(?<inline>=.*)?$/u.exec(word.text)?.groups;

    if (word.kind === 'text' && flag !== undefined) {
      const name = toCamelName(flag['name'] ?? '');
      const isBoolean = properties[name]?.type === 'boolean';

      pending = flag['inline'] === undefined && !isBoolean ? name : null;

      argv.push(word.text);
      continue;
    }

    const filled = pending ?? positionals[positionalIndex] ?? null;

    if (pending === null) {
      positionalIndex += 1;
    }

    pending = null;

    const text = word.kind === 'variable' ? pickStandIn(word.text, filled, properties) : word.text;

    argv.push(text);
  }

  return argv;
}

// The longest run of leading words that names a command, such as `browser snapshot`.
function findCommandPath(wringer: Wringer, texts: readonly string[]): readonly string[] | null {
  for (let length = texts.length; length > 0; length -= 1) {
    const path = texts.slice(0, length);

    if (wringer.commands.has(path.join(' '))) {
      return path;
    }
  }

  return null;
}

function toCamelName(kebab: string): string {
  return kebab.replaceAll(/-(?<letter>[a-z0-9])/gu, (_match, letter: string) =>
    letter.toUpperCase(),
  );
}

// The global flags every command takes, with the value a variable stands in for.
const globalStandIns: Readonly<Record<string, string | null>> = {
  timeoutMs: '1',
  expectData: 'null',
  get: null,
  target: null,
  feature: null,
};

function pickStandIn(
  text: string,
  name: string | null,
  properties: Readonly<Record<string, ArgProperty>>,
): string {
  if (name === null) {
    return text;
  }

  const property = properties[name];

  if (property === undefined) {
    return globalStandIns[name] ?? text;
  }

  const [choice] = property.enum ?? [];

  if (choice !== undefined) {
    return typeof choice === 'string' ? choice : JSON.stringify(choice);
  }

  return property.type === 'number' || property.type === 'integer' ? '1' : text;
}
