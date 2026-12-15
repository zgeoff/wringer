import type { VerdictSection } from '../report-document/report-document.ts';
import type { SecretSet } from '../secrets/create-secret-set.ts';
import type { ReportEntry } from '../verdict/report-schema.ts';
import { escapeReportText } from './escape-report-text.ts';
import { formatCommandStats } from './format-command-stats.ts';

const shortLength = 7;

// The one line of a verdict: its sign, feature, commit and how far that is behind the head, the
// count and time of its commands, and its target. A tick needs `checked` and no warning. The sign
// ignores uncommitted changes and the distance from the head, which the line gives in words.
export function renderVerdictSummary(section: VerdictSection, secrets: SecretSet): string {
  const verdict = section.entry.verdict;
  const sign = verdict.checked !== null && verdict.warnings.length === 0 ? '✅' : '⚠️';
  const commit = `<code>${escapeReportText(verdict.commit.slice(0, shortLength), secrets)}</code>`;

  return [
    `${sign} <code>${escapeReportText(verdict.feature, secrets)}</code>`,
    [`checked at ${commit}`, ...formatDistance(section.entry)].join(', '),
    escapeReportText(formatCommandStats(section), secrets),
    formatTarget(section, secrets),
  ].join(' · ');
}

function formatDistance(entry: ReportEntry): readonly string[] {
  const behind =
    entry.behind === null || entry.behind === 0
      ? []
      : [`${entry.behind} ${entry.behind === 1 ? 'commit' : 'commits'} before the head`];

  return [
    ...(entry.rebased ? ['before a rebase'] : behind),
    ...(entry.verdict.dirty ? ['with uncommitted changes'] : []),
  ];
}

// The verdict's target by name, with the first 7 characters of the commit its deployment ran.
function formatTarget(section: VerdictSection, secrets: SecretSet): string {
  const verdict = section.entry.verdict;
  const name = escapeReportText(verdict.target.name, secrets);

  return verdict.deployedRevision === null
    ? name
    : `${name} (${escapeReportText(verdict.deployedRevision.slice(0, shortLength), secrets)})`;
}
