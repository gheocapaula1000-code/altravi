/* Altravì — Service Worker principale (root /), v0.1.94 */
var VERSION = '0.1.94';
var CACHE = 'altravi-root-v' + VERSION;
var SHELL = [
  "/",
  "/manifest.webmanifest?v=0.1.94",
  "/app/apertura-vocale.js?v=0.1.66",
  "/app/apertura-vocale.css?v=0.1.66",
  "/app/icons/parla-96.png",
  "/app/icons/parla-192.png",
  "/app/ia.css?v=0.1.66",
  "/app/pwa.css?v=0.1.66",
  "/app/nuovo.css?v=0.1.66",
  "/app/conversazione.css?v=0.1.66",
  "/app/allegati.css?v=0.1.66",
  "/app/piani.css?v=0.1.66",
  "/app/strumenti.css?v=0.1.66",
  "/app/stellare.css?v=0.1.66",
  "/app/icone.js?v=0.1.66",
  "/app/barra.js?v=0.1.66",
  "/app/pwa.js?v=0.1.66",
  "/app/voce.js?v=0.1.66",
  "/app/registrazione.js?v=0.1.66",
  "/app/microfono.js?v=0.1.66",
  "/app/ia.js?v=0.1.66",
  "/app/piani.js?v=0.1.66",
  "/app/strumenti.js?v=0.1.66",
  "/app/interprete.js?v=0.1.66",
  "/app/notizie.js?v=0.1.66",
  "/app/video.js?v=0.1.66",
  "/app/memoria.js?v=0.1.66",
  "/app/condividi-creato.js?v=0.1.66",
  "/app/invita.js?v=0.1.66",
  "/app/allegati.js?v=0.1.66",
  "/app/interruzione.js?v=0.1.66",
  "/app/conversazione.js?v=0.1.66",
  "/app/fotocamera-voce.js?v=0.1.66",
  "/app/fotocamera-voce.css?v=0.1.66",
  "/app/storico.js?v=0.1.66",
  "/app/icons/altravi-a-180.png?v=0.1.94",
  "/app/icons/altravi-a-192.png?v=0.1.94",
  "/app/icons/altravi-a-512.png?v=0.1.94",
  "/app/icons/altravi-a-maskable-512.png?v=0.1.94",
  "/app/icons/avatar-sfera-96.webp?v=0.1.66",
  "/app/icons/avatar-sfera-192.webp?v=0.1.66",
  "/app/icons/avatar-sfera-320.webp?v=0.1.66"
];

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(SHELL.map(function (u) { return c.add(new Request(u, { cache: 'reload' })).catch(function () {}); }));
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

/* Web Push gratuito per promemoria e sveglie anche ad app chiusa */
self.addEventListener('push', (event) => {
  let data = { title: '🔔 Promemoria Altravì', body: 'Hai un promemoria adesso.', url: 'https://altravi.com/', id: '', isAlarm: false };
  try {
    if (event.data) {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') data = Object.assign(data, parsed);
    }
  } catch (_) {
    try { if (event.data) data.body = event.data.text(); } catch (_) {}
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: '/app/icons/altravi-a-192.png?v=0.1.94',
      badge: '/app/icons/altravi-a-192.png?v=0.1.94',
      tag: 'altravi-rem-' + (data.id || Date.now()),
      renotify: true,
      requireInteraction: !!data.isAlarm,
      data: { url: data.url || 'https://altravi.com/', id: data.id || '' }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || 'https://altravi.com/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url && client.url.indexOf('altravi.com') !== -1 && 'focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});
