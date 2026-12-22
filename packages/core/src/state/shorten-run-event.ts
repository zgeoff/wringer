import { match } from 'ts-pattern';
import type { RunEvent } from './run-event.ts';

// The most characters a text keeps, longest first. At 0 only a mark is left, so a doctor with
// hundreds of failed checks still counts as failed.
const textLimits = [16_384, 4096, 1024, 256, 64, 0];

// Cuts the free text of an event, such as an error message, until the event fits the log. An event
// that fits comes back as it is, and one that no cut can fit comes back at its shortest. The text
// must be scrubbed first: a cut inside a secret leaves a part that no scrub can find.
export function shortenRunEvent(event: RunEvent, capBytes: number): RunEvent {
  let shortened = event;

  for (const limit of textLimits) {
    if (getEventLineBytes(shortened) <= capBytes) {
      return shortened;
    }

    shortened = cutEventText(event, limit);
  }

  return shortened;
}

export function getEventLineBytes(event: RunEvent): number {
  return Buffer.byteLength(formatEventLine(event));
}

export function formatEventLine(event: RunEvent): string {
  return `${JSON.stringify(event)}\n`;
}

function cutEventText(event: RunEvent, limit: number): RunEvent {
  return match(event)
    .returnType<RunEvent>()
    .with({ type: 'crashed' }, (crash) => ({
      ...crash,
      reason: cutText(crash.reason, limit),
      ...(crash.hint === undefined ? {} : { hint: cutText(crash.hint, limit) }),
    }))
    .with({ type: 'internal-error' }, (failed) => ({
      ...failed,
      stack: cutText(failed.stack, limit),
    }))
    .with({ type: 'late-failure' }, (late) => ({ ...late, message: cutText(late.message, limit) }))
    .with({ type: 'doctor-passed' }, { type: 'doctor-failed' }, (doctor) => ({
      ...doctor,
      results: doctor.results.map((result) => ({
        ...result,
        message: result.message === null ? null : cutText(result.message, limit),
      })),
    }))
    .with({ type: 'envelope' }, (logged) => {
      const error = logged.envelope.error;

      return {
        ...logged,
        envelope: {
          ...logged.envelope,
          error:
            error === null
              ? null
              : {
                  ...error,
                  message: cutText(error.message, limit),
                  hint: error.hint === null ? null : cutText(error.hint, limit),
                },
        },
      };
    })
    .with(
      { type: 'run-started' },
      { type: 'supervisor-ready' },
      { type: 'launch-ready' },
      { type: 'service-ready' },
      { type: 'run-ready' },
      { type: 'revision-read' },
      { type: 'run-ended' },
      (unchanged) => unchanged,
    )
    .exhaustive();
}

function cutText(text: string, limit: number): string {
  if (limit === 0) {
    return '…';
  }

  return text.length <= limit
    ? text
    : `${text.slice(0, limit)}… [${text.length - limit} more characters did not fit the run log]`;
}
