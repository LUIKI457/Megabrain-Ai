const CACHE_NAME = 'pocketpal-shell-v19';
const CORE_FILES = [
  '/Megabrain-Ai/', '/Megabrain-Ai/control/', '/Megabrain-Ai/eyes/', '/Megabrain-Ai/focus/', '/Megabrain-Ai/notes/', '/Megabrain-Ai/shortcuts/',
  '/Megabrain-Ai/manifest.webmanifest', '/Megabrain-Ai/control.webmanifest', '/Megabrain-Ai/eyes.webmanifest',
  '/Megabrain-Ai/icons/eyes.svg', '/Megabrain-Ai/icons/pal.svg',
  '/Megabrain-Ai/icons/eyes-192.png', '/Megabrain-Ai/icons/eyes-512.png', '/Megabrain-Ai/icons/eyes-maskable-512.png',
  '/Megabrain-Ai/icons/pal-192.png', '/Megabrain-Ai/icons/pal-512.png', '/Megabrain-Ai/icons/pal-maskable-512.png',
  '/Megabrain-Ai/assets/css/app-v10.css', '/Megabrain-Ai/assets/css/eyes-pupil-free.css', '/Megabrain-Ai/assets/css/appearance-controls.css',
  '/Megabrain-Ai/assets/js/app.js', '/Megabrain-Ai/assets/js/eyes.js', '/Megabrain-Ai/assets/js/controller.js',
  '/Megabrain-Ai/assets/js/focus.js', '/Megabrain-Ai/assets/js/notes.js', '/Megabrain-Ai/assets/js/shortcuts.js',
  '/Megabrain-Ai/assets/js/vendor/qrcode-generator.js',
  '/Megabrain-Ai/assets/js/supabase-config.js', '/Megabrain-Ai/assets/js/realtime-socket.js'
];
const PRECACHE_REQUESTS = CORE_FILES.map(path => `${path}?pocketpal=${CACHE_NAME}`);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(PRECACHE_REQUESTS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('pocketpal-shell-') && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin || new URL(request.url).pathname === '/Megabrain-Ai/sync') return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok && response.type === 'basic') await cache.put(request, response.clone());
      return response;
    } catch {
      if (request.mode === 'navigate') {
        const fallback = await cache.match('/Megabrain-Ai/');
        if (fallback) return fallback;
      }
      return new Response('Sem conexão e este recurso ainda não foi guardado neste aparelho.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
  })());
});
