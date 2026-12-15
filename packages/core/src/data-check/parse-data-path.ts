import { WringerError } from '../wringer-error.ts';

// The keys and array indexes of a path into a command's data, in order.
export type DataPath = readonly (string | number)[];

const partPattern = /^(?<key>[A-Za-z_][A-Za-z0-9_]*)(?:\[(?<index>\d+)\])?$/u;

// A `--get` path is `<key>` or `<key>[<index>]` parts joined by dots, such as `rows[0].short_id`.
// The error never quotes the text, which may hold a secret that no scrubber knows yet.
export function parseDataPath(text: string): DataPath | WringerError {
  const parts: (string | number)[] = [];

  for (const part of text.split('.')) {
    const groups = partPattern.exec(part)?.groups;
    const key = groups?.['key'];
    const index = groups?.['index'];

    if (key === undefined) {
      const message = 'The `--get` value is not a path into the data.';

      return new WringerError('usage', {
        message,
        issues: [
          {
            flag: '--get',
            message: `${message} Join keys with dots, each with an optional index, such as \`rows[0].short_id\`.`,
          },
        ],
      });
    }

    parts.push(key);

    if (index !== undefined) {
      parts.push(Number(index));
    }
  }

  return parts;
}
