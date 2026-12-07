import type { ReportDocument } from './report-document.ts';

// The document as a dry run prints it: every section that would upload keeps its evidence local,
// with the note that says why.
export function buildLocalDocument(document: ReportDocument): ReportDocument {
  const sections = new Map(
    [...document.sections].map(([name, section]) => [
      name,
      section.evidence === 'upload' ? { ...section, evidence: 'no-upload-flag' as const } : section,
    ]),
  );

  return { ...document, sections };
}
