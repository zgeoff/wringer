import { WringerError } from '@wringer/core';
import type { Browser } from 'playwright-core';

const missingBrowserText = "Executable doesn't exist";

// playwright-core's own message names `npx playwright install`, and a bare `bunx playwright-core`
// can run another copy than the driver's, whose browser build differs, so the hint pins the version
// the driver loads.
export function makeInstallHintLauncher(
  launchBrowser: () => Promise<Browser>,
  playwrightVersion: string,
): () => Promise<Browser> {
  return async () => {
    try {
      return await launchBrowser();
    } catch (error) {
      if (error instanceof Error && error.message.includes(missingBrowserText)) {
        const installCommand = `bunx playwright-core@${playwrightVersion} install chromium-headless-shell`;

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
