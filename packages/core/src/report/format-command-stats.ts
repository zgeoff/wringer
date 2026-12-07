import type { VerdictSection } from '../report-document/report-document.ts';

// "6 commands · 4 s", or "nothing driven" for a verdict that covers no command.
export function formatCommandStats(section: VerdictSection): string {
  const count = section.commands.length;

  if (count === 0) {
    return section.evidence === 'run-log-missing' ? 'run log gone' : 'nothing driven';
  }

  const totalMs = section.commands.reduce((total, command) => total + command.durationMs, 0);
  const time = totalMs < 1000 ? `${totalMs} ms` : `${Math.round(totalMs / 1000)} s`;

  return `${count} ${count === 1 ? 'command' : 'commands'} · ${time}`;
}
