/* Altravì — installazione, trascina per aggiornare e nuove versioni. Codice ripreso dall'Assistente. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  var deferredPrompt = null;
  var installBox = $('install');
  function isStandalone() { return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true; }
  var dismissed = false;
  try { dismissed = localStorage.getItem('altravi-ia-install-no') === '1'; } catch (e) {}
  var moved = document.getElementById('spostamento');
  if (moved) {
    try { if (isStandalone() && localStorage.getItem('altravia_da_vecchio_ia') === '1') moved.hidden = false; } catch (e) {}
    document.getElementById('spostamento-close').addEventListener('click', function () {
      moved.hidden = true;
      try { localStorage.setItem('altravia_da_vecchio_ia', 'visto'); } catch (e) {}
    });
  }
  if ('serviceWorker' in navigator && navigator.serviceWorker.getRegistration) {
    ['/ia/', '/app/'].forEach(function (oldScope) {
      navigator.serviceWorker.getRegistration(oldScope).then(function (reg) {
        if (reg && reg.scope === location.origin + oldScope) reg.update().catch(function () {});
      }).catch(function () {});
    });
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    if (isStandalone() || dismissed) return;
    installBox.hidden = false; $('install-android').hidden = false; $('install-ios').hidden = true;
  });
  $('btn-install').addEventListener('click', function () {
    if (!deferredPrompt) return;
    if (isStandalone()) { installBox.hidden = true; return; }
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then(function () { deferredPrompt = null; installBox.hidden = true; }).catch(function () {});
  });
  window.addEventListener('appinstalled', function () { installBox.hidden = true; });
  $('install-close').addEventListener('click', function () { installBox.hidden = true; try { localStorage.setItem('altravi-ia-install-no', '1'); } catch (e) {} });
  var ua = navigator.userAgent || '';
  var isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIOS && !isStandalone() && !dismissed) { installBox.hidden = false; $('install-ios').hidden = false; $('install-android').hidden = true; }


  var waitingWorker = null;
  var swRegistration = null;
  var updateBanner = $('upd');
  if (updateBanner && window.ResizeObserver) {
    new ResizeObserver(function () {
      if (!updateBanner.hidden) document.documentElement.style.setProperty('--upd-height', updateBanner.getBoundingClientRect().height + 'px');
    }).observe(updateBanner);
  }
  if ('serviceWorker' in navigator) {
    function ownController() {
      var c = navigator.serviceWorker.controller;
      return !!c && new URL(c.scriptURL).pathname === '/sw.js';
    }
    var hadController = ownController();
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (hadController && !window.__altraviIaReload) { window.__altraviIaReload = true; location.reload(); }
    });
    var registerWorker = function () {
      navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).then(function (reg) {
        swRegistration = reg;
        function checkWaiting() {
          if (reg.waiting && ownController()) { waitingWorker = reg.waiting; $('upd').hidden = false; }
        }
        checkWaiting();
        reg.update().then(checkWaiting, function () {});
        reg.addEventListener('updatefound', function () {
          var nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', function () {
            if (nw.state === 'installed' && ownController()) { waitingWorker = nw; $('upd').hidden = false; }
          });
        });
        document.addEventListener('visibilitychange', function () {
          if (!document.hidden) reg.update().then(checkWaiting, function () {});
        });
        window.addEventListener('pageshow', function () {
          reg.update().then(checkWaiting, function () {});
        });
        setInterval(function () { reg.update().then(checkWaiting, function () {}); }, 30 * 60 * 1000);
      }).catch(function () {});
    };
    if (document.readyState === 'complete') registerWorker();
    else document.addEventListener('DOMContentLoaded', registerWorker);
  }
  function activateWaitingAndReload() {
    var w = waitingWorker || (swRegistration && swRegistration.waiting);
    if (w) {
      try { w.postMessage({ type: 'SKIP_WAITING' }); } catch (e) {}
      setTimeout(function () { location.reload(); }, 1200);
      return;
    }
    if ('serviceWorker' in navigator && navigator.serviceWorker.getRegistration) {
      navigator.serviceWorker.getRegistration('/').then(function (reg) {
        if (reg && reg.waiting) { try { reg.waiting.postMessage({ type: 'SKIP_WAITING' }); } catch (e) {} }
        setTimeout(function () { location.reload(); }, 800);
      }, function () { location.reload(); });
      return;
    }
    location.reload();
  }
  $('upd-btn').addEventListener('click', activateWaitingAndReload);

  // ---------------- TRASCINA PER AGGIORNARE ----------------
  (function () {
    var ptr = $('ptr');
    var label = ptr.querySelector('.ptr-label');
    var startY = 0, dist = 0, pulling = false, threshold = 80;
    function atTop() { return (window.scrollY || document.documentElement.scrollTop || 0) <= 0; }
    document.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1 || !atTop() || document.querySelector('dialog[open]') || document.body.classList.contains('storico-modale')) { pulling = false; return; }
      var el = e.target;
      if (el && el.closest && el.closest('textarea, input, select, .composer, .storico')) { pulling = false; return; }
      while (el && el !== document.body && el !== document.documentElement) {
        if (el.scrollTop > 0) { pulling = false; return; }
        el = el.parentElement;
      }
      startY = e.touches[0].clientY; dist = 0; pulling = true;
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (!pulling) return;
      dist = e.touches[0].clientY - startY;
      if (dist <= 0 || !atTop()) { ptr.classList.remove('show'); return; }
      if (e.cancelable) e.preventDefault();
      ptr.classList.add('show');
      ptr.style.transform = 'translate(-50%,' + Math.min(dist * 0.5, 64) + 'px)';
      label.textContent = dist >= threshold ? 'Rilascia per aggiornare' : 'Trascina verso il basso per aggiornare';
    }, { passive: false });
    function end() {
      if (!pulling) return;
      pulling = false;
      ptr.style.transform = '';
      if (dist >= threshold && atTop()) {
        ptr.classList.add('show', 'loading');
        label.textContent = 'Aggiornamento…';
        setTimeout(activateWaitingAndReload, 350);
      } else ptr.classList.remove('show');
      dist = 0;
    }
    document.addEventListener('touchend', end, { passive: true });
    document.addEventListener('touchcancel', function () { pulling = false; ptr.classList.remove('show'); ptr.style.transform = ''; }, { passive: true });

  })();
  function hideIfStandalone() {
    if (isStandalone()) installBox.hidden = true;
  }
  hideIfStandalone();
  window.addEventListener('pageshow', hideIfStandalone);
  if (window.matchMedia) {
    var standaloneQuery = window.matchMedia('(display-mode: standalone)');
    if (standaloneQuery.addEventListener) standaloneQuery.addEventListener('change', hideIfStandalone);
  }
  window.addEventListener('appinstalled', function () { deferredPrompt = null; installBox.hidden = true; });

  if (window.__altraviIaEarlyInstall) {
    deferredPrompt = window.__altraviIaEarlyInstall;
    window.__altraviIaEarlyInstall = null;
  }
  window.addEventListener('beforeinstallprompt', function () {
    window.__altraviIaEarlyInstall = null;
  });
  if (deferredPrompt && !isStandalone() && !dismissed) {
    installBox.hidden = false; $('install-android').hidden = false; $('install-ios').hidden = true;
  }
})();
