import { controlRoles } from './constants.ts';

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

const controlAttributes = new Set(['href', 'tabindex', 'contenteditable']);

function isControl(node: PageNode): boolean {
  const attributes = node.attributes ?? [];

  return (
    controlNames.has(node.nodeName) ||
    attributes.some((text, index) =>
      index % 2 === 0
        ? controlAttributes.has(text)
        : attributes[index - 1] === 'role' && hasControlRole(text),
    )
  );
}

function hasControlRole(role: string): boolean {
  return role.split(/\s+/u).some((token) => controlRoles.includes(token.toLowerCase()));
}
