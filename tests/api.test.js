import 'fake-indexeddb/auto';
import { test, before, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { saveProfile } from '../app/js/store.js';
import { generateScript, ApiError } from '../app/js/api.js';

const realFetch = globalThis.fetch;
before(() => saveProfile({ name: 'S', niche: 'Realtor', city: 'Calgary', accessCode: 'secret' }));
afterEach(() => { globalThis.fetch = realFetch; });

test('sends the access code and returns the script', async () => {
  let sent;
  globalThis.fetch = async (url, opts) => { sent = opts; return new Response(JSON.stringify({ hooks: ['a','b','c'], body: 'x' })); };
  const r = await generateScript({ niche: 'Realtor', city: 'Calgary', topic: 't' });
  assert.equal(sent.headers['X-Access-Code'], 'secret');
  assert.equal(r.body, 'x');
});

test('401 explains the access code is wrong', async () => {
  globalThis.fetch = async () => new Response('{"error":"x"}', { status: 401 });
  await assert.rejects(generateScript({}), e => e instanceof ApiError && e.message === 'Access code is wrong — check it in Settings.');
});

test('offline explains the server cannot be reached', async () => {
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(generateScript({}), e => e.message === "Can't reach the server. Check your internet and try again.");
});

test('server error asks to try again', async () => {
  globalThis.fetch = async () => new Response('{}', { status: 502 });
  await assert.rejects(generateScript({}), e => e.status === 502 && e.message === 'The server had a problem. Please try again.');
});

test('a request that takes too long asks to try again', async () => {
  globalThis.fetch = async () => { throw new DOMException('timed out', 'TimeoutError'); };
  await assert.rejects(generateScript({}), e => e.message === 'The server took too long. Please try again.');
});
