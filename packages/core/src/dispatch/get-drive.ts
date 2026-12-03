import type { Drive } from '../types.ts';
import { WringerError } from '../wringer-error.ts';

export function getDrive(drive: Drive | undefined): Drive {
  if (drive === undefined) {
    throw new WringerError('not-running', { message: 'The command needs a running run.' });
  }

  return drive;
}
