import { WORKER_URL } from './config.js';
import { getProfile } from './store.js';

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function messageFor(status) {
  if (status === 401) return 'Access code is wrong — check it in Settings.';
  if (status === 413) return 'That take is too long to check. Try a shorter take.';
  return 'The server had a problem. Please try again.';
}

async function call(path, { body, raw, contentType, timeoutMs = 60000 } = {}) {
  const profile = await getProfile();
  let res;
  try {
    res = await fetch(WORKER_URL + path, {
      method: 'POST',
      headers: { 'Content-Type': contentType || 'application/json', 'X-Access-Code': profile?.accessCode || '' },
      body: raw ?? JSON.stringify(body || {}),
      signal: AbortSignal.timeout?.(timeoutMs)
    });
  } catch (e) {
    if (e?.name === 'TimeoutError' || e?.name === 'AbortError') throw new ApiError(0, 'The server took too long. Please try again.');
    throw new ApiError(0, "Can't reach the server. Check your internet and try again.");
  }
  if (!res.ok) throw new ApiError(res.status, messageFor(res.status));
  return res.json();
}

export const suggestTopics = async ({ niche, city }) => (await call('/topics', { body: { niche, city } })).topics;
export const generateScript = ({ niche, city, topic }) => call('/script', { body: { niche, city, topic } });
export const writeCaption = ({ niche, city, transcript }) => call('/caption', { body: { niche, city, transcript } });
export const transcribe = async wavBlob => (await call('/transcribe', { raw: wavBlob, contentType: 'audio/wav', timeoutMs: 90000 })).words;
export async function findBroll(segments) {
  const profile = await getProfile();
  const { clips } = await call('/broll', { body: { segments } });
  // <video> can't send headers, so the access code rides on the media URL.
  return clips.map(c => c && { ...c, src: `${WORKER_URL}/media?u=${encodeURIComponent(c.url)}&k=${encodeURIComponent(profile?.accessCode || '')}` });
}
