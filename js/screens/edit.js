import { h, toast, errorBox } from '../lib/ui.js';
import { getTake, getScript, updateTake } from '../store.js';
import { transcribe, findBroll } from '../api.js';
import { planBroll } from '../lib/brollplan.js';
import { remapWords, totalDuration } from '../lib/cutlist.js';
import { takeToWav } from '../lib/wav.js';
import { scoreTake } from '../lib/takescore.js';
import { buildKeepRanges } from '../lib/cutlist.js';
import { buildTimeline } from '../lib/timeline.js';
import { TEMPLATES, templateById } from '../templates/index.js';
import { renderReel, unlockAudio, withTimeout, drawPreview, grabFrame } from '../render/renderer.js';
import { previewChunk, PREVIEW_TIME } from '../lib/captions.js';
import { cleanWords } from '../lib/cleanup.js';
import { shareOrDownload } from '../lib/share.js';
import { show } from '../main.js';

let controller = null, audioCtx = null;
export function leave() { controller?.abort(); controller = null; audioCtx?.close?.(); audioCtx = null; }

// A style card: a still of the person's own take drawn in that style.
function tile(t, selected, onPick, frame, hook, sample, framing) {
  const canvas = h('canvas', { width: 360, height: 640, class: 'tpl-canvas' });
  drawPreview(canvas, frame, t, hook, sample, PREVIEW_TIME, framing);
  return h('div', { class: 'tpl' + (selected ? ' selected' : ''), onclick: onPick },
    canvas, h('div', { class: 'name' }, (selected ? '✓ ' : '') + t.name));
}

export async function render(root, { takeId }) {
  const take = await getTake(takeId);
  if (!take) return show('script');
  const script = await getScript(take.scriptId);
  let tplId = localStorage.getItem('template') || TEMPLATES[0].id;
  let useBroll = localStorage.getItem('broll') !== 'off';
  let framing = localStorage.getItem('framing') || 'fill';

  const grid = h('div', { class: 'tpl-grid' });
  const hook = script?.hook || 'Your opening line shows here';
  const sample = previewChunk(script?.body || '');
  let frame = null;
  const drawGrid = () => {
    grid.innerHTML = '';
    TEMPLATES.forEach(t => grid.append(tile(t, t.id === tplId,
      () => { tplId = t.id; localStorage.setItem('template', t.id); drawGrid(); }, frame, hook, sample, framing)));
  };
  drawGrid();
  grabFrame(take.blob, 1).then(f => { frame = f; if (f) drawGrid(); });
  const brollToggle = h('input', { type: 'checkbox', style: 'width:auto;margin-right:10px' });
  brollToggle.checked = useBroll;
  brollToggle.onchange = () => { useBroll = brollToggle.checked; localStorage.setItem('broll', useBroll ? 'on' : 'off'); };
  const fullToggle = h('input', { type: 'checkbox', style: 'width:auto;margin-right:10px' });
  fullToggle.checked = framing === 'fit';
  fullToggle.onchange = () => { framing = fullToggle.checked ? 'fit' : 'fill'; localStorage.setItem('framing', framing); drawGrid(); };
  const status = h('div');
  const brollArea = h('div');
  const go = h('button', { class: 'btn', onclick: make }, '🎬 Make my reel');

  root.append(
    h('div', { class: 'topbar' }, h('h1', {}, 'Pick a style'),
      h('button', { class: 'icon-btn', onclick: () => show('takes', { scriptId: take.scriptId }) }, '✕')),
    h('p', { class: 'sub' }, 'We cut the pauses, add captions and a title for you.'),
    grid,
    h('label', { style: 'display:flex;align-items:center;margin-top:18px' }, fullToggle, 'Full view (show everything the camera saw, no crop)'),
    h('label', { style: 'display:flex;align-items:center;margin-top:18px' }, brollToggle, 'Add b-roll (short clips between your talking)'),
    brollArea, status, go);

  async function make() {
    // Unlock sound right inside the tap (iPhone rule), before any waiting.
    audioCtx?.close?.(); audioCtx = unlockAudio();
    go.disabled = true; go.hidden = true; status.innerHTML = '';
    const label = h('p', { class: 'muted' }), bar = h('div');
    status.append(label, h('div', { class: 'progress' }, bar));
    controller = new AbortController();
    try {
      let words = take.words;
      if (!words) {
        label.textContent = 'Listening to your take…';
        words = await transcribe(await takeToWav(take.blob));
        const text = [script?.hook, script?.body].filter(Boolean).join(' ');
        await updateTake(take.id, { words, score: scoreTake(text, words).score });
        take.words = words;
      }
      const duration = await videoDuration(take.blob);
      const spoken = cleanWords(words); // no "um"s, no false starts
      const ranges = buildKeepRanges(spoken, duration);
      const template = templateById(tplId);
      const broll = useBroll ? await prepareBroll({ words: spoken, ranges, template, label, area: brollArea, frame }) : [];
      brollArea.innerHTML = '';
      const timeline = buildTimeline({ ranges, words: spoken, template, hook: script?.hook || '', broll });
      timeline.framing = framing;
      label.textContent = 'Making your reel… keep the app open';
      const { blob, mimeType } = await renderReel(take, timeline, template, audioCtx,
        p => { bar.style.width = `${Math.round(p * 100)}%`; }, controller.signal);
      try { await updateTake(take.id, { reel: blob, reelMime: mimeType }); }
      catch (e) {
        // Phone full: don't throw the finished reel away.
        status.innerHTML = '';
        status.append(h('div', { class: 'error' }, h('p', {}, e.message),
          h('button', { class: 'btn small', onclick: () => shareOrDownload(blob, `reel.${mimeType.includes('webm') ? 'webm' : 'mp4'}`) }, 'Save reel to my phone')));
        go.disabled = false; go.hidden = false;
        return;
      }
      show('finish', { takeId: take.id });
    } catch (e) {
      status.innerHTML = '';
      status.append(errorBox(e.message || 'Something went wrong making the reel.', make));
      go.disabled = false; go.hidden = false;
    }
  }
}

const DEFAULT_BROLL_EVERY = 7;
let ownUrls = [];

// Find stock clips for each slot, then let the person swap or remove any before rendering.
async function prepareBroll({ words, ranges, template, label, area, frame }) {
  ownUrls.forEach(u => URL.revokeObjectURL(u)); ownUrls = [];
  const outWords = remapWords(words, ranges);
  const slots = planBroll(outWords, totalDuration(ranges), template.brollEvery || DEFAULT_BROLL_EVERY);
  if (!slots.length) return [];
  label.textContent = 'Finding b-roll…';
  let clips;
  try { clips = await findBroll(slots.map(s => s.text || 'business')); }
  catch { clips = slots.map(() => null); }
  const items = slots.map((s, i) => ({ ...s, clip: clips[i] || null }));
  const foundAny = items.some(it => it.clip);

  return new Promise(resolve => {
    const done = list => { audioCtx?.resume(); area.innerHTML = ''; resolve(list); };
    const youThumb = () => {
      const c = h('canvas', { width: 168, height: 300, class: 'slot-canvas' });
      if (frame?.videoWidth) {
        const ctx = c.getContext('2d'), vw = frame.videoWidth, vh = frame.videoHeight;
        const sc = Math.max(c.width / vw, c.height / vh);
        ctx.drawImage(frame, (c.width - vw * sc) / 2, (c.height - vh * sc) / 2, vw * sc, vh * sc);
      }
      return c;
    };
    const drawStrip = () => {
      area.innerHTML = '';
      const strip = h('div', { class: 'broll-strip' });
      items.forEach((it, i) => {
        const picker = h('input', { type: 'file', accept: 'video/*', hidden: true, onchange: () => {
          const f = picker.files[0]; if (!f) return;
          const url = URL.createObjectURL(f); ownUrls.push(url);
          it.clip = { id: 'own-' + i, src: url, duration: it.end - it.start }; drawStrip();
        } });
        const thumb = it.clip
          ? h('video', { src: it.clip.src + (it.clip.src.startsWith('blob:') ? '#t=0.5' : ''), muted: true, playsinline: true,
              preload: 'metadata', crossorigin: it.clip.src.startsWith('blob:') ? null : 'anonymous' })
          : youThumb();
        strip.append(h('div', { class: 'broll-slot' }, thumb,
          h('div', {}, `${Math.round(it.start)}s · ${it.clip ? 'clip' : 'you talking'}`),
          h('button', { class: 'chip', onclick: () => picker.click() }, it.clip ? 'Change' : '+ My video'),
          it.clip && h('button', { class: 'chip', onclick: () => { it.clip = null; drawStrip(); } }, 'Remove'), picker));
      });
      area.append(h('h2', {}, 'B-roll'),
        h('p', { class: 'muted' }, 'These are the moments where a short clip can cover you talking. Add a video from your phone (your office, a listing, your team) or leave it as you talking.'),
        strip, h('button', { class: 'btn', onclick: () => done(items) }, 'Make my reel'));
      area.scrollIntoView({ behavior: 'smooth' });
    };
    if (foundAny) { label.textContent = 'Check your b-roll'; return drawStrip(); }
    // Nothing found online: don't show an empty step, just offer their own clips.
    label.textContent = '';
    area.innerHTML = '';
    area.append(h('div', { class: 'card' },
      h('p', { style: 'margin:0 0 6px' }, 'Want to add your own clips?'),
      h('p', { class: 'muted', style: 'margin:0' }, 'Short videos from your phone (office, listing, team) between your talking make reels look more professional.'),
      h('div', { class: 'row', style: 'margin-top:12px' },
        h('button', { class: 'btn small secondary', onclick: drawStrip }, '+ Add my clips'),
        h('button', { class: 'btn small', onclick: () => done([]) }, 'Skip — make my reel'))));
    area.scrollIntoView({ behavior: 'smooth' });
  });
}

function videoDuration(blob) {
  return withTimeout(new Promise((res, rej) => {
    const v = document.createElement('video');
    const url = URL.createObjectURL(blob);
    v.preload = 'metadata';
    v.onloadedmetadata = () => {
      // Some recorders report Infinity until the end is sought.
      if (Number.isFinite(v.duration)) { URL.revokeObjectURL(url); return res(v.duration); }
      v.currentTime = 1e9;
      v.ontimeupdate = () => { v.ontimeupdate = null; URL.revokeObjectURL(url); res(v.duration); };
    };
    v.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Could not open this take.')); };
    v.src = url;
  }), 10000, 'Could not open this take. Try recording it again.');
}
