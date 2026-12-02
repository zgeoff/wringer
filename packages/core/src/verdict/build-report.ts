import { isGlobMatch } from '../change-facts/is-glob-match.ts';
import type { ScopedFeature } from '../feature-definition.ts';
import type { GatePolicy } from '../types.ts';
import { WringerError } from '../wringer-error.ts';
import type { FeatureStatus, Report, Verdict } from './report-schema.ts';

export interface ReportInput {
  readonly base: string;
  readonly fingerprint: string;
  readonly features: readonly ScopedFeature[];
  readonly featureFingerprints: ReadonlyMap<string, string>;
  readonly changedPaths: readonly string[];
  readonly renamedFrom: readonly string[];
  readonly shared: readonly string[];
  readonly ignore: readonly string[];
  readonly verdicts: ReadonlyMap<string, Verdict>;
  readonly policy: GatePolicy;
}

// A stale verdict counts toward a complete report, as the gate passes it. A policy that refuses an
// unpinned verdict refuses it at any fingerprint. A changed path that no glob maps, other than the
// old path of a rename, is unmapped and leaves the report incomplete.
export function buildReport(input: ReportInput): Report {
  const features = input.features.map((feature) => {
    const current = input.featureFingerprints.get(feature.name);

    if (current === undefined) {
      throw new WringerError('internal', {
        message: `The change facts hold no fingerprint for the feature \`${feature.name}\`.`,
      });
    }

    const verdict = input.verdicts.get(feature.name) ?? null;

    return {
      name: feature.name,
      changed: current !== 'empty',
      status: pickFeatureStatus(current, verdict, input.policy),
      verdict,
    };
  });

  const unmapped = input.changedPaths.filter(
    (path) =>
      !input.renamedFrom.includes(path) &&
      !input.features.some((feature) => isGlobMatch(path, feature.paths)) &&
      !isGlobMatch(path, input.shared) &&
      !isGlobMatch(path, input.ignore),
  );

  return {
    base: input.base,
    fingerprint: input.fingerprint,
    complete:
      unmapped.length === 0 &&
      features.every(
        (feature) =>
          feature.status === 'verified' ||
          feature.status === 'stale' ||
          feature.status === 'unchanged',
      ),
    features,
    unmapped,
  };
}

function pickFeatureStatus(
  current: string,
  verdict: Verdict | null,
  policy: GatePolicy,
): FeatureStatus {
  if (current === 'empty') {
    return 'unchanged';
  }

  if (verdict === null) {
    return 'missing';
  }

  if (verdict.pin.kind === 'unpinned' && policy.unpinned === 'refuse') {
    return 'unpinned';
  }

  return verdict.featureFingerprint === current ? 'verified' : 'stale';
}
