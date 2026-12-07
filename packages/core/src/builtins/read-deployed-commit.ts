import { readRevision, revisionTimeoutMs } from '../dispatch/read-revision.ts';
import { pickRevisionRefusal } from '../secrets/pick-revision-refusal.ts';
import type { RunView } from '../state/build-run-view.ts';
import { toWringerError } from '../to-wringer-error.ts';
import type { AnyDrivers, AttachTarget, BuiltinContext } from '../types.ts';

export type DeployedCommit =
  | { readonly ok: true; readonly commit: string }
  | { readonly ok: false; readonly message: string; readonly hint: string };

// The commit an attach target's deployment runs: the target's `revision`, read on a read-only drive
// of the run and resolved to a commit of this clone. A read that fails is an answer, never a throw,
// so the caller can warn and go on.
export async function readDeployedCommit(
  ctx: BuiltinContext,
  target: AttachTarget<AnyDrivers>,
  run: RunView,
): Promise<DeployedCommit> {
  const revision = target.revision;

  if (revision === undefined) {
    return { ok: false, message: `Target ${ctx.targetName} declares no revision.`, hint: '' };
  }

  const signal = AbortSignal.any([ctx.signal, AbortSignal.timeout(revisionTimeoutMs)]);
  const at = Math.min(ctx.deadlineAt, ctx.now().getTime() + revisionTimeoutMs);
  const checkTarget = 'Check the target, then run the command again.';

  try {
    const drive = ctx.openDrive('read-only', { signal, at }, run);

    const value = await readRevision(revision, drive.ctx);

    const refusal = pickRevisionRefusal(value, ctx.secrets);

    if (refusal !== null) {
      return { ok: false, message: refusal.message, hint: refusal.hint ?? checkTarget };
    }

    const commit = await readCommit(ctx, value);

    return commit === null
      ? {
          ok: false,
          message: `The deployed revision ${value} is not a commit of this clone.`,
          hint: `Run \`git fetch origin ${value}\`, then run the command again.`,
        }
      : { ok: true, commit };
  } catch (error) {
    return {
      ok: false,
      message: `The revision of ${ctx.targetName} could not be read: ${toWringerError(error).message}`,
      hint: checkTarget,
    };
  }
}

// A tag object, a tree, an ambiguous prefix and a commit the clone lacks all give null: the revision
// must name a commit as it stands, without peeling.
async function readCommit(ctx: BuiltinContext, revision: string): Promise<string | null> {
  const repoHost = ctx.session.repoHost;
  const root = ctx.session.root;

  try {
    const named = await repoHost.runGit({
      cwd: root,
      args: ['rev-parse', '--verify', '--end-of-options', revision],
    });

    const peeled = await repoHost.runGit({
      cwd: root,
      args: ['rev-parse', '--verify', '--end-of-options', `${revision}^{commit}`],
    });

    return named.stdout.trim() === peeled.stdout.trim() ? peeled.stdout.trim() : null;
  } catch {
    return null;
  }
}
