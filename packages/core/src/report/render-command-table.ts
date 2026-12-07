import type { ReportCommand, VerdictSection } from '../report-document/report-document.ts';
import { pickTableRows } from '../report-plan/pick-table-rows.ts';
import type { FeaturePlan } from '../report-plan/report-plan.ts';
import type { SecretSet } from '../secrets/create-secret-set.ts';
import { collectCommandData } from './collect-command-data.ts';
import { formatDataBlock } from './format-data-block.ts';
import { renderCommandRow } from './render-command-row.ts';
import { renderEvidenceCell } from './render-evidence-cell.ts';
import { renderGapRow } from './render-gap-row.ts';
import { renderTableHeader } from './render-table-header.ts';

// The section's rows as an HTML table, with a Data column when a shown row has data. The plan's
// cuts for the feature leave out data, rows and files.
export function renderCommandTable(
  section: VerdictSection,
  linkHosts: readonly string[],
  secrets: SecretSet,
  cuts: FeaturePlan | undefined,
): string {
  const shown = pickTableRows(section.commands.length, cuts?.collapsed ?? false);
  const data = collectCommandData(section, secrets);
  const isDropped = (cuts?.droppedData.size ?? 0) > 0;
  const hasData = isDropped || shown.indexes.some((index) => (data[index] ?? null) !== null);

  const rows = shown.indexes.map((index) => {
    const command = getCommand(section, index);
    const isShort = cuts?.shortCells.has(index) === true;

    return renderCommandRow(
      {
        number: index + 1,
        command,
        evidenceCell: renderEvidenceCell(command.files, linkHosts, secrets, isShort),
        dataCell: formatDataCell(hasData, isDropped, data[index] ?? null),
      },
      secrets,
    );
  });

  const columns = hasData ? 5 : 4;

  const withGap =
    shown.hidden === 0
      ? rows
      : [
          ...rows.slice(0, shown.gapAfter),
          renderGapRow(shown.hidden, columns),
          ...rows.slice(shown.gapAfter),
        ];

  return ['<table>', renderTableHeader(hasData), ...withGap, '</table>'].join('\n');
}

function getCommand(section: VerdictSection, index: number): ReportCommand {
  const command = section.commands[index];

  if (command === undefined) {
    throw new Error(`The section has no command ${index}.`);
  }

  return command;
}

// A dropped command data shows as an em dash in every cell, so the table keeps its shape.
function formatDataCell(hasData: boolean, isDropped: boolean, text: string | null): string | null {
  if (!hasData) {
    return null;
  }

  return isDropped ? '—' : formatDataBlock(text);
}
