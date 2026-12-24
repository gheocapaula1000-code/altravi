/* Altravì — PWA: registrazione Service Worker, banner «Nuova versione disponibile», trascina per aggiornare */
(function () {
  'use strict';
  // Banner nuova versione
  var banner = document.getElementById('upd');
  var btn = document.getElementById('upd-btn');
  var waiting = null;
  function showUpdate(w) { waiting = w; if (banner) banner.hidden = false; }
  if ('serviceWorker' in navigator) {
    var hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (hadController && !window.__altraviReloading) { window.__altraviReloading = true; location.reload(); }
    });
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js').then(function (reg) {
        if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting);
        reg.addEventListener('updatefound', function () {
          var nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', function () {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) showUpdate(nw);
          });
        });
        setInterval(function () { reg.update().catch(function () {}); }, 60 * 60 * 1000);
      }).catch(function () {});
    });
  }
  if (btn) btn.addEventListener('click', function () {
    if (waiting) { try { waiting.postMessage({ type: 'SKIP_WAITING' }); } catch (e) {} }
    setTimeout(function () { location.reload(); }, 1200);
  });

  // Trascina per aggiornare (pull-to-refresh)
  var ptr = document.getElementById('ptr');
  var label = ptr ? ptr.querySelector('.ptr-label') : null;
  var startY = 0, dist = 0, pulling = false, threshold = 80;
  function atTop() { return (window.scrollY || document.documentElement.scrollTop || 0) <= 0; }
  document.addEventListener('touchstart', function (e) {
    if (e.touches.length !== 1 || !atTop()) { pulling = false; return; }
    startY = e.touches[0].clientY; dist = 0; pulling = true;
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    if (!pulling) return;
    dist = e.touches[0].clientY - startY;
    if (dist <= 0 || !atTop()) { if (ptr) ptr.classList.remove('show'); return; }
    if (e.cancelable) e.preventDefault();
    if (ptr) {
      ptr.classList.add('show');
      ptr.style.transform = 'translate(-50%,' + Math.min(dist * 0.5, 64) + 'px)';
      if (label) label.textContent = dist >= threshold ? 'Rilascia per aggiornare' : 'Trascina per aggiornare';
    }
  }, { passive: false });
  function end() {
    if (!pulling) return;
    pulling = false;
    if (ptr) ptr.style.transform = '';
    if (dist >= threshold && atTop()) {
      if (ptr) { ptr.classList.add('show', 'loading'); }
      if (label) label.textContent = 'Aggiornamento…';
      setTimeout(function () { location.reload(); }, 350);
    } else if (ptr) { ptr.classList.remove('show'); }
    dist = 0;
  }
  document.addEventListener('touchend', end, { passive: true });
  document.addEventListener('touchcancel', function () { pulling = false; if (ptr) { ptr.classList.remove('show'); ptr.style.transform = ''; } }, { passive: true });
})();
