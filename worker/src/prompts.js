const BASE = `You write short vertical-video (Instagram Reels / TikTok / YouTube Shorts) talking-head scripts
for small business owners and professionals who film themselves on a phone.
Rules:
- Spoken, natural, first person, simple words. Sounds like a real person, not an ad.
- One idea per video. No stage directions, no emojis, no hashtags inside the script.
- Use the city for local relevance when it fits.
- Never promise financial, legal, tax or medical outcomes; no specific rates or guarantees.
- End with one simple call to action (follow, comment a word, or DM).`;

export function topicsPrompt({ niche, city }) {
  return {
    system: BASE,
    user: `Niche: ${niche}\nCity: ${city}\nSuggest 5 reel topics this person could film this week that their local audience would care about. Each under 10 words.\nJSON shape: {"topics": ["...", "...", "...", "...", "..."]}`
  };
}

export function scriptPrompt({ niche, city, topic }) {
  return {
    system: BASE,
    user: `Niche: ${niche}\nCity: ${city}\nTopic: ${topic}
Write 3 different hook lines (the first sentence, under 15 words each, must stop the scroll: a bold claim, a question, or a common mistake),
and one script body of 75 to 110 words (about 30-45 seconds spoken) that follows any of the hooks without repeating it.
JSON shape: {"hooks": ["...", "...", "..."], "body": "..."}`
  };
}

export function captionPrompt({ niche, city, transcript }) {
  return {
    system: BASE,
    user: `Niche: ${niche}\nCity: ${city}\nWhat they said in the reel:\n"""${transcript}"""
Write the post caption for Instagram/TikTok: first line is a hook that works when cut off by "...more", 2-4 short lines total, ends with a call to action.
Give 8-15 hashtags mixing local (city), niche, and broad ones, no # symbol.
Give one short posting tip (best time or what to reply in comments).
JSON shape: {"caption": "...", "hashtags": ["..."], "tip": "..."}`
  };
}

export function brollPrompt(segments) {
  return {
    system: 'You pick stock video search terms for b-roll in short vertical videos.',
    user: `For each numbered line of speech, give a 2-4 word stock video search phrase showing something visual and literal (people, places, objects), no abstract words.
${segments.map((s, i) => `${i + 1}. ${s}`).join('\n')}
JSON shape: {"queries": ["...", ...]} with exactly ${segments.length} items in the same order.`
  };
}
