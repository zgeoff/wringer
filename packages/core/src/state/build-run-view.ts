import { match } from 'ts-pattern';
import { canMoveRunStatus, findRunStatusMove } from './append-run-event.ts';
import type { RunStatus } from './append-run-event.ts';
import type { CheckResult, Endpoints, Mode, RunEvent, RunID } from './run-event.ts';

export type DoctorState = 'none' | 'passed' | 'failed';

export interface SupervisorInfo {
  readonly pid: number;
  readonly socket: string;
}

export interface RunView {
  readonly runID: RunID;
  readonly target: string;
  readonly mode: Mode;

  // The tree of the worktree a launch target's app started from, or null for a run with none.
  readonly tree: string | null;

  // The commit `attach` read from the deployment, or null when it read none.
  readonly revision: string | null;

  // True for a run an older version started: only `down` and `detach` act on it.
  readonly outdated: boolean;
  readonly status: RunStatus;
  readonly startedAt: string;
  readonly endedAt: string | null;
  readonly crashReason: string | null;

  // What the crash's error says to do, or null when it says nothing.
  readonly crashHint: string | null;
  readonly endpoints: Endpoints;
  readonly services: readonly string[];
  readonly supervisor: SupervisorInfo | null;
  readonly doctor: DoctorState;
  readonly doctorResults: readonly CheckResult[];
}

export interface BuildRunViewInput {
  readonly runID: RunID;
  readonly events: readonly RunEvent[];
  readonly outdated: boolean;
}

export function buildRunView(input: BuildRunViewInput): RunView | undefined {
  const [first, ...rest] = input.events;

  if (first?.type !== 'run-started') {
    return undefined;
  }

  const initial: RunView = {
    runID: input.runID,
    target: first.target,
    mode: first.mode,
    tree: first.tree ?? null,
    revision: null,
    outdated: input.outdated,
    status: 'starting',
    startedAt: first.at,
    endedAt: null,
    crashReason: null,
    crashHint: null,
    endpoints: {},
    services: [],
    supervisor: null,
    doctor: 'none',
    doctorResults: [],
  };

  return rest.reduce<RunView>((view, event) => buildNextRunView(view, event), initial);
}

function buildNextRunView(view: RunView, event: RunEvent): RunView {
  const moved = buildMovedRunView(view, event);

  return match(event)
    .returnType<RunView>()
    .with({ type: 'launch-ready' }, (ready) =>
      view.status === 'starting' ? { ...moved, endpoints: ready.endpoints } : moved,
    )
    .with({ type: 'revision-read' }, (read) => ({ ...moved, revision: read.revision }))
    .with({ type: 'service-ready' }, (ready) => ({
      ...moved,
      services: [...moved.services, ready.service],
    }))
    .with({ type: 'supervisor-ready' }, (ready) => ({
      ...moved,
      supervisor: { pid: ready.pid, socket: ready.socket },
    }))
    .with({ type: 'doctor-passed' }, (doctor) => ({
      ...moved,
      doctor: 'passed',
      doctorResults: doctor.results,
    }))
    .with({ type: 'doctor-failed' }, (doctor) => ({
      ...moved,
      doctor: 'failed',
      doctorResults: doctor.results,
    }))
    .with({ type: 'crashed' }, (crashed) =>
      moved === view
        ? view
        : { ...moved, crashReason: crashed.reason, crashHint: crashed.hint ?? null },
    )
    .with({ type: 'run-ended' }, (ended) =>
      moved === view ? view : { ...moved, endedAt: ended.at },
    )
    .with(
      { type: 'run-started' },
      { type: 'run-ready' },
      { type: 'envelope' },
      { type: 'internal-error' },
      { type: 'late-failure' },
      () => moved,
    )
    .exhaustive();
}

function buildMovedRunView(view: RunView, event: RunEvent): RunView {
  const next = findRunStatusMove(event.type);

  if (next === null || !canMoveRunStatus(view.status, next)) {
    return view;
  }

  return { ...view, status: next };
}
