// How far (px) the script should have scrolled after elapsedSec at a given speaking pace.
export function positionAt(elapsedSec, wpm, totalWords, totalHeightPx) {
  if (!totalWords || totalWords <= 0) return 0;
  const wordsSpoken = (elapsedSec * wpm) / 60;
  return Math.min(totalHeightPx, Math.max(0, (wordsSpoken / totalWords) * totalHeightPx));
}
export const countWords = text => (text.trim().match(/\S+/g) || []).length;
export const spokenSeconds = (text, wpm = 140) => Math.round((countWords(text) / wpm) * 60);
