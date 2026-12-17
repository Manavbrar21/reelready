export const widestZoom = caps => (caps?.zoom && typeof caps.zoom.min === 'number' ? caps.zoom.min : null);

const AUDIO = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };

// Try 0: portrait HD (works on iPhone). Try 1: just "the front camera", in case try 0 gives a black picture.
export function cameraConstraints(level) {
  if (level === 0) return { video: { facingMode: 'user', width: { ideal: 1080 }, height: { ideal: 1920 } }, audio: AUDIO };
  if (level === 1) return { video: { facingMode: 'user' }, audio: AUDIO };
  return null;
}

export async function openFrontCamera(level = 0) {
  if (!navigator.mediaDevices?.getUserMedia) {
    const e = new Error('no camera api'); e.name = 'NotSupportedError'; throw e;
  }
  const stream = await navigator.mediaDevices.getUserMedia(cameraConstraints(level));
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
