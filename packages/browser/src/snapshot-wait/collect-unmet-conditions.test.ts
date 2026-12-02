import { expect, test } from 'bun:test';
import { collectUnmetConditions } from './collect-unmet-conditions.ts';

test.each<{
  name: string;
  snapshot: string;
  url?: string;
  conditions: { untilText?: string[]; untilNoText?: string[]; untilURL?: string[] };
  unmet: string[];
}>([
  {
    name: 'holds the text',
    snapshot: 'button "Save"',
    conditions: { untilText: ['Save'] },
    unmet: [],
  },
  {
    name: 'differs in case from the text',
    snapshot: 'button "Save"',
    conditions: { untilText: ['save'] },
    unmet: ['never showed the text "save"'],
  },
  {
    name: 'lacks the unwanted text',
    snapshot: 'heading "Done"',
    conditions: { untilNoText: ['Loading'] },
    unmet: [],
  },
  {
    name: 'holds the unwanted text',
    snapshot: 'status "Loading"',
    conditions: { untilNoText: ['Loading'] },
    unmet: ['still shows the text "Loading"'],
  },
  {
    name: 'holds the text and lacks the unwanted one',
    snapshot: 'heading "Done"',
    conditions: { untilText: ['Done'], untilNoText: ['Loading'] },
    unmet: [],
  },
  {
    name: 'fails both conditions',
    snapshot: 'status "Loading"',
    conditions: { untilText: ['Done'], untilNoText: ['Loading'] },
    unmet: ['never showed the text "Done"', 'still shows the text "Loading"'],
  },
  {
    name: 'holds one of two texts',
    snapshot: 'heading "Winter diary"',
    conditions: { untilText: ['Winter diary', 'Show private'] },
    unmet: ['never showed the text "Show private"'],
  },
  {
    name: 'holds one of two unwanted texts',
    snapshot: 'heading "Boiler notes"',
    conditions: { untilNoText: ['Dear diary', 'Boiler notes'] },
    unmet: ['still shows the text "Boiler notes"'],
  },
  {
    name: 'is at a URL that holds the text',
    snapshot: 'heading "Notes"',
    url: 'http://shop.test/notes?private=1',
    conditions: { untilURL: ['?private=1'] },
    unmet: [],
  },
  {
    name: 'is at a URL that lacks the text',
    snapshot: 'heading "Notes"',
    url: 'http://shop.test/notes',
    conditions: { untilURL: ['?private=1'] },
    unmet: ['never reached a URL that holds "?private=1"'],
  },
  {
    name: 'is at a URL that holds both texts',
    snapshot: 'heading "Notes"',
    url: 'http://shop.test/notes?private=1',
    conditions: { untilURL: ['/notes', '?private=1'] },
    unmet: [],
  },
  {
    name: 'is at a URL that holds one of two texts',
    snapshot: 'heading "Notes"',
    url: 'http://shop.test/notes',
    conditions: { untilURL: ['/notes', '?private=1'] },
    unmet: ['never reached a URL that holds "?private=1"'],
  },
])('#collectUnmetConditions returns $unmet when the snapshot $name', (row) => {
  const snapshot = { url: row.url ?? 'http://shop.test/', snapshot: row.snapshot };

  expect(collectUnmetConditions(snapshot, row.conditions)).toStrictEqual(row.unmet);
});
