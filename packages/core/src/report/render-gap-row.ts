// The row that stands where a collapsed table leaves out commands.
export function renderGapRow(hidden: number, columns: number): string {
  return `<tr><td colspan="${columns}">${hidden} more commands not shown</td></tr>`;
}
