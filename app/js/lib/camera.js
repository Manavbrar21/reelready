export async function openFrontCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    const e = new Error('no camera api'); e.name = 'NotSupportedError'; throw e;
  }
  return navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'user', width: { ideal: 1080 }, height: { ideal: 1920 }, frameRate: { ideal: 30 } },
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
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
