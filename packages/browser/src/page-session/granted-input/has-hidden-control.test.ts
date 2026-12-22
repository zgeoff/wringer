import { expect, test } from 'bun:test';
import { hasHiddenControl } from './has-hidden-control.ts';

test.each([
  {
    case: 'a field in a closed shadow root',
    node: {
      nodeName: 'DIV',
      shadowRoots: [
        {
          nodeName: '#document-fragment',
          shadowRootType: 'closed',
          children: [{ nodeName: 'P', children: [{ nodeName: 'INPUT' }] }],
        },
      ],
    },
    expected: true,
  },
  {
    case: 'an element with a role in a closed shadow root',
    node: {
      nodeName: 'DIV',
      shadowRoots: [
        {
          nodeName: '#document-fragment',
          shadowRootType: 'closed',
          children: [{ nodeName: 'SPAN', attributes: ['role', 'button'] }],
        },
      ],
    },
    expected: true,
  },
  {
    case: 'an open shadow root inside a closed one',
    node: {
      nodeName: 'DIV',
      shadowRoots: [
        {
          nodeName: '#document-fragment',
          shadowRootType: 'closed',
          children: [
            {
              nodeName: 'X-FIELD',
              shadowRoots: [
                {
                  nodeName: '#document-fragment',
                  shadowRootType: 'open',
                  children: [{ nodeName: 'INPUT' }],
                },
              ],
            },
          ],
        },
      ],
    },
    expected: true,
  },
  {
    case: 'a frame',
    node: { nodeName: 'DIV', children: [{ nodeName: 'IFRAME' }] },
    expected: true,
  },
  {
    case: 'only an icon in a closed shadow root',
    node: {
      nodeName: 'BUTTON',
      shadowRoots: [
        {
          nodeName: '#document-fragment',
          shadowRootType: 'closed',
          children: [{ nodeName: 'SPAN', attributes: ['class', 'role', 'role', 'img'] }],
        },
      ],
    },
    expected: false,
  },
  {
    case: 'a button in an open shadow root',
    node: {
      nodeName: 'DIV',
      shadowRoots: [
        {
          nodeName: '#document-fragment',
          shadowRootType: 'open',
          children: [{ nodeName: 'BUTTON' }],
        },
      ],
    },
    expected: false,
  },
  {
    case: "the browser's own shadow root of a field",
    node: {
      nodeName: 'INPUT',
      shadowRoots: [
        {
          nodeName: '#document-fragment',
          shadowRootType: 'user-agent',
          children: [{ nodeName: 'DIV', attributes: ['tabindex', '0'] }],
        },
      ],
    },
    expected: false,
  },
] as const)('it returns $expected for an element that holds $case', (row) => {
  expect(hasHiddenControl(row.node)).toBe(row.expected);
});
