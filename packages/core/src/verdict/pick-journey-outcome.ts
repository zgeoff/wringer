import { z } from 'zod';

// The fields of a `journey run` result that `done` reads. A result that holds no feature, such as
// the data of a usage error, is no journey run.
const journeyOutcomeSchema = z.looseObject({
  feature: z.string(),
  status: z.enum(['passed', 'failed']),
  stop: z
    .looseObject({
      line: z.number(),
      reason: z.enum(['command', 'timeout']),
      shell: z.string(),
    })
    .nullable(),
});

export type JourneyOutcome = z.infer<typeof journeyOutcomeSchema>;

// The outcome of a `journey run` result of the feature, or null for a result of another feature or
// one that is no journey run.
export function pickJourneyOutcome(result: unknown, feature: string): JourneyOutcome | null {
  const parsed = journeyOutcomeSchema.safeParse(result);

  return parsed.success && parsed.data.feature === feature ? parsed.data : null;
}
