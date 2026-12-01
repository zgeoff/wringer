import { expect, test } from 'bun:test';
import { renderJourneyScript } from './render-journey-script.ts';

test('it puts the whole prelude on the first line, so every later line keeps its file line', () => {
  const script = renderJourneyScript(
    { lines: ['', '', 'bun verify use --feature kettle', ''], steps: [], endState: '' },
    { trace: '/state/trace.log', stop: "/state/it's/stop.txt" },
  );

  const lines = script.split('\n');

  expect({ count: lines.length, first: lines[0], third: lines[2] }).toStrictEqual({
    count: 5,
    first: expect.stringMatching(
      /^set -eo pipefail; shopt -s inherit_errexit; .*wringer_stop='\/state\/it'"'"'s\/stop\.txt'; .*set -x$/u,
    ),
    third: 'bun verify use --feature kettle',
  });
});
