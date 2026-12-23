import { WringerError } from '../wringer-error.ts';

export function findSSHRefusal(platform = process.platform): WringerError | null {
  if (platform !== 'win32') {
    return null;
  }

  return new WringerError('environment', {
    message: 'A target over SSH needs Linux or macOS, and this is Windows.',
    hint: 'Run the command from a checkout inside WSL, or from a Linux or macOS machine.',
  });
}
