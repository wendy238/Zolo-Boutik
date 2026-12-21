const CACHE_NAME = 'zolo-boutik-pwa-v8';
const CORE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/logo.png',
  '/logo-full.png',
];

/**
 * Extrait tous les fichiers JS/CSS générés par Vite (/assets/...) depuis index.html
 * afin de les mettre en cache DÈS l'installation du Service Worker -> vrai mode 100% hors-ligne !
 */
async function precacheAppAndBundles(cache) {
  await cache.addAll(CORE_ASSETS);
  try {
    const response = await fetch('/index.html', { cache: 'no-store' });
    if (!response.ok) return;
    const html = await response.text();
    await cache.put('/index.html', new Response(html, {
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    }));

    const assetUrls = new Set();
    const regex = /(?:src|href)=["'](\/assets\/[^"']+)["']/g;
    let match;
    while ((match = regex.exec(html)) !== null) {
      assetUrls.add(match[1]);
    }
    if (assetUrls.size > 0) {
      await Promise.allSettled(
        Array.from(assetUrls).map((url) => cache.add(url)),
      );
    }
  } catch {
    // Si déjà hors-ligne pendant l'install, on conserve CORE_ASSETS
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => precacheAppAndBundles(cache)),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
    ),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Ne jamais intercepter les appels API externes (Supabase, etc.)
  if (url.origin !== self.location.origin) return;

  // Navigation HTML : Stale-While-Revalidate pour ouverture instantanée (0ms) + mise à jour en arrière-plan
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = (await cache.match('/index.html')) || (await cache.match('/'));

        const networkUpdate = fetch(request)
          .then((networkRes) => {
            if (networkRes && networkRes.ok) {
              cache.put('/index.html', networkRes.clone());
            }
            return networkRes;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkUpdate);
          return cached;
        }

        const fresh = await networkUpdate;
        return fresh || new Response('Hors-ligne', { status: 503 });
      })(),
    );
    return;
  }

  // Fichiers statiques (/assets/*, logos, manifest) : Cache-First pour démarrage instantané hors-ligne
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const networkRes = await fetch(request);
        if (networkRes && networkRes.status === 200) {
          cache.put(request, networkRes.clone());
        }
        return networkRes;
      } catch {
        return new Response('', { status: 504 });
      }
    })(),
  );
});
