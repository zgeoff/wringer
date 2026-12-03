import { journeyTagSchema } from '../state/run-event.ts';
import type { JourneyTag } from '../state/run-event.ts';

export const journeyIDVariable = 'WRINGER_JOURNEY';
export const journeyLineVariable = 'WRINGER_JOURNEY_LINE';

// The target `journey run` runs on, which each call of its script takes in place of the saved one.
export const journeyTargetVariable = 'WRINGER_TARGET';

// Set to the call's own journey ID on a call that `journey run` makes itself, such as its last
// snapshot, so the call counts as no drive. A value inherited without that ID changes nothing.
export const journeyNoDriveVariable = 'WRINGER_JOURNEY_NO_DRIVE';

// The journey tag of a CLI call that a journey script made, read from the call's environment, or
// null for a call with no journey ID, or one that is no ID.
export function pickJourneyTag(
  env: Readonly<Record<string, string | undefined>>,
): JourneyTag | null {
  const lineText = env[journeyLineVariable] ?? '';
  const line = /^[1-9]\d{0,8}$/u.test(lineText) ? Number(lineText) : null;
  const parsed = journeyTagSchema.safeParse({ id: env[journeyIDVariable], line });

  return parsed.success ? parsed.data : null;
}
