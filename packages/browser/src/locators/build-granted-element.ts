import type { ElementTarget } from '../page-service-contract.ts';
import type { SnapshotElement } from '../snapshot-elements/find-snapshot-element.ts';

// A granted write holds for the app's origins only, and the page checks the tab's origin again when
// the element is ready, which the tab can leave while the action waits. A ref says nothing of its
// element, so the page also checks that the element is still the one the fence allowed.
export function buildGrantedElement(
  element: ElementTarget,
  described: SnapshotElement | null,
  origins: string[],
): ElementTarget {
  return 'ref' in element && described !== null
    ? { ...element, origins, granted: { role: described.role, name: described.name } }
    : { ...element, origins };
}
