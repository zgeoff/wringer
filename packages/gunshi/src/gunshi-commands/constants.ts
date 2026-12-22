import type { ArgSchema } from 'gunshi';

// The flags every command takes. gunshi shows each in kebab case, such as `--timeout-ms`.
export const globalArgs = {
  target: { type: 'string', description: 'The target to run on, for this command only' },
  feature: { type: 'string', description: 'The feature to record evidence under' },
  timeoutMs: { type: 'number', description: 'The deadline of the command, in milliseconds' },
  get: {
    type: 'string',
    description: "Print the value at a path of the command's data, such as rows[0].id",
  },
  expectData: { type: 'string', description: 'Fail the command unless its data matches this JSON' },
  human: { type: 'boolean', negatable: true, description: 'Print text for a person' },
  brief: { type: 'boolean', negatable: true, description: 'Print one short line for an agent' },
} as const satisfies Readonly<Record<string, ArgSchema>>;

// A command's own flag of one of these names would take the global flag's value: the check would
// turn off, or the output would change its format, without a word. `use` declares its own
// `--target` and `--feature`, and a command may declare `--json`, which no global flag holds.
export const reservedFlags: readonly string[] = [
  'get',
  'expect-data',
  'human',
  'no-human',
  'brief',
  'no-brief',
];
