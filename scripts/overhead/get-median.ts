// The middle sample, or the mean of the two middle samples of an even count.
export function getMedian(samples: readonly number[]): number {
  const sorted = samples.toSorted((left, right) => left - right);
  const upper = sorted[Math.floor(sorted.length / 2)];
  const lower = sorted[Math.ceil(sorted.length / 2) - 1];

  if (upper === undefined || lower === undefined) {
    throw new RangeError('A median needs at least one sample.');
  }

  return (lower + upper) / 2;
}
