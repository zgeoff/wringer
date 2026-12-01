import { pickContextTarget } from '../dispatch/pick-context-target.ts';
import { journeyTargetVariable, pickJourneyTag } from '../dispatch/pick-journey-tag.ts';
import { findOwnValue } from '../find-own-value.ts';
import { addEnvSecrets } from '../secrets/add-env-secrets.ts';
import { createSecretSet } from '../secrets/create-secret-set.ts';
import { readRunSecrets } from '../secrets/read-run-secrets.ts';
import { scrubEnvelope } from '../secrets/scrub-envelope.ts';
import type { StatePort } from '../state/create-file-state.ts';
import type { Wringer } from '../types.ts';
import type { Envelope } from './envelope.ts';

export interface JourneyFailureLog {
  readonly state: StatePort;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly now: Date;
}

// Logs the envelope of a journey's call that failed before dispatch, such as on a flag the CLI could
// not parse, to the run of the journey's target, so `journey run` reads why the script stopped. A
// call outside a journey, or whose target has no run, logs nothing, and a failed write is dropped.
export async function writeJourneyFailureLog(
  wringer: Wringer,
  envelope: Envelope,
  request: JourneyFailureLog,
): Promise<void> {
  const journey = pickJourneyTag(request.env);

  if (journey === null) {
    return;
  }

  try {
    const pointers = await request.state.readPointers();

    const target = pickContextTarget({
      targetNames: [...wringer.targets.keys()],
      sessionTarget: undefined,
      journeyTarget: request.env[journeyTargetVariable],
      savedTarget: pointers.target,
      commandKey: envelope.command,
    });

    const runID = findOwnValue(pointers.currentRun, target);

    if (runID === undefined) {
      return;
    }

    // As dispatch does, the run's secrets file joins the process env's secrets in the scrub.
    const secrets = createSecretSet();

    addEnvSecrets(secrets, { declared: wringer.secrets, env: request.env });

    await readRunSecrets(request.state, secrets, runID);

    await request.state.appendEvent(runID, {
      type: 'envelope',
      at: request.now.toISOString(),
      drive: false,
      envelope: scrubEnvelope(envelope, secrets),
      journey,
    });
  } catch {
    // The usage envelope answers the call either way; only the journey's log misses it.
  }
}
