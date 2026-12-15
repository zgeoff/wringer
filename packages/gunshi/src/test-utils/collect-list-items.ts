// Each item of each Markdown list in a text, as one line: its wrapped lines joined, and each run of
// spaces folded to one. A list inside a code block counts too.
export function collectListItems(text: string): readonly string[] {
  const items: string[] = [];
  let open = false;

  for (const line of text.split('\n')) {
    if (/^\s*- /u.test(line)) {
      items.push(line.trim().slice(2));

      open = true;
    } else if (open && /^\s+\S/u.test(line)) {
      items[items.length - 1] = `${items.at(-1) ?? ''} ${line.trim()}`;
    } else {
      open = false;
    }
  }

  return items.map((item) => item.replaceAll(/\s+/gu, ' '));
}
