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

// A sample caption for the style cards: first 3 words, middle one highlighted at PREVIEW_TIME.
export const PREVIEW_TIME = 0.6;
export function previewChunk(text) {
  const list = (text.trim().match(/\S+/g) || ['Your', 'words', 'here']).slice(0, 3);
  const words = list.map((word, i) => ({ word, start: i * 0.5, end: i * 0.5 + 0.45 }));
  return { text: list.join(' '), start: 0, end: 1.5, words };
}
