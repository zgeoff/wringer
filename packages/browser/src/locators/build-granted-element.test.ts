import { expect, test } from 'bun:test';
import { buildGrantedElement } from './build-granted-element.ts';

test('it gives a ref the role and name that the fence allowed', () => {
  const guard = { origins: ['http://shop.test'], grants: [{ role: 'button', name: 'Search' }] };

  expect(
    buildGrantedElement({ ref: 'e5' }, { role: 'button', name: 'Search' }, guard),
  ).toStrictEqual({ ref: 'e5', guard, granted: { role: 'button', name: 'Search' } });
});

test('it gives an element named by its role only the guard', () => {
  const guard = { origins: ['http://shop.test'], grants: [{ role: 'button', name: 'Search' }] };
  const element = { role: 'button', name: 'Search' };

  expect(buildGrantedElement(element, element, guard)).toStrictEqual({
    role: 'button',
    name: 'Search',
    guard,
  });
});
