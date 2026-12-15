import type { FlagIssue } from '@zgeoff/gunshi-schema';
import { isArgsValidationError } from 'gunshi';

// gunshi reads a word such as `-15` as short options, so `--degrees -15` leaves the flag with no
// value. Its refusal holds the joined form, such as `--degrees=-15`, which the flag's issue gains.
export function toAdvisedIssues(
  issues: readonly FlagIssue[],
  validationError: AggregateError | undefined,
): readonly FlagIssue[] {
  const errors: readonly unknown[] = validationError?.errors ?? [];

  const suggestions = errors.flatMap((refusal) => {
    const suggestion = isArgsValidationError(refusal) ? refusal.values['suggestion'] : undefined;

    return typeof suggestion === 'string' ? [suggestion] : [];
  });

  return issues.map((issue) => {
    const joined = suggestions.find(
      (suggestion) => issue.flag !== undefined && suggestion.startsWith(`${issue.flag}=`),
    );

    return joined === undefined
      ? issue
      : { ...issue, message: `${issue.message} Write \`${joined}\` to pass that value.` };
  });
}
