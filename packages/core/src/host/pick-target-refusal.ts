import { WringerError } from '../wringer-error.ts';

export interface TargetInput {
  readonly path: readonly string[];
  readonly allowedTargets: readonly string[] | undefined;
  readonly targetName: string;
}

// A repo command may name the only targets it runs on.
export function pickTargetRefusal(input: TargetInput): WringerError | null {
  if (input.allowedTargets === undefined || input.allowedTargets.includes(input.targetName)) {
    return null;
  }

  const commandText = `\`${input.path.join(' ')}\``;

  return new WringerError('target-not-allowed', {
    message: `${commandText} runs only on ${input.allowedTargets.join(', ')}.`,
    hint: `Run \`use --target <target>\` with one of them, then run ${commandText} again.`,
  });
}
