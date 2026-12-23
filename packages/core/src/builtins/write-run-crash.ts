import type { RunID } from '../state/run-event.ts';
import type { BuiltinContext } from '../types.ts';

// Records in the log and the manifest that a run crashed. The log drops the crash of a run that has
// ended or crashed already, and the manifest always holds what the log says.
export async function writeRunCrash(
  ctx: Pick<BuiltinContext, 'state' | 'now'>,
  runID: RunID,
  reason: string,
  hint?: string,
): Promise<void> {
  await ctx.state.appendEvent(runID, {
    type: 'crashed',
    at: ctx.now().toISOString(),
    reason,
    ...(hint === undefined ? {} : { hint }),
  });

  await ctx.state.writeManifest(runID);
}
