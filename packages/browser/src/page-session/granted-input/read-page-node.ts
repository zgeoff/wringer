import type { CDPSession, ElementHandle, Frame, Page } from 'playwright-core';
import type { PageNode } from './has-hidden-control.ts';

// Reads the element with everything inside it, closed shadow roots included, which only the
// debugging protocol shows. Null when the page dropped the element meanwhile.
export async function readPageNode(page: Page, element: ElementHandle): Promise<PageNode | null> {
  const frame = await element.ownerFrame();
  const session = await openSession(page, frame);

  const contexts: number[] = [];
  const key = `wringer-${crypto.randomUUID()}`;

  session.on('Runtime.executionContextCreated', (event) => {
    contexts.push(event.context.id);
  });

  try {
    await element.evaluate((node, name) => Reflect.set(globalThis, name, node), key);
    await session.send('Runtime.enable');

    const found = await Promise.all(contexts.map((id) => readContextNode(session, id, key)));

    return found.find((node) => node !== null) ?? null;
  } finally {
    await Promise.allSettled([
      element.evaluate((_, name) => Reflect.deleteProperty(globalThis, name), key),
      session.detach(),
    ]);
  }
}

// A frame on another site runs in a process of its own, with a session of its own. Every other frame
// shares the session of the frame around it.
async function openSession(page: Page, frame: Frame | null): Promise<CDPSession> {
  const parent = frame?.parentFrame() ?? null;

  if (frame === null || parent === null) {
    return page.context().newCDPSession(page);
  }

  try {
    return await page.context().newCDPSession(frame);
  } catch {
    return openSession(page, parent);
  }
}

async function readContextNode(
  session: CDPSession,
  contextId: number,
  key: string,
): Promise<PageNode | null> {
  try {
    const evaluated = await session.send('Runtime.evaluate', {
      expression: `globalThis[${JSON.stringify(key)}]`,
      contextId,
    });

    if (evaluated.result.objectId === undefined) {
      return null;
    }

    const described = await session.send('DOM.describeNode', {
      objectId: evaluated.result.objectId,
      depth: -1,
      pierce: true,
    });

    return described.node;
  } catch {
    // The context can go away with its frame.
    return null;
  }
}
