import type { ArgToken } from 'gunshi';

export type OutputMode = 'json' | 'human' | 'brief';

// Every command prints JSON unless its line asks for `--human` or `--brief`, and the last of those
// two wins. The tokens come from gunshi's parser, which also reads `--human=true`, and stops reading
// options at `--`.
export function pickOutputMode(tokens: readonly ArgToken[]): OutputMode {
  const chosen = tokens.findLast(
    (token) =>
      token.kind === 'option' &&
      (token.name === 'human' || token.name === 'brief') &&
      token.value !== 'false',
  );

  return chosen?.name === 'human' || chosen?.name === 'brief' ? chosen.name : 'json';
}
