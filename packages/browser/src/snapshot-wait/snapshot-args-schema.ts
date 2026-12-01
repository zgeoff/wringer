import { z } from 'zod';

// `--until-text` and `--until-no-text` repeat, so each takes a list.
export const snapshotArgsSchema = z.strictObject({
  untilText: z.array(z.string().min(1)).default([]),
  untilNoText: z.array(z.string().min(1)).default([]),
  untilUrl: z.string().min(1).optional(),
  timeoutMs: z.number().int().positive().optional(),
});
