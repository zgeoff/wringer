import type { VerdictSection } from '../report-document/report-document.ts';
import type { SecretSet } from '../secrets/create-secret-set.ts';
import { formatCommandData } from './format-command-data.ts';

// The data text of each command, or null where the command shows none. A section whose evidence stays
// local shows no data.
export function collectCommandData(
  section: VerdictSection,
  secrets: SecretSet,
): readonly (string | null)[] {
  return section.commands.map((command) =>
    section.evidence === 'upload'
      ? formatCommandData(
          command.data,
          command.files.map((file) => file.evidence),
          secrets,
        )
      : null,
  );
}
