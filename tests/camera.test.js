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
