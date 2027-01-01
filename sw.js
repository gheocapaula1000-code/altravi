/* Altravì — Service Worker principale (root /), v0.1.64 */
var VERSION = '0.1.64';
var CACHE = 'altravi-root-v' + VERSION;
var SHELL = [
  "/",
  "/manifest.webmanifest",
  "/app/apertura-vocale.js?v=0.1.64",
  "/app/apertura-vocale.css?v=0.1.64",
  "/app/icons/parla-96.png",
  "/app/icons/parla-192.png",
  "/app/ia.css?v=0.1.64",
  "/app/pwa.css?v=0.1.64",
  "/app/nuovo.css?v=0.1.64",
  "/app/conversazione.css?v=0.1.64",
  "/app/allegati.css?v=0.1.64",
  "/app/piani.css?v=0.1.64",
  "/app/strumenti.css?v=0.1.64",
  "/app/stellare.css?v=0.1.64",
  "/app/icone.js?v=0.1.64",
  "/app/barra.js?v=0.1.64",
  "/app/pwa.js?v=0.1.64",
  "/app/voce.js?v=0.1.64",
  "/app/registrazione.js?v=0.1.64",
  "/app/microfono.js?v=0.1.64",
  "/app/ia.js?v=0.1.64",
  "/app/piani.js?v=0.1.64",
  "/app/strumenti.js?v=0.1.64",
  "/app/interprete.js?v=0.1.64",
  "/app/video.js?v=0.1.64",
  "/app/memoria.js?v=0.1.64",
  "/app/condividi-creato.js?v=0.1.64",
  "/app/invita.js?v=0.1.64",
  "/app/allegati.js?v=0.1.64",
  "/app/interruzione.js?v=0.1.64",
  "/app/conversazione.js?v=0.1.64",
  "/app/fotocamera-voce.js?v=0.1.64",
  "/app/fotocamera-voce.css?v=0.1.64",
  "/app/storico.js?v=0.1.64",
  "/app/icons/AltraV_AI_icona-180.png?v=0.1.64",
  "/app/icons/AltraV_AI_icona-192.png?v=0.1.64",
  "/app/icons/AltraV_AI_icona-512.png?v=0.1.64",
  "/app/icons/icon-maskable-512.png?v=0.1.64",
  "/app/icons/avatar-sfera-96.webp?v=0.1.64",
  "/app/icons/avatar-sfera-192.webp?v=0.1.64",
  "/app/icons/avatar-sfera-320.webp?v=0.1.64"
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(SHELL.map(function (u) { return c.add(u).catch(function () {}); }));
    })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) {
        return k !== CACHE && (k.indexOf('altravi-') === 0 || k.indexOf('workbox-') === 0);
      }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('message', function (e) {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var u = new URL(req.url);
  if (u.origin !== self.location.origin) return;
  if (u.pathname === '/sw.js') return;
  // /app/, /ia/, /assistente/, /os/ sempre dalla rete
  if (/^\/(app|ia|assistente|os)(\/|$)/.test(u.pathname) && !/\.(css|js|png|webp|ico|svg|woff2?)$/i.test(u.pathname)) {
    return;
  }
  if (req.mode === 'navigate' && (u.pathname === '/' || u.pathname === '/index.html')) {
    e.respondWith(
      fetch(req).then(function (r) {
        if (r && r.ok) {
          var cl = r.clone();
          caches.open(CACHE).then(function (c) { c.put('/', cl).catch(function () {}); });
        }
        return r;
      }).catch(function () { return caches.match('/'); })
    );
    return;
  }
  if (u.pathname.indexOf('/app/') === 0 && /\.(css|js|png|webp|ico)$/i.test(u.pathname)) {
    e.respondWith(
      caches.match(req).then(function (hit) {
        return hit || fetch(req).then(function (r) {
          if (r && r.ok) {
            var cl = r.clone();
            caches.open(CACHE).then(function (c) { c.put(req, cl).catch(function () {}); });
          }
          return r;
        });
      })
    );
  }
});
