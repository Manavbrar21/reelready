// Caches the app itself so it opens fast and offline. Never caches server calls or videos.
const CACHE = 'reelready-v11';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/main.js', 'js/config.js', 'js/store.js', 'js/api.js',
  'js/screens/setup.js', 'js/screens/script.js', 'js/screens/record.js',
  'js/screens/takes.js', 'js/screens/edit.js', 'js/screens/finish.js',
  'js/lib/teleprompter.js', 'js/lib/camera.js', 'js/lib/wav.js', 'js/lib/takescore.js',
  'js/lib/cutlist.js', 'js/lib/captions.js', 'js/lib/brollplan.js', 'js/lib/timeline.js',
  'js/lib/share.js', 'js/lib/ui.js', 'js/render/renderer.js', 'js/templates/index.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  // Network first so updates arrive; fall back to cache when offline.
  e.respondWith(fetch(e.request).then(r => {
    const copy = r.clone();
    caches.open(CACHE).then(c => c.put(e.request, copy));
    return r;
  }).catch(() => caches.match(e.request)));
});
