import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreTake, pickBest } from '../app/js/lib/takescore.js';

const w = (list, gapAfter = -1) => {
  let t = 0;
  return list.map((word, i) => { const o = { word, start: t, end: t + 0.3 }; t += 0.4 + (i === gapAfter ? 2 : 0); return o; });
};

test('a perfect take scores 100', () => {
  assert.deepEqual(scoreTake('Hi, I am Sam!', w(['hi', 'i', 'am', 'sam'])), { score: 100, coverage: 1, longPauses: 0 });
});
test('a long pause costs 5 points', () => {
  const r = scoreTake('Hi I am Sam', w(['Hi', 'I', 'am', 'Sam.'], 1));
  assert.equal(r.longPauses, 1);
  assert.equal(r.score, 95);
});
test('missed words lower coverage', () => {
  const r = scoreTake('Hi I am Sam', w(['hi', 'sam']));
  assert.equal(r.coverage, 0.5);
  assert.equal(r.score, 50);
});
test('a silent take scores 0', () => {
  assert.deepEqual(scoreTake('Hi I am Sam', []), { score: 0, coverage: 0, longPauses: 0 });
});
test('pickBest takes the highest score, newest on a tie, ignores unscored', () => {
  assert.equal(pickBest([{ id: 'a', score: 80, createdAt: 1 }, { id: 'b', score: 90, createdAt: 2 }, { id: 'c', createdAt: 9 }]), 'b');
  assert.equal(pickBest([{ id: 'a', score: 90, createdAt: 1 }, { id: 'b', score: 90, createdAt: 2 }]), 'b');
  assert.equal(pickBest([]), null);
});
