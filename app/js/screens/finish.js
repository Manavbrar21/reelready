import { h, toast, errorBox } from '../lib/ui.js';
import { getTake, getProfile, updateTake } from '../store.js';
import { writeCaption } from '../api.js';
import { buildShareText, feedbackLink, emailLink, shareOrDownload } from '../lib/share.js';
import { STUDIO_WHATSAPP, STUDIO_EMAIL, APP_NAME } from '../config.js';
import { show } from '../main.js';

let reelUrl = null;
export function leave() { if (reelUrl) URL.revokeObjectURL(reelUrl); reelUrl = null; }

const ext = mime => (mime && mime.includes('webm') ? 'webm' : 'mp4');

export async function render(root, { takeId }) {
  const take = await getTake(takeId);
  if (!take?.reel) return show('edit', { takeId });
  const profile = await getProfile();
  reelUrl = URL.createObjectURL(take.reel);
  const stamp = new Date().toISOString().slice(0, 10);

  const captionArea = h('div');
  root.append(
    h('div', { class: 'topbar' }, h('h1', {}, 'Your reel is ready 🎉'),
      h('button', { class: 'icon-btn', onclick: () => show('script') }, '✕')),
    h('video', { class: 'reel-player', src: reelUrl, controls: true, playsinline: true, autoplay: true, muted: true }),
    h('button', { class: 'btn', onclick: async () => {
      const r = await shareOrDownload(take.reel, `reel-${stamp}.${ext(take.reelMime)}`);
      if (r === 'downloaded') toast('Saved to your downloads');
    } }, '⬇︎ Save / Share reel'),
    captionArea,
    h('button', { class: 'btn secondary', onclick: () => show('edit', { takeId }) }, 'Try another style'),
    h('button', { class: 'btn secondary', onclick: async () => {
      const r = await shareOrDownload(take.blob, `raw-take-${stamp}.${ext(take.mimeType)}`,
        `Raw take from ${profile.name} — please edit`);
      if (r === 'downloaded') toast('Raw take saved — send it to the studio');
    } }, '🎬 Send raw take to studio'),
    h('button', { class: 'btn secondary', onclick: () => {
      const msg = `${APP_NAME} feedback from ${profile.name}: `;
      if (STUDIO_WHATSAPP) location.href = feedbackLink(STUDIO_WHATSAPP, msg);
      else if (STUDIO_EMAIL) location.href = emailLink(STUDIO_EMAIL, `${APP_NAME} feedback`, msg);
      else toast('Feedback contact not set up yet');
    } }, '💬 Tell us what to fix'),
    h('button', { class: 'btn', onclick: () => show('script') }, '➕ Make another reel'));

  async function loadCaption() {
    captionArea.innerHTML = '';
    if (take.caption) return drawCaption(take.caption);
    captionArea.append(h('div', { class: 'spinner' }));
    try {
      const transcript = (take.words || []).map(w => w.word).join(' ');
      const c = await writeCaption({ niche: profile.niche, city: profile.city, transcript });
      await updateTake(take.id, { caption: c });
      take.caption = c;
      drawCaption(c);
    } catch (e) {
      captionArea.innerHTML = '';
      captionArea.append(errorBox('Caption: ' + e.message, loadCaption));
    }
  }

  function drawCaption(c) {
    captionArea.innerHTML = '';
    const text = buildShareText(c);
    captionArea.append(
      h('h2', {}, 'Caption & hashtags'),
      h('div', { class: 'card caption-box' }, text),
      h('button', { class: 'btn secondary', onclick: async () => {
        try { await navigator.clipboard.writeText(text); toast('Caption copied'); }
        catch { toast('Press and hold the caption to copy it'); }
      } }, '📋 Copy caption'),
      c.tip && h('p', { class: 'muted' }, '💡 ' + c.tip));
  }

  loadCaption();
}
