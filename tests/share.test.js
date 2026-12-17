import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildShareText, feedbackLink } from '../app/js/lib/share.js';

test('hashtags get one # and no spaces', () => {
  assert.equal(buildShareText({ caption: 'Hi there', hashtags: ['real estate', '#Calgary'] }), 'Hi there\n\n#realestate #Calgary');
});
test('no hashtags, just the caption', () => assert.equal(buildShareText({ caption: 'Hi', hashtags: [] }), 'Hi'));
test('WhatsApp link uses digits only', () => {
  assert.equal(feedbackLink('+1 (403) 555-0100', 'Hi'), 'https://wa.me/14035550100?text=Hi');
});
test('message is URL-encoded', () => assert.equal(feedbackLink('1', 'a b&c'), 'https://wa.me/1?text=a%20b%26c'));
