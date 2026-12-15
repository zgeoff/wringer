import { join } from 'node:path';
import { z } from 'zod';
import type { Envelope } from '../envelope/envelope.ts';
import type { StatePort } from '../state/create-file-state.ts';
import type { RunEvent } from '../state/run-event.ts';
import type { RepoHost } from '../types.ts';
import { verdictSchema } from './report-schema.ts';
import type { Verdict } from './report-schema.ts';

export const doneCommand = 'done';
export const doneDataSchema = z.strictObject({ verdict: verdictSchema });

// Every verdict of every run in the worktree, oldest first. A verdict of an older shape is skipped.
export async function readVerdicts(
  state: StatePort,
  host: Pick<RepoHost, 'readText'>,
  root: string,
): Promise<readonly Verdict[]> {
  const runs = await state.listRuns();
  const events = await Promise.all(runs.map((runID) => state.readRunEvents(runID)));

  const verdicts = await Promise.all(
    events.flat().map((event) => readDoneVerdict(host, event, root)),
  );

  return verdicts
    .flatMap((verdict) => (verdict === null ? [] : [verdict]))
    .toSorted((left, right) => left.at.localeCompare(right.at));
}

// The verdict of a logged `done` that passed, or null for any other event. A verdict over the data
// cap sits in the payload file the envelope names, not in the envelope.
export async function readDoneVerdict(
  host: Pick<RepoHost, 'readText'>,
  event: RunEvent,
  root: string,
): Promise<Verdict | null> {
  if (event.type !== 'envelope' || event.envelope.command !== doneCommand || !event.envelope.ok) {
    return null;
  }

  const data = await readDoneData(host, event.envelope, root);

  const parsed = doneDataSchema.safeParse(data);

  return parsed.success ? parsed.data.verdict : null;
}

async function readDoneData(
  host: Pick<RepoHost, 'readText'>,
  envelope: Envelope,
  root: string,
): Promise<unknown> {
  if (envelope.truncatedPath === undefined) {
    return envelope.data;
  }

  try {
    const text = await host.readText(join(root, envelope.truncatedPath));

    const parsed: unknown = JSON.parse(text);

    return parsed;
  } catch {
    return null;
  }
}
