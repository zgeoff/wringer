import type { UsageIssue } from './envelope/envelope.ts';
import { defaultMessageFor } from './error-codes.ts';
import type { ErrorCode } from './error-codes.ts';

export interface WringerErrorDetails {
  readonly message?: string;
  readonly hint?: string;

  // Each problem of the command line, for a `usage` error.
  readonly issues?: readonly UsageIssue[];
  readonly data?: unknown;
}

export class WringerError extends Error {
  readonly code: ErrorCode;

  readonly hint: string | undefined;

  readonly issues: readonly UsageIssue[] | undefined;

  readonly data: unknown;

  constructor(code: ErrorCode, details: WringerErrorDetails = {}) {
    super(details.message ?? defaultMessageFor[code]);

    this.name = 'WringerError';
    this.code = code;
    this.hint = details.hint;
    this.issues = details.issues;
    this.data = details.data;
  }
}
