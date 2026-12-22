import type { ElementTarget, WriteGuard } from '../page-service-contract.ts';
import type { SnapshotElement } from '../snapshot-elements/find-snapshot-element.ts';

// A ref says nothing of its element, so the page also checks that the element is still the one the
// fence allowed.
export function buildGrantedElement(
  element: ElementTarget,
  described: SnapshotElement | null,
  guard: WriteGuard,
): ElementTarget {
  return 'ref' in element && described !== null
    ? { ...element, guard, granted: { role: described.role, name: described.name } }
    : { ...element, guard };
}
