import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chunkCaptions } from '../app/js/lib/captions.js';

const seq = list => list.map((word, i) => ({ word, start: i * 0.4, end: i * 0.4 + 0.3 }));

test('captions break after punctuation and every 3 words', () => {
  const c = chunkCaptions(seq(['Buying', 'soon,', 'here', 'is', 'my', 'tip']));
  assert.deepEqual(c.map(x => x.words.length), [2, 3, 1]);
  assert.equal(c[0].text, 'Buying soon,');
  assert.equal(c[0].start, 0);
  assert.equal(c[0].end, 0.7);
});
test('a very long word stands alone', () => {
  const c = chunkCaptions(seq(['a', 'supercalifragilisticexpi', 'b']));
  assert.deepEqual(c.map(x => x.text), ['a', 'supercalifragilisticexpi', 'b']);
});
test('no words, no captions', () => assert.deepEqual(chunkCaptions([]), []));
