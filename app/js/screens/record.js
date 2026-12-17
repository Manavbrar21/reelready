import { h, toast, uid } from '../lib/ui.js';
import { getCamera, stopCamera, cameraErrorMessage, pickRecordMime, waitForPicture, readStatus } from '../lib/camera.js';
import { positionAt, countWords } from '../lib/teleprompter.js';
import { getScript, saveScript, saveTake, listTakes } from '../store.js';
import { keepAwake } from '../render/renderer.js';
import { shareOrDownload } from '../lib/share.js';
import { show } from '../main.js';

let stream = null, recorder = null, raf = 0, onHide = null, releaseAwake = () => {};

export function leave() {
  cancelAnimationFrame(raf);
  if (recorder && recorder.state !== 'inactive') recorder.stop();
  // Camera stays open between takes (see getCamera); main.js closes it when you leave recording.
  stream = null; recorder = null;
  releaseAwake(); releaseAwake = () => {};
  if (onHide) document.removeEventListener('visibilitychange', onHide);
}

export async function render(root, { scriptId } = {}) {
  let script = scriptId ? await getScript(scriptId) : null;
  if (!script) return renderPaste(root);

  const text = [script.hook, script.body].filter(Boolean).join('\n\n');
  const words = countWords(text);
  let wpm = Number(localStorage.getItem('wpm') || 140);
  let mirror = localStorage.getItem('mirror') !== 'off';
  let framing = localStorage.getItem('framing') || 'fill';
  let takeCount = (await listTakes(script.id)).length;

  const video = h('video', { class: 'rec-video' + (mirror ? ' mirror' : '') + (framing === 'fit' ? ' fit' : ''), playsinline: true, muted: true, autoplay: true });
  const promptText = h('div', { class: 'prompter-text' }, text);
  const prompter = h('div', { class: 'prompter' }, promptText);
  const countdown = h('div', { class: 'countdown' });
  const recBtn = h('button', { class: 'rec-btn', 'aria-label': 'Record', disabled: true });
  const saveErrors = h('div');
  const status = h('span', {}, `Takes: ${takeCount}`);
  const speedLabel = h('span', {}, `Speed ${wpm}`);
  const speed = h('input', { type: 'range', min: 100, max: 200, step: 10, value: wpm });
  const mirrorBtn = h('button', { class: 'btn small secondary' }, 'Mirror');
  const fullBtn = h('button', { class: 'btn small secondary' }, framing === 'fit' ? 'Close-up' : 'Wide view');
  const camInfo = h('span', { class: 'muted', style: 'font-size:11px' });
  const doneBtn = h('button', { class: 'btn small' }, 'Done');
  const backBtn = h('button', { class: 'btn small secondary' }, 'Back');
  const errorArea = h('div');

  root.append(video, prompter, countdown,
    h('div', { class: 'rec-controls' },
      errorArea, saveErrors,
      h('div', { class: 'rec-row' }, speedLabel, speed, fullBtn, mirrorBtn),
      h('div', { class: 'rec-row', style: 'margin-top:12px' }, backBtn, recBtn, doneBtn),
      h('div', { class: 'rec-row', style: 'margin-top:8px;justify-content:center;gap:12px' }, status, camInfo)));

  speed.oninput = () => { wpm = +speed.value; speedLabel.textContent = `Speed ${wpm}`; localStorage.setItem('wpm', wpm); };
  mirrorBtn.onclick = () => { mirror = !mirror; video.classList.toggle('mirror', mirror); localStorage.setItem('mirror', mirror ? 'on' : 'off'); };
  // Wide view = the camera's full picture, shown whole (soft blur fills the rest in the reel).
  fullBtn.onclick = () => {
    if (recording || starting) return;
    framing = framing === 'fit' ? 'fill' : 'fit'; localStorage.setItem('framing', framing);
    video.classList.toggle('fit', framing === 'fit'); fullBtn.textContent = framing === 'fit' ? 'Close-up' : 'Wide view';
    startCamera(true);
  };
  backBtn.onclick = () => show('script');
  doneBtn.onclick = () => show('takes', { scriptId: script.id });

  // Teleprompter scroll: time only advances while recording and not paused.
  let scrollTime = 0, paused = false, lastTs = 0, recording = false, starting = false;
  prompter.onclick = () => { paused = !paused; toast(paused ? 'Script paused' : 'Script running', 900); };
  const tick = ts => {
    if (recording && !paused && lastTs) scrollTime += (ts - lastTs) / 1000;
    lastTs = ts;
    const total = Math.max(0, promptText.scrollHeight - prompter.clientHeight * 0.6);
    promptText.style.transform = `translateY(${-positionAt(scrollTime, wpm, words, total)}px)`;
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  async function startCamera(fresh = false, level = 0) {
    errorArea.innerHTML = '';
    recBtn.disabled = true;
    try {
      if (fresh) stopCamera();
      stream = await getCamera(level, framing === 'fit');
      video.srcObject = stream;
      await video.play().catch(() => {});
      const ok = await waitForPicture(video, 3000);
      camInfo.textContent = readStatus(video, stream);
      if (!ok) {
        errorArea.append(h('div', { class: 'error' },
          h('p', {}, "The camera is on but the picture is black. Tap Restart camera. If it stays black, close the app fully and open it again."),
          h('p', { class: 'muted', style: 'font-size:12px' }, readStatus(video, stream)),
          h('button', { class: 'btn small', onclick: () => startCamera(true, 1) }, 'Restart camera')));
      }
      recBtn.disabled = false;
    } catch (e) {
      recBtn.disabled = true;
      errorArea.append(h('div', { class: 'error' }, h('p', {}, cameraErrorMessage(e.name)),
        h('button', { class: 'btn small', onclick: () => startCamera(true) }, 'Try again')));
    }
  }
  await startCamera();

  let chunks = [], startedAt = 0, mime = '';
  async function beginRecording() {
    if (starting || recording || !stream) return;
    starting = true; recBtn.disabled = true; saveErrors.innerHTML = '';
    releaseAwake = await keepAwake();
    for (const n of [3, 2, 1]) { countdown.textContent = n; await new Promise(r => setTimeout(r, 700)); }
    countdown.textContent = '';
    mime = pickRecordMime();
    chunks = [];
    recorder = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 8_000_000 } : undefined);
    recorder.ondataavailable = e => e.data.size && chunks.push(e.data);
    recorder.onstop = saveCurrent;
    recorder.start(1000);
    startedAt = Date.now(); scrollTime = 0; paused = false; recording = true;
    starting = false; recBtn.disabled = false;
    recBtn.classList.add('recording'); status.innerHTML = '<span class="rec-dot">● REC</span>';
  }
  function stopRecording() {
    releaseAwake(); releaseAwake = () => {};
    recording = false; recBtn.classList.remove('recording');
    if (recorder && recorder.state !== 'inactive') recorder.stop();
  }
  async function saveCurrent() {
    const type = recorder?.mimeType || mime || 'video/mp4';
    const blob = new Blob(chunks, { type });
    if (blob.size < 1000) { status.textContent = `Takes: ${takeCount}`; return; }
    try {
      await saveTake({ id: uid(), scriptId: script.id, blob, mimeType: type,
        durationSec: (Date.now() - startedAt) / 1000, createdAt: Date.now() });
      takeCount++;
      toast(`Take ${takeCount} saved`);
    } catch (e) {
      // Phone storage full: let them keep the take by saving it outside the app.
      saveErrors.innerHTML = '';
      saveErrors.append(h('div', { class: 'error' }, h('p', {}, e.message),
        h('button', { class: 'btn small', onclick: () => shareOrDownload(blob, `take.${type.includes('webm') ? 'webm' : 'mp4'}`) }, 'Save this take to my phone')));
    }
    status.textContent = `Takes: ${takeCount}`;
  }
  recBtn.onclick = () => (recording ? stopRecording() : beginRecording());

  // Phone locked or app switched mid-take: keep what was recorded.
  onHide = () => { if (document.hidden && recording) stopRecording(); };
  document.addEventListener('visibilitychange', onHide);
}

function renderPaste(root) {
  const ta = h('textarea', { placeholder: 'Paste or type your script here' });
  root.classList.remove('screen-full');
  root.append(h('div', { class: 'screen' },
    h('h1', {}, 'Your script'), h('p', { class: 'sub' }, 'Paste the words you want to say.'), ta,
    h('button', { class: 'btn', onclick: async () => {
      if (!ta.value.trim()) return toast('Type your script first');
      const s = { id: uid(), topic: 'My script', hooks: [], hook: '', body: ta.value.trim(), createdAt: Date.now() };
      await saveScript(s);
      root.classList.add('screen-full');
      root.innerHTML = '';
      render(root, { scriptId: s.id });
    } }, 'Start recording')));
}
