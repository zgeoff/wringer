import { expect, test } from 'bun:test';
import { pickEndedSteps } from './pick-ended-steps.ts';

function setupTest() {
  return {
    steps: [
      { number: 1, startLine: 3, endLine: 8, prose: null },
      { number: 2, startLine: 9, endLine: 14, prose: null },
      { number: 3, startLine: 15, endLine: 20, prose: null },
    ],
  };
}

test.each([
  ['nothing before the first command', { ended: 0, line: null, exit: null }, []],
  ['nothing while bash is inside the first step', { ended: 0, line: 6, exit: null }, []],
  [
    'the steps bash has passed',
    { ended: 0, line: 16, exit: null },
    [
      { step: 1, status: 'passed' },
      { step: 2, status: 'passed' },
    ],
  ],
  ['no step twice', { ended: 2, line: 17, exit: null }, []],
  [
    'every step left once the script passed',
    { ended: 1, line: 17, exit: { stopLine: null } },
    [
      { step: 2, status: 'passed' },
      { step: 3, status: 'passed' },
    ],
  ],
  [
    'the step of the stop line as failed',
    { ended: 0, line: 11, exit: { stopLine: 11 } },
    [
      { step: 1, status: 'passed' },
      { step: 2, status: 'failed' },
    ],
  ],
  [
    'the current step as failed for a stop in a step that already passed',
    { ended: 1, line: 11, exit: { stopLine: 5 } },
    [{ step: 2, status: 'failed' }],
  ],
  [
    'nothing when bash goes back to a step that already passed',
    { ended: 1, line: 5, exit: null },
    [],
  ],
] as const)('it picks %s', (_case, progress, ended) => {
  const ctx = setupTest();

  expect(pickEndedSteps(ctx.steps, progress)).toStrictEqual(ended);
});
