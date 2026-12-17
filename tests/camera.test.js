import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cameraErrorMessage } from '../app/js/lib/camera.js';

test('permission denied explains how to allow camera', () =>
  assert.match(cameraErrorMessage('NotAllowedError'), /allow camera/));
test('missing camera mentions the front camera', () =>
  assert.match(cameraErrorMessage('NotFoundError'), /front camera/));
test('unknown errors get a general message', () =>
  assert.match(cameraErrorMessage('WeirdError'), /Something went wrong opening the camera/));

import { widestZoom } from '../app/js/lib/camera.js';
test('picks the widest zoom the camera allows', () => assert.equal(widestZoom({ zoom: { min: 1, max: 5 } }), 1));
test('no zoom control means leave the camera alone', () => assert.equal(widestZoom({}), null));

import { cameraConstraints } from '../app/js/lib/camera.js';
test('first try uses the settings that worked on iPhone (portrait HD)', () => {
  const c = cameraConstraints(0);
  assert.deepEqual(c.video, { facingMode: 'user', width: { ideal: 1080 }, height: { ideal: 1920 } });
});
test('fallback asks only for the front camera, nothing else', () => {
  assert.deepEqual(cameraConstraints(1).video, { facingMode: 'user' });
});
test('there is no third try', () => assert.equal(cameraConstraints(2), null));

import { cameraStatus } from '../app/js/lib/camera.js';
test('status shows size when the picture is live', () => {
  assert.equal(cameraStatus({ track: 'live', muted: false, w: 1080, h: 1920, ready: 4 }), 'camera 1080×1920');
});
test('status explains a black picture', () => {
  assert.equal(cameraStatus({ track: 'live', muted: true, w: 0, h: 0, ready: 0 }), 'no picture: camera paused by the phone (track live, muted, video 0×0, ready 0)');
  assert.equal(cameraStatus({ track: 'ended', muted: false, w: 0, h: 0, ready: 0 }), 'no picture: camera was closed (track ended, video 0×0, ready 0)');
  assert.equal(cameraStatus({ track: 'live', muted: false, w: 0, h: 0, ready: 0 }), 'no picture yet (track live, video 0×0, ready 0)');
});

test('wide view asks for the full squarer (3:4) camera picture', () => {
  assert.deepEqual(cameraConstraints(0, true).video, { facingMode: 'user', width: { ideal: 1440 }, height: { ideal: 1920 } });
});

import { bestPortrait, PORTRAIT_SHAPES } from '../app/js/lib/camera.js';
test('picks the widest picture that is still vertical', () => {
  assert.equal(bestPortrait([{ w: 1440, h: 1920 }, { w: 1080, h: 1440 }, { w: 1080, h: 1920 }]), 0);
});
test('never picks a horizontal picture', () => {
  assert.equal(bestPortrait([{ w: 1920, h: 1440 }, { w: 1080, h: 1920 }]), 1);
});
test('no vertical option means none', () => {
  assert.equal(bestPortrait([{ w: 1920, h: 1440 }, { w: 0, h: 0 }]), null);
});
test('the last shape tried is the vertical HD one known to work on iPhone', () => {
  assert.deepEqual(PORTRAIT_SHAPES.at(-1), { width: { ideal: 1080 }, height: { ideal: 1920 } });
});
