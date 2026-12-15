import { z } from 'zod';
import { lintWarningSchema } from '../lint-command/resolve-lint-findings.ts';
import type { LintWarning } from '../lint-command/resolve-lint-findings.ts';

const warnedDataSchema = z.looseObject({ warnings: z.array(lintWarningSchema) });

// The warnings a command returns in its data, as `lint` does, or none. A failed `lint` holds them
// too, beside its failures.
export function collectDataWarnings(data: unknown): readonly LintWarning[] {
  const warned = warnedDataSchema.safeParse(data);

  return warned.success ? warned.data.warnings : [];
}
