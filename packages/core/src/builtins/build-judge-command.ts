import { z } from 'zod';
import { evidenceSchema } from '../envelope/envelope.ts';
import { buildBuiltinCommand } from '../registry/build-builtin-command.ts';
import type { RegisteredCommand } from '../types.ts';
import { WringerError } from '../wringer-error.ts';
import { collectLastEvidence } from './collect-last-evidence.ts';

const judgeArgsSchema = z.strictObject({ text: z.string().min(1) });

const judgeDataSchema = z.strictObject({
  text: z.string(),
  evidence: z.array(evidenceSchema),
});

// Hands the agent a claim to judge, beside the evidence of the run's last command that kept any.
// It reads the run's log and drives nothing, so it never counts toward `done`.
export function buildJudgeCommand(): RegisteredCommand {
  return buildBuiltinCommand({
    path: ['judge'],
    summary:
      "Name what to judge, such as 'The body is folded', with the evidence of the run's last command that kept any",
    args: judgeArgsSchema,
    positionals: ['text'],
    data: judgeDataSchema,
    effect: 'read',
    needsRun: true,
    needsDoctor: false,
    touchesTarget: false,
    run: async (args, ctx) => {
      if (ctx.run === undefined) {
        throw new WringerError('not-running', { message: 'The target has no running run.' });
      }

      const events = await ctx.state.readRunEvents(ctx.run.runID);

      return { text: args.text, evidence: collectLastEvidence(events) };
    },
  });
}
