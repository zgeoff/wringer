import type { ElementTarget } from '../page-service-contract.ts';
import type { LocatorArgs } from './find-locator-problem.ts';

export function pickElementTarget(args: LocatorArgs): ElementTarget {
  if (args.ref !== undefined) {
    return { ref: args.ref };
  }

  if (args.text !== undefined) {
    return args.role === undefined ? { text: args.text } : { text: args.text, role: args.role };
  }

  if (args.label !== undefined) {
    return args.role === undefined ? { label: args.label } : { label: args.label, role: args.role };
  }

  return { role: args.role ?? '', name: args.name ?? '' };
}

export function pickOptionalElementTarget(args: LocatorArgs): ElementTarget | undefined {
  const hasLocator = [args.ref, args.role, args.label, args.text].some(
    (flag) => flag !== undefined,
  );

  return hasLocator ? pickElementTarget(args) : undefined;
}
