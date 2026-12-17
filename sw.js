const CACHE_NAME = 'textvault-app-v1';
const SHARED_CACHE = 'textvault-shared-v1';
const APP_SHELL = ['./', './index.html', './manifest.json'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  if (event.request.method === 'POST' && url.pathname.endsWith('/share-receiver')) {
    event.respondWith((async () => {
      try {
        const formData = await event.request.formData();
        const title = (formData.get('title') || '').toString();
        const text = (formData.get('text') || '').toString();
        const sharedUrl = (formData.get('url') || '').toString();
        const files = formData.getAll('shared_files');

        const parts = [];
        for (const file of files) {
          if (file && typeof file.text === 'function' && file.size > 0) {
            try {
              const content = await file.text();
              if (content) parts.push(content);
            } catch (e) {}
          }
        }
        if (text) parts.push(text);
        if (sharedUrl && !text.includes(sharedUrl)) parts.push(sharedUrl);

        let finalContent = parts.join('\n\n');
        if (!finalContent && title) finalContent = title;

        const cache = await caches.open(SHARED_CACHE);
        const payloadUrl = new URL('./shared-payload.json', self.location.href).href;
        await cache.put(
          new Request(payloadUrl),
          new Response(JSON.stringify({ text: finalContent, ts: Date.now() }), {
            headers: { 'Content-Type': 'application/json' }
          })
        );
      } catch (err) {
        console.error('Share target failed:', err);
      }
      return Response.redirect(new URL('./?shared=1', self.location.href).href, 303);
    })());
    return;
  }

  if (event.request.method === 'GET') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => caches.match(event.request, { ignoreSearch: true }))
    );
  }
});
