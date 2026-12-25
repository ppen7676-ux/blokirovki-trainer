const cacheName = 'blokirovki-trainer-design-v4';
const shell = ['./', './index.html', './blocks.html', './manifest.webmanifest',
  ...['account.js','storage.js','questions.js','test-state.js','index.js','test-editor.js',
    'card-data.js','blocks.js','site.css','index.css','blocks.css'].map(name => './assets/' + name + (name.endsWith('.css') ? '?v=sage-4' : ''))];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(shell)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('blokirovki-trainer-') && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const req = event.request;
  const urls = shell.map(item => new URL(item, self.registration.scope).href);
  if (req.method !== 'GET' || !urls.includes(req.url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    try {
      const response = await fetch(req);
      if (response.ok) await cache.put(req, response.clone());
      return response;
    } catch (error) {
      const saved = await cache.match(req);
      if (saved) return saved;
      throw error;
    }
  })());
});
