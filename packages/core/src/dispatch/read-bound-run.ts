import type { RunView } from '../state/build-run-view.ts';
import type { StatePort } from '../state/create-file-state.ts';
import type { RunID } from '../state/run-event.ts';

// A bound run whose log cannot be read leaves the envelope to the run the pointers name.
export async function readBoundRun(state: StatePort, runID: RunID | null): Promise<RunView | null> {
  if (runID === null) {
    return null;
  }

  try {
    const view = await state.readRun(runID);

    return view ?? null;
  } catch {
    return null;
  }
}
