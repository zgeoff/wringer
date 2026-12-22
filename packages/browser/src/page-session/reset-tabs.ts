import { WringerError } from '@wringer/core';
import { ignoreRejection } from '@zgeoff/std';
import type { Browser, BrowserContext, Page } from 'playwright-core';
import type { PageResult } from '../page-service-contract.ts';
import type { TabSet } from './create-tab-set.ts';
import { readPageState } from './read-page-state.ts';

export interface TabReset {
  readonly browser: Browser;
  readonly tabSet: TabSet;

  readonly signal: AbortSignal;

  // Stops passing the caller's cancel on to the page queue. The queue closes the active tab of a
  // cancelled command, so the reset stops the forwarding as it starts, and handles its own cancel.
  readonly stopCancelForwarding: () => void;
  readonly reportError: (message: string) => void;
}

// Opens a fresh context with one blank tab, moves the tab set to it, and closes the old context
// before it answers. A cancel before the move closes the fresh context and keeps the old tabs.
export async function resetTabs(
  reset: TabReset,
): Promise<{ readonly data: PageResult<'goto'>; readonly snapshot: string }> {
  reset.stopCancelForwarding();

  const fresh = await openFreshContext(reset.browser, reset.signal);
  const opened = await openResetPage(fresh, reset.signal);

  const old = reset.tabSet.reset(fresh, opened.page);

  await closeOldContext(old, reset.signal, reset.reportError);

  return { data: opened.state, snapshot: '' };
}

// A cancel answers at once, and the context closes once the browser opens it.
async function openFreshContext(browser: Browser, signal: AbortSignal): Promise<BrowserContext> {
  const opening = browser.newContext();
  const aborted = Promise.withResolvers<null>();

  const onAbort = (): void => {
    aborted.resolve(null);
  };

  signal.addEventListener('abort', onAbort, { once: true });

  if (signal.aborted) {
    onAbort();
  }

  try {
    const fresh = await Promise.race([opening, aborted.promise]);

    if (fresh === null) {
      ignoreRejection(
        closeLateContext(opening),
        'a context that failed to open or closed already has nothing to close',
      );

      throw cancelledReset();
    }

    return fresh;
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
}

async function closeLateContext(opening: Promise<BrowserContext>): Promise<void> {
  const late = await opening;

  await late.close();
}

function cancelledReset(): WringerError {
  return new WringerError('timeout', {
    message: 'The reset ran past its deadline, so the browser kept its tabs.',
  });
}

async function openResetPage(
  fresh: BrowserContext,
  signal: AbortSignal,
): Promise<{ readonly page: Page; readonly state: PageResult<'goto'> }> {
  try {
    const page = await fresh.newPage();
    const state = await readPageState(page);

    if (signal.aborted) {
      throw cancelledReset();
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
