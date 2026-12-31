/* Altravì si è spostata: il vecchio indirizzo /ia/ porta subito a altravi.com. */
function altraviNuovoIndirizzo(raw) {
  var u = new URL(raw, location.origin);
  var rest = u.pathname.replace(/^\/ia(?=\/|$)/, '');
  var target = '/';
  if (["/ia/allegati.css","/ia/allegati.js","/ia/conversazione.css","/ia/conversazione.js","/ia/ia.css","/ia/ia.js","/ia/icons/AltraV_AI_icona-16.png","/ia/icons/AltraV_AI_icona-180.png","/ia/icons/AltraV_AI_icona-192.png","/ia/icons/AltraV_AI_icona-32.png","/ia/icons/AltraV_AI_icona-512.png","/ia/icons/AltraV_AI_icona.png","/ia/icons/avatar-sfera-192.webp","/ia/icons/avatar-sfera-320.webp","/ia/icons/avatar-sfera-96.webp","/ia/icons/avatar-sfera.png","/ia/icons/favicon.ico","/ia/icons/icon-maskable-512.png","/ia/manifest.webmanifest","/ia/microfono.js","/ia/nuovo.css","/ia/piani.css","/ia/piani.js","/ia/pwa.css","/ia/pwa.js","/ia/registrazione.js","/ia/storico.js","/ia/strumenti.css","/ia/strumenti.js","/ia/voce.js"].indexOf('/ia' + rest) >= 0) target = '/app' + rest;
  return location.origin + target + u.search + u.hash;
}
function altraviSalvaLostey() {
  try {
    var dati = {};
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k && (k.indexOf('altravi-assistente') === 0 || k.indexOf('unione-') === 0 || k.indexOf('lostey') === 0)) dati[k] = localStorage.getItem(k);
    }
    if (Object.keys(dati).length) window.name = 'unione-trasferimento-v1' + JSON.stringify(dati);
  } catch (e) {}
}
function altraviLostey(raw) {
  var u = new URL(raw, location.origin);
  var rest = u.pathname.replace(/^\/assistente(?=\/|$)/, '');
  if (!rest || rest === '/' || rest === '/index.html') rest = '/';
  rest = '/' + rest.replace(/^\/+/, '');
  return 'https://lostey.app' + rest + u.search + u.hash;
}
self.addEventListener('install', function (e) { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil((async function () {
    var keys = await caches.keys();
    await Promise.all(keys.filter(function (k) { return k.indexOf('altravi-ia-') === 0; }).map(function (k) { return caches.delete(k); }));
    await self.clients.claim();
    var list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    await Promise.all(list.map(function (c) {
      try {
        var u = new URL(c.url);
        if (u.origin === self.location.origin && /^\/ia(\/|$)/.test(u.pathname)) return c.navigate(c.url).catch(function () {});
      } catch (_) {}
      return null;
    }));
  })());
});
self.addEventListener('message', function (e) {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var u = new URL(req.url);
  if (u.origin !== self.location.origin || !/^\/ia(\/|$)/.test(u.pathname)) return;
  var main = u.pathname === '/ia' || u.pathname === '/ia/' || u.pathname === '/ia/index.html';
  if (main) {
    // La pagina di passaggio conserva query e frammento (anche per i link di accesso).
    e.respondWith(fetch(new Request(req.url, { cache: 'no-store', credentials: 'same-origin' })).then(function (r) {
      if (r && r.ok) return r;
      return Response.redirect(altraviNuovoIndirizzo(req.url), 302);
    }).catch(function () {
      return Response.redirect(altraviNuovoIndirizzo(req.url), 302);
    }));
    return;
  }
  e.respondWith(Promise.resolve(Response.redirect(altraviNuovoIndirizzo(req.url), 302)));
});
