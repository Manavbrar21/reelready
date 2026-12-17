import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';

const env = (ai) => ({ ACCESS_CODE: 'secret', ALLOWED_ORIGIN: '*', AI: ai });
const wav = n => new Request('https://w.test/transcribe', {
  method: 'POST', headers: { 'Content-Type': 'audio/wav', 'X-Access-Code': 'secret' }, body: new Uint8Array(n)
});

test('/transcribe refuses audio over 10 MB', async () => {
  const r = await worker.fetch(wav(11 * 1024 * 1024), env({ run: async () => ({}) }));
  assert.equal(r.status, 413);
});

test('/transcribe returns words with timings', async () => {
  const ai = { run: async (model, input) => {
    assert.equal(model, '@cf/openai/whisper');
    assert.ok(Array.isArray(input.audio));
    return { text: 'hi', words: [{ word: 'hi', start: 0.1, end: 0.4 }] };
  } };
  const r = await worker.fetch(wav(100), env(ai));
  assert.deepEqual(await r.json(), { words: [{ word: 'hi', start: 0.1, end: 0.4 }] });
});

const realFetch = globalThis.fetch;
const env2 = { ACCESS_CODE: 'secret', ALLOWED_ORIGIN: '*', ANTHROPIC_API_KEY: 'k', PEXELS_API_KEY: 'p' };

test('/broll gives a clip per line and null where nothing was found', async () => {
  globalThis.fetch = async (url) => {
    url = String(url);
    if (url.includes('anthropic')) return new Response(JSON.stringify({ content: [{ type: 'text', text: '{"queries":["house keys","zzz nothing","city skyline"]}' }] }));
    const q = new URL(url).searchParams.get('query');
    const videos = q === 'zzz nothing' ? [] : [{ id: 7, duration: 9, video_files: [
      { link: 'https://videos.pexels.com/a-small.mp4', width: 540, height: 960 },
      { link: 'https://videos.pexels.com/a-hd.mp4', width: 1080, height: 1920 }] }];
    return new Response(JSON.stringify({ videos }));
  };
  try {
    const r = await worker.fetch(new Request('https://w.test/broll', { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Access-Code': 'secret' },
      body: JSON.stringify({ segments: ['a', 'b', 'c'] }) }), env2);
    const { clips } = await r.json();
    assert.equal(clips.length, 3);
    assert.equal(clips[1], null);
    assert.equal(clips[0].url, 'https://videos.pexels.com/a-hd.mp4');
  } finally { globalThis.fetch = realFetch; }
});

test('/media refuses other websites', async () => {
  const r = await worker.fetch(new Request('https://w.test/media?k=secret&u=' + encodeURIComponent('https://evil.com/x.mp4')), env2);
  assert.equal(r.status, 400);
});
