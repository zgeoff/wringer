import { journeyLineVariable } from '@wringer/core';
import invariant from 'tiny-invariant';
import type { JourneyScript } from './build-journey-script.ts';

export interface JourneyFiles {
  // Where bash writes each command it runs, with its variables filled.
  readonly trace: string;

  // Where the `ERR` trap writes the line and the exit code of the command that stopped the script.
  readonly stop: string;
}

// The script bash runs. Its first line, which is never a line of the journey, sets the stop at the
// first failure, the trap and the trace, so every later line keeps the number it has in the file.
// The `DEBUG` trap hands each command the line it runs on, which a CLI call logs beside its envelope.
export function renderJourneyScript(script: JourneyScript, files: JourneyFiles): string {
  const [first, ...rest] = script.lines;

  invariant(first === '', 'The first line of a feature file is never a line of its journey.');

  const prelude = [
    'set -eo pipefail',
    'shopt -s inherit_errexit',
    'set -T',
    `export ${journeyLineVariable}=0`,
    `wringer_stop=${quoteWord(files.stop)}`,
    `exec {wringer_trace}>>${quoteWord(files.trace)}`,
    'BASH_XTRACEFD=$wringer_trace',
    "PS4='+$LINENO: '",
    `trap '${journeyLineVariable}=$LINENO' DEBUG`,
    `trap 'wringer_status=$?; set +x; printf "%s %s\\n" "$LINENO" "$wringer_status" > "$wringer_stop"' ERR`,
    'set -x',
  ].join('; ');

  return `${[prelude, ...rest].join('\n')}\n`;
}

function quoteWord(word: string): string {
  return `'${word.replaceAll("'", `'"'"'`)}'`;
}
