import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('manifest makes the app installable full screen', () => {
  const m = JSON.parse(readFileSync(new URL('../app/manifest.webmanifest', import.meta.url)));
  assert.equal(m.display, 'standalone');
  assert.equal(m.orientation, 'portrait');
  assert.equal(m.start_url, './');
  assert.ok(m.icons.some(i => i.sizes === '512x512'));
});
