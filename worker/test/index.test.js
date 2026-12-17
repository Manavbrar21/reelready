import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';

const env = { ACCESS_CODE: 'secret', ANTHROPIC_API_KEY: 'k', PEXELS_API_KEY: 'p', ALLOWED_ORIGIN: '*' };
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

const post = (path, body, code = 'secret') => new Request('https://w.test' + path, {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Access-Code': code }, body: JSON.stringify(body)
});
const claudeReplies = text => {
  globalThis.fetch = async () => new Response(JSON.stringify({ content: [{ type: 'text', text }] }), { status: 200 });
};

test('wrong access code is refused', async () => {
  const r = await worker.fetch(post('/script', {}, 'nope'), env);
  assert.equal(r.status, 401);
  assert.deepEqual(await r.json(), { error: 'Access code is wrong' });
});

test('/script returns three hooks and a body', async () => {
  claudeReplies(JSON.stringify({ hooks: ['a', 'b', 'c'], body: 'Hello Calgary' }));
  const r = await worker.fetch(post('/script', { niche: 'Realtor', city: 'Calgary', topic: 'rates' }), env);
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.hooks.length, 3);
  assert.equal(typeof j.body, 'string');
});

test('/script survives Claude wrapping JSON in a code fence', async () => {
  claudeReplies('```json\n{"hooks":["a","b","c"],"body":"x"}\n```');
  const r = await worker.fetch(post('/script', { niche: 'Realtor', city: 'Calgary', topic: 'rates' }), env);
  assert.equal(r.status, 200);
});

test('Claude replying with non-JSON gives 502', async () => {
  claudeReplies('sorry, no');
  const r = await worker.fetch(post('/script', { niche: 'Realtor', city: 'Calgary', topic: 'x' }), env);
  assert.equal(r.status, 502);
  assert.ok((await r.json()).error);
});

test('/topics and /caption return their shapes', async () => {
  claudeReplies(JSON.stringify({ topics: ['1', '2', '3', '4', '5'] }));
  assert.equal((await (await worker.fetch(post('/topics', { niche: 'R', city: 'C' }), env)).json()).topics.length, 5);
  claudeReplies(JSON.stringify({ caption: 'c', hashtags: ['a'], tip: 't' }));
  const c = await (await worker.fetch(post('/caption', { niche: 'R', city: 'C', transcript: 'hi' }), env)).json();
  assert.equal(c.caption, 'c');
});

test('unknown route is 404', async () => {
  assert.equal((await worker.fetch(post('/nope', {}), env)).status, 404);
});

test('preflight allows the access code header', async () => {
  const r = await worker.fetch(new Request('https://w.test/script', { method: 'OPTIONS' }), env);
  assert.equal(r.status, 204);
  assert.match(r.headers.get('Access-Control-Allow-Headers'), /X-Access-Code/);
});
