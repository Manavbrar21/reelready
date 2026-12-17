import { test } from 'node:test';
import assert from 'node:assert/strict';
import { friendlyAudioError } from '../app/js/lib/wav.js';

test('broken take audio gets a plain message', () => {
  assert.equal(friendlyAudioError(new DOMException('x', 'EncodingError')).message,
    "We couldn't hear this take. It may be too short or damaged — try recording it again.");
});
