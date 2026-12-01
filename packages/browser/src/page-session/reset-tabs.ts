import { WringerError } from '@wringer/core';
import type { Browser, BrowserContext, Page } from 'playwright-core';
import type { PageResult } from '../page-service-contract.ts';
import type { TabSet } from './create-tab-set.ts';
import { readPageState } from './read-page-state.ts';

export interface TabReset {
  readonly browser: Browser;
  readonly tabSet: TabSet;

  readonly signal: AbortSignal;

  // Stops passing the caller's cancel on to the page queue, once the reset has moved to the new
  // tab, so a later cancel finds the reset done.
  readonly stopCancelForwarding: () => void;
  readonly reportError: (message: string) => void;
}

// Opens a fresh context with one blank tab, moves the tab set to it, and closes the old context
// before it answers. A cancel before the move closes the fresh context and keeps the old tabs.
export async function resetTabs(
  reset: TabReset,
): Promise<{ readonly data: PageResult<'goto'>; readonly snapshot: string }> {
  const fresh = await reset.browser.newContext();
  const opened = await openResetPage(fresh, reset.signal);

  reset.stopCancelForwarding();

  const old = reset.tabSet.reset(fresh, opened.page);

  await closeOldContext(old, reset.signal, reset.reportError);

  return { data: opened.state, snapshot: '' };
}

async function openResetPage(
  fresh: BrowserContext,
  signal: AbortSignal,
): Promise<{ readonly page: Page; readonly state: PageResult<'goto'> }> {
  try {
    const page = await fresh.newPage();
    const state = await readPageState(page);

    if (signal.aborted) {
      throw new WringerError('timeout', {
        message: 'The reset ran past its deadline, so the browser kept its tabs.',
      });
    }

    return { page, state };
  } catch (error) {
    await fresh.close();

    throw error;
  }
}

// The tab set no longer lists the old context's tabs, so a close that outlasts the caller's signal
// goes on after the answer.
async function closeOldContext(
  old: BrowserContext,
  signal: AbortSignal,
  reportError: (message: string) => void,
): Promise<void> {
  const aborted = Promise.withResolvers<undefined>();

  const onAbort = (): void => {
    aborted.resolve(undefined);
  };

  signal.addEventListener('abort', onAbort, { once: true });

  if (signal.aborted) {
    onAbort();
  }

  try {
    await Promise.race([closeQuietly(old, reportError), aborted.promise]);
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
}

async function closeQuietly(
  old: BrowserContext,
  reportError: (message: string) => void,
): Promise<void> {
  try {
    await old.close();
  } catch (error) {
    reportError(`The browser could not close the context that a reset replaced: ${String(error)}`);
  }
}
