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
}

export async function createGatedContextBrowser(): Promise<GatedContextBrowser> {
  const browser = await chromium.launch({ headless: true });

  const gate = Promise.withResolvers<undefined>();
  const closed: boolean[] = [];

  const newContext = async (): Promise<BrowserContext> => {
    const index = closed.length;

    closed.push(false);

    if (index > 0) {
      await gate.promise;
    }

    const context = await browser.newContext();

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
  };
}
