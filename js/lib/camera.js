export const widestZoom = caps => (caps?.zoom && typeof caps.zoom.min === 'number' ? caps.zoom.min : null);

const AUDIO = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };

// Try 0: portrait HD (works on iPhone). Try 1: just "the front camera", in case try 0 gives a black picture.
// Wide: the camera's full 3:4 picture (more of the room); otherwise portrait HD 9:16.
export function cameraConstraints(level, wide = false) {
  if (level === 0) return { video: { facingMode: 'user', width: { ideal: wide ? 1440 : 1080 }, height: { ideal: 1920 } }, audio: AUDIO };
  if (level === 1) return { video: { facingMode: 'user' }, audio: AUDIO };
  return null;
}

export async function openFrontCamera(level = 0, wide = false) {
  if (!navigator.mediaDevices?.getUserMedia) {
    const e = new Error('no camera api'); e.name = 'NotSupportedError'; throw e;
  }
  const stream = await navigator.mediaDevices.getUserMedia(cameraConstraints(level, wide));
  if (level === 0) {
    // Front cameras often start a little zoomed in for video: ask for the widest view if allowed.
    const track = stream.getVideoTracks()[0];
    const zoom = widestZoom(track?.getCapabilities?.());
    if (zoom !== null) await track.applyConstraints({ advanced: [{ zoom }] }).catch(() => {});
  }
  return stream;
}

// Resolves true once the preview is showing real frames, false if it stays black.
export function waitForPicture(video, ms = 2500) {
  return new Promise(resolve => {
    const t0 = Date.now();
    const check = () => {
      if (video.videoWidth > 0 && video.readyState >= 2) return resolve(true);
      if (Date.now() - t0 > ms) return resolve(false);
      setTimeout(check, 150);
    };
    check();
  });
}

export function cameraErrorMessage(errName) {
  switch (errName) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Please allow camera and microphone. On iPhone: Settings → Safari → Camera & Microphone → Allow, then try again.';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return "We couldn't find a front camera on this device.";
    case 'NotReadableError':
      return 'Another app is using the camera. Close it and try again.';
    case 'NotSupportedError':
      return 'This browser cannot use the camera. Open the app in Safari (iPhone) or Chrome (Android).';
    default:
      return 'Something went wrong opening the camera. Please try again.';
  }
}

export function pickRecordMime() {
  const opts = ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
  if (typeof MediaRecorder === 'undefined') return '';
  return opts.find(t => MediaRecorder.isTypeSupported?.(t)) || '';
}

// One camera for the whole recording session: reopening the camera inside an iPhone home-screen app
// can give a black picture and asks for permission again, so we keep it open between takes.
let shared = null;
const live = s => s && s.getVideoTracks().some(t => t.readyState === 'live');

export async function getCamera(level = 0, wide = false) {
  if (live(shared)) return shared;
  shared = await openFrontCamera(level, wide);
  return shared;
}
export function stopCamera() {
  shared?.getTracks().forEach(t => t.stop());
  shared = null;
}

export function cameraStatus({ track, muted, w, h, ready }) {
  if (w > 0 && ready >= 2 && track === 'live') return `camera ${w}×${h}`;
  const facts = `video ${w}×${h}, ready ${ready}`;
  if (track === 'ended') return `no picture: camera was closed (track ended, ${facts})`;
  if (muted) return `no picture: camera paused by the phone (track ${track}, muted, ${facts})`;
  return `no picture yet (track ${track}, ${facts})`;
}

export function readStatus(video, stream) {
  const t = stream?.getVideoTracks()[0];
  return cameraStatus({ track: t?.readyState || 'none', muted: !!t?.muted, w: video.videoWidth, h: video.videoHeight, ready: video.readyState });
}

// Vertical camera shapes to try on the open camera, widest first. The last one is known to work on iPhone.
export const PORTRAIT_SHAPES = [
  { width: { ideal: 1440 }, height: { ideal: 1920 }, aspectRatio: { ideal: 0.75 } },
  { width: { ideal: 1080 }, height: { ideal: 1440 }, aspectRatio: { ideal: 0.75 } },
  { width: { ideal: 1080 }, height: { ideal: 1920 } }
];

// Index of the widest picture that is still vertical (taller than wide), or null.
export function bestPortrait(sizes) {
  let best = null;
  sizes.forEach((s, i) => {
    if (!(s.w > 0 && s.h > s.w)) return;
    if (best === null || s.w / s.h > sizes[best].w / sizes[best].h) best = i;
  });
  return best;
}

const settle = video => new Promise(res => {
  const t = setTimeout(done, 900);
  function done() { clearTimeout(t); video.removeEventListener('resize', onResize); setTimeout(res, 150); }
  function onResize() { done(); }
  video.addEventListener('resize', onResize);
});

// Adjusts the already-open camera (no new permission question) to the widest vertical picture.
let tuned = null;
export async function tunePortrait(stream, video) {
  if (tuned === stream) return;
  const track = stream.getVideoTracks()[0];
  if (!track?.applyConstraints) return;
  const sizes = [];
  for (const shape of PORTRAIT_SHAPES) {
    try { await track.applyConstraints(shape); await settle(video); sizes.push({ w: video.videoWidth, h: video.videoHeight }); }
    catch { sizes.push({ w: 0, h: 0 }); }
  }
  const last = PORTRAIT_SHAPES.length - 1;
  const best = bestPortrait(sizes) ?? last;
  if (best !== last) { await track.applyConstraints(PORTRAIT_SHAPES[best]).catch(() => {}); await settle(video); }
  tuned = stream;
}
