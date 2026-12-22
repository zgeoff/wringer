import { expect, test } from 'bun:test';
import { buildGrantedElement } from './build-granted-element.ts';

test('it gives a ref the role and name that the fence allowed', () => {
  expect(
    buildGrantedElement({ ref: 'e5' }, { role: 'button', name: 'Search' }, ['http://shop.test']),
  ).toStrictEqual({
    ref: 'e5',
    origins: ['http://shop.test'],
    granted: { role: 'button', name: 'Search' },
  });
});

test('it gives an element named by its role only the origins', () => {
  const element = { role: 'button', name: 'Search' };

  expect(buildGrantedElement(element, element, ['http://shop.test'])).toStrictEqual({
    role: 'button',
    name: 'Search',
    origins: ['http://shop.test'],
  });
});
