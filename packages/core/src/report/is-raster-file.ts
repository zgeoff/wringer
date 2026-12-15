import { extname } from 'node:path';
import type { ReportFile } from '../report-document/report-document.ts';

const rasterExtensions = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp']);

export function isRasterFile(file: ReportFile): boolean {
  return rasterExtensions.has(extname(file.evidence.path).toLowerCase());
}
