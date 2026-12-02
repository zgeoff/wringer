export interface JourneyStep {
  // The number the item gives itself, such as 2 for `2. Open the note:`.
  readonly number: number;

  // The file lines the item spans, from its first line to the line before the next item.
  readonly startLine: number;
  readonly endLine: number;

  // The item's text outside its code blocks, or null when it has none.
  readonly prose: string | null;
}

export interface JourneyScript {
  // One entry per line of the feature file: the line's text inside a `bash` block of `## Journey`,
  // and an empty string for every other line, so bash's line number is the file's.
  readonly lines: readonly string[];

  // The numbered items of `## Journey`, in order.
  readonly steps: readonly JourneyStep[];

  // The text of `## End state`, without its heading, or an empty string when the file has none.
  readonly endState: string;
}

const openingFencePattern = /^(?<indent>[ \t]*)(?<marker>`{3,}|~{3,})\s*(?<info>.*)$/u;
const closingFencePattern = /^\s*(?<marker>`{3,}|~{3,})\s*$/u;
const sectionPattern = /^##\s+(?<title>.*?)\s*#*\s*$/u;
const stepPattern = /^(?<number>\d+)[.)]\s/u;

interface OpenFence {
  readonly marker: string;
  readonly isJourneyBash: boolean;

  // The opening fence's indent, which CommonMark strips from each line of the block.
  readonly indent: number;
}

// The journey of a feature file as bash runs it: the lines of each `bash` block under
// `## Journey`, at the line numbers they hold in the file, and the numbered steps around them.
export function buildJourneyScript(text: string): JourneyScript {
  const fileLines = text.split(/\r?\n/u);
  const lines: string[] = [];
  const starts: { readonly number: number; readonly line: number }[] = [];

  const prose = new Map<number, string[]>();

  let fence: OpenFence | null = null;
  let isJourney = false;
  let isEndState = false;
  let journeyEnd = fileLines.length;
  const endState: string[] = [];

  for (const [index, line] of fileLines.entries()) {
    const lineNumber = index + 1;

    if (isEndState && (fence !== null || !sectionPattern.test(line))) {
      endState.push(line);
    }

    if (fence !== null) {
      const closing = closingFencePattern.exec(line)?.groups?.['marker'];

      if (
        closing !== undefined &&
        closing.startsWith(fence.marker.charAt(0)) &&
        closing.length >= fence.marker.length
      ) {
        fence = null;

        lines.push('');
      } else {
        const kept = fence.isJourneyBash ? stripIndent(line, fence.indent) : '';

        lines.push(kept);
      }

      continue;
    }

    lines.push('');

    const opened = openingFencePattern.exec(line)?.groups;

    if (opened !== undefined) {
      const language = (opened['info'] ?? '').trim().split(/\s+/u)[0] ?? '';

      fence = {
        marker: opened['marker'] ?? '```',
        isJourneyBash: isJourney && language === 'bash',
        indent: opened['indent']?.length ?? 0,
      };

      continue;
    }

    const title = sectionPattern.exec(line)?.groups?.['title'];

    if (title !== undefined) {
      if (isJourney) {
        journeyEnd = lineNumber - 1;
      }

      isJourney = title === 'Journey';
      isEndState = title === 'End state';
      continue;
    }

    if (!isJourney) {
      continue;
    }

    const step = stepPattern.exec(line)?.groups?.['number'];

    if (step !== undefined) {
      starts.push({ number: Number(step), line: lineNumber });
    }

    const current = starts.at(-1);

    if (current !== undefined && line.trim() !== '') {
      prose.set(current.line, [...(prose.get(current.line) ?? []), line.trim()]);
    }
  }

  const steps = starts.map((start, index) => ({
    number: start.number,
    startLine: start.line,
    endLine: (starts[index + 1]?.line ?? journeyEnd + 1) - 1,
    prose: prose.get(start.line)?.join('\n') ?? null,
  }));

  return { lines, steps, endState: endState.join('\n').trim() };
}

function stripIndent(line: string, indent: number): string {
  const leading = /^[ \t]*/u.exec(line)?.[0].length ?? 0;

  return line.slice(Math.min(leading, indent));
}
