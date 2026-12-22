import type { Envelope, UsageIssue } from '../envelope/envelope.ts';
import { WringerError } from '../wringer-error.ts';
import type { SecretSet } from './create-secret-set.ts';

// The version, the error code and the hashes stay as they are: the envelope schema constrains them.
// So does the file name of an evidence path, which the evidence writer checks before it writes the
// file. Every other string and object key passes through the set.
export function scrubEnvelope(envelope: Envelope, secrets: SecretSet): Envelope {
  const scrubNullable = (text: string | null): string | null =>
    text === null ? null : secrets.scrubText(text);

  return {
    ...envelope,
    command: secrets.scrubText(envelope.command),
    target: scrubNullable(envelope.target),
    instance: scrubNullable(envelope.instance),
    feature: scrubNullable(envelope.feature),
    sha: scrubNullable(envelope.sha),
    data: secrets.scrubValue(envelope.data) ?? null,
    evidence: envelope.evidence.map((item) => ({
      ...item,
      kind: secrets.scrubText(item.kind),
      path: scrubFolder(item.path, secrets),
    })),
    cursors: Object.fromEntries(
      Object.entries(envelope.cursors).map(([key, value]) => [secrets.scrubText(key), value]),
    ),
    ...(envelope.truncatedPath === undefined
      ? {}
      : { truncatedPath: scrubFolder(envelope.truncatedPath, secrets) }),
    error:
      envelope.error === null
        ? null
        : {
            ...envelope.error,
            message: secrets.scrubText(envelope.error.message),
            hint: scrubNullable(envelope.error.hint),
            ...(envelope.error.issues === undefined
              ? {}
              : { issues: scrubIssues(envelope.error.issues, secrets) }),
          },
    warnings: envelope.warnings.map((warning) => ({
      ...warning,
      message: secrets.scrubText(warning.message),
      hint: secrets.scrubText(warning.hint),
    })),
  };
}

function scrubFolder(path: string, secrets: SecretSet): string {
  const nameStart = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1;

  return `${secrets.scrubText(path.slice(0, nameStart))}${path.slice(nameStart)}`;
}

// An issue quotes the words the caller typed: a flag, a value in its message, or a key of a path.
function scrubIssues(issues: readonly UsageIssue[], secrets: SecretSet): UsageIssue[] {
  return issues.map((issue) => ({
    ...(issue.flag === undefined ? {} : { flag: secrets.scrubText(issue.flag) }),
    ...(issue.positional === undefined ? {} : { positional: secrets.scrubText(issue.positional) }),
    ...(issue.path === undefined
      ? {}
      : {
          path: issue.path.map((key) => (typeof key === 'number' ? key : secrets.scrubText(key))),
        }),
    message: secrets.scrubText(issue.message),
  }));
}

// The error keeps its code, and its message, hint, issues and data pass through the set.
export function scrubFailure(
  failure: WringerError | null,
  secrets: SecretSet,
): WringerError | null {
  if (failure === null) {
    return null;
  }

  return new WringerError(failure.code, {
    message: secrets.scrubText(failure.message),
    ...(failure.hint === undefined ? {} : { hint: secrets.scrubText(failure.hint) }),
    ...(failure.issues === undefined ? {} : { issues: scrubIssues(failure.issues, secrets) }),
    data: secrets.scrubValue(failure.data),
  });
}
