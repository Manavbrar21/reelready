import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildKeepRanges, remapWords } from '../app/js/lib/cutlist.js';

const W = (word, start, end) => ({ word, start, end });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≈ ${b}`);

test('long silence between words is cut out', () => {
  const r = buildKeepRanges([W('a', 0.5, 0.9), W('b', 3.0, 3.4)], 5);
  assert.equal(r.length, 2);
  near(r[0].start, 0.38); near(r[0].end, 1.02); near(r[1].start, 2.88); near(r[1].end, 3.52);
});
test('short gaps are kept as one piece', () => {
  assert.equal(buildKeepRanges([W('a', 0.5, 0.9), W('b', 1.0, 1.4)], 5).length, 1);
});
test('no speech keeps the whole take', () => {
  assert.deepEqual(buildKeepRanges([], 7), [{ start: 0, end: 7 }]);
});
test('ranges never go past the take', () => {
  const r = buildKeepRanges([W('a', 0.05, 4.95)], 5);
  assert.deepEqual(r, [{ start: 0, end: 5 }]);
});
test('word times move onto the cut reel', () => {
  const words = [W('a', 0.5, 0.9), W('b', 3.0, 3.4)];
  const out = remapWords(words, buildKeepRanges(words, 5));
  near(out[0].start, 0.12); near(out[1].start, 0.76);
});
