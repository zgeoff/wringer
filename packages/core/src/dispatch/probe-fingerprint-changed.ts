import { buildChangeFactsRequest } from '../change-facts/build-change-request.ts';
import { readChangeFacts } from '../change-facts/read-change-facts.ts';
import { readDefaultBase } from '../change-facts/read-default-base.ts';
import type { RunView } from '../state/build-run-view.ts';
import type { Session, Wringer } from '../types.ts';

// True when the worktree's fingerprint differs from the one the run started with.
export async function probeFingerprintChanged(
  wringer: Wringer,
  session: Session,
  run: RunView | undefined,
): Promise<boolean> {
  const base = await readDefaultBase(session.repoHost, session.root);

  const facts = await readChangeFacts(
    session.repoHost,
    buildChangeFactsRequest(wringer, session.root, base),
  );

  return facts.fingerprint !== run?.fingerprint;
}
