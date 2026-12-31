/* Altravì Assistente — Service Worker (solo per /assistente/) */
var VERSION = '1.2.0';
var CACHE = 'altravi-assistente-v' + VERSION;
var SHELL = [
  '/assistente/',
  '/assistente/index.html',
  '/assistente/app.css?v=1.2.0',
  '/assistente/app.js?v=1.2.0',
  '/assistente/lingua.js?v=1.2.0',
  '/assistente/engine.js?v=1.2.0',
  '/assistente/aiuti.js?v=1.2.0',
  '/assistente/manifest.webmanifest',
  '/assistente/nome.js?v=1.2.0',
  '/assistente/unione.css?v=1.2.0',
  '/assistente/unione.js?v=1.2.0',
  '/assistente/unione-dati.js?v=1.2.0',
  '/assistente/qrcode.js?v=1.2.0',
  '/assistente/icons/icon-192.png',
  '/assistente/icons/icon-512.png',
  '/assistente/icons/icon-maskable-512.png',
  '/assistente/icons/apple-touch-icon.png',
  '/assistente/icons/favicon-64.png',
  '/assistente/esempi/bolletta-luce.png',
  '/assistente/esempi/sms-sospetto.png',
  '/assistente/esempi/avviso-tari.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('altravi-assistente-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('message', function (e) {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  var sameOrigin = url.origin === self.location.origin;
  if (sameOrigin && url.pathname.indexOf('/assistente/') !== 0) return; // fuori dall'assistente: non tocchiamo nulla

  // pagine: prima la rete, poi la copia salvata
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put('/assistente/', copy); });
      return res;
    }).catch(function () { return caches.match('/assistente/'); }));
    return;
  }

  // lettura foto (CDN) e file dell'assistente: dalla copia salvata, altrimenti dalla rete e poi si salva
  var isOcrCdn = /cdn\.jsdelivr\.net$/.test(url.hostname) && /tesseract|pdfjs/.test(url.pathname);
  if (!sameOrigin && !isOcrCdn) return;
  e.respondWith(caches.match(req).then(function (hit) {
    if (hit) return hit;
    return fetch(req).then(function (res) {
      if (res && (res.ok || res.type === 'opaque')) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
      }
      return res;
    });
  }));
});
