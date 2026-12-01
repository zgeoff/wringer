import type { JourneyStep } from './build-journey-script.ts';

export interface StepProgress {
  // How many steps, from the first, have already ended.
  readonly ended: number;

  // The last file line bash has reached, or null before its first command.
  readonly line: number | null;

  // The script's outcome once it has exited: `stopLine` is null when it passed.
  readonly exit: { readonly stopLine: number | null } | null;
}

export interface EndedStep {
  readonly step: number;
  readonly status: 'passed' | 'failed';
}

// The steps that ended since the last count. A step ends once bash reaches a line past it, or once
// the script exits: the step of the stop line failed, and every step before it passed.
export function pickEndedSteps(
  steps: readonly JourneyStep[],
  progress: StepProgress,
): readonly EndedStep[] {
  const exit = progress.exit;

  if (exit === null) {
    const reached =
      progress.line === null
        ? 0
        : steps.filter((step) => step.endLine < (progress.line ?? 0)).length;

    return steps
      .slice(progress.ended, Math.max(progress.ended, reached))
      .map((step) => ({ step: step.number, status: 'passed' }));
  }

  const stopLine = exit.stopLine;

  if (stopLine === null) {
    return steps.slice(progress.ended).map((step) => ({ step: step.number, status: 'passed' }));
  }

  // A function that an earlier step defined runs at that step's lines, so a stop before the current
  // step counts as the current step: progress never moves back.
  const current = steps[progress.ended];

  const stopIndex =
    current !== undefined && stopLine < current.startLine
      ? progress.ended
      : steps.findIndex((step) => step.startLine <= stopLine && stopLine <= step.endLine);

  if (stopIndex === -1) {
    return [];
  }

  return steps.slice(progress.ended, stopIndex + 1).map((step, index, ended) => ({
    step: step.number,
    status: index === ended.length - 1 ? 'failed' : 'passed',
  }));
}
