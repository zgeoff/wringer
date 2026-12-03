import { expect, test } from 'bun:test';
import {
  buildSupervisorArgv,
  supervisorArgsSchema,
  supervisorCommandName,
} from './supervisor-request.ts';

test('#buildSupervisorArgv writes the arguments the schema reads back', () => {
  const [name, ...rest] = buildSupervisorArgv({
    runID: 'mf3k2a-7q1z',
    target: 'local',
    root: '/repo',
    readyTimeoutMs: 300_000,
  });

  expect({ name, args: supervisorArgsSchema.parse(rest) }).toStrictEqual({
    name: supervisorCommandName,
    args: { runID: 'mf3k2a-7q1z', target: 'local', root: '/repo', readyTimeoutMs: 300_000 },
  });
});

test.each([
  [['mf3k2a-7q1z', 'local']],
  [['not a run', 'local', '/repo', '1000']],
  [['mf3k2a-7q1z', '', '/repo', '1000']],
  [['mf3k2a-7q1z', 'local', '/repo']],
  [['mf3k2a-7q1z', 'local', '/repo', '0']],
  [['mf3k2a-7q1z', 'local', '/repo', 'soon']],
  [['mf3k2a-7q1z', 'local', '/repo', '2147483648']],
])('#supervisorArgsSchema rejects %p', (argv) => {
  expect(supervisorArgsSchema.safeParse(argv).success).toBeFalse();
});
