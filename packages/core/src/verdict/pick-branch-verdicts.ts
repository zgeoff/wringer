import type { Verdict } from './report-schema.ts';

// The latest verdict of each feature whose branch is the current one, or whose branch is null on a
// detached HEAD. `verdicts` come oldest first. The features of the registry lead, in its order, and
// a feature it no longer lists follows.
export function pickBranchVerdicts(
  verdicts: readonly Verdict[],
  branch: string | null,
  featureNames: readonly string[],
): readonly Verdict[] {
  const latest = new Map<string, Verdict>();

  for (const verdict of verdicts) {
    if (verdict.branch === branch) {
      latest.set(verdict.feature, verdict);
    }
  }

  const listed = featureNames.flatMap((name) => {
    const verdict = latest.get(name);

    return verdict === undefined ? [] : [verdict];
  });

  const unlisted = [...latest.values()]
    .filter((verdict) => !featureNames.includes(verdict.feature))
    .toSorted((left, right) => left.feature.localeCompare(right.feature));

  return [...listed, ...unlisted];
}
