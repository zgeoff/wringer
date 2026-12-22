import type { Envelope } from '../envelope/envelope.ts';
import { pickUploadRefusal } from '../evidence/pick-upload-refusal.ts';
import { readUploadCandidate } from '../evidence/read-upload-candidate.ts';
import type { EvidenceFiles } from '../file-system/types.ts';
import type { SecretSet } from '../secrets/create-secret-set.ts';
import type { StatePort } from '../state/create-file-state.ts';
import { runIDSchema } from '../state/run-event.ts';
import type { Wringer } from '../types.ts';
import { collectCoveredCommands } from '../verdict/collect-covered-commands.ts';
import type { Report, ReportEntry, Verdict } from '../verdict/report-schema.ts';
import { pickSectionEvidence } from './pick-section-evidence.ts';
import type {
  ReportCommand,
  ReportDocument,
  ReportFile,
  VerdictSection,
} from './report-document.ts';

export interface ReportDocumentOptions {
  readonly isUploadAllowed: boolean;

  // The hosts a link may name; empty while nothing uploads.
  readonly linkHosts: readonly string[];
}

export interface ReportDocumentDependencies {
  readonly wringer: Wringer;
  readonly state: StatePort;
  readonly files: EvidenceFiles;
  readonly root: string;
  readonly stateDir: string;

  // Holds every secret the upload guard looks for.
  readonly secrets: SecretSet;
}

// Reads the commands each verdict covers from its run's log, and runs the upload guard over each
// file. Nothing uploads: every file keeps no link.
export async function readReportDocument(
  dependencies: ReportDocumentDependencies,
  report: Report,
  options: ReportDocumentOptions,
): Promise<ReportDocument> {
  const entries = await Promise.all(
    report.verdicts.map((entry) => readSection(dependencies, entry, options.isUploadAllowed)),
  );

  return {
    registry: dependencies.wringer.name,
    report,
    sections: new Map(entries),
    linkHosts: options.linkHosts,
  };
}

async function readSection(
  dependencies: ReportDocumentDependencies,
  entry: ReportEntry,
  isUploadAllowed: boolean,
): Promise<readonly [string, VerdictSection]> {
  const verdict = entry.verdict;

  const covered = await readCovered(dependencies, verdict);

  const target = dependencies.wringer.targets.get(verdict.target.name);

  const evidence = pickSectionEvidence({
    verdict,
    targetEvidence: target === undefined ? null : (target.evidence ?? 'local'),
    hasRunLog: covered !== null,
    isUploadAllowed,
  });

  const commands = await Promise.all(
    (covered ?? []).map((envelope) => readCommand(dependencies, envelope, evidence === 'upload')),
  );

  return [verdict.feature, { entry, commands, evidence }];
}

// Null when the run's log is gone.
async function readCovered(
  dependencies: ReportDocumentDependencies,
  verdict: Verdict,
): Promise<readonly Envelope[] | null> {
  const runID = runIDSchema.safeParse(verdict.run);

  if (!runID.success) {
    return null;
  }

  const log = await dependencies.state.readRunLog(runID.data);

  if (log.entries.length === 0) {
    return null;
  }

  return collectCoveredCommands(log.entries, { feature: verdict.feature, ...verdict.covers });
}

async function readCommand(
  dependencies: ReportDocumentDependencies,
  envelope: Envelope,
  targetUploads: boolean,
): Promise<ReportCommand> {
  const files = await Promise.all(
    envelope.evidence.map(async (evidence): Promise<ReportFile> => {
      const candidate = await readUploadCandidate(evidence, dependencies);

      const isReadable =
        candidate.exists && candidate.isInFeaturesFolder && candidate.isRegularFile;

      const content = isReadable ? await dependencies.files.readBytes(candidate.realPath) : null;

      return {
        evidence,
        bytes: content === null ? null : content.byteLength,
        url: null,
        refusal:
          pickUploadRefusal(candidate, { targetUploads, secrets: dependencies.secrets })?.reason ??
          null,
      };
    }),
  );

  return {
    name: envelope.command.replaceAll('.', ' '),
    ok: envelope.ok,
    code: envelope.error?.code ?? null,
    durationMs: envelope.durationMs,
    files,
    data: envelope.data,
  };
}
