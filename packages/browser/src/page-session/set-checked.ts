import { WringerError } from '@wringer/core';
import { errors } from 'playwright-core';
import type { Locator, Page } from 'playwright-core';
import type { ElementTarget, PageResult } from '../page-service-contract.ts';
import { runGrantedInput } from './granted-input/run-granted-input.ts';
import { isPointerIntercepted } from './is-pointer-intercepted.ts';
import { locateElement } from './locate-element.ts';
import { pickControlRefusal } from './pick-control-refusal.ts';
import type { ControlFacts } from './pick-control-refusal.ts';
import { readPageState } from './read-page-state.ts';

export async function setChecked(
  page: Page,
  element: ElementTarget,
  checked: boolean,
  markLanded: () => void,
): Promise<PageResult<'check'>> {
  const locator = await locateElement(page, element);
  const facts = await locator.evaluate(readControlFacts);

  const refusal = pickControlRefusal(facts, checked);

  if (refusal !== null) {
    throw new WringerError('usage', {
      message: refusal,
      hint: 'Run `browser snapshot` and pass an enabled checkbox or radio button.',
    });
  }

  await clickControl(page, locator, element, checked);

  markLanded();

  const state = await readPageState(page);

  return { ...state, checked: await locateActed(page, element, locator).isChecked() };
}

// Runs in the page, so it can use only what the page has.
interface PageElement {
  readonly tagName: string;
  readonly getAttribute: (name: string) => string | null;
  readonly matches: (selector: string) => boolean;
  readonly closest: (selector: string) => unknown;
}

function readControlFacts(element: PageElement): ControlFacts {
  const kind =
    (element.tagName === 'INPUT' ? element.getAttribute('type') : element.getAttribute('role')) ??
    '';

  return {
    kind: kind === 'checkbox' || kind === 'radio' ? kind : 'other',
    disabled: element.matches(':disabled') || element.closest('[aria-disabled="true"]') !== null,
  };
}

export const FORCED_ACTION_TIMEOUT_MS = 2000;

// setChecked clicks the control and checks its state afterwards. A styled box that covers the input
// takes the click, so the click goes to the input itself and the state is checked again. A granted
// write does its waits in a trial first, then acts at once with no wait.
async function clickControl(
  page: Page,
  locator: Locator,
  element: ElementTarget,
  checked: boolean,
): Promise<void> {
  const guard = element.guard;

  const isCovered = await tryChecked(locator, checked, guard !== undefined);

  const act = (): Promise<void> =>
    isCovered
      ? locator.dispatchEvent('click', {}, { timeout: FORCED_ACTION_TIMEOUT_MS })
      : locator.setChecked(checked, { force: true, timeout: FORCED_ACTION_TIMEOUT_MS });

  if (guard !== undefined) {
    await runGrantedInput(page, locator, guard, act);
  } else if (isCovered) {
    await locator.dispatchEvent('click');
  }

  if (!isCovered) {
    return;
  }

  const isChecked = await locateActed(page, element, locator).isChecked();

  if (isChecked !== checked) {
    throw new WringerError('check-failed', {
      message: 'The control did not change when it was clicked.',
      hint: 'Run `browser snapshot` to see the control as it is now.',
    });
  }
}

// True when another element covers the control. A trial does the waits and no click.
async function tryChecked(locator: Locator, checked: boolean, trial: boolean): Promise<boolean> {
  try {
    await locator.setChecked(checked, { trial });

    return false;
  } catch (error) {
    if (error instanceof errors.TimeoutError && isPointerIntercepted(error.message)) {
      return true;
    }

    throw error;
  }
}

// The click may rename the control, and the locator of a granted ref matches the old name only.
function locateActed(page: Page, element: ElementTarget, locator: Locator): Locator {
  return 'ref' in element ? page.getByRef(element.ref) : locator;
}
