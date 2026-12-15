import { pickTargetRefusal } from '../host/pick-target-refusal.ts';
import type { RunView } from '../state/build-run-view.ts';
import type { Mode } from '../state/run-event.ts';
import { WringerError } from '../wringer-error.ts';
import { pickDriveKind } from './pick-drive-kind.ts';
import type { DriveKind } from './pick-drive-kind.ts';

export interface CommandFacts {
  readonly path: readonly string[];

  // The only targets a repo command runs on, or undefined for every target.
  readonly allowedTargets: readonly string[] | undefined;
  readonly needsRun: boolean;
  readonly isRepoCommand: boolean;
  readonly run: RunView | undefined;
  readonly targetName: string;
  readonly mode: Mode;
  readonly deadlinePassed: boolean;
}

export type CommandPlan =
  | { readonly kind: 'refuse'; readonly failure: WringerError }
  | { readonly kind: 'run'; readonly driveKind: DriveKind };

// A command refuses only what it can't do: one that never runs on the target says so first, and one
// that needs a run refuses without a running one. The envelope answers at the deadline without
// waiting for the command, so a body that would start after it never starts.
export function pickCommandPlan(facts: CommandFacts): CommandPlan {
  const refusal = pickTargetRefusal(facts) ?? (facts.needsRun ? pickRunRefusal(facts) : null);

  if (refusal !== null) {
    return { kind: 'refuse', failure: refusal };
  }

  if (facts.deadlinePassed) {
    return { kind: 'refuse', failure: new WringerError('timeout') };
  }

  return {
    kind: 'run',
    driveKind: pickDriveKind({
      runStatus: facts.run?.outdated === true ? null : (facts.run?.status ?? null),
      needsRun: facts.needsRun,
      isRepoCommand: facts.isRepoCommand,
    }),
  };
}

export interface RunFacts {
  readonly run: RunView | undefined;
  readonly targetName: string;
  readonly mode: Mode;
}

// Why a command can't use the target's current run, or null when the run is running. A run that an
// older version started is only stopped: no command of this version reads its log.
function pickRunRefusal(facts: RunFacts): WringerError | null {
  if (facts.run?.outdated === true) {
    return buildOutdatedRunRefusal(facts);
  }

  if (facts.run?.status === 'running') {
    return null;
  }

  const start = facts.mode === 'launch' ? 'up' : 'attach';

  return new WringerError('not-running', {
    message: `Target ${facts.targetName} has no running run.`,
    hint: `Run \`${start} --target ${facts.targetName}\` first.`,
  });
}

export function buildOutdatedRunRefusal(facts: RunFacts): WringerError {
  const stop = facts.mode === 'launch' ? 'down' : 'detach';
  const start = facts.mode === 'launch' ? 'up' : 'attach';

  return new WringerError('not-running', {
    message: `An older version of wringer started run ${facts.run?.runID ?? ''} of target ${facts.targetName}, and this version can't use it.`,
    hint: `Run \`${stop} --target ${facts.targetName}\`, then \`${start} --target ${facts.targetName}\`.`,
  });
}
