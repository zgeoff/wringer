import { WringerError } from '../wringer-error.ts';
import type { SecretSet } from './create-secret-set.ts';

// A revision is resolved to a commit unscrubbed, so one that holds any spelling of a known secret
// is never resolved or stored. The message names the secret, never the value.
export function pickRevisionRefusal(revision: string, secrets: SecretSet): WringerError | null {
  const name = secrets.findSecret(revision);

  if (name === null) {
    return null;
  }

  return new WringerError('usage', {
    message: `The target's revision holds the secret ${name}, and a revision is read unscrubbed.`,
    hint: `Make \`revision\` return the commit id the deployment runs, with no part of ${name}.`,
  });
}
