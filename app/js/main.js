import { getProfile } from './store.js';
import { stopCamera } from './lib/camera.js';

const SCREENS = ['setup', 'script', 'record', 'takes', 'edit', 'finish'];
let current = null;

export async function show(name, params = {}) {
  if (current?.leave) { try { current.leave(); } catch {} }
  // Keep the camera open while going back and forth between recording and takes; close it otherwise.
  if (name !== 'record' && name !== 'takes') stopCamera();
  for (const s of SCREENS) document.getElementById('screen-' + s).hidden = s !== name;
  const root = document.getElementById('screen-' + name);
  root.innerHTML = '';
  window.scrollTo(0, 0);
  const mod = await import(`./screens/${name}.js`);
  current = mod;
  await mod.render(root, params);
}

async function start() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  const profile = await getProfile();
  show(profile ? 'script' : 'setup');
}

if (typeof document !== 'undefined') start();
