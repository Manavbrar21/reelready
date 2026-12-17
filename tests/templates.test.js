import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES } from '../app/js/templates/index.js';

test('there are 3 or 4 templates with unique ids', () => {
  assert.ok(TEMPLATES.length >= 3 && TEMPLATES.length <= 4);
  assert.equal(new Set(TEMPLATES.map(t => t.id)).size, TEMPLATES.length);
  assert.ok(TEMPLATES.some(t => t.id === 'bold-yellow'));
});
test('every template has all settings', () => {
  for (const t of TEMPLATES) {
    for (const k of ['font', 'size', 'color', 'highlight', 'stroke', 'position', 'uppercase']) assert.ok(k in t.caption, `${t.id} caption.${k}`);
    for (const k of ['bg', 'color', 'font']) assert.ok(k in t.title, `${t.id} title.${k}`);
    assert.equal(typeof t.brollEvery, 'number');
    assert.equal(typeof t.zoomPunch, 'boolean');
  }
});

test('every style punches in at cuts, by a sensible amount', () => {
  for (const t of TEMPLATES) {
    assert.equal(t.zoomPunch, true, t.id);
    assert.ok(t.zoomScale >= 1.05 && t.zoomScale <= 1.3, t.id);
  }
});
