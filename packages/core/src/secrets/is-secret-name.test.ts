import { expect, test } from 'bun:test';
import { isSecretName } from './is-secret-name.ts';

test.each([
  'refresh_token',
  'client_secret',
  'client_assertion',
  'session_state',
  'x-api-key',
  'JSESSIONID',
  'PHPSESSID',
  'connect.sid',
  'auth',
  'csrftoken',
  'pwd',
  'userPwd',
  'pass',
  'db_pass',
  'otp',
  'userOtp',
  'ticket',
  'x-auth',
  'aUth',
  'sIg',
  'x-csrf',
  'sig',
  'X-Amz-Signature',
])('it takes %s for the name of a secret', (name) => {
  expect(isSecretName(name)).toBe(true);
});

test.each([
  'token_type',
  'x-ratelimit-remaining-tokens',
  'token_expires_in',
  'theme',
  'sidebar',
  'author',
  'tokenType',
  'tokenExpiresAt',
  'sessionTimeout',
  'token_endpoint',
  'footprint',
  'compass',
  'passenger',
  'design',
])('it takes %s for the name of a plain value', (name) => {
  expect(isSecretName(name)).toBe(false);
});
