import { WringerError } from '@wringer/core';
import type { Locator } from 'playwright-core';

// Runs in the page, so it can use only what the page has.
interface TextElement {
  readonly isContentEditable?: boolean;
  readonly matches: (selector: string) => boolean;
}

// Playwright sends the text of an element that takes none to the field of the label around it, and
// no grant covers that field.
export async function refuseRedirectedText(locator: Locator): Promise<void> {
  const takesText = await locator.evaluate(
    (element: TextElement) =>
      element.isContentEditable === true || element.matches('input, textarea, select'),
  );

  if (!takesText) {
    throw new WringerError('read-only', {
      message: 'The granted element takes no text itself, so the driver typed nothing.',
      hint: 'Run `browser snapshot`, and name and grant the field that takes the text.',
    });
  }
}
