import { WringerError } from '@wringer/core';
import type { Browser } from 'playwright-core';
import { isMissingBrowserError } from './is-missing-browser-error.ts';

// playwright-core's own message names `npx playwright install`, a command for a package this driver
// does not use.
export function makeInstallHintLauncher(
  launchBrowser: () => Promise<Browser>,
  installCommand: string,
): () => Promise<Browser> {
  return async () => {
    try {
      return await launchBrowser();
    } catch (error) {
      if (isMissingBrowserError(error)) {
        // `up` reports a service that fails to start by its message alone.
        throw new WringerError('environment', {
          message: `The browser that the driver needs is not installed. Install it with \`${installCommand}\``,
          hint: installCommand,
        });
      }

      throw error;
    }
  };
}
