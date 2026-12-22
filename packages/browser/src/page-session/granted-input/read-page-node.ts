import type { CDPSession, ElementHandle, Frame, Page } from 'playwright-core';
import type { PageNode } from './has-hidden-control.ts';

const NODE_KEY = '__wringerNode';

// Reads the element with everything inside it, closed shadow roots included, which only the
// debugging protocol shows. Null when the page dropped the element meanwhile.
export async function readPageNode(page: Page, element: ElementHandle): Promise<PageNode | null> {
  const frame = await element.ownerFrame();
  const session = await openSession(page, frame);

  const contexts: number[] = [];

  session.on('Runtime.executionContextCreated', (event) => {
    contexts.push(event.context.id);
  });

  try {
    await element.evaluate((node, key) => Reflect.set(globalThis, key, node), NODE_KEY);
    await session.send('Runtime.enable');

    const found = await Promise.all(contexts.map((id) => readContextNode(session, id)));

    return found.find((node) => node !== null) ?? null;
  } finally {
    await Promise.allSettled([
      element.evaluate((_, key) => Reflect.deleteProperty(globalThis, key), NODE_KEY),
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

async function readContextNode(session: CDPSession, contextId: number): Promise<PageNode | null> {
  try {
    const evaluated = await session.send('Runtime.evaluate', {
      expression: `window.${NODE_KEY}`,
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
