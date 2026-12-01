import { envelopeErrorSchema, evidenceSchema } from '@wringer/core';
import { z } from 'zod';

const journeyCommandResultSchema = z.strictObject({
  // The envelope's command, such as `db.query`.
  command: z.string(),
  ok: z.boolean(),
  durationMs: z.number().int().nonnegative(),
  error: envelopeErrorSchema.nullable(),
  evidence: z.array(evidenceSchema),
});

export type JourneyCommandResult = z.infer<typeof journeyCommandResultSchema>;

const journeyStopSchema = z.strictObject({
  // The numbered item of `## Journey`; null in a journey with none.
  step: z.number().int().nullable(),

  // The line of the feature file.
  line: z.number().int().positive(),
  reason: z.enum(['command', 'timeout']),

  // The failing shell line, as bash ran it, with its variables filled.
  shell: z.string(),
  exitCode: z.number().int(),

  // Null for a bash test, or any line whose failure no CLI call answered.
  error: envelopeErrorSchema.nullable(),

  // The failing CLI call's `data`, cut to 8 KiB, or null.
  data: z.unknown(),

  // The payload file that held the failing call's data, when its data was over the cap.
  truncatedPath: z.string().optional(),

  // The step's prose, such as its "Expect:" line.
  expect: z.string().nullable(),
});

export type JourneyStop = z.infer<typeof journeyStopSchema>;

const journeyJudgeSchema = z.strictObject({
  line: z.number().int().positive().nullable(),

  // Null when the call's data went to a payload file that is gone.
  text: z.string().nullable(),
  evidence: z.array(evidenceSchema),

  // The payload file that held the call's data, when its data was over the cap.
  truncatedPath: z.string().optional(),
});

export type JourneyJudge = z.infer<typeof journeyJudgeSchema>;

export const journeyResultSchema = z.strictObject({
  feature: z.string(),
  target: z.string(),
  status: z.enum(['passed', 'failed']),
  commands: z.array(journeyCommandResultSchema),
  judge: z.array(journeyJudgeSchema),
  stop: journeyStopSchema.nullable(),

  // The text of `## End state`.
  endState: z.string(),

  // The evidence of the journey's last `browser snapshot`.
  final: z.array(evidenceSchema),
});

export type JourneyResult = z.infer<typeof journeyResultSchema>;
