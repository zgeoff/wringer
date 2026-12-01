import type { PageSnapshot } from '../browser.ts';
import { buildSnapshotWaitError } from './build-snapshot-wait-error.ts';
import type { SnapshotConditions } from './collect-unmet-conditions.ts';
import { waitForSnapshotText } from './wait-for-snapshot-text.ts';
import type { SnapshotTextWaitDependencies } from './wait-for-snapshot-text.ts';

export interface SnapshotReadDependencies extends SnapshotTextWaitDependencies {
  readonly actionTimeoutMs: number;
  readonly writeSnapshot: (text: string) => Promise<void>;
}

export interface SnapshotRead extends SnapshotConditions {
  // How long to wait for the conditions, in place of the action timeout.
  readonly timeoutMs?: number | undefined;
}

// Keeps the snapshot it returns as evidence once. With a condition to wait for, a timeout keeps the
// last finished snapshot, if any, and fails.
export async function readSnapshot(
  request: SnapshotRead,
  dependencies: SnapshotReadDependencies,
): Promise<PageSnapshot> {
  if (!hasCondition(request)) {
    const snapshot = await dependencies.takeSnapshot();

    await dependencies.writeSnapshot(snapshot.snapshot);

    return snapshot;
  }

  const outcome = await waitForSnapshotText(
    { ...request, waitMs: request.timeoutMs ?? dependencies.actionTimeoutMs },
    dependencies,
  );

  if (outcome.kind === 'timed-out') {
    if (outcome.last !== null) {
      await dependencies.writeSnapshot(outcome.last.snapshot);
    }

    throw buildSnapshotWaitError(outcome);
  }

  await dependencies.writeSnapshot(outcome.snapshot.snapshot);

  return outcome.snapshot;
}

function hasCondition(request: SnapshotConditions): boolean {
  return (
    (request.untilText?.length ?? 0) > 0 ||
    (request.untilNoText?.length ?? 0) > 0 ||
    request.untilURL !== undefined
  );
}
