import type { VerdictSection } from '../report-document/report-document.ts';
import type { FeaturePlan } from '../report-plan/report-plan.ts';
import type { SecretSet } from '../secrets/create-secret-set.ts';
import { renderCommandTable } from './render-command-table.ts';
import { renderSectionHead } from './render-section-head.ts';

export interface SectionOptions {
  readonly linkHosts: readonly string[];
  readonly secrets: SecretSet;
  readonly cuts: FeaturePlan | undefined;
}

export const sectionClose = '</details>';

// The note that stands where the size plan left a command table out.
export const omittedTableNote =
  '<p><i>The command table is left out to fit the PR description.</i></p>';

// One verdict's folded block: its head, then the table of its commands, or the note that stands in
// for a table the plan left out.
export function renderSection(section: VerdictSection, options: SectionOptions): string {
  const head = renderSectionHead(section, options.secrets);

  if (options.cuts?.omitted === true) {
    return `${head}${omittedTableNote}\n\n${sectionClose}`;
  }

  if (section.commands.length === 0) {
    return `${head}${sectionClose}`;
  }

  const table = renderCommandTable(section, options.linkHosts, options.secrets, options.cuts);

  return `${head}${table}\n\n${sectionClose}`;
}
