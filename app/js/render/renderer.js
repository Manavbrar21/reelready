// Builds the finished reel on the phone: plays the take (muted) into a canvas, draws captions,
// title card, zooms and b-roll on top, plays the take's decoded sound alongside, and records both.

import { PUSH } from '../lib/timeline.js';

export const W = 1080, H = 1920, FPS = 30;
const MIMES = ['video/mp4;codecs=avc3,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];

export function pickMimeType(isSupported) {
  const m = MIMES.find(t => isSupported(t));
  if (!m) throw new Error("This phone can't save video from the browser. Please update your phone or try Chrome/Safari.");
  return m;
}

export const STOPPED_MSG = 'Rendering stopped because the app was closed. Tap Make my reel to try again.';
const STUCK_MSG = 'Your video got stuck while making the reel. Please try again.';

export function withTimeout(promise, ms, message) {
  let t;
  return Promise.race([promise, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(message)), ms); })])
    .finally(() => clearTimeout(t));
}

// When (on the reel clock) each kept piece of the take's sound starts, and where in the take it comes from.
export function audioSchedule(ranges) {
  let at = 0;
  return ranges.map(r => { const o = { at, offset: r.start, duration: r.end - r.start }; at += o.duration; return o; });
}

// Must be called straight from a tap (iPhone only allows sound to start from a tap).
export function unlockAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC();
  ctx.resume();
  return ctx;
}

// Keeps the screen from locking while recording or rendering. Returns a release function.
export async function keepAwake() {
  try { const lock = await navigator.wakeLock?.request('screen'); return () => lock?.release().catch(() => {}); }
  catch { return () => {}; }
}

const once = (el, ev) => new Promise((res, rej) => {
  const ok = () => { el.removeEventListener('error', bad); res(); };
  const bad = () => { el.removeEventListener(ev, ok); rej(new Error('Could not load a video for the reel.')); };
  el.addEventListener(ev, ok, { once: true }); el.addEventListener('error', bad, { once: true });
});

function makeVideo(src) {
  const v = document.createElement('video');
  v.playsInline = true; v.muted = true; v.preload = 'auto';
  v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
  if (!src.startsWith('blob:')) v.crossOrigin = 'anonymous';
  v.src = src;
  v.load();
  return v;
}

// Zooms aim at the face (upper part of the frame), not the middle, so heads never get cut off.
const FACE_Y = 0.38;
function drawCover(ctx, video, scale = 1) {
  const vw = video.videoWidth || W, vh = video.videoHeight || H;
  const s = Math.max(W / vw, H / vh) * scale;
  const dw = vw * s, dh = vh * s;
  ctx.drawImage(video, (W - dw) / 2, (H - dh) * FACE_Y, dw, dh);
}

const canBlur = typeof CanvasRenderingContext2D !== 'undefined' && 'filter' in CanvasRenderingContext2D.prototype;
// "Full view": the whole camera picture, with a soft blurred copy filling the space behind it.
function drawFit(ctx, video, scale = 1) {
  ctx.save();
  if (canBlur) ctx.filter = 'blur(40px) brightness(0.55)';
  drawCover(ctx, video, 1.1);
  ctx.restore();
  if (!canBlur) { ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, W, H); }
  const vw = video.videoWidth || W, vh = video.videoHeight || H;
  const s = Math.min(W / vw, H / vh) * scale;
  const dw = vw * s, dh = vh * s;
  ctx.drawImage(video, (W - dw) / 2, (H - dh) * FACE_Y, dw, dh);
}

const drawPerson = (ctx, video, scale, framing) => (framing === 'fit' ? drawFit(ctx, video, scale) : drawCover(ctx, video, scale));

function wrapLines(ctx, text, maxWidth) {
  const words = text.split(/\s+/); const lines = []; let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxWidth && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

function drawTitle(ctx, title, tpl) {
  ctx.font = tpl.title.font;
  const lines = wrapLines(ctx, title.text, W - 200);
  const lh = parseInt(tpl.title.font.match(/(\d+)px/)[1], 10) * 1.2;
  const boxH = lines.length * lh + 60, y = H * 0.16;
  ctx.fillStyle = tpl.title.bg;
  ctx.beginPath(); ctx.roundRect(60, y, W - 120, boxH, 28); ctx.fill();
  ctx.fillStyle = tpl.title.color; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  lines.forEach((l, i) => ctx.fillText(l, W / 2, y + 30 + i * lh));
}

function drawCaption(ctx, chunk, t, tpl) {
  const c = tpl.caption;
  const words = chunk.words.map(w => ({ ...w, text: c.uppercase ? w.word.toUpperCase() : w.word }));
  let size = c.size;
  const fontAt = s => c.font.replace(/\d+px/, `${s}px`);
  ctx.font = fontAt(size);
  const space = ctx.measureText(' ').width;
  let width = words.reduce((s, w) => s + ctx.measureText(w.text).width, 0) + space * (words.length - 1);
  if (width > W - 120) { size = Math.floor(size * (W - 120) / width); ctx.font = fontAt(size); width = (W - 120); }
  const y = c.position === 'center' ? H * 0.55 : H * 0.72;
  let x = (W - width) / 2;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(6, size / 7); ctx.strokeStyle = c.stroke;
  for (const w of words) {
    const active = t >= w.start && t < w.end + 0.05;
    ctx.strokeText(w.text, x, y);
    ctx.fillStyle = active ? c.highlight : c.color;
    ctx.fillText(w.text, x, y);
    x += ctx.measureText(w.text).width + space;
  }
}

// audioCtx must come from unlockAudio(), called inside the tap that started this.
export async function renderReel(take, timeline, template, audioCtx, onProgress = () => {}, signal) {
  const mimeType = pickMimeType(t => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t));
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');

  const takeUrl = URL.createObjectURL(take.blob);
  const main = makeVideo(takeUrl);
  const rolls = timeline.broll.map(b => ({ ...b, el: makeVideo(b.clip.src) }));
  const release = await keepAwake();
  let source = null;
  const cleanup = () => {
    URL.revokeObjectURL(takeUrl); main.pause(); rolls.forEach(r => r.el.pause());
    try { source?.stop(); } catch {}
    release();
  };

  try {
    await withTimeout(once(main, 'loadedmetadata'), 10000, STUCK_MSG);
    // A slow or broken b-roll clip just becomes a talking-head moment.
    await Promise.all(rolls.map(r => withTimeout(once(r.el, 'loadeddata'), 8000, 'slow').catch(() => { r.failed = true; })));

    let sound;
    try { sound = await audioCtx.decodeAudioData(await take.blob.arrayBuffer()); }
    catch { throw new Error("We couldn't read the sound in this take. Try recording it again."); }
    const dest = audioCtx.createMediaStreamDestination();

    const stream = canvas.captureStream(FPS);
    dest.stream.getAudioTracks().forEach(t => stream.addTrack(t));
    const chunks = [];
    const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8_000_000 });
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    const stopped = new Promise(r => { rec.onstop = r; });

    let aborted = false;
    const abort = () => { aborted = true; };
    signal?.addEventListener('abort', abort);
    const onHide = () => { if (document.hidden) abort(); };
    document.addEventListener('visibilitychange', onHide);

    const drawFrame = outT => {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      const roll = rolls.find(r => !r.failed && outT >= r.start && outT < r.end);
      if (roll) {
        if (roll.el.paused) { roll.el.currentTime = 0; roll.el.play().catch(() => { roll.failed = true; }); }
        drawCover(ctx, roll.el);
      } else {
        const z = timeline.zooms.find(z => outT >= z.start && outT < z.end);
        const shot = (timeline.shots || []).find(x => outT >= x.start && outT < x.end);
        const p = shot ? (outT - shot.start) / Math.max(0.1, shot.end - shot.start) : 0;
        drawPerson(ctx, main, (z ? z.scale : 1) * (1 + PUSH * p), timeline.framing);
      }
      if (timeline.title.text && outT < timeline.title.end) drawTitle(ctx, timeline.title, template);
      const cap = timeline.captions.find(c => outT >= c.start && outT <= c.end + 0.15);
      if (cap) drawCaption(ctx, cap, outT, template);
    };

    const plan = audioSchedule(timeline.ranges);
    let started = false;
    for (let i = 0; i < timeline.ranges.length && !aborted; i++) {
      const range = timeline.ranges[i], piece = plan[i];
      main.currentTime = range.start;
      await withTimeout(once(main, 'seeked'), 6000, STUCK_MSG);
      drawFrame(piece.at);
      const playing = once(main, 'playing');
      await main.play();
      await withTimeout(playing, 6000, STUCK_MSG);
      // Start sound and recording only once the picture is really moving, so cuts have no frozen frames.
      source = audioCtx.createBufferSource();
      source.buffer = sound; source.connect(dest);
      source.start(0, piece.offset, piece.duration);
      if (!started) { rec.start(500); started = true; } else rec.resume();
      await new Promise(resolve => {
        const step = () => {
          const outT = piece.at + (main.currentTime - range.start);
          if (aborted || main.currentTime >= range.end || main.ended) return resolve();
          drawFrame(outT);
          onProgress(Math.min(1, outT / timeline.duration));
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
      main.pause();
      rec.pause();
      try { source.stop(); } catch {}
    }
    if (started) rec.stop(); else aborted = true;
    if (started) await stopped;
    document.removeEventListener('visibilitychange', onHide);
    signal?.removeEventListener('abort', abort);
    if (aborted) throw new Error(STOPPED_MSG);
    onProgress(1);
    return { blob: new Blob(chunks, { type: mimeType.split(';')[0] }), mimeType: mimeType.split(';')[0] };
  } finally {
    cleanup();
  }
}

// A still of one style, drawn exactly like the reel: the person's own frame, the title box and a caption.
export function drawPreview(canvas, frame, template, hook, chunk, t, framing = 'fill') {
  const ctx = canvas.getContext('2d');
  const s = canvas.width / W;
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.fillStyle = '#26262d'; ctx.fillRect(0, 0, W, H);
  if (frame && frame.videoWidth) drawPerson(ctx, frame, 1, framing);
  if (hook) drawTitle(ctx, { text: hook }, template);
  drawCaption(ctx, chunk, t, template);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

// Load a take and stop on one frame (for previews and thumbnails). Caller revokes nothing: done here.
export async function grabFrame(blob, atSec = 1) {
  const url = URL.createObjectURL(blob);
  const v = makeVideo(url);
  try {
    await withTimeout(once(v, 'loadeddata'), 8000, 'no frame');
    v.currentTime = Math.min(atSec, Number.isFinite(v.duration) ? v.duration / 2 : atSec);
    await withTimeout(once(v, 'seeked'), 5000, 'no frame');
    return v;
  } catch { return null; }
  finally { setTimeout(() => URL.revokeObjectURL(url), 60_000); }
}
