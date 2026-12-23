// The one list of words that mark the name of a parameter, a header, a cookie or a JSON field as a
// secret's. A word of the second list counts only on its own, since `otp` is also in `footprint`.
const secretPattern =
  /token|secret|passw|passphrase|passcode|pwd|api[-_]?key|private[-_]?key|session|sessid|signature|credential|assertion|authorization|jwt|csrf|xsrf/iu;

const wordPattern = /(?:^|[^a-z])(?:auth|otp|pass|sess|sid|sig|ticket|totp)(?:$|[^a-z])/iu;

// Whether a name holds a word for a secret, in any letter case, such as `refresh_token` or `userOtp`.
export function hasSecretWord(name: string): boolean {
  return (
    secretPattern.test(name) ||
    wordPattern.test(name) ||
    wordPattern.test(name.replaceAll(/(?<=[a-z\d])(?=[A-Z])/gu, '_'))
  );
}
