import { test } from 'node:test';
import assert from 'node:assert/strict';
import { audioSchedule, withTimeout } from '../app/js/render/renderer.js';

test('audio plays each kept piece back to back', () => {
  assert.deepEqual(audioSchedule([{ start: 1, end: 3 }, { start: 5, end: 6.5 }]),
    [{ at: 0, offset: 1, duration: 2 }, { at: 2, offset: 5, duration: 1.5 }]);
});
test('a step that never finishes gives a plain error', async () => {
  await assert.rejects(withTimeout(new Promise(() => {}), 20, 'Took too long'), /Took too long/);
});
test('a step that finishes in time passes through', async () => {
  assert.equal(await withTimeout(Promise.resolve(7), 50, 'x'), 7);
});
