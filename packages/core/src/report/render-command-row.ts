import type { ReportCommand } from '../report-document/report-document.ts';
import type { SecretSet } from '../secrets/create-secret-set.ts';
import { escapeReportText } from './escape-report-text.ts';

interface CommandRowCells {
  readonly number: number;
  readonly command: ReportCommand;
  readonly evidenceCell: string;

  // The Data cell's content; null when the table has no Data column.
  readonly dataCell: string | null;
}

export function renderCommandRow(row: CommandRowCells, secrets: SecretSet): string {
  const cells = [
    String(row.number),
    `<code>${formatCommand(row.command.name, secrets)}</code>`,
    formatResult(row.command, secrets),
    row.evidenceCell,
    ...(row.dataCell === null ? [] : [row.dataCell]),
  ];

  return `<tr>${cells.map((cell) => `<td>${cell}</td>`).join('')}</tr>`;
}

function formatCommand(command: string, secrets: SecretSet): string {
  return escapeReportText(secrets.scrubText(command).replaceAll(/[`<>]/gu, ''), secrets);
}

function formatResult(command: ReportCommand, secrets: SecretSet): string {
  const outcome = command.ok ? 'ok' : `failed${command.code === null ? '' : `: ${command.code}`}`;

  return escapeReportText(`${outcome}, ${command.durationMs} ms`, secrets);
}
