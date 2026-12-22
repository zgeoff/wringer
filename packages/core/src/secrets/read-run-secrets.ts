import type { StatePort } from '../state/create-file-state.ts';
import type { Mode, RunID } from '../state/run-event.ts';
import { WringerError } from '../wringer-error.ts';
import type { SecretSet } from './create-secret-set.ts';

// Adds each secret that a process of the run kept in the run's secrets file. A run whose file is
// gone adds none: each command scrubbed what it wrote.
export async function readRunSecrets(
  state: StatePort,
  secrets: SecretSet,
  runID: RunID,
): Promise<void> {
  for (const stored of await state.readSecrets(runID)) {
    secrets.add(stored);
  }
}

interface SecretsRun {
  readonly runID: RunID;
  readonly target: string;
  readonly mode: Mode;
}

// The read for a run whose declared values live only in its secrets file. A file that is gone or
// unreadable fails with `environment`, as no other source holds the values, so a run without them
// would go on unscrubbed.
export async function readRequiredRunSecrets(
  state: StatePort,
  secrets: SecretSet,
  run: SecretsRun,
): Promise<void> {
  const stored = await state.readSecretsIfPresent(run.runID).catch((): null => null);

  if (stored === null) {
    const [stop, start] = run.mode === 'launch' ? ['down', 'up'] : ['detach', 'attach'];

    throw new WringerError('environment', {
      message: `The secrets file of run ${run.runID} is missing or unreadable.`,
      hint: `Run \`${stop} --target ${run.target}\`, then \`${start} --target ${run.target}\` again.`,
    });
  }

  for (const secret of stored) {
    secrets.add(secret);
  }
}
