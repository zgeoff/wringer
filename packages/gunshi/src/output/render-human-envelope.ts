import type { Envelope } from '@wringer/core';
import { z } from 'zod';
import { collectDataWarnings } from './collect-data-warnings.ts';

// A person reads the same envelope as an agent, as text: the error and its hint, or the data, then
// each warning. A command whose data carries Markdown, such as `report`, prints that Markdown as
// its data, whole at any size. `data` is the command's data before the cap.
export function renderHumanEnvelope(envelope: Envelope, data: unknown = envelope.data): string {
  return `${renderBody(envelope, data)}${renderWarnings(envelope, data)}`;
}

const markdownDataSchema = z.looseObject({ markdown: z.string() });
const topicDataSchema = z.looseObject({ topic: z.string(), text: z.string() });

function renderBody(envelope: Envelope, uncapped: unknown): string {
  if (envelope.error !== null) {
    const hint = envelope.error.hint === null ? '' : `\nhint: ${envelope.error.hint}`;

    return `${envelope.command} failed (${envelope.error.code}): ${envelope.error.message}${hint}\n`;
  }

  // Past the cap the envelope holds no data, and the text to print is in the data before the cap.
  const text = envelope.truncatedPath === undefined ? envelope.data : uncapped;
  const markdown = markdownDataSchema.safeParse(text);

  if (markdown.success) {
    return `${markdown.data.markdown}\n`;
  }

  const topic = topicDataSchema.safeParse(text);

  if (topic.success) {
    return topic.data.text;
  }

  const truncated =
    envelope.truncatedPath === undefined
      ? ''
      : `\nThe data was too large to print; it is in ${envelope.truncatedPath}.`;

  const data = envelope.data === null ? '' : `\n${JSON.stringify(envelope.data, null, 2)}`;

  return `${envelope.command} passed${data}${truncated}\n`;
}

// Each warning on its own line, after the command's own output. The data of a failed command and
// data that the cap moved to a file are not printed, so a warning in that data prints here.
function renderWarnings(envelope: Envelope, data: unknown): string {
  const own = envelope.warnings.map(
    (warning) => `warning (${warning.code}): ${warning.message}\nhint: ${warning.hint}\n`,
  );

  const inData =
    envelope.error === null && envelope.truncatedPath === undefined
      ? []
      : collectDataWarnings(data).map(
          (warning) => `warning (${warning.check}): ${warning.where}: ${warning.problem}\n`,
        );

  return [...own, ...inData].join('');
}
