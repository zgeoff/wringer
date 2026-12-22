import type { SecretCollector, Wringer } from '../types.ts';
import { createSecretSet } from './create-secret-set.ts';

// Hands on each value a driver learns, except one that is part of a name wringer finds its own
// records by, or of a placeholder. Masking such a name would file a verdict where no command finds
// it, and a word of a placeholder stays in every scrubbed text, so `publish` would refuse it.
export function makeLearnedSecretCollector(
  wringer: Wringer,
  collectSecret: SecretCollector['add'],
): SecretCollector['add'] {
  const ownNames = collectOwnNames(wringer);

  return (secret) => {
    const learned = createSecretSet();

    learned.add({ ...secret, origin: 'collected' });

    const kept = [...ownNames, `[redacted:${secret.name}]`, '[redacted:url-credentials]'];

    if (kept.every((name) => learned.findSecret(name) === null)) {
      collectSecret(secret);
    }
  };
}

function collectOwnNames(wringer: Wringer): string[] {
  return [
    wringer.name,
    wringer.stateDir,
    ...wringer.targets.keys(),
    ...wringer.features.map((feature) => feature.name),
    ...wringer.commands.keys(),
  ];
}
