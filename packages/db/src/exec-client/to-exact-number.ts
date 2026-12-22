import { toSafeInteger } from '../to-safe-integer.ts';

const integerPattern = /^-?\d+$/u;

// Turns a JSON number literal into a number when that keeps every digit, and into the literal's own
// text otherwise. A float's shortest form, such as `0.30000000000000004`, keeps every digit.
export function toExactNumber(literal: string): number | string {
  if (integerPattern.test(literal)) {
    return toSafeInteger(BigInt(literal));
  }

  const value = Number(literal);

  return formatDecimal(String(value)) === formatDecimal(literal) ? value : literal;
}

const decimalPattern =
  /^(?<sign>-?)(?<whole>\d+)(?:\.(?<fraction>\d+))?(?:e(?<exponent>[+-]?\d+))?$/iu;

// One spelling per decimal value: its significant digits and a power of ten, so `1.10` and `1.1`
// match, and so do `1e-07` and `1e-7`.
function formatDecimal(text: string): string | null {
  const groups = decimalPattern.exec(text)?.groups;

  if (groups === undefined) {
    return null;
  }

  const fraction = groups['fraction'] ?? '';
  const digits = `${groups['whole'] ?? ''}${fraction}`.replace(/^0+/u, '');
  const significant = digits.replace(/0+$/u, '');

  if (significant === '') {
    return '0';
  }

  const power =
    Number(groups['exponent'] ?? 0) - fraction.length + digits.length - significant.length;

  return `${groups['sign'] ?? ''}${significant}e${power}`;
}
