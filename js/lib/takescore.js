const norm = s => s.toLowerCase().replace(/[^\p{L}\p{N}']+/gu, ' ').trim().split(/\s+/).filter(Boolean);

function lcs(a, b) {
  const prev = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    let diag = 0;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = a[i - 1] === b[j - 1] ? diag + 1 : Math.max(prev[j], prev[j - 1]);
      diag = tmp;
    }
  }
  return prev[b.length];
}

export const LONG_PAUSE = 1.2;

// How well a take matches the script: coverage of script words said in order, minus long pauses.
export function scoreTake(scriptText, words) {
  const script = norm(scriptText);
  const said = norm(words.map(w => w.word).join(' '));
  if (!script.length || !said.length) return { score: 0, coverage: 0, longPauses: 0 };
  const coverage = Math.round((lcs(script, said) / script.length) * 100) / 100;
  let longPauses = 0;
  for (let i = 1; i < words.length; i++) if (words[i].start - words[i - 1].end > LONG_PAUSE) longPauses++;
  const score = Math.max(0, Math.min(100, Math.round(coverage * 100 - 5 * longPauses)));
  return { score, coverage, longPauses };
}

export function pickBest(takes) {
  const scored = takes.filter(t => typeof t.score === 'number');
  if (!scored.length) return null;
  return scored.reduce((best, t) =>
    t.score > best.score || (t.score === best.score && t.createdAt > best.createdAt) ? t : best).id;
}
