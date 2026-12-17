import { askClaudeJson, UpstreamError } from './claude.js';
import { topicsPrompt, scriptPrompt, captionPrompt } from './prompts.js';
import { transcribe, broll, media } from './media.js';

function cors(env) {
  return {
    'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Access-Code',
    'Access-Control-Max-Age': '86400'
  };
}
export const json = (env, body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...cors(env) } });

const str = v => (typeof v === 'string' ? v.slice(0, 4000) : '');

async function claudeRoute(env, request, build, check) {
  const body = await request.json().catch(() => ({}));
  const { system, user } = build(body);
  const out = await askClaudeJson(env, system, user);
  if (!check(out)) throw new UpstreamError('Unexpected shape');
  return json(env, out);
}

export const routes = {
  'POST /topics': (req, env) => claudeRoute(env, req,
    b => topicsPrompt({ niche: str(b.niche), city: str(b.city) }),
    o => Array.isArray(o.topics)),
  'POST /script': (req, env) => claudeRoute(env, req,
    b => scriptPrompt({ niche: str(b.niche), city: str(b.city), topic: str(b.topic) }),
    o => Array.isArray(o.hooks) && o.hooks.length >= 3 && typeof o.body === 'string'),
  'POST /caption': (req, env) => claudeRoute(env, req,
    b => captionPrompt({ niche: str(b.niche), city: str(b.city), transcript: str(b.transcript) }),
    o => typeof o.caption === 'string' && Array.isArray(o.hashtags)),
  'POST /transcribe': (req, env) => transcribe(req, env, json),
  'POST /broll': (req, env) => broll(req, env, json),
  'GET /media': (req, env, url) => media(req, env, url)
};

function accessOk(request, env, url) {
  const code = request.headers.get('X-Access-Code') || url.searchParams.get('k');
  return !!env.ACCESS_CODE && code === env.ACCESS_CODE;
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env) });
    const url = new URL(request.url);
    if (!accessOk(request, env, url)) return json(env, { error: 'Access code is wrong' }, 401);
    const handler = routes[`${request.method} ${url.pathname}`];
    if (!handler) return json(env, { error: 'Not found' }, 404);
    try {
      return await handler(request, env, url);
    } catch (e) {
      if (e instanceof UpstreamError) return json(env, { error: e.message }, 502);
      return json(env, { error: 'Server error' }, 500);
    }
  }
};
