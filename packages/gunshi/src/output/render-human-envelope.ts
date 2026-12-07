import type { Envelope } from '@wringer/core';
import { z } from 'zod';

// A person reads the same envelope as an agent, as text: the error and its hint, or the data, then
// each warning. A command whose data carries Markdown, such as `report`, prints that Markdown as
// its data.
export function renderHumanEnvelope(envelope: Envelope): string {
  return `${renderBody(envelope)}${renderWarnings(envelope)}`;
}

const markdownDataSchema = z.looseObject({ markdown: z.string() });
const topicDataSchema = z.looseObject({ topic: z.string(), text: z.string() });

function renderBody(envelope: Envelope): string {
  if (envelope.error !== null) {
    const hint = envelope.error.hint === null ? '' : `\nhint: ${envelope.error.hint}`;

    return `${envelope.command} failed (${envelope.error.code}): ${envelope.error.message}${hint}\n`;
  }

  const markdown = markdownDataSchema.safeParse(envelope.data);

  if (markdown.success) {
    return `${markdown.data.markdown}\n`;
  }

  const topic = topicDataSchema.safeParse(envelope.data);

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

// Each warning on its own line, after the command's own output.
function renderWarnings(envelope: Envelope): string {
  return envelope.warnings
    .map((warning) => `warning (${warning.code}): ${warning.message}\nhint: ${warning.hint}\n`)
    .join('');
}
