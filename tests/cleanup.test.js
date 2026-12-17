import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dropFillers, removeRestarts, cleanWords } from '../app/js/lib/cleanup.js';

const seq = text => text.split(' ').map((word, i) => ({ word, start: i * 0.5, end: i * 0.5 + 0.4 }));
const say = ws => ws.map(w => w.word).join(' ');

test('um and uh are cut out', () => {
  assert.equal(say(dropFillers(seq('So, um, the best uh time Uhm is now'))), 'So, the best time is now');
});
test('a restarted line keeps only the last try', () => {
  assert.equal(say(removeRestarts(seq('the best time to buy the best time to buy is now'))), 'the best time to buy is now');
});
test('a restart after a stumble keeps the clean try', () => {
  assert.equal(say(removeRestarts(seq('most buyers forget most first-time buyers forget the numbers'))),
    'most first-time buyers forget the numbers');
});
test('normal speech is untouched', () => {
  const w = seq('get pre-approved know your budget and keep some cash');
  assert.deepEqual(removeRestarts(w), w);
});
test('a short repeat like "very very" is kept', () => {
  assert.equal(say(removeRestarts(seq('this is very very important'))), 'this is very very important');
});
test('kept words keep their timings', () => {
  const out = cleanWords(seq('um hello there'));
  assert.deepEqual(out[0], { word: 'hello', start: 0.5, end: 0.9 });
});
