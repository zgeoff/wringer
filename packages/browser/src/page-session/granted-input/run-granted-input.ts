import { WringerError } from '@wringer/core';
import { toSettledResult } from '@zgeoff/std';
import type { ElementHandle, Frame, JSHandle, Locator, Page } from 'playwright-core';
import type { WriteGuard } from '../../page-service-contract.ts';
import type { SnapshotElement } from '../../snapshot-elements/find-snapshot-element.ts';
import { parseSnapshotLine } from '../../snapshot-elements/parse-snapshot-line.ts';
import { refuseUnlistedOrigin, toAriaRole } from '../locate-element.ts';
import { hasHiddenControl } from './has-hidden-control.ts';
import { INPUT_GUARD_SOURCE } from './input-guard-source.ts';
import type { InputGuard, InputGuardMaker } from './input-guard-source.ts';
import { readPageNode } from './read-page-node.ts';

// Sends a granted element its input, and stops the input at any control that no grant covers. The
// caller has done every wait. The input goes to the one element checked here, which goes away with
// its page, so a page that comes in its place never gets the input.
export async function runGrantedInput(
  page: Page,
  locator: Locator,
  guard: WriteGuard,
  act: (element: ElementHandle) => Promise<void>,
): Promise<void> {
  const element = await locator.elementHandle();

  await refuseHiddenControl(page, element);

  const owner = await element.ownerFrame();

  const frame = owner ?? page.mainFrame();

  const granted = await readGranted(frame, guard.grants);
  const makeGuard = await frame.evaluateHandle<InputGuardMaker>(INPUT_GUARD_SOURCE);

  const report = `wringer_${crypto.randomUUID()}`;
  let isReported = false;

  const binding = await page.exposeBinding(report, () => {
    isReported = true;
  });

  const inputGuard = await toSettledResult(
    makeGuard.evaluateHandle((make, parts) => make(parts.acted, parts.granted, parts.report), {
      acted: element,
      granted,
      report,
    }),
  );

  const handles = [element, ...granted, makeGuard, binding];

  if (inputGuard.status === 'rejected') {
    await disposeAll(handles);

    throw inputGuard.reason;
  }

  const outcome = await toSettledResult(
    (async () => {
      refuseUnlistedOrigin(page, guard.origins);

      const canAct = await inputGuard.value.evaluate((made) => made.isOpen());

      if (canAct) {
        await act(element);
      } else {
        isReported = true;
      }
    })(),
  );

  const finished = await finishGuard(frame, inputGuard.value, guard.grants);

  const refusal = finished === 'gone' ? buildGoneError(isReported) : finished;

  await disposeAll([...handles, inputGuard.value]);

  if (refusal !== null) {
    throw refusal;
  }

  if (outcome.status === 'rejected') {
    throw outcome.reason;
  }
}

async function refuseHiddenControl(page: Page, element: ElementHandle): Promise<void> {
  const node = await readPageNode(page, element);

  if (node === null || hasHiddenControl(node)) {
    await element.dispose();

    throw new WringerError('read-only', {
      message:
        'The granted element holds a frame, or a control in a closed shadow root, and the driver cannot check where the input lands there, so it sent none.',
      hint: 'Grant the control inside the frame and act on it by its ref, or use a target that may write.',
    });
  }
}

type Grants = WriteGuard['grants'];

async function readGranted(frame: Frame, grants: Grants): Promise<ElementHandle[]> {
  const found = await Promise.all(
    grants.map((grant) =>
      frame.getByRole(toAriaRole(grant.role), { name: grant.name, exact: true }).elementHandles(),
    ),
  );

  return found.flat();
}

// The page can be gone by now, and its handles with it.
async function disposeAll(
  items: readonly { readonly dispose: () => Promise<void> }[],
): Promise<void> {
  await Promise.allSettled(items.map((item) => item.dispose()));
}

// Takes the guard off the page, and builds the refusal when it stopped the input. A page that went
// elsewhere took the guard along.
async function finishGuard(
  frame: Frame,
  inputGuard: JSHandle<InputGuard>,
  grants: Grants,
): Promise<WringerError | 'gone' | null> {
  // A name of its own, so no page has the attribute already.
  const mark = `data-wringer-${crypto.randomUUID()}`;

  try {
    const result = await inputGuard.evaluate((made, name) => made.finish(name), mark);

    if (!result.hasStopped) {
      return null;
    }

    if (result.form !== null) {
      return buildFormError(result.form);
    }
  } catch {
    return 'gone';
  }

  const control = await readStoppedControl(frame, mark);

  await Promise.allSettled([
    inputGuard.evaluate((made, name) => {
      made.forget(name);
    }, mark),
  ]);

  return buildStoppedError(control, grants);
}

function buildFormError(form: string): WringerError {
  return new WringerError('read-only', {
    message: `Enter would submit the ${form} with no button that a grant could name, so the driver stopped the submit.`,
    hint: 'Give the form a submit button and grant that button in `readOnly.allow`, or use a target that may write.',
  });
}

// Null when the control has no role that a snapshot shows.
async function readStoppedControl(frame: Frame, mark: string): Promise<SnapshotElement | null> {
  const locator = frame.locator(`[${mark}]`);

  const read = await toSettledResult(locator.ariaSnapshot({ timeout: 1000 }));

  if (read.status === 'rejected') {
    return null;
  }

  const line = parseSnapshotLine(read.value.split('\n')[0] ?? '');
  const role = /^[a-z]+/u.exec(line.key)?.[0];

  return role === undefined || role === 'text' ? null : { role, name: line.name };
}

function buildStoppedError(control: SnapshotElement | null, grants: Grants): WringerError {
  if (control === null) {
    return new WringerError('read-only', {
      message:
        'The input would land on an element that no grant covers, so the driver stopped it there.',
      hint: 'Run `browser snapshot` to see the page as it is now, or use a target that may write.',
    });
  }

  const isGranted = grants.some(
    (grant) => grant.role === control.role && grant.name === control.name,
  );

  if (isGranted) {
    return new WringerError('read-only', {
      message: `The page replaced the ${control.role} "${control.name}" during the input, so the driver stopped it there.`,
      hint: 'Run `browser snapshot` to see the page as it is now, then try again.',
    });
  }

  return new WringerError('read-only', {
    message: `The input would also act on the ${control.role} "${control.name}", which no grant covers, so the driver stopped it there.`,
    hint: `Add { role: ${JSON.stringify(control.role)}, name: ${JSON.stringify(control.name)} } to \`readOnly.allow\` in the browser config of the target, or use a target that may write.`,
  });
}

function buildGoneError(isStopped: boolean): WringerError | null {
  return isStopped
    ? new WringerError('read-only', {
        message:
          'The driver stopped the input at something that no grant covers, and then the page went elsewhere, so none of the input was sent, or only part of it.',
        hint: 'Run `browser snapshot` to see where the page is now, or use a target that may write.',
      })
    : null;
}
