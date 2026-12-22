import { WringerError } from '@wringer/core';
import { errors } from 'playwright-core';
import type { Frame, Locator, Page } from 'playwright-core';
import { z } from 'zod';
import { isListedOrigin } from '../is-listed-origin.ts';
import type { ElementTarget } from '../page-service-contract.ts';
import { buildTextSelector } from './build-text-selector.ts';

// An element that carries origins is a granted write. The wait for it to be shown (or attached)
// happens here. The caller then runs every other wait, the enabled wait included, in a trial or in
// `focusGrantedControl`, and `refuseUnlistedOrigin` before it acts.
export async function locateElement(
  page: Page,
  element: ElementTarget,
  readyState: 'visible' | 'attached' = 'visible',
): Promise<Locator> {
  const locator = await findLocator(page, element);

  if (element.origins !== undefined) {
    if ('ref' in element) {
      await refuseChangedRef(element, locator);
      await refuseUnlistedFrame(page.getByRef(element.ref), element.origins);
    }

    await locator.waitFor({ state: readyState });
  }

  return locator;
}

// For a write that goes to the keyboard, such as a fill or a key press: every wait runs here, then
// the origin check. The control takes the focus first, because the page can rename it or move the
// focus when it does, and the input would then reach a control that no grant covers.
export async function focusGrantedControl(
  page: Page,
  locator: Locator,
  readyState: 'visible' | 'attached',
  origins: readonly string[],
): Promise<void> {
  await locator.and(page.locator(':not(:disabled)')).waitFor({ state: readyState });

  refuseUnlistedOrigin(page, origins);

  await locator.focus();

  const hasFocus = await locator.evaluateAll(isHoldingFocus);

  if (!hasFocus) {
    throw new WringerError('read-only', {
      message:
        'The granted control did not keep the focus and its name, so the driver sent it no input.',
      hint: 'Run `browser snapshot` to see the page as it is now.',
    });
  }

  refuseUnlistedOrigin(page, origins);
}

// The tab can navigate while an action waits, so a granted write checks the tab's origin after
// every wait and right before it acts.
export function refuseUnlistedOrigin(page: Page, origins: readonly string[]): void {
  if (!isListedOrigin(page.url(), origins)) {
    throw new WringerError('read-only', {
      message: `The active tab is on ${page.url()}, which is not an origin the target's browser config lists.`,
      hint: 'Run `browser tabs`, then `browser tab` to return to a tab of the app.',
    });
  }
}

// Runs in the page, so it can use only what the page has.
interface FocusableElement {
  readonly matches: (selector: string) => boolean;
  readonly shadowRoot: { readonly activeElement: unknown } | null;
}

// The host of a shadow tree matches `:focus` when a control inside it has the focus.
function isHoldingFocus(elements: readonly FocusableElement[]): boolean {
  return elements.some(
    (element) => element.matches(':focus') && (element.shadowRoot?.activeElement ?? null) === null,
  );
}

function findLocator(page: Page, element: ElementTarget): Promise<Locator> {
  if ('ref' in element) {
    return Promise.resolve(locateRef(page, element));
  }

  if ('label' in element) {
    return locateLabel(page, element.label, element.role, element.origins !== undefined);
  }

  if ('text' in element) {
    return locateText(page, element.text, element.role, element.origins !== undefined);
  }

  return Promise.resolve(
    page.getByRole(toAriaRole(element.role), { name: element.name, exact: true }),
  );
}

type RefTarget = Extract<ElementTarget, { readonly ref: string }>;

// The locator of a granted ref also needs the granted role and name, so an element that is renamed
// while the action waits matches no more, and the action never reaches it.
function locateRef(page: Page, element: RefTarget): Locator {
  const byRef = page.getByRef(element.ref);

  if (element.granted === undefined) {
    return byRef;
  }

  const byRole = page.getByRole(toAriaRole(element.granted.role), {
    name: element.granted.name,
    exact: true,
  });

  return byRef.and(byRole);
}

type AriaRole = Parameters<Page['getByRole']>[0];

const ariaRoleSchema = z.custom<AriaRole>((value) => typeof value === 'string');

function toAriaRole(role: string): AriaRole {
  return ariaRoleSchema.parse(role);
}

// No control with the label waits out the action timeout, like a missing role and name, and fails
// as a check; more than one fails at once. A granted write also needs the accessible name to be
// the label, since a control can have more labels than one.
async function locateLabel(
  page: Page,
  label: string,
  role: string | undefined,
  isGranted: boolean,
): Promise<Locator> {
  const byLabel = page.getByLabel(label, { exact: true });
  const roleOptions = isGranted ? { name: label, exact: true } : {};

  const locator =
    role === undefined ? byLabel : byLabel.and(page.getByRole(toAriaRole(role), roleOptions));

  try {
    await locator.first().waitFor({ state: 'attached' });
  } catch (error) {
    if (error instanceof errors.TimeoutError) {
      throw new WringerError('check-failed', {
        message: `No control has the label "${label}"${isGranted ? ' as its whole name' : ''}${role === undefined ? '' : ` and the role ${role}`}.`,
        hint: 'Run `browser snapshot` to see the controls of the page.',
      });
    }

    throw error;
  }

  if ((await locator.count()) > 1) {
    throw new WringerError('usage', {
      message: `More than one control has the label "${label}".`,
      hint: 'Add --role to pick one, or use --ref from `browser snapshot`.',
    });
  }

  return locator;
}

// A granted write also needs the accessible name to be the text. A grant names a role and an exact
// name, and a longer name that holds the text must not take the click.
async function locateText(
  page: Page,
  text: string,
  role: string | undefined,
  isGranted: boolean,
): Promise<Locator> {
  const byText = page.locator(buildTextSelector(text, role !== undefined));
  const roleOptions = isGranted ? { name: text, exact: true } : {};

  const locator =
    role === undefined ? byText : byText.and(page.getByRole(toAriaRole(role), roleOptions));

  try {
    await locator.first().waitFor({ state: 'attached' });
  } catch (error) {
    if (error instanceof errors.TimeoutError) {
      throw new WringerError('check-failed', {
        message: `No visible element shows the text "${text}"${role === undefined ? '' : ` with the role ${role}`}.`,
        hint: 'Run `browser snapshot` to see the page as it is now.',
      });
    }

    throw error;
  }

  const count = await locator.count();

  if (count > 1) {
    throw new WringerError('usage', {
      message: `${count} elements show the text "${text}"${role === undefined ? '' : ` with the role ${role}`}.`,
      hint: 'Add --role to narrow the match, or use --ref from `browser snapshot`.',
    });
  }

  return locator;
}

async function refuseChangedRef(element: RefTarget, locator: Locator): Promise<void> {
  const count = await locator.count();

  if (count === 0) {
    throw new WringerError('read-only', {
      message: `The element ${element.ref} is no longer the ${element.granted?.role ?? ''} "${element.granted?.name ?? ''}" that the grant covers.`,
      hint: 'Run `browser snapshot` to see the page as it is now.',
    });
  }
}

// A ref can point into an iframe, whose page is not the tab's. A frame that navigates loses its
// refs, so the origin holds for as long as the ref finds its element.
async function refuseUnlistedFrame(byRef: Locator, origins: readonly string[]): Promise<void> {
  const handle = await byRef.elementHandle();
  const frame = await handle.ownerFrame();

  const url = frame === null ? '' : readFrameURL(frame);

  await handle.dispose();

  if (!isListedOrigin(url, origins)) {
    throw new WringerError('read-only', {
      message: `The element is in a frame on ${url}, which is not an origin the target's browser config lists.`,
      hint: 'A grant covers only the pages of the listed endpoints. List the endpoint of the frame in the `endpoints` of the browser config.',
    });
  }
}

const inheritedURLPattern = /^about:(?:blank|srcdoc)/u;

// The page around a blank frame or a `srcdoc` one wrote what it holds.
function readFrameURL(frame: Frame): string {
  const url = frame.url();
  const parent = frame.parentFrame();

  return parent !== null && (url === '' || inheritedURLPattern.test(url))
    ? readFrameURL(parent)
    : url;
}
