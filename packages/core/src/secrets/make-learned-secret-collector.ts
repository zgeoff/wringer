import type { SecretCollector, Wringer } from '../types.ts';
import { createSecretSet } from './create-secret-set.ts';

// Hands on each value a driver learns, except one that is part of a name wringer finds its own
// records by. Masking such a name would file a verdict where no command finds it.
export function makeLearnedSecretCollector(
  wringer: Wringer,
  collectSecret: SecretCollector['add'],
): SecretCollector['add'] {
  const ownNames = collectOwnNames(wringer);

  return (secret) => {
    const learned = createSecretSet();

    learned.add({ ...secret, origin: 'collected' });

    if (ownNames.every((name) => learned.findSecret(name) === null)) {
      collectSecret(secret);
    }
  };
}

// The folders of a run that hold its evidence.
const folderNames = ['runs', 'features', 'payloads', 'unassigned'];

function collectOwnNames(wringer: Wringer): string[] {
  return [
    wringer.name,
    wringer.stateDir,
    ...folderNames,
    ...wringer.targets.keys(),
    ...wringer.features.map((feature) => feature.name),
    ...wringer.commands.keys(),
  ];
}
