// Which parts of the take to keep: every word (padded), joining pieces whose gap is short.
export function buildKeepRanges(words, duration, { maxGap = 0.35, pad = 0.12 } = {}) {
  if (!words.length) return [{ start: 0, end: duration }];
  const r = (x) => Math.round(x * 1e6) / 1e6;
  const out = [];
  for (const w of [...words].sort((a, b) => a.start - b.start)) {
    const s = r(Math.max(0, w.start - pad)), e = r(Math.min(duration, w.end + pad));
    const last = out[out.length - 1];
    if (last && s - last.end <= maxGap) last.end = Math.max(last.end, e);
    else out.push({ start: s, end: e });
  }
  return out;
}

// Map source-take times onto the cut reel's clock.
export function remapWords(words, ranges) {
  const out = [];
  let offset = 0;
  for (const rg of ranges) {
    for (const w of words) {
      if (w.start >= rg.start && w.start < rg.end) {
        out.push({ ...w, start: offset + (w.start - rg.start), end: offset + (Math.min(w.end, rg.end) - rg.start) });
      }
    }
    offset += rg.end - rg.start;
  }
  return out;
}

export const totalDuration = ranges => ranges.reduce((s, r) => s + (r.end - r.start), 0);
