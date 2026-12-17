import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planBroll } from '../app/js/lib/brollplan.js';

const words = Array.from({ length: 40 }, (_, i) => ({ word: 'w' + i, start: i * 0.5, end: i * 0.5 + 0.4 }));

test('a slot every 5 seconds, away from the start and end', () => {
  const s = planBroll(words, 20, 5);
  assert.deepEqual(s.map(x => x.start), [3, 8, 13]);
  assert.ok(s.every(x => x.end - x.start === 2));
  assert.equal(s[0].text, 'w6 w7 w8 w9');
});
test('no b-roll when the template has none', () => assert.deepEqual(planBroll(words, 20, 0), []));
