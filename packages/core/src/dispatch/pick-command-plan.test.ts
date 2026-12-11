import { expect, test } from 'bun:test';
import { buildMockRunView } from '../test-utils/build-mock-run-view.ts';
import { pickCommandPlan } from './pick-command-plan.ts';

test('it refuses a command that needs a run on a target with none', () => {
  const plan = pickCommandPlan({
    path: ['notes', 'add'],
    allowedTargets: undefined,
    needsRun: true,
    isRepoCommand: false,
    run: undefined,
    targetName: 'local',
    mode: 'launch',
    deadlinePassed: false,
  });

  expect(plan).toMatchObject({
    kind: 'refuse',
    failure: { code: 'not-running', hint: 'Run `up --target local` first.' },
  });
});

test.each([
  ['launch', 'Run `down --target local`, then `up --target local`.'],
  ['attach', 'Run `detach --target local`, then `attach --target local`.'],
] as const)(
  'it refuses a command that needs a run on a %s run that an older version started',
  (mode, hint) => {
    const plan = pickCommandPlan({
      path: ['notes', 'add'],
      allowedTargets: undefined,
      needsRun: true,
      isRepoCommand: false,
      run: buildMockRunView({ outdated: true, mode }),
      targetName: 'local',
      mode,
      deadlinePassed: false,
    });

    expect(plan).toMatchObject({ kind: 'refuse', failure: { code: 'not-running', hint } });
  },
);

test('it refuses with a timeout a command whose deadline passed before its body', () => {
  const plan = pickCommandPlan({
    path: ['notes', 'add'],
    allowedTargets: undefined,
    needsRun: false,
    isRepoCommand: true,
    run: undefined,
    targetName: 'local',
    mode: 'launch',
    deadlinePassed: true,
  });

  expect(plan).toMatchObject({ kind: 'refuse', failure: { code: 'timeout' } });
});

test.each([
  {
    command: 'a command that needs a run, on a running run whose doctor never ran',
    facts: { needsRun: true, isRepoCommand: false, run: buildMockRunView({ doctor: 'none' }) },
    plan: { kind: 'run', driveKind: 'run' },
  },
  {
    command: 'a command that needs a run, on a running run whose doctor failed',
    facts: { needsRun: true, isRepoCommand: false, run: buildMockRunView({ doctor: 'failed' }) },
    plan: { kind: 'run', driveKind: 'run' },
  },
  {
    command: 'a repo command with no run',
    facts: { needsRun: false, isRepoCommand: true, run: undefined },
    plan: { kind: 'run', driveKind: 'runless' },
  },
  {
    command: 'a repo command on a run that an older version started',
    facts: { needsRun: false, isRepoCommand: true, run: buildMockRunView({ outdated: true }) },
    plan: { kind: 'run', driveKind: 'runless' },
  },
  {
    command: 'a built-in that needs no run',
    facts: { needsRun: false, isRepoCommand: false, run: undefined },
    plan: { kind: 'run', driveKind: 'none' },
  },
] as const)('it plans a $plan.driveKind drive for $command', (row) => {
  const plan = pickCommandPlan({
    path: ['notes', 'add'],
    allowedTargets: undefined,
    ...row.facts,
    targetName: 'local',
    mode: 'launch',
    deadlinePassed: false,
  });

  expect(plan).toStrictEqual(row.plan);
});
