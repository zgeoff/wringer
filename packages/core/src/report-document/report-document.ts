import type { Evidence } from '../envelope/envelope.ts';
import type { UploadRefusal } from '../evidence/pick-upload-refusal.ts';
import type { Report, ReportEntry } from '../verdict/report-schema.ts';

// Why a verdict's evidence stays on this machine.
export type LocalCause =
  | 'target-local'
  | 'recorded-local'
  | 'target-gone'
  | 'no-upload-flag'
  | 'run-log-missing';

export interface ReportFile {
  readonly evidence: Evidence;

  // Null when the file is gone from the worktree.
  readonly bytes: number | null;

  // The link the file host gave; null while the file stays local.
  readonly url: string | null;

  // Why the upload guard refuses the file, or null when it may leave. A refused file stays local.
  readonly refusal: UploadRefusal['reason'] | null;
}

// One row of a verdict's table. The run log holds a command's name without its arguments.
export interface ReportCommand {
  readonly name: string;
  readonly ok: boolean;

  // The error code of a failed command.
  readonly code: string | null;
  readonly durationMs: number;
  readonly files: readonly ReportFile[];

  // The envelope's data.
  readonly data: unknown;
}

// One verdict's block: the agent's claim, and the commands the verdict covers.
export interface VerdictSection {
  readonly entry: ReportEntry;
  readonly commands: readonly ReportCommand[];
  readonly evidence: 'upload' | LocalCause;
}

export interface ReportDocument {
  readonly registry: string;
  readonly report: Report;

  // By feature, in the order of the report's verdicts.
  readonly sections: ReadonlyMap<string, VerdictSection>;

  // The hosts a link may name; empty while nothing uploads.
  readonly linkHosts: readonly string[];
}
