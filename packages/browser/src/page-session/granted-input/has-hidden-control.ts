// A node as the browser's debugging protocol describes it. Attributes alternate name and value.
export interface PageNode {
  readonly nodeName: string;
  readonly attributes?: readonly string[] | undefined;
  readonly children?: readonly PageNode[] | undefined;
  readonly shadowRoots?: readonly PageNode[] | undefined;
  readonly shadowRootType?: 'user-agent' | 'open' | 'closed' | undefined;
}

const frameNames = new Set(['IFRAME', 'FRAME', 'OBJECT', 'EMBED']);

// True when the element holds a frame, or a control in a closed shadow root. No script of the page
// around them sees which control inside takes the input.
export function hasHiddenControl(node: PageNode, isClosed = false): boolean {
  if (frameNames.has(node.nodeName) || (isClosed && isControl(node))) {
    return true;
  }

  const isInShadow = (node.shadowRoots ?? []).some(
    (root) =>
      root.shadowRootType !== 'user-agent' &&
      hasHiddenControl(root, isClosed || root.shadowRootType === 'closed'),
  );

  return isInShadow || (node.children ?? []).some((child) => hasHiddenControl(child, isClosed));
}

const controlNames = new Set([
  'BUTTON',
  'INPUT',
  'SELECT',
  'TEXTAREA',
  'SUMMARY',
  'AUDIO',
  'VIDEO',
]);

const controlAttributes = new Set(['href', 'role', 'tabindex', 'contenteditable']);

function isControl(node: PageNode): boolean {
  const names = (node.attributes ?? []).filter((_, index) => index % 2 === 0);

  return controlNames.has(node.nodeName) || names.some((name) => controlAttributes.has(name));
}
