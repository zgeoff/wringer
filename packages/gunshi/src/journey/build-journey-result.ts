import { evidenceSchema } from '@wringer/core';
import type { Envelope, Evidence } from '@wringer/core';
import invariant from 'tiny-invariant';
import { z } from 'zod';
import type { JourneyCall } from './collect-journey-calls.ts';
import { journeyResultSchema } from './types.ts';
import type { JourneyCommandResult, JourneyJudge, JourneyResult, JourneyStop } from './types.ts';

export interface ResultInput {
  readonly feature: string;
  readonly target: string;

  // A call whose data went to a payload file holds the file's data, or null when the file is gone.
  readonly calls: readonly JourneyCall[];
  readonly stop: JourneyStop | null;
  readonly endState: string;

  // The `browser snapshot` the runner ran after the stop, or null when it ran none.
  readonly finalSnapshot: Envelope | null;

  // The size the result's JSON must stay within.
  readonly capBytes: number;

  // The run's scrub, which dispatch runs on the result again, so the cuts measure scrubbed text.
  readonly scrubValue: (value: unknown) => unknown;
}

// The data of `journey run`, always within the cap. Each long text is cut with a marker first. Over
// the cap, it cuts `stop.data`, the passed commands from the first on, the judge items' evidence,
// the other commands, the end state, the final evidence and last the judge items, never the stop.
export function buildJourneyResult(input: ResultInput): JourneyResult {
  const textCapBytes = Math.floor(input.capBytes / 8);

  const full = journeyResultSchema.parse(
    input.scrubValue({
      feature: input.feature,
      target: input.target,
      status: input.stop === null ? 'passed' : 'failed',
      commands: input.calls.map((call) => toCommandResult(call.envelope)),
      judge: input.calls.flatMap((call) => collectJudge(call)),
      stop: input.stop,
      endState: input.endState,
      final: pickFinalEvidence(input.calls, input.finalSnapshot),
    } satisfies JourneyResult),
  );

  const cut: JourneyResult = {
    ...full,
    judge: full.judge.map((item) =>
      item.text === null ? item : { ...item, text: cutText(item.text, textCapBytes) },
    ),
    stop: full.stop === null ? null : cutStopTexts(full.stop, textCapBytes),
    endState: cutText(full.endState, textCapBytes),
  };

  return cutJourneyResult(cut, input.capBytes);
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
  const envelope = call.envelope;

  if (envelope.command !== 'judge' || !envelope.ok) {
    return [];
  }

  const data = judgeDataSchema.safeParse(envelope.data);

  const kept =
    envelope.truncatedPath === undefined ? {} : { truncatedPath: envelope.truncatedPath };

  if (data.success) {
    return [
      {
        line: call.line,
        text: data.data.text,
        evidence: data.data.evidence,
        ...kept,
      },
    ];
  }

  return envelope.truncatedPath === undefined
    ? []
    : [{ line: call.line, text: null, evidence: [], ...kept }];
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

const cutMarker = '…[cut]';

// The text, or its start and the marker when its JSON is over the cap.
function cutText(text: string, capBytes: number): string {
  if (measureBytes(text) <= capBytes) {
    return text;
  }

  let low = 0;
  let high = text.length;

  while (low < high) {
    const middle = Math.ceil((low + high) / 2);

    if (measureBytes(`${text.slice(0, middle)}${cutMarker}`) <= capBytes) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }

  // A cut between the two halves of a surrogate pair would leave half a character.
  const end = /[\uD800-\uDBFF]$/u.test(text.slice(0, low)) ? low - 1 : low;

  return `${text.slice(0, end)}${cutMarker}`;
}

function measureBytes(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(value));
}

function cutStopTexts(stop: JourneyStop, textCapBytes: number): JourneyStop {
  return {
    ...stop,
    shell: cutText(stop.shell, textCapBytes),
    expect: stop.expect === null ? null : cutText(stop.expect, textCapBytes),
    error:
      stop.error === null
        ? null
        : {
            ...stop.error,
            message: cutText(stop.error.message, textCapBytes),
            hint: stop.error.hint === null ? null : cutText(stop.error.hint, textCapBytes),
          },
  };
}

// Each cut gives up less than the one after it, so the result keeps all it can.
const cuts: readonly ((result: JourneyResult, capBytes: number) => JourneyResult)[] = [
  (result) => ({ ...result, stop: result.stop === null ? null : { ...result.stop, data: null } }),
  (result, capBytes) => dropPassedCommands(result, capBytes),
  (result, capBytes) => dropJudgeEvidence(result, capBytes),
  (result) => ({ ...result, commands: [] }),
  (result) => ({ ...result, endState: '' }),
  (result) => ({ ...result, final: [] }),
  (result) => ({ ...result, judge: [] }),
];

function cutJourneyResult(result: JourneyResult, capBytes: number): JourneyResult {
  let cut = result;

  for (const step of cuts) {
    if (measureBytes(cut) <= capBytes) {
      return cut;
    }

    cut = step(cut, capBytes);
  }

  invariant(measureBytes(cut) <= capBytes, 'A journey result with every cut is over the cap.');

  return cut;
}

function dropPassedCommands(result: JourneyResult, capBytes: number): JourneyResult {
  let size = measureBytes(result);
  const commands = [...result.commands];

  // Each command's JSON and its comma leave the array together.
  while (size > capBytes) {
    const index = commands.findIndex((command) => command.ok);

    if (index === -1) {
      break;
    }

    size -= measureBytes(commands[index]) + 1;

    commands.splice(index, 1);
  }

  return { ...result, commands };
}

// Each judge item keeps its text and its path, and gives up evidence from the end of its list,
// the longest list first. The payload file at its path still holds the whole list.
function dropJudgeEvidence(result: JourneyResult, capBytes: number): JourneyResult {
  let size = measureBytes(result);
  const judge = result.judge.map((item) => ({ ...item, evidence: [...item.evidence] }));

  while (size > capBytes) {
    const longest = judge.reduce<JourneyJudge | undefined>(
      (most, item) => (item.evidence.length > (most?.evidence.length ?? 0) ? item : most),
      undefined,
    );

    const dropped = longest?.evidence.pop();

    if (dropped === undefined) {
      break;
    }

    // The evidence's JSON leaves with its comma, or with the comma before it when it was last.
    size -= measureBytes(dropped) + 1;
  }

  return { ...result, judge };
}
