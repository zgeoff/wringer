import { WringerError } from '../wringer-error.ts';

// The parsed JSON of `--expect-data`, which the command's data must match.
export interface ExpectedData {
  readonly value: unknown;
}

// The JSON text of `--expect-data`. Text that is not JSON is a usage error, before the command runs.
export function parseExpectedData(text: string): ExpectedData | WringerError {
  try {
    const value: unknown = JSON.parse(text);

    return { value };
  } catch (error) {
    return new WringerError('usage', {
      message: `\`--expect-data\` is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
      hint: 'Quote the JSON for the shell, such as `--expect-data \'{"rows":[{"n":1}]}\'`.',
    });
  }
}
