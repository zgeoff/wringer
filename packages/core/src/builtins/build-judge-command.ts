import { z } from 'zod';
import { decideGuard } from '../dispatch/decide-guard.ts';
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
// It checks for a run itself, so dispatch opens no driver for it, and it never counts as a drive.
export function buildJudgeCommand(): RegisteredCommand {
  return buildBuiltinCommand({
    path: ['judge'],
    summary:
      "Name what to judge, such as 'The body is folded', with the evidence of the run's last command that kept any",
    args: judgeArgsSchema,
    positionals: ['text'],
    data: judgeDataSchema,
    effect: 'read',
    needsRun: false,
    needsDoctor: false,
    touchesTarget: false,
    countsAsDrive: false,
    run: async (args, ctx) => {
      const refusal = decideGuard({
        needsRun: true,
        needsDoctor: false,
        run: ctx.run,
        targetName: ctx.targetName,
        mode: ctx.target.mode,
        fingerprintChanged: false,
      });

      if (refusal !== null || ctx.run === undefined) {
        throw refusal ?? new WringerError('not-running');
      }

      const events = await ctx.state.readRunEvents(ctx.run.runID);

      return { text: args.text, evidence: collectLastEvidence(events) };
    },
  });
}
