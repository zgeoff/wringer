import { match } from 'ts-pattern';
import type { ReportDocument, VerdictSection } from '../report-document/report-document.ts';
import { reportMarkers } from '../report-document/report-markers.ts';
import { collectCommandData } from '../report/collect-command-data.ts';
import { formatDataBlock } from '../report/format-data-block.ts';
import { hasLinkedFile } from '../report/has-linked-file.ts';
import { renderCommandRow } from '../report/render-command-row.ts';
import { renderDataNote } from '../report/render-data-note.ts';
import { noVerdictLine } from '../report/render-report.ts';
import { renderSectionHead } from '../report/render-section-head.ts';
import { omittedTableNote, sectionClose } from '../report/render-section.ts';
import type { SecretSet } from '../secrets/create-secret-set.ts';
import { isSizedAsLink } from './is-sized-as-link.ts';
import { measureCommandTable } from './measure-command-table.ts';
import type { RowSize } from './measure-command-table.ts';
import { measureEvidenceCell } from './measure-evidence-cell.ts';
import { pickTableRows } from './pick-table-rows.ts';
import { reportCutLimits } from './report-cut-limits.ts';
import type { FeaturePlan, ReportPlan } from './report-plan.ts';

export interface PlanOptions {
  // The span's budget, markers included.
  readonly budgetChars: number;

  // The uploader's `maxURLLength`, or 0 when nothing uploads.
  readonly linkChars: number;
}

export type PlanResult =
  | { readonly ok: true; readonly plan: ReportPlan; readonly chars: number }
  | { readonly ok: false; readonly minimumChars: number };

const separatorChars = 2;

// Fits the report into the budget in one pass: it sizes each fragment once, then takes the cuts in
// a fixed order, until the total fits. Links are sized at `linkChars`, so the rendered length equals
// the planned length when every link has that length, and is shorter otherwise.
export function planReport(
  document: ReportDocument,
  options: PlanOptions,
  secrets: SecretSet,
): PlanResult {
  const sized = withSizingLinks(document, options.linkChars);
  const models = buildModels(sized, { secrets, linkChars: options.linkChars });
  const fixedChars = measureFixedParts(models.length);
  const total = { chars: fixedChars + models.reduce((sum, model) => sum + measureModel(model), 0) };
  const counts = { droppedData: 0, collapsed: 0, shortCells: 0, omitted: 0 };

  if (total.chars > options.budgetChars) {
    const saving = dropAllData(models);

    if (saving !== null) {
      counts.droppedData = saving.commands;
      total.chars -= saving.chars;
    }
  }

  // The note's length depends on which links the cuts leave, so it is measured after each cut.
  const measureNote = (): number =>
    counts.droppedData === 0
      ? 0
      : renderDataNote(
          hasLinkedFile(sized, { cuts: counts, features: toFeaturePlans(models) }, secrets),
        ).length + separatorChars;

  for (const candidate of collectCandidates(models)) {
    if (total.chars + measureNote() <= options.budgetChars) {
      break;
    }

    const before = measureModel(candidate.model);
    const kind = applyCandidate(candidate);

    if (kind === null) {
      continue;
    }

    const saving = before - measureModel(candidate.model);

    if (saving < 0) {
      revertCandidate(candidate);
      continue;
    }

    counts[kind] += 1;
    total.chars -= saving;
  }

  const finalChars = total.chars + measureNote();

  if (finalChars > options.budgetChars) {
    return { ok: false, minimumChars: finalChars };
  }

  return { ok: true, plan: { cuts: counts, features: toFeaturePlans(models) }, chars: finalChars };
}

// Marks each file the plan sizes as a link with a `url`. The measure counts a link at `linkChars`
// and never reads the marker's text.
function withSizingLinks(document: ReportDocument, linkChars: number): ReportDocument {
  const url = `https://${document.linkHosts[0] ?? ''}/`;

  const sections = new Map(
    [...document.sections].map(([name, section]) => [
      name,
      {
        ...section,
        commands: section.commands.map((command) => ({
          ...command,
          files: command.files.map((file) =>
            isSizedAsLink(section, file, { linkChars, linkHosts: document.linkHosts })
              ? { ...file, url }
              : { ...file, url: null },
          ),
        })),
      },
    ]),
  );

  return { ...document, sections };
}

interface CutState {
  collapsed: boolean;
  omitted: boolean;
  readonly droppedData: Set<number>;
  readonly shortCells: Set<number>;
}

interface FeatureModel {
  readonly name: string;
  readonly position: number;
  readonly rows: readonly RowSize[];
  readonly fileCounts: readonly number[];

  // The length of the section's head, which no cut touches: the summary, the claim, the warnings.
  readonly headChars: number;
  readonly state: CutState;
}

interface SizingContext {
  readonly secrets: SecretSet;
  readonly linkChars: number;
}

function buildModels(document: ReportDocument, context: SizingContext): readonly FeatureModel[] {
  return [...document.sections].map(([feature, section], position) =>
    buildModel(feature, section, position, context),
  );
}

function buildModel(
  feature: string,
  section: VerdictSection,
  position: number,
  context: SizingContext,
): FeatureModel {
  const secrets = context.secrets;
  const data = collectCommandData(section, secrets);

  const rows = section.commands.map((command, index): RowSize => {
    const full = measureEvidenceCell(command.files, secrets, { ...context, shortened: false });
    const short = measureEvidenceCell(command.files, secrets, { ...context, shortened: true });
    const cells = { number: index + 1, command, evidenceCell: '' };
    const text = data[index] ?? null;

    return {
      plain: renderCommandRow({ ...cells, dataCell: null }, secrets).length + full,
      withColumn: renderCommandRow({ ...cells, dataCell: '' }, secrets).length + full,
      shortSaving: full - short,
      dataChars: text === null ? null : formatDataBlock(text).length,
    };
  });

  return {
    name: feature,
    position,
    rows,
    fileCounts: section.commands.map((command) => command.files.length),
    headChars: renderSectionHead(section, secrets).length,
    state: { collapsed: false, omitted: false, droppedData: new Set(), shortCells: new Set() },
  };
}

// The markers, the line of a report with no verdict, and the separators between all the parts.
function measureFixedParts(sectionCount: number): number {
  const parts = [reportMarkers.open, ...(sectionCount === 0 ? [noVerdictLine] : [])];
  const partCount = parts.length + sectionCount;
  const separators = separatorChars * (partCount - 1);

  return (
    parts.reduce((sum, part) => sum + part.length, 0) + separators + 1 + reportMarkers.close.length
  );
}

function measureModel(model: FeatureModel): number {
  if (model.state.omitted) {
    return model.headChars + omittedTableNote.length + separatorChars + sectionClose.length;
  }

  return model.rows.length === 0
    ? model.headChars + sectionClose.length
    : model.headChars +
        measureCommandTable(model.rows, model.state) +
        separatorChars +
        sectionClose.length;
}

// The first cut: drops the data of every command at once. Takes nothing, and returns null, when no
// command has data.
function dropAllData(
  models: readonly FeatureModel[],
): { readonly commands: number; readonly chars: number } | null {
  const withData = models.filter((model) => model.rows.some((row) => row.dataChars !== null));

  if (withData.length === 0) {
    return null;
  }

  const before = withData.reduce((sum, model) => sum + measureModel(model), 0);

  for (const model of withData) {
    model.rows.forEach((row, index) => {
      if (row.dataChars !== null) {
        model.state.droppedData.add(index);
      }
    });
  }

  const after = withData.reduce((sum, model) => sum + measureModel(model), 0);

  return {
    commands: withData.reduce((sum, model) => sum + model.state.droppedData.size, 0),
    chars: before - after,
  };
}

function toFeaturePlans(models: readonly FeatureModel[]): ReadonlyMap<string, FeaturePlan> {
  return new Map(
    models
      .filter(
        (model) =>
          model.state.omitted ||
          model.state.collapsed ||
          model.state.droppedData.size > 0 ||
          model.state.shortCells.size > 0,
      )
      .map((model): [string, FeaturePlan] => [
        model.name,
        {
          omitted: model.state.omitted,
          collapsed: model.state.collapsed,
          droppedData: new Set(model.state.droppedData),
          shortCells: new Set(model.state.shortCells),
        },
      ]),
  );
}

type Candidate =
  | { readonly kind: 'collapse'; readonly model: FeatureModel }
  | { readonly kind: 'cell'; readonly model: FeatureModel; readonly index: number }
  | { readonly kind: 'omit'; readonly model: FeatureModel };

// The cuts in their fixed order. Within a kind, a tie goes to the later feature, then the later
// command. The order does not depend on the budget.
function collectCandidates(models: readonly FeatureModel[]): readonly Candidate[] {
  const collapse = models
    .filter((model) => model.rows.length >= reportCutLimits.collapseFromRows)
    .map((model) => ({
      model,
      index: 0,
      size: measureCommandTable(model.rows, { ...model.state, collapsed: false }),
    }))
    .toSorted((left, right) => right.size - left.size || compareLater(left, right));

  const cells = models
    .flatMap((model) =>
      model.fileCounts.flatMap((count, index) =>
        count >= reportCutLimits.shortenFromFiles ? [{ model, index, size: count }] : [],
      ),
    )
    .toSorted((left, right) => right.size - left.size || compareLater(left, right));

  const omit = models
    .map((model) => ({ model, index: 0, size: measureModel(model) }))
    .toSorted((left, right) => right.size - left.size || compareLater(left, right));

  return [
    ...collapse.map((entry): Candidate => ({ kind: 'collapse', model: entry.model })),
    ...cells.map((entry): Candidate => ({ kind: 'cell', model: entry.model, index: entry.index })),
    ...omit.map((entry): Candidate => ({ kind: 'omit', model: entry.model })),
  ];
}

interface Ranked {
  readonly model: FeatureModel;
  readonly index: number;
}

// Orders the later feature first, and within it the later command.
function compareLater(left: Ranked, right: Ranked): number {
  return right.model.position - left.model.position || right.index - left.index;
}

// Takes the cut, and names its count; null when the cut changes nothing, such as a cell the
// collapse already hid.
function applyCandidate(candidate: Candidate): keyof ReportPlan['cuts'] | null {
  const state = candidate.model.state;

  if (candidate.kind === 'collapse') {
    state.collapsed = true;

    return 'collapsed';
  }

  if (candidate.kind === 'omit') {
    state.omitted = true;

    return 'omitted';
  }

  const shown = pickTableRows(candidate.model.rows.length, state.collapsed).indexes;

  if (!shown.includes(candidate.index)) {
    return null;
  }

  state.shortCells.add(candidate.index);

  return 'shortCells';
}

// Undoes a cut that made its section longer, such as the omission of a table with no row.
// Each candidate is the only one of its kind for its model and index, so the state it set was unset.
function revertCandidate(candidate: Candidate): void {
  const state = candidate.model.state;

  match(candidate)
    .with({ kind: 'collapse' }, () => {
      state.collapsed = false;
    })
    .with({ kind: 'cell' }, (cell) => state.shortCells.delete(cell.index))
    .with({ kind: 'omit' }, () => {
      state.omitted = false;
    })
    .exhaustive();
}
