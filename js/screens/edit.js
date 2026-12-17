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
import { renderReel, unlockAudio, withTimeout } from '../render/renderer.js';
import { shareOrDownload } from '../lib/share.js';
import { show } from '../main.js';

let controller = null, audioCtx = null;
export function leave() { controller?.abort(); controller = null; audioCtx?.close?.(); audioCtx = null; }

function tile(t, selected, onPick) {
  const c = t.caption;
  const sample = h('div', { style: `font:${c.font.replace(/\d+px/, '20px')};color:${c.color};text-align:center;` +
    `${c.position === 'center' ? 'margin-bottom:40%;' : ''}-webkit-text-stroke:1px ${c.stroke};` },
    c.uppercase ? 'YOUR ' : 'Your ', h('span', { style: `color:${c.highlight}` }, c.uppercase ? 'WORDS' : 'words'));
  const el = h('div', { class: 'tpl' + (selected ? ' selected' : ''), onclick: onPick,
    style: 'background:linear-gradient(#3a3a44,#16161b)' },
    h('div', { class: 'name' }, t.name),
    h('div', { style: `position:absolute;top:30px;left:10px;right:10px;padding:6px;border-radius:8px;background:${t.title.bg};` +
      `color:${t.title.color};font:${t.title.font.replace(/\d+px/, '13px')};text-align:center` }, 'Hook title'),
    sample);
  return el;
}

export async function render(root, { takeId }) {
  const take = await getTake(takeId);
  if (!take) return show('script');
  const script = await getScript(take.scriptId);
  let tplId = localStorage.getItem('template') || TEMPLATES[0].id;
  let useBroll = localStorage.getItem('broll') !== 'off';

  const grid = h('div', { class: 'tpl-grid' });
  const drawGrid = () => {
    grid.innerHTML = '';
    TEMPLATES.forEach(t => grid.append(tile(t, t.id === tplId, () => { tplId = t.id; localStorage.setItem('template', t.id); drawGrid(); })));
  };
  drawGrid();
  const brollToggle = h('input', { type: 'checkbox', style: 'width:auto;margin-right:10px' });
  brollToggle.checked = useBroll;
  brollToggle.onchange = () => { useBroll = brollToggle.checked; localStorage.setItem('broll', useBroll ? 'on' : 'off'); };
  const status = h('div');
  const brollArea = h('div');
  const go = h('button', { class: 'btn', onclick: make }, '🎬 Make my reel');

  root.append(
    h('div', { class: 'topbar' }, h('h1', {}, 'Pick a style'),
      h('button', { class: 'icon-btn', onclick: () => show('takes', { scriptId: take.scriptId }) }, '✕')),
    h('p', { class: 'sub' }, 'We cut the pauses, add captions and a title for you.'),
    grid,
    h('label', { style: 'display:flex;align-items:center;margin-top:18px' }, brollToggle, 'Add b-roll clips'),
    brollArea, status, go);

  async function make() {
    // Unlock sound right inside the tap (iPhone rule), before any waiting.
    audioCtx?.close?.(); audioCtx = unlockAudio();
    go.disabled = true; status.innerHTML = '';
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
      const ranges = buildKeepRanges(words, duration);
      const template = templateById(tplId);
      const broll = useBroll ? await prepareBroll({ words, ranges, template, label, area: brollArea }) : [];
      brollArea.innerHTML = '';
      const timeline = buildTimeline({ ranges, words, template, hook: script?.hook || '', broll });
      label.textContent = 'Making your reel… keep the app open';
      const { blob, mimeType } = await renderReel(take, timeline, template, audioCtx,
        p => { bar.style.width = `${Math.round(p * 100)}%`; }, controller.signal);
      try { await updateTake(take.id, { reel: blob, reelMime: mimeType }); }
      catch (e) {
        // Phone full: don't throw the finished reel away.
        status.innerHTML = '';
        status.append(h('div', { class: 'error' }, h('p', {}, e.message),
          h('button', { class: 'btn small', onclick: () => shareOrDownload(blob, `reel.${mimeType.includes('webm') ? 'webm' : 'mp4'}`) }, 'Save reel to my phone')));
        go.disabled = false;
        return;
      }
      show('finish', { takeId: take.id });
    } catch (e) {
      status.innerHTML = '';
      status.append(errorBox(e.message || 'Something went wrong making the reel.', make));
      go.disabled = false;
    }
  }
}

const DEFAULT_BROLL_EVERY = 7;
let ownUrls = [];

// Find stock clips for each slot, then let the person swap or remove any before rendering.
async function prepareBroll({ words, ranges, template, label, area }) {
  ownUrls.forEach(u => URL.revokeObjectURL(u)); ownUrls = [];
  const outWords = remapWords(words, ranges);
  const slots = planBroll(outWords, totalDuration(ranges), template.brollEvery || DEFAULT_BROLL_EVERY);
  if (!slots.length) return [];
  label.textContent = 'Finding b-roll…';
  let clips;
  try { clips = await findBroll(slots.map(s => s.text || 'business')); }
  catch (e) { toast('No b-roll this time: ' + e.message, 3500); return []; }
  const items = slots.map((s, i) => ({ ...s, clip: clips[i] || null }));

  return new Promise(resolve => {
    const draw = () => {
      area.innerHTML = '';
      const strip = h('div', { class: 'broll-strip' });
      items.forEach((it, i) => {
        const picker = h('input', { type: 'file', accept: 'video/*', hidden: true, onchange: () => {
          const f = picker.files[0]; if (!f) return;
          const url = URL.createObjectURL(f); ownUrls.push(url);
          it.clip = { id: 'own-' + i, src: url, duration: it.end - it.start }; draw();
        } });
        const thumb = it.clip ? h('video', { src: it.clip.src, muted: true, playsinline: true, preload: 'metadata',
          crossorigin: it.clip.src.startsWith('blob:') ? null : 'anonymous' }) : h('div', { class: 'empty' }, 'You');
        strip.append(h('div', { class: 'broll-slot' }, thumb, h('div', {}, `${Math.round(it.start)}s`),
          h('button', { class: 'chip', onclick: () => picker.click() }, 'Mine'),
          it.clip && h('button', { class: 'chip', onclick: () => { it.clip = null; draw(); } }, 'Remove'), picker));
      });
      area.append(h('h2', {}, 'B-roll'), h('p', { class: 'muted' }, 'Tap "Mine" to use your own video. "You" means we show you talking.'),
        strip, h('button', { class: 'btn', onclick: () => { audioCtx?.resume(); resolve(items); } }, 'Looks good — make my reel'));
      area.scrollIntoView({ behavior: 'smooth' });
    };
    label.textContent = 'Check your b-roll';
    draw();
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
