import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTimeline } from '../app/js/lib/timeline.js';
import { TEMPLATES } from '../app/js/templates/index.js';

const punchy = TEMPLATES.find(t => t.zoomPunch);

test('silent take: no captions, full length', () => {
  const t = buildTimeline({ ranges: [{ start: 0, end: 8 }], words: [], template: punchy, hook: 'Hi', broll: [] });
  assert.deepEqual(t.captions, []);
  assert.equal(t.duration, 8);
  assert.deepEqual(t.title, { text: 'Hi', start: 0, end: 2 });
});
test('zooms never overlap b-roll', () => {
  const ranges = [0, 2, 4, 6, 8, 10].map(s => ({ start: s, end: s + 1.5 }));
  const broll = [{ start: 1.5, end: 3.5, clip: { id: 'x', src: 'u' } }];
  const t = buildTimeline({ ranges, words: [], template: punchy, hook: '', broll });
  assert.ok(t.zooms.length > 0);
  for (const z of t.zooms) for (const b of t.broll) assert.ok(z.end <= b.start || z.start >= b.end);
});
test('a b-roll slot with no clip shows the talking head', () => {
  const t = buildTimeline({ ranges: [{ start: 0, end: 10 }], words: [], template: punchy, hook: '',
    broll: [{ start: 3, end: 5, clip: null }, { start: 6, end: 8, clip: { id: 'y', src: 'u' } }] });
  assert.equal(t.broll.length, 1);
  assert.equal(t.broll[0].start, 6);
});

const clean = TEMPLATES.find(t => t.id === 'clean-pro');
test('every cut switches framing: normal, punch in, normal', () => {
  const ranges = [{ start: 0, end: 2 }, { start: 3, end: 5 }, { start: 6, end: 8 }];
  const t = buildTimeline({ ranges, words: [], template: clean, hook: '', broll: [] });
  assert.equal(t.zooms.length, 1);
  assert.equal(t.zooms[0].start, 2);
  assert.equal(t.zooms[0].end, 4);
  assert.equal(t.shots.length, 3);
});
test('a long take with no cuts still punches in at sentence breaks', () => {
  const words = [];
  for (let i = 0; i < 24; i++) words.push({ word: (i === 7 || i === 15) ? 'end.' : 'word', start: i * 0.5, end: i * 0.5 + 0.4 });
  const t = buildTimeline({ ranges: [{ start: 0, end: 12 }], words, template: clean, hook: '', broll: [] });
  assert.equal(t.shots.length, 3);
  assert.equal(t.zooms.length, 1);
  assert.equal(t.zooms[0].start, 4);
});
