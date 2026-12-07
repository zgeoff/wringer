// The nearest-rank percentile: the smallest sample that at least `percent` of the samples do not
// pass, so the answer is always a time that was measured.
export function pickPercentile(samples: readonly number[], percent: number): number {
  const sorted = samples.toSorted((left, right) => left - right);
  const picked = sorted[Math.max(0, Math.ceil((percent / 100) * sorted.length) - 1)];

  if (picked === undefined) {
    throw new RangeError('A percentile needs at least one sample.');
  }

  return picked;
}
