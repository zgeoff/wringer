const maxWordsLength = 15;

// Words in one letter case each, such as `dark`, `en-US` and `last_page`. Letters in mixed case read
// as a random token.
const wordsPattern = /^(?:[A-Z]?[a-z]+|[A-Z]+)(?:[-_./ ](?:[A-Z]?[a-z]+|[A-Z]+))*$/u;

// Up to 7 digits, or a date.
const numberPattern = /^(?:\d{1,7}|\d{4}-\d{2}-\d{2})$/u;

// Whether a value is a short word or number that an app also shows elsewhere. Masking it everywhere
// would hide what the app said.
export function isOrdinaryValue(value: string): boolean {
  return numberPattern.test(value) || (value.length <= maxWordsLength && wordsPattern.test(value));
}
