import { z } from 'zod';

// `--until-text`, `--until-no-text` and `--until-url` repeat, so each takes a list.
export const snapshotArgsSchema = z.strictObject({
  untilText: z
    .array(z.string().min(1))
    .default([])
    .describe('Wait until the page shows this text. Repeat it for more texts'),
  untilNoText: z
    .array(z.string().min(1))
    .default([])
    .describe('Wait until this text is gone from the page. Repeat it for more texts'),
  untilUrl: z
    .array(z.string().min(1))
    .default([])
    .describe('Wait until the URL holds this text. Repeat it for more texts'),
  waitMs: z
    .number()
    .int()
    .positive()
    .optional()
    .describe('How long to wait for the --until conditions, in milliseconds'),
});
