import { remapWords, totalDuration } from './cutlist.js';
import { chunkCaptions } from './captions.js';

export const TITLE_SECONDS = 2.0;
export const PUSH = 0.025; // slow push-in over each shot, so the picture never feels frozen

// Shots on the cut reel: every cut starts a new shot; long stretches also break at sentence ends.
export function planShots(ranges, outWords, { minShot = 2.5 } = {}) {
  const shots = [];
  let t = 0;
  for (const r of ranges) {
    const start = t, end = t + (r.end - r.start);
    let s = start;
    for (let i = 0; i < outWords.length - 1; i++) {
      const w = outWords[i], next = outWords[i + 1];
      if (w.end <= s || next.start >= end) continue;
      if (/[.?!]$/.test(w.word) && next.start - s >= minShot && end - next.start >= 1.5) {
        shots.push({ start: s, end: next.start }); s = next.start;
      }
    }
    shots.push({ start: s, end });
    t = end;
  }
  return shots.map(x => ({ start: round(x.start), end: round(x.end) }));
}
const round = x => Math.round(x * 1000) / 1000;

// Everything the renderer needs, on the cut reel's clock. `words` are in source-take time.
export function buildTimeline({ ranges, words, template, hook, broll = [] }) {
  const duration = round(totalDuration(ranges));
  const outWords = remapWords(words, ranges);
  const captions = chunkCaptions(outWords);
  const rolls = broll.filter(b => b.clip);
  const shots = planShots(ranges, outWords);
  // Alternate framing like an editor: normal, punch in, normal, punch in…
  const zooms = template.zoomPunch
    ? shots.filter((s, i) => i % 2 === 1)
        .filter(z => rolls.every(b => z.end <= b.start || z.start >= b.end))
        .map(z => ({ ...z, scale: template.zoomScale || 1.12 }))
    : [];
  return { duration, ranges, captions, title: { text: hook || '', start: 0, end: TITLE_SECONDS }, broll: rolls, zooms, shots };
}
