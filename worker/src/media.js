import { askClaudeJson } from './claude.js';
import { brollPrompt } from './prompts.js';
export const MAX_AUDIO = 10 * 1024 * 1024;

export async function transcribe(request, env, json) {
  const buf = new Uint8Array(await request.arrayBuffer());
  if (buf.byteLength > MAX_AUDIO) return json(env, { error: 'Audio too large' }, 413);
  const out = await env.AI.run('@cf/openai/whisper', { audio: [...buf] });
  const words = (out.words || []).map(w => ({ word: String(w.word).trim(), start: +w.start, end: +w.end }));
  return json(env, { words });
}


const ALLOWED_MEDIA_HOSTS = ['videos.pexels.com', 'player.vimeo.com'];

function bestFile(files) {
  const portrait = files.filter(f => f.height >= f.width);
  const pool = portrait.length ? portrait : files;
  return pool.reduce((best, f) => (!best || Math.abs(f.width - 1080) < Math.abs(best.width - 1080) ? f : best), null);
}

async function searchPexels(env, query) {
  const u = new URL('https://api.pexels.com/videos/search');
  u.searchParams.set('query', query);
  u.searchParams.set('orientation', 'portrait');
  u.searchParams.set('per_page', '5');
  const res = await fetch(u, { headers: { Authorization: env.PEXELS_API_KEY } });
  if (!res.ok) return null;
  const { videos = [] } = await res.json();
  for (const v of videos) {
    const f = bestFile(v.video_files || []);
    if (f) return { id: String(v.id), url: f.link, duration: v.duration };
  }
  return null;
}

export async function broll(request, env, json) {
  const { segments = [] } = await request.json().catch(() => ({}));
  const list = segments.slice(0, 12).map(s => String(s).slice(0, 300));
  if (!list.length) return json(env, { clips: [] });
  let queries = list;
  try {
    const { system, user } = brollPrompt(list);
    const out = await askClaudeJson(env, system, user, 400);
    if (Array.isArray(out.queries) && out.queries.length === list.length) queries = out.queries;
  } catch { /* fall back to the spoken words */ }
  const clips = await Promise.all(queries.map(q => searchPexels(env, String(q)).catch(() => null)));
  return json(env, { clips });
}

export async function media(request, env, url) {
  let target;
  try { target = new URL(url.searchParams.get('u')); } catch { target = null; }
  if (!target || target.protocol !== 'https:' || !ALLOWED_MEDIA_HOSTS.includes(target.hostname)) {
    return new Response('Bad media address', { status: 400, headers: { 'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*' } });
  }
  const range = request.headers.get('Range');
  const upstream = await fetch(target, { headers: range ? { Range: range } : {} });
  const headers = new Headers(upstream.headers);
  headers.set('Access-Control-Allow-Origin', env.ALLOWED_ORIGIN || '*');
  headers.set('Cache-Control', 'public, max-age=86400');
  return new Response(upstream.body, { status: upstream.status, headers });
}
