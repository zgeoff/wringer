import type { JourneyCall } from './collect-journey-calls.ts';

// The calls, where each one the result reads, a `judge` that passed or a call that failed, holds the
// data of the payload file its data went to. A call whose file is gone, or holds no JSON, keeps its
// null data and the file's path.
export function readCallPayloads(
  calls: readonly JourneyCall[],
  readText: (path: string) => Promise<string>,
): Promise<readonly JourneyCall[]> {
  return Promise.all(calls.map((call) => readCallPayload(call, readText)));
}

async function readCallPayload(
  call: JourneyCall,
  readText: (path: string) => Promise<string>,
): Promise<JourneyCall> {
  const path = call.envelope.truncatedPath;
  const isRead = call.envelope.command === 'judge' || !call.envelope.ok;

  if (path === undefined || !isRead) {
    return call;
  }

  let data: unknown = null;

  try {
    const text = await readText(path);

    data = JSON.parse(text);
  } catch {
    // A payload file that is gone or holds no JSON leaves the data null, beside the file's path.
  }

  return {
    ...call,
    envelope: { ...call.envelope, data: data === undefined || data === null ? null : data },
  };
}
