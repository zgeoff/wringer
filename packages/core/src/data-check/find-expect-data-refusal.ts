import { WringerError } from '../wringer-error.ts';
import { isDataRecord } from './is-data-record.ts';

export interface ExpectDataUse {
  // The command's arguments that work only with `--expect-data`.
  readonly expectDataArgs: readonly string[];
  readonly rawArgs: unknown;
  readonly hasExpectData: boolean;
}

// A usage error for an argument given without the `--expect-data` it needs, decided from the
// arguments alone, so it comes before any run or doctor refusal.
export function findExpectDataRefusal(use: ExpectDataUse): WringerError | null {
  if (use.hasExpectData || !isDataRecord(use.rawArgs)) {
    return null;
  }

  const rawArgs = use.rawArgs;

  const given = use.expectDataArgs.find(
    (name) => Object.hasOwn(rawArgs, name) && rawArgs[name] !== undefined,
  );

  if (given === undefined) {
    return null;
  }

  const flag = `--${given.replaceAll(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`)}`;
  const message = `\`${flag}\` works only with \`--expect-data\`.`;

  return new WringerError('usage', {
    message,
    issues: [
      {
        flag,
        message: `${message} Add \`--expect-data\` with the JSON the data must match, or leave out \`${flag}\`.`,
      },
    ],
  });
}
