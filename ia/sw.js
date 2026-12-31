/* Altravì — Service Worker (solo per /ia/), ripreso dall'Assistente */
var VERSION = '0.1.27';
var CACHE = 'altravi-ia-v' + VERSION;
var SHELL = [
  "/ia/",
  "/ia/ia.css?v=0.1.27",
  "/ia/ia.js?v=0.1.27",
  "/ia/voce.js?v=0.1.27",
  "/ia/microfono.js?v=0.1.27",
  "/ia/pwa.js?v=0.1.27",
  "/ia/pwa.css?v=0.1.27",
  "/ia/conversazione.js?v=0.1.27",
  "/ia/registrazione.js?v=0.1.27",
  "/ia/conversazione.css?v=0.1.27",
  "/ia/allegati.css?v=0.1.27",
  "/ia/allegati.js?v=0.1.27",
  "/ia/piani.css?v=0.1.27",
  "/ia/piani.js?v=0.1.27",
  "/ia/strumenti.css?v=0.1.27",
  "/ia/strumenti.js?v=0.1.27",
  "/ia/nuovo.css?v=0.1.27",
  "/ia/storico.js?v=0.1.27",
  "/ia/icons/avatar-sfera-96.webp?v=0.1.27",
  "/ia/icons/avatar-sfera-192.webp?v=0.1.27",
  "/ia/icons/avatar-sfera-320.webp?v=0.1.27",
  "/ia/manifest.webmanifest",
  "/ia/icons/AltraV_AI_icona-16.png",
  "/ia/icons/AltraV_AI_icona-180.png",
  "/ia/icons/AltraV_AI_icona-192.png",
  "/ia/icons/AltraV_AI_icona-32.png",
  "/ia/icons/AltraV_AI_icona-512.png",
  "/ia/icons/AltraV_AI_icona.png",
  "/ia/icons/favicon.ico",
  "/ia/icons/icon-maskable-512.png"
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(SHELL.map(function (u) { return new Request(u, { cache: 'reload' }); }));
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('altravi-ia-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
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
    (sameOrigin && /^\/(api\/|ia\/api(\/|$)|functions\/v1\/)/.test(url.pathname));
  if (isApi) {
    e.respondWith(fetch(req));
    return;
  }

  if (req.method !== 'GET') return;
  if (!sameOrigin || url.pathname.indexOf('/ia/') !== 0) return; // fuori da /ia/: non tocchiamo nulla
  if (req.headers.has('Authorization') || req.headers.has('Range')) return;

  // pagine: prima la rete, poi la copia salvata
  if (req.mode === 'navigate') {
    if (url.pathname !== '/ia/' && url.pathname !== '/ia/index.html') return;
    var network = fetch(req).then(function (res) {
      if (res && res.ok && res.type === 'basic' && !res.redirected) {
        var copy = res.clone();
        return caches.open(CACHE).then(function (c) { return c.put('/ia/', copy); }).then(function () { return res; }, function () { return res; });
      }
      return res;
    });
    e.respondWith(network.catch(function () {
      return caches.open(CACHE).then(function (c) { return c.match('/ia/'); }).then(function (hit) { return hit || Response.error(); });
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
