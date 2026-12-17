import { remapWords, totalDuration } from './cutlist.js';
import { chunkCaptions } from './captions.js';

export const TITLE_SECONDS = 2.0;
export const ZOOM_SCALE = 1.12;

// Everything the renderer needs, on the cut reel's clock. `words` are in source-take time.
export function buildTimeline({ ranges, words, template, hook, broll = [] }) {
  const duration = Math.round(totalDuration(ranges) * 1000) / 1000;
  const captions = chunkCaptions(remapWords(words, ranges));
  const rolls = broll.filter(b => b.clip);
  const zooms = [];
  if (template.zoomPunch) {
    let t = 0;
    ranges.forEach((r, i) => {
      const z = { start: t, end: t + (r.end - r.start), scale: ZOOM_SCALE };
      t = z.end;
      if (i % 2 === 1 && rolls.every(b => z.end <= b.start || z.start >= b.end)) zooms.push(z);
    });
  }
  return { duration, ranges, captions, title: { text: hook || '', start: 0, end: TITLE_SECONDS }, broll: rolls, zooms };
}
