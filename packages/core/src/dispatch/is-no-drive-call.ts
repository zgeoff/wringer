import { journeyNoDriveVariable, pickJourneyTag } from './pick-journey-tag.ts';

// True for a call that `journey run` makes itself, which marks it with its own journey ID. A mark
// with no journey, or with another journey's ID, such as one a child process inherited, is no mark.
export function isNoDriveCall(env: Readonly<Record<string, string | undefined>>): boolean {
  const tag = pickJourneyTag(env);

  return tag !== null && env[journeyNoDriveVariable] === tag.id;
}
