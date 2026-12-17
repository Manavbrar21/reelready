import { test } from 'node:test';
import assert from 'node:assert/strict';
import { positionAt } from '../app/js/lib/teleprompter.js';

test('prompter starts at the top', () => assert.equal(positionAt(0, 140, 140, 1000), 0));
test('prompter is halfway after half the words', () => assert.equal(positionAt(30, 140, 140, 1000), 500));
test('prompter stops at the end', () => assert.equal(positionAt(999, 140, 140, 1000), 1000));
test('empty script does not move', () => assert.equal(positionAt(10, 140, 0, 1000), 0));

import { spokenSeconds } from '../app/js/lib/teleprompter.js';
test('140 words take about 60 seconds at 140 wpm', () => assert.equal(spokenSeconds('word '.repeat(140)), 60));
test('empty script takes 0 seconds', () => assert.equal(spokenSeconds('  '), 0));
