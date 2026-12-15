import type { Envelope } from '@wringer/core';
import { match } from 'ts-pattern';
import type { OutputMode } from './pick-output-mode.ts';
import { renderBriefEnvelope } from './render-brief-envelope.ts';
import { renderHumanEnvelope } from './render-human-envelope.ts';

// `data` is the command's data before the cap, which the envelope holds too unless the cap moved
// it to a file.
export function renderEnvelope(
  envelope: Envelope,
  mode: OutputMode,
  data: unknown = envelope.data,
): string {
  return match(mode)
    .with('json', () => `${JSON.stringify(envelope)}\n`)
    .with('human', () => renderHumanEnvelope(envelope, data))
    .with('brief', () => renderBriefEnvelope(envelope, data))
    .exhaustive();
}
