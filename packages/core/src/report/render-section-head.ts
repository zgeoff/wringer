import type { LocalCause, VerdictSection } from '../report-document/report-document.ts';
import type { SecretSet } from '../secrets/create-secret-set.ts';
import { escapeClaimText } from './escape-claim-text.ts';
import { escapeReportText } from './escape-report-text.ts';
import { renderVerdictSummary } from './render-verdict-summary.ts';

// A verdict's block up to where its table starts: the opening tag, the summary line, the agent's
// words in a quote block, each warning, and a note when the evidence stays local. Only the
// quote block holds the agent's words. The size plan never cuts any of it.
export function renderSectionHead(section: VerdictSection, secrets: SecretSet): string {
  const verdict = section.entry.verdict;

  const claim = [
    ...(verdict.checked === null ? [] : [renderQuote('Checked.', verdict.checked, secrets)]),
    ...(verdict.notReached === null
      ? []
      : [renderQuote('Not reached.', verdict.notReached, secrets)]),
  ].join('\n>\n');

  const warnings = verdict.warnings.map(
    (warning) =>
      `**Warning:** ${renderLine(warning.message, secrets)} ${renderLine(warning.hint, secrets)}`,
  );

  const note = pickNote(section, secrets);

  const blocks = [
    `<details>\n<summary>${renderVerdictSummary(section, secrets)}</summary>`,
    ...(claim === '' ? [] : [claim]),
    ...warnings,
    ...(note === null ? [] : [`<p><i>${note}</i></p>`]),
  ];

  return `${blocks.join('\n\n')}\n\n`;
}

// The agent's text with every line in the quote block, so a line break or a blank line in it never
// ends the block.
function renderQuote(label: string, text: string, secrets: SecretSet): string {
  return `**${label}** ${escapeClaimText(text, secrets)}`
    .split('\n')
    .map((line) => (line === '' ? '>' : `> ${line}`))
    .join('\n');
}

// A warning sits outside the quote block, where a line break would end its paragraph.
function renderLine(text: string, secrets: SecretSet): string {
  return escapeClaimText(text, secrets).replaceAll(/\n+/gu, ' ');
}

// Why the verdict's evidence stays on the machine that recorded it.
function pickNote(section: VerdictSection, secrets: SecretSet): string | null {
  if (section.evidence === 'upload') {
    return null;
  }

  const target = escapeReportText(section.entry.verdict.target.name, secrets);

  const notes: Readonly<Record<LocalCause, string>> = {
    'target-local': `Evidence stays local: the target ${target} keeps evidence local. Set <code>evidence: 'upload'</code> on it to publish evidence.`,
    'recorded-local':
      'Evidence stays local: the verdict was recorded while its target kept evidence local.',
    'target-gone': `Evidence stays local: the target ${target} is no longer in the registry.`,
    'no-upload-flag': 'Evidence stays local: the report was built with <code>--no-upload</code>.',
    'run-log-missing': 'The run log is gone, so this verdict has no command table.',
  };

  return notes[section.evidence];
}
