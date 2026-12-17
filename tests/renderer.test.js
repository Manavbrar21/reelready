import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickMimeType } from '../app/js/render/renderer.js';

test('falls back to WebM when MP4 is not available', () =>
  assert.equal(pickMimeType(t => t === 'video/webm'), 'video/webm'));
test('prefers MP4 with H.264 (avc3, safe across cuts) when available', () =>
  assert.equal(pickMimeType(() => true), 'video/mp4;codecs=avc3,mp4a.40.2'));
test('explains when the phone cannot save video', () =>
  assert.throws(() => pickMimeType(() => false), /This phone can't save video from the browser/));
