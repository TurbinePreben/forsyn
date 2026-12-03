// Service worker: cache-first for egne filer, så Forsyn og opslag i elregler virker offline efter første besøg.
// Ret VERSION når filer ændres, så den nye version hentes.
const VERSION = 'elregler-v1';
const FILER = [
  './', 'index.html', 'manifest.webmanifest', 'ikon.svg',
  'css/app.css',
  'lib/jspdf.umd.min.js',
  'js/app.js', 'js/data.js', 'js/regler.js', 'js/dom.js', 'js/tilstand.js', 'js/opsummering.js', 'js/pdf.js',
  'js/vis-start.js', 'js/vis-bolig.js', 'js/vis-dele.js', 'js/vis-del.js', 'js/vis-maalinger.js', 'js/vis-oversigt.js', 'js/vis-opslag.js',
  'data/regelsaet.json', 'data/kategorier.json', 'data/deltyper.json', 'data/kilder.json', 'data/graensevaerdier.json',
  'data/regler/_index.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await cache.addAll(FILER);
    // Regelfilerne står i _index.json
    try {
      const idx = await (await fetch('data/regler/_index.json', { cache: 'no-cache' })).json();
      await cache.addAll(idx.filer.map(f => 'data/regler/' + f));
    } catch { /* hentes ved første brug */ }
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const erData = url.pathname.includes('/data/');
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const cached = await cache.match(e.request, { ignoreSearch: true });
    if (cached && !erData) return cached;
    try {
      // Data (regler): netværk først, så rettelser slår igennem – cache som reserve offline.
      const svar = await fetch(e.request);
      if (svar.ok) cache.put(e.request, svar.clone());
      return svar;
    } catch {
      if (cached) return cached;
      throw new Error('Offline og ikke i cache');
    }
  })());
});
