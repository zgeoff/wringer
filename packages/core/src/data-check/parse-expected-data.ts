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
  } catch {
    // The parser's message quotes the text, which may hold a secret that no scrubber knows yet.
    const message = 'The `--expect-data` value is not valid JSON.';

    return new WringerError('usage', {
      message,
      issues: [
        {
          flag: '--expect-data',
          message: `${message} Quote the JSON for the shell, such as \`--expect-data '{"rows":[{"n":1}]}'\`.`,
        },
      ],
    });
  }
}
