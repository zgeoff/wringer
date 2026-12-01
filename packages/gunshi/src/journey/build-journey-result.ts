import { evidenceSchema } from '@wringer/core';
import type { Envelope, Evidence } from '@wringer/core';
import { z } from 'zod';
import type { JourneyCall } from './collect-journey-calls.ts';
import type { JourneyCommandResult, JourneyJudge, JourneyResult, JourneyStop } from './types.ts';

export interface ResultInput {
  readonly feature: string;
  readonly target: string;
  readonly calls: readonly JourneyCall[];
  readonly stop: JourneyStop | null;
  readonly endState: string;

  // The `browser snapshot` the runner ran after the stop, or null when it ran none.
  readonly finalSnapshot: Envelope | null;

  // The size the result's JSON must stay within.
  readonly capBytes: number;
}

// The data of `journey run`. Over the cap, it cuts `stop.data` first, then drops the passed
// commands from the first on, then the end state, and never drops the stop.
export function buildJourneyResult(input: ResultInput): JourneyResult {
  const full: JourneyResult = {
    feature: input.feature,
    target: input.target,
    status: input.stop === null ? 'passed' : 'failed',
    commands: input.calls.map((call) => toCommandResult(call.envelope)),
    judge: input.calls.flatMap((call) => collectJudge(call)),
    stop: input.stop,
    endState: input.endState,
    final: pickFinalEvidence(input.calls, input.finalSnapshot),
  };

  return cutJourneyResult(full, input.capBytes);
}

function toCommandResult(envelope: Envelope): JourneyCommandResult {
  return {
    command: envelope.command,
    ok: envelope.ok,
    durationMs: envelope.durationMs,
    error: envelope.error,
    evidence: envelope.evidence,
  };
}

const judgeDataSchema = z.looseObject({ text: z.string(), evidence: z.array(evidenceSchema) });

function collectJudge(call: JourneyCall): JourneyJudge[] {
  if (call.envelope.command !== 'judge' || !call.envelope.ok) {
    return [];
  }

  const data = judgeDataSchema.safeParse(call.envelope.data);

  return data.success
    ? [{ line: call.line, text: data.data.text, evidence: data.data.evidence }]
    : [];
}

const snapshotCommand = 'browser.snapshot';

// The snapshot after the stop shows the page as the failure left it; when it failed, the last
// snapshot of the journey that kept evidence stands in.
function pickFinalEvidence(
  calls: readonly JourneyCall[],
  finalSnapshot: Envelope | null,
): Evidence[] {
  if (finalSnapshot?.ok === true && finalSnapshot.evidence.length > 0) {
    return [...finalSnapshot.evidence];
  }

  const last = calls.findLast(
    (call) => call.envelope.command === snapshotCommand && call.envelope.evidence.length > 0,
  );

  return last === undefined ? [] : [...last.envelope.evidence];
}

function cutJourneyResult(result: JourneyResult, capBytes: number): JourneyResult {
  if (measureBytes(result) <= capBytes) {
    return result;
  }

  const withoutData: JourneyResult = {
    ...result,
    stop: result.stop === null ? null : { ...result.stop, data: null },
  };

  let size = measureBytes(withoutData);
  const commands = [...withoutData.commands];

  // Each command's JSON and its comma leave the array together.
  while (size > capBytes) {
    const index = commands.findIndex((command) => command.ok);

    if (index === -1) {
      break;
    }

    size -= measureBytes(commands[index]) + 1;

    commands.splice(index, 1);
  }

  const withoutCommands = { ...withoutData, commands };

  return measureBytes(withoutCommands) <= capBytes
    ? withoutCommands
    : { ...withoutCommands, endState: '' };
}

function measureBytes(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(value));
}
