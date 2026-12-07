import type { ReportFile, VerdictSection } from '../report-document/report-document.ts';

export interface LinkSizing {
  readonly linkChars: number;
  readonly linkHosts: readonly string[];
}

// Whether a plan sizes the file as a link. A file that is gone from the worktree, or that the upload
// guard refuses, never uploads, so every plan sizes it as a local cell.
export function isSizedAsLink(
  section: VerdictSection,
  file: ReportFile,
  options: LinkSizing,
): boolean {
  return (
    section.evidence === 'upload' &&
    options.linkChars > 0 &&
    options.linkHosts.length > 0 &&
    file.bytes !== null &&
    file.refusal === null
  );
}
