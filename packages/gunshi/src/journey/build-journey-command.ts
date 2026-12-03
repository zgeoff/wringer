import { WringerError, buildBuiltinCommand } from '@wringer/core';
import type { RegisteredCommand } from '@wringer/core';
import { z } from 'zod';
import { runJourney } from './run-journey.ts';
import { journeyResultSchema } from './types.ts';
import type { JourneyResult } from './types.ts';

const journeyArgsSchema = z.strictObject({
  feature: z.string().min(1).describe('The feature whose journey to run'),
});

type JourneyArgs = z.infer<typeof journeyArgsSchema>;

const journeyTimeoutMs = 30 * 60_000;

// `journey run` runs a feature's journey as one bash script, and fails with the same data when the
// script stops. It never counts as a drive: the calls of its script count as the agent's own do.
export function buildJourneyCommand(skillFolder: string): RegisteredCommand {
  return buildBuiltinCommand<JourneyArgs, JourneyResult>({
    path: ['journey', 'run'],
    summary:
      "Run a feature's journey as one bash script that stops at the first failing command, and return what to judge",
    args: journeyArgsSchema,
    positionals: ['feature'],
    data: journeyResultSchema,
    effect: 'read',
    needsRun: true,
    needsDoctor: true,
    touchesTarget: false,
    countsAsDrive: false,
    timeoutMs: journeyTimeoutMs,
    run: async (args, ctx) => {
      const result = await runJourney(args.feature, ctx, skillFolder);

      if (result.stop === null) {
        return result;
      }

      const failed =
        result.stop.error === null
          ? `exit code ${result.stop.exitCode}`
          : `${result.stop.error.code}: ${result.stop.error.message.replace(/\.$/u, '')}`;

      const where =
        result.stop.step === null
          ? `line ${result.stop.line}`
          : `line ${result.stop.line}, step ${result.stop.step}`;

      throw new WringerError('check-failed', {
        message:
          result.stop.reason === 'timeout'
            ? `The journey of ${args.feature} ran out of time at ${where}: \`${result.stop.shell}\`.`
            : `The journey of ${args.feature} stopped at ${where}: \`${result.stop.shell}\` failed with ${failed}.`,
        hint: 'Read `data.stop` and `data.final`. Fix the app or the journey, run `up --restart` and `doctor`, then run `journey run` again. Or report the feature as not verified.',
        data: result,
      });
    },
  });
}
