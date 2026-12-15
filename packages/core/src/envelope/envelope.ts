import { z } from 'zod';
import { errorCodes } from '../error-codes.ts';
import { envelopeVersion } from './envelope-version.ts';

export const evidenceSchema = z.strictObject({
  kind: z.string().min(1),
  path: z.string().min(1),
  sha256: z.string().regex(/^[0-9a-f]{64}$/u),

  // Optional, so stored runs and verdicts still parse. Absent reads as 'opaque'.
  scrub: z.enum(['text', 'opaque']).optional(),
});

export type Evidence = z.infer<typeof evidenceSchema>;

// Any integer, even one past the safe range: a refinement of the arguments may name an index such
// as -1, which the issue keeps. `multipleOf(1)` stays unbounded where `int()` stops at the safe range.
const pathKeySchema = z.union([z.string(), z.number().multipleOf(1)]);

// One problem of a command line. `flag` is the flag as the caller typed it, with its dashes, and
// `positional` the name the usage line shows. `path` is the place inside a flag's JSON value, or
// in the whole arguments when no flag holds it.
export const usageIssueSchema = z.strictObject({
  flag: z.string().optional(),
  positional: z.string().optional(),
  path: z.array(pathKeySchema).optional(),
  message: z.string(),
});

export type UsageIssue = z.infer<typeof usageIssueSchema>;

export const envelopeErrorSchema = z.strictObject({
  code: z.enum(errorCodes),
  message: z.string(),
  hint: z.string().nullable(),

  // Optional, so stored envelopes still parse. Only a `usage` error holds it.
  issues: z.array(usageIssueSchema).optional(),
});

export const warningCodes = [
  'no-doctor',
  'doctor-failed',
  'stale-app',
  'revision-differs',
  'nothing-driven',
  'feature-kept',
] as const;

// A warning never changes `ok` or the exit code. `hint` names the command that puts it right.
export const warningSchema = z.strictObject({
  code: z.enum(warningCodes),
  message: z.string(),
  hint: z.string(),
});

export type Warning = z.infer<typeof warningSchema>;

export const envelopeSchema = z
  .strictObject({
    wringer: z.literal(envelopeVersion),
    ok: z.boolean(),
    command: z.string().min(1),
    target: z.string().nullable(),
    instance: z.string().nullable(),
    feature: z.string().nullable(),
    sha: z.string().nullable(),
    durationMs: z.number().int().nonnegative(),

    // JSON drops a field that is undefined, so a logged envelope with no data would not read back.
    data: z.unknown().refine((value) => value !== undefined, {
      message: 'an envelope holds its data, or null for none',
    }),
    evidence: z.array(evidenceSchema),
    cursors: z.record(z.string(), z.number().int().nonnegative()),
    truncated: z.literal(true).optional(),
    truncatedPath: z.string().optional(),
    error: envelopeErrorSchema.nullable(),
    warnings: z.array(warningSchema),
  })
  .refine((envelope) => envelope.ok === (envelope.error === null), {
    message: 'an envelope has an error exactly when it is not ok',
    path: ['error'],
  })
  .refine((envelope) => (envelope.truncated === true) === (envelope.truncatedPath !== undefined), {
    message: 'a truncated envelope names the path of its full data',
    path: ['truncatedPath'],
  });

export type Envelope = z.infer<typeof envelopeSchema>;

export const streamEventSchema = z.strictObject({
  wringer: z.literal(envelopeVersion),
  event: z.string().min(1),
  data: z.unknown(),
});

export type StreamEvent = z.infer<typeof streamEventSchema>;
