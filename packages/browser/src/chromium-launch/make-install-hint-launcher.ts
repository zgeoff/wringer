import { WringerError } from '@wringer/core';
import type { Browser } from 'playwright-core';

const missingBrowserText = "Executable doesn't exist";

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
      if (error instanceof Error && error.message.includes(missingBrowserText)) {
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
