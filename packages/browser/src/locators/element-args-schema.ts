import { z } from 'zod';
import { findLocatorProblem } from './find-locator-problem.ts';
import type { LocatorArgs } from './find-locator-problem.ts';

// The arguments of the commands that find an element, which gunshi turns into flags.
const locatorShape = {
  ref: z.string().min(1).optional(),
  role: z.string().min(1).optional(),
  name: z.string().optional(),
  label: z.string().min(1).optional(),
  text: z.string().min(1).optional(),
};

export const elementArgsSchema = z.strictObject(locatorShape).superRefine((args, ctx) => {
  addLocatorIssue(args, true, ctx);
});

export const typeArgsSchema = z
  .strictObject({ ...locatorShape, value: z.string() })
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
