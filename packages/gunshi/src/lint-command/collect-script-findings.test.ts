import { expect, test } from 'bun:test';
import { collectScriptFindings } from './collect-script-findings.ts';

test.each([
  ['a plain line', 'bun verify kettle read', 'bun verify kettle read'],
  [
    'a command substitution',
    'T=$(bun verify kettle read --get celsius)',
    'bun verify kettle read --get celsius',
  ],
  ['the right of &&', 'true && bun verify kettle read', 'bun verify kettle read'],
  ['the right of ||', 'false || bun verify kettle read', 'bun verify kettle read'],
  ['a pipeline', 'bun verify kettle read | grep hot', 'bun verify kettle read'],
  ['an if test', 'if bun verify kettle read; then :; fi', 'bun verify kettle read'],
])('it finds a call in %s, at its line', (_case, line, source) => {
  const found = collectScriptFindings(`\n${line}\n`, ['bun', 'verify']);

  expect(found.calls.map((call) => [call.line, call.source])).toStrictEqual([[2, source]]);
});

test('it finds a call in a heredoc and on a continued line, at the line it starts on', () => {
  const found = collectScriptFindings(
    [
      'cat <<EOF',
      '$(bun verify kettle read)',
      'EOF',
      'bun verify kettle boil \\',
      '  --minutes 4',
    ].join('\n'),
    ['bun', 'verify'],
  );

  expect(found.calls.map((call) => [call.line, call.source])).toStrictEqual([
    [2, 'bun verify kettle read'],
    [4, 'bun verify kettle boil \\\n  --minutes 4'],
  ]);
});

test('it marks a word that holds one quoted expansion, and reads each other expansion as 1', () => {
  const found = collectScriptFindings(
    ['bun verify kettle fill "$LITRES" "$', '{CUP}" "/cups/$CUP" $RAW \'$KEPT\''].join(''),
    ['bun', 'verify'],
  );

  expect(found.calls[0]?.words).toStrictEqual([
    { kind: 'text', text: 'kettle' },
    { kind: 'text', text: 'fill' },
    { kind: 'variable', text: '$LITRES' },
    { kind: 'variable', text: ['$', '{CUP}'].join('') },
    { kind: 'text', text: '/cups/1' },
    { kind: 'text', text: '1' },
    { kind: 'text', text: '$KEPT' },
  ]);
});

test.each([
  ['command -v, which only names the command', 'command -v bun verify down', []],
  ['command -V, which only names the command', 'command -V bun verify down', []],
  ['builtin command', 'builtin command bun verify down', ['bun verify down']],
])('it finds the calls of %s', (_case, line, sources) => {
  const found = collectScriptFindings(line, ['bun', 'verify']);

  expect(found.calls.map((call) => call.source)).toStrictEqual(sources);
});

test.each([
  ['set +e', 'set +e', '`set +e` turns off'],
  ['set +eu', 'set +eu', '`set +e` turns off'],
  ['|| true after a call', 'bun verify kettle read || true', '`|| true` after a CLI call'],
  ['|| : after a call in $(…)', 'T=$(bun verify kettle read) || :', '`|| :` after a CLI call'],
  ['local with $(…)', 'local T=$(bun verify kettle read)', '`local` with `$(…)`'],
  ['export with $(…) in quotes', 'export T="$(bun verify kettle read)"', '`export` with `$(…)`'],
  ['an unclosed quote', "bun verify kettle fill 'cold", 'bash cannot parse the journey'],
  ['bash -s with operands, which reads stdin', 'bash -s -- ignored', '`bash` with no script file'],
  ['a shell command on the left of &&', 'false && echo skipped', 'on the left of `&&`'],
  ['|| command true after a call', 'bun verify kettle read || command true', '`|| true`'],
])('it reports %s', (_case, line, problem) => {
  const found = collectScriptFindings(`\n${line}\n`, ['bun', 'verify']);

  expect(found.findings).toStrictEqual([{ line: 2, problem: expect.stringContaining(problem) }]);
});

test.each([
  ['|| true after a command that is no CLI call', 'grep hot log || true'],
  ['|| with a fallback that does something', 'bun verify kettle read || bun verify kettle fill'],
  ['set -e', 'set -e'],
  ['set -- +e, which sets a positional argument', 'set -- +e'],
  ['bash running a script file', 'bash ./seed.sh'],
  ['a call on the right of a [ test and &&', '[ -n "$T" ] && bun verify kettle read'],
  ['a [[ test on the left of &&', '[[ -n "$T" ]] && echo set'],
  ['a test command on the left of &&', 'test -n "$T" && echo set'],
  ['an export with no command', 'export T=hot'],
  ['bash --version', 'bash --version'],
  ['sh --help', 'sh --help'],
  ['a shell function named constructor', 'constructor() { printf ok; }; constructor --foo'],
])('it accepts %s', (_case, line) => {
  expect(collectScriptFindings(line, ['bun', 'verify']).findings).toStrictEqual([]);
});
