import { z } from 'zod';
import { findLocatorProblem } from './find-locator-problem.ts';
import type { LocatorArgs } from './find-locator-problem.ts';

// The arguments of the commands that find an element, which gunshi turns into flags.
const locatorShape = {
  ref: z
    .string()
    .min(1)
    .optional()
    .describe('The ref of the element in the last `browser snapshot`'),
  role: z
    .string()
    .min(1)
    .optional()
    .describe('The role of the element, such as button, with --name'),
  name: z.string().optional().describe('The accessible name of the element, with --role'),
  label: z.string().min(1).optional().describe('The label of a form field'),
  text: z.string().min(1).optional().describe('Text that the element shows'),
};

export const elementArgsSchema = z.strictObject(locatorShape).superRefine((args, ctx) => {
  addLocatorIssue(args, true, ctx);
});

export const typeArgsSchema = z
  .strictObject({ ...locatorShape, value: z.string().describe('The text to type') })
  .superRefine((args, ctx) => {
    addLocatorIssue(args, true, ctx);
  });

export const pressArgsSchema = z
  .strictObject({ ...locatorShape, key: z.string().min(1) })
  .superRefine((args, ctx) => {
    addLocatorIssue(args, false, ctx);
  });

function addLocatorIssue(args: LocatorArgs, required: boolean, ctx: z.RefinementCtx): void {
  const problem = findLocatorProblem(args, required);

  if (problem !== null) {
    ctx.addIssue({ code: 'custom', message: problem });
  }
}
