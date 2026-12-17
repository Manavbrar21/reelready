// Where b-roll goes on the cut reel, and what's being said there (to search for matching clips).
export function planBroll(words, duration, every, { clipLen = 2.0, skipFirst = 3.0, skipLast = 2.0 } = {}) {
  if (!every || every <= 0) return [];
  const slots = [];
  for (let s = skipFirst; s + clipLen <= duration - skipLast + 1e-9; s += every) {
    const e = s + clipLen;
    const text = words.filter(w => w.start >= s && w.start < e).map(w => w.word).join(' ');
    slots.push({ start: s, end: e, text });
  }
  return slots;
}
