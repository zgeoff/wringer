import type { ElementTarget } from '../page-service-contract.ts';
import type { LocatorArgs } from './find-locator-problem.ts';
import { pickElementTarget } from './pick-element-target.ts';

export function pickOptionalElementTarget(args: LocatorArgs): ElementTarget | undefined {
  const hasLocator = [args.ref, args.role, args.label, args.text].some(
    (flag) => flag !== undefined,
  );

  return hasLocator ? pickElementTarget(args) : undefined;
}
