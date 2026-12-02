import { z } from 'zod';

// `--until-text`, `--until-no-text` and `--until-url` repeat, so each takes a list.
export const snapshotArgsSchema = z.strictObject({
  untilText: z.array(z.string().min(1)).default([]),
  untilNoText: z.array(z.string().min(1)).default([]),
  untilUrl: z.array(z.string().min(1)).default([]),
  waitMs: z.number().int().positive().optional(),
});
