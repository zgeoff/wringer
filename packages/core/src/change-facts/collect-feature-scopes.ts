import type { ScopedFeature } from '../feature-definition.ts';
import type { Wringer } from '../types.ts';
import type { FeatureScope } from './read-change-facts.ts';

// Each feature's scope holds its `paths`, and its globs are those paths, then every shared glob. A
// registry that names `entries` or `extra` goes through `resolveFeatures` first, which adds both to
// `paths`.
export function collectFeatureScopes(
  wringer: Pick<Wringer, 'shared'> & { readonly features: readonly ScopedFeature[] },
): readonly FeatureScope[] {
  return wringer.features.map((feature) => ({
    name: feature.name,
    paths: feature.paths,
    globs: [...feature.paths, ...wringer.shared],
  }));
}
