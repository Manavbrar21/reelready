// Editor clean-up on the spoken words, before cutting: no "um"s, no false starts.
const norm = w => w.toLowerCase().replace(/[^\p{L}\p{N}'-]+/gu, '');
const FILLERS = new Set(['um', 'umm', 'uh', 'uhh', 'uhm', 'erm', 'er', 'ah', 'hmm', 'mm']);

export const dropFillers = words => words.filter(w => !FILLERS.has(norm(w.word)));

// When someone stumbles and starts a line again, keep only the last attempt.
// A false start: words i..j-1, where word j repeats word i and most of i..j-1 is said again right after.
export function removeRestarts(words, { minLen = 3, maxLen = 12, match = 0.75 } = {}) {
  const n = words.map(w => norm(w.word));
  const drop = new Array(words.length).fill(false);
  for (let i = 0; i < n.length; i++) {
    for (let j = i + minLen; j <= Math.min(i + maxLen, n.length - 1); j++) {
      if (n[j] !== n[i]) continue;
      const seg = n.slice(i, j), follow = n.slice(j, j + seg.length * 2);
      let p = 0, hits = 0;
      for (const w of seg) { const k = follow.indexOf(w, p); if (k >= 0) { hits++; p = k + 1; } }
      if (hits / seg.length >= match) {
        for (let k = i; k < j; k++) drop[k] = true;
        i = j - 1;
        break;
      }
    }
  }
  return words.filter((_, k) => !drop[k]);
}

export const cleanWords = words => removeRestarts(dropFillers(words));
