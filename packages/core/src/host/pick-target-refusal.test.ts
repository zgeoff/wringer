import { expect, test } from 'bun:test';
import { pickTargetRefusal } from './pick-target-refusal.ts';

test.each([
  { name: 'a command that names no targets', allowedTargets: undefined },
  { name: 'a command on a target it lists', allowedTargets: ['local'] },
] as const)('it lets through $name', (row) => {
  expect(
    pickTargetRefusal({
      path: ['notes', 'tidy'],
      allowedTargets: row.allowedTargets,
      targetName: 'local',
    }),
  ).toBeNull();
});

test('it names the targets a command runs on, and says how to move to one', () => {
  const refusal = pickTargetRefusal({
    path: ['notes', 'tidy'],
    allowedTargets: ['local', 'staging'],
    targetName: 'prod',
  });

  expect({ code: refusal?.code, message: refusal?.message, hint: refusal?.hint }).toStrictEqual({
    code: 'target-not-allowed',
    message: '`notes tidy` runs only on local, staging.',
    hint: 'Run `use --target <target>` with one of them, then run `notes tidy` again.',
  });
});
