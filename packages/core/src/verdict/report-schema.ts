import { z } from 'zod';
import { evidenceSchema, warningSchema } from '../envelope/envelope.ts';

export const maxNameLength = 64;
export const maxClaimLength = 1000;
export const nameSchema = z.string().min(1).max(maxNameLength);

// The evidence a verdict keeps may carry the link the repo's upload hook gave it.
const linkedEvidenceSchema = evidenceSchema.extend({ url: z.string().optional() });

const verdictTargetSchema = z.strictObject({
  name: nameSchema,
  evidence: z.enum(['upload', 'local']),
});

// A verdict is the agent's claim that it checked a feature, with the commit it checked and the
// span of the run's log that holds the commands it ran.
export const verdictSchema = z.strictObject({
  feature: nameSchema,

  // The agent's words, with secrets scrubbed.
  checked: z.string().nullable(),
  notReached: z.string().nullable(),

  // HEAD when `done` ran.
  commit: z.string(),

  // The worktree held uncommitted changes when `done` ran.
  dirty: z.boolean(),

  // Null on a detached HEAD.
  branch: z.string().nullable(),

  // The commit an attach target's `revision` read at `done`; null without one.
  deployedRevision: z.string().nullable(),

  // The first and last lines of the run's log that the verdict covers.
  covers: z.strictObject({ from: z.number().int(), to: z.number().int() }),
  run: z.string(),
  at: z.iso.datetime(),
  target: verdictTargetSchema,
  evidence: z.array(linkedEvidenceSchema),

  // The warnings `done` gave.
  warnings: z.array(warningSchema),
});

export type Verdict = z.infer<typeof verdictSchema>;

export const reportEntrySchema = z.strictObject({
  verdict: verdictSchema,

  // The commits from the verdict's commit to the head; null when `rebased`.
  behind: z.number().int().nullable(),

  // The verdict's commit is no ancestor of the head.
  rebased: z.boolean(),
});

export type ReportEntry = z.infer<typeof reportEntrySchema>;

// The verdicts of the current branch against the worktree's HEAD.
export const reportSchema = z.strictObject({
  branch: z.string().nullable(),
  head: z.string(),
  verdicts: z.array(reportEntrySchema),
});

export type Report = z.infer<typeof reportSchema>;
