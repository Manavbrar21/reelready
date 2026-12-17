import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeWav } from '../app/js/lib/wav.js';

test('one second of 16 kHz mono is a 32 kB PCM16 WAV', async () => {
  const blob = encodeWav(new Float32Array(16000), 16000);
  assert.equal(blob.size, 44 + 32000);
  const head = new TextDecoder().decode(new Uint8Array(await blob.arrayBuffer()).slice(0, 12));
  assert.equal(head.slice(0, 4), 'RIFF');
  assert.equal(head.slice(8, 12), 'WAVE');
});
