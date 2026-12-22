import type { RequestOptions } from '@modelcontextprotocol/client';

// The longest delay a timer takes; a longer one fires at once.
const longestTimerMs = 2 ** 31 - 1;

// The signal aborts at the command's deadline, so it alone ends a request. The SDK would otherwise
// stop each request after 60 seconds, whatever `--timeout-ms` allows.
export function buildRequestOptions(signal: AbortSignal): RequestOptions {
  return { signal, timeout: longestTimerMs };
}
