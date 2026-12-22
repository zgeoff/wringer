import { expect, test } from 'bun:test';
import { createSecretSet } from '../secrets/create-secret-set.ts';
import { formatCommandData } from './format-command-data.ts';

test.each(['accessToken', 'userPwd', 'otp', 'ticket', 'x-csrf', 'cookies', 'Authorization'])(
  'it redacts the JSON field %s',
  (name) => {
    expect(formatCommandData({ [name]: 'planted-value' }, [], createSecretSet())).toBe(
      `{\n  "${name}": "[redacted]"\n}`,
    );
  },
);
