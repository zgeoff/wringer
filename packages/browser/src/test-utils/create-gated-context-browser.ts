import { chromium } from 'playwright-core';
import type { Browser, BrowserContext } from 'playwright-core';

export interface GatedContextBrowser {
  // The launched browser, to close in a cleanup.
  readonly browser: Browser;

  // The same browser, except that every `newContext` after the first waits for `release`.
  readonly gated: Browser;
  readonly release: () => void;

  // Whether each context the stand-in opened has closed, in the order they opened.
  readonly readClosed: () => readonly boolean[];

  // The contexts the stand-in opened, in the order they opened.
  readonly listContexts: () => readonly BrowserContext[];

  // Runs as a context starts to close, with the index it opened at, and holds the close until it
  // settles.
  readonly setCloseHook: (hook: (index: number) => Promise<void> | void) => void;
}

export async function createGatedContextBrowser(): Promise<GatedContextBrowser> {
  const browser = await chromium.launch({ headless: true });

  const gate = Promise.withResolvers<undefined>();
  const closed: boolean[] = [];
  const contexts: BrowserContext[] = [];
  let closeHook: (index: number) => Promise<void> | void = skipCloseHook;

  const newContext = async (): Promise<BrowserContext> => {
    const index = closed.length;

    closed.push(false);

    if (index > 0) {
      await gate.promise;
    }

    const context = await browser.newContext();

    const close = context.close.bind(context);

    contexts.push(context);

    context.close = async (options) => {
      await closeHook(index);
      await close(options);
    };

    context.on('close', () => {
      closed[index] = true;
    });

    return context;
  };

  const gated = new Proxy(browser, {
    get: (target, key) => {
      if (key === 'newContext') {
        return newContext;
      }

      // A method then runs with the proxy as `this`, and reads the browser's state through it.
      const value: unknown = Reflect.get(target, key, target);

      return value;
    },
  });

  return {
    browser,
    gated,
    release: () => {
      gate.resolve(undefined);
    },
    readClosed: () => [...closed],
    listContexts: () => [...contexts],
    setCloseHook: (hook) => {
      closeHook = hook;
    },
  };
}

function skipCloseHook(): void {
  // A close goes ahead at once until a test sets a hook.
}
