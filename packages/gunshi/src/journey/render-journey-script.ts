import { journeyLineVariable } from '@wringer/core';
import invariant from 'tiny-invariant';
import type { JourneyScript } from './build-journey-script.ts';
import { journeyTraceFD } from './run-journey-script.ts';

export interface JourneyFiles {
  // Where the `ERR` trap writes the line and the exit code of the command that stopped the script.
  readonly stop: string;
}

// The script bash runs. Its first line, never a line of the journey, sets the stop at the first
// failure, the trap, and the trace on the runner's pipe, so each later line keeps its file line.
// The `DEBUG` trap hands each command the line it runs on.
export function renderJourneyScript(script: JourneyScript, files: JourneyFiles): string {
  const [first, ...rest] = script.lines;

  invariant(first === '', 'The first line of a feature file is never a line of its journey.');

  const prelude = [
    'set -eo pipefail',
    'shopt -s inherit_errexit',
    'set -T',
    `export ${journeyLineVariable}=0`,
    `wringer_stop=${quoteWord(files.stop)}`,
    `exec {wringer_trace}>&${journeyTraceFD} ${journeyTraceFD}>&-`,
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
