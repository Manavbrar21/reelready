import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cameraErrorMessage } from '../app/js/lib/camera.js';

test('permission denied explains how to allow camera', () =>
  assert.match(cameraErrorMessage('NotAllowedError'), /allow camera/));
test('missing camera mentions the front camera', () =>
  assert.match(cameraErrorMessage('NotFoundError'), /front camera/));
test('unknown errors get a general message', () =>
  assert.match(cameraErrorMessage('WeirdError'), /Something went wrong opening the camera/));
