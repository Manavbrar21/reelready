// Group words into short on-screen caption chunks.
export function chunkCaptions(words, { maxWords = 3, maxChars = 18 } = {}) {
  const chunks = [];
  let cur = [];
  const flush = () => {
    if (!cur.length) return;
    chunks.push({ text: cur.map(w => w.word).join(' '), start: cur[0].start, end: cur[cur.length - 1].end, words: cur });
    cur = [];
  };
  for (const w of words) {
    const text = cur.map(x => x.word).concat(w.word).join(' ');
    if (cur.length && (cur.length >= maxWords || text.length > maxChars)) flush();
    cur.push(w);
    if (/[.,?!]$/.test(w.word)) flush();
  }
  flush();
  return chunks;
}
