export const MODEL = 'claude-sonnet-5-5';

export class UpstreamError extends Error {}

// Ask Claude for a JSON object and parse it.
export async function askClaudeJson(env, system, user, maxTokens = 1200) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: maxTokens,
      system: system + '\n\nReply with ONLY a JSON object, no other text.',
      messages: [{ role: 'user', content: user }]
    })
  });
  if (!res.ok) throw new UpstreamError(`Claude API ${res.status}`);
  const data = await res.json();
  const text = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  const start = text.indexOf('{'), end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new UpstreamError('Claude did not return JSON');
  try { return JSON.parse(text.slice(start, end + 1)); }
  catch { throw new UpstreamError('Claude returned broken JSON'); }
}
