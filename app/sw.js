/* Altravì — Service Worker (solo per /app/), ripreso dall'Assistente */
var VERSION = '0.1.29';
var CACHE = 'altravi-app-v' + VERSION;
var SHELL = [
  "/app/",
  "/app/ia.css?v=0.1.29",
  "/app/ia.js?v=0.1.29",
  "/app/voce.js?v=0.1.29",
  "/app/microfono.js?v=0.1.29",
  "/app/pwa.js?v=0.1.29",
  "/app/pwa.css?v=0.1.29",
  "/app/conversazione.js?v=0.1.29",
  "/app/registrazione.js?v=0.1.29",
  "/app/conversazione.css?v=0.1.29",
  "/app/allegati.css?v=0.1.29",
  "/app/allegati.js?v=0.1.29",
  "/app/piani.css?v=0.1.29",
  "/app/piani.js?v=0.1.29",
  "/app/strumenti.css?v=0.1.29",
  "/app/strumenti.js?v=0.1.29",
  "/app/nuovo.css?v=0.1.29",
  "/app/storico.js?v=0.1.29",
  "/app/icons/avatar-sfera-96.webp?v=0.1.29",
  "/app/icons/avatar-sfera-192.webp?v=0.1.29",
  "/app/icons/avatar-sfera-320.webp?v=0.1.29",
  "/app/manifest.webmanifest",
  "/app/icons/AltraV_AI_icona-16.png",
  "/app/icons/AltraV_AI_icona-180.png",
  "/app/icons/AltraV_AI_icona-192.png",
  "/app/icons/AltraV_AI_icona-32.png",
  "/app/icons/AltraV_AI_icona-512.png",
  "/app/icons/AltraV_AI_icona.png",
  "/app/icons/favicon.ico",
  "/app/icons/icon-maskable-512.png"
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(SHELL.map(function (u) { return new Request(u, { cache: 'reload' }); }));
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return (k.indexOf('altravi-ia-') === 0 || k.indexOf('altravi-app-') === 0) && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('message', function (e) {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  var url = new URL(req.url);
  var sameOrigin = url.origin === self.location.origin;

  // dati e conversazioni: sempre prima la rete, senza salvarli nella memoria offline
  var isApi = /(^|\.)supabase\.co$/.test(url.hostname) ||
    (sameOrigin && /^\/(api\/|app\/api(\/|$)|functions\/v1\/)/.test(url.pathname));
  if (isApi) {
    e.respondWith(fetch(req));
    return;
  }

  if (req.method !== 'GET') return;
  if (!sameOrigin || url.pathname.indexOf('/app/') !== 0) return; // fuori da /app/: non tocchiamo nulla
  if (req.headers.has('Authorization') || req.headers.has('Range')) return;

  // pagine: prima la rete, poi la copia salvata
  if (req.mode === 'navigate') {
    if (url.pathname !== '/app/' && url.pathname !== '/app/index.html') return;
    var network = fetch(req).then(function (res) {
      if (res && res.ok && res.type === 'basic' && !res.redirected) {
        var copy = res.clone();
        return caches.open(CACHE).then(function (c) { return c.put('/app/', copy); }).then(function () { return res; }, function () { return res; });
      }
      return res;
    });
    e.respondWith(network.catch(function () {
      return caches.open(CACHE).then(function (c) { return c.match('/app/'); }).then(function (hit) { return hit || Response.error(); });
    }));
    return;
  }

  // solo i file pubblici dell'app
  var staticPaths = SHELL.map(function (u) { return u.split('?')[0]; });
  if (staticPaths.indexOf(url.pathname) < 0) {
    e.respondWith(fetch(req));
    return;
  }

  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.ok && res.type === 'basic' && !res.redirected) {
          c.put(req, res.clone()).catch(function () {});
        }
        return res;
      }).catch(function () {
        return c.match(req, { ignoreSearch: true }).then(function (hit) { return hit || Response.error(); });
      });
    });
  }));
});
