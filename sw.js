// Service worker: guarda la app en el dispositivo para que abra sin internet.
// Los datos NO pasan por acá (van a IndexedDB y a la nube).
const VERSION = 'mi-agenda-v2';
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './vendor/supabase.js',
  './fonts/cormorant-italic.woff2',
  './fonts/cormorant.woff2',
  './fonts/jost.woff2',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './js/app.js',
  './js/config.js',
  './js/db.js',
  './js/model.js',
  './js/nav.js',
  './js/quotes.js',
  './js/store.js',
  './js/sync.js',
  './js/ui.js',
  './js/util.js',
  './js/views/ahorros.js',
  './js/views/ajustes.js',
  './js/views/cumples.js',
  './js/views/dia.js',
  './js/views/diario.js',
  './js/views/eventos.js',
  './js/views/facultad.js',
  './js/views/fijos.js',
  './js/views/finanzas.js',
  './js/views/forms.js',
  './js/views/habitos.js',
  './js/views/inicio.js',
  './js/views/mes.js',
  './js/views/metas.js',
  './js/views/notas.js',
  './js/views/parts.js',
  './js/views/semana.js',
  './js/views/tareas.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Archivos de la app: primero la red (para tener siempre la última versión), y si no hay internet, la copia guardada.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('./index.html')))
  );
});
