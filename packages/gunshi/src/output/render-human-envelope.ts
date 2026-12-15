import type { Envelope } from '@wringer/core';
import { z } from 'zod';
import { collectDataWarnings } from './collect-data-warnings.ts';
import { formatUsageIssue } from './format-usage-issue.ts';

// A person reads the same envelope as an agent, as text: the error and its hint, or the data, then
// each warning. A command whose data carries Markdown, such as `report`, prints that Markdown as
// its data. `data` is the command's data before the cap.
export function renderHumanEnvelope(envelope: Envelope, data: unknown = envelope.data): string {
  return `${renderBody(envelope)}${renderWarnings(envelope, data)}`;
}

const markdownDataSchema = z.looseObject({ markdown: z.string() });
const topicDataSchema = z.looseObject({ topic: z.string(), text: z.string() });

function renderBody(envelope: Envelope): string {
  if (envelope.error !== null) {
    const hint = envelope.error.hint === null ? '' : `\nhint: ${envelope.error.hint}`;

    // The message of a usage error only sums its issues up, so the issues print in its place.
    const issues = envelope.error.issues ?? [];

    const problem =
      issues.length === 0
        ? ` ${envelope.error.message}`
        : issues.map((issue) => `\n${formatUsageIssue(issue)}`).join('');

    return `${envelope.command} failed (${envelope.error.code}):${problem}${hint}\n`;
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
