/* Banner «Installa Altravì» sulla home, visibile anche se il vecchio riquadro è nascosto. */
(function () {
  'use strict';
  var KEY = 'altravi-install-later';
  var DAYS = 4;
  var deferred = window.__altraviIaEarlyInstall || null;

  function standalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  }
  function snoozed() {
    try {
      var t = Number(localStorage.getItem(KEY) || '0');
      return t && (Date.now() - t) < DAYS * 86400000;
    } catch (_) { return false; }
  }
  function ua() { return navigator.userAgent || ''; }
  function isIOS() {
    return /iphone|ipad|ipod/i.test(ua()) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function isIOSChrome() { return isIOS() && /CriOS/i.test(ua()); }
  function isIOSSafari() { return isIOS() && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua()); }

  function shareIcon() {
    return '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3"/><path d="m8 7 4-4 4 4"/><path d="M8 10H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-2"/></svg>';
  }
  function homeIcon() {
    return '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/></svg>';
  }

  function stepsIOS() {
    var where = isIOSChrome()
      ? 'Tocca l’icona <strong>Condividi</strong> nella barra dell’indirizzo, in alto.'
      : 'Tocca <strong>Condividi</strong>, il quadrato con la freccia in su, in basso.';
    if (isIOS() && !isIOSChrome() && !isIOSSafari()) {
      where = 'Tocca <strong>Condividi</strong>, il quadrato con la freccia in su.';
    }
    return '<ol class="mps-install-steps">' +
      '<li><span class="mps-install-ico">' + shareIcon() + '</span><span>' + where + '</span></li>' +
      '<li><span class="mps-install-ico">' + homeIcon() + '</span><span>Poi tocca <strong>Aggiungi alla schermata Home</strong>.</span></li>' +
      '</ol>';
  }

  function androidBody() {
    if (deferred) {
      return '<button type="button" class="mps-install-go" id="mps-install-go">Installa l’app</button>';
    }
    return '<p class="mps-install-text">Se il pulsante non compare, apri il menu <strong>⋮</strong> in alto a destra e tocca <strong>Installa app</strong> oppure <strong>Aggiungi a schermata Home</strong>.</p>' +
      '<button type="button" class="mps-install-go" id="mps-install-go" hidden>Installa l’app</button>';
  }

  function ensureCard() {
    var home = document.getElementById('mps-home');
    if (!home) return null;
    var card = document.getElementById('mps-install');
    if (card) return card;
    card = document.createElement('section');
    card.id = 'mps-install';
    card.className = 'mps-install';
    card.setAttribute('aria-label', 'Installa Altravì');
    var wa = home.querySelector('.mps-wa-row');
    if (wa) home.insertBefore(card, wa);
    else home.appendChild(card);
    return card;
  }

  function render() {
    var card = ensureCard();
    if (!card) return;
    if (standalone() || snoozed()) { card.hidden = true; return; }
    var ios = isIOS();
    card.hidden = false;
    card.innerHTML =
      '<div class="mps-install-head"><img class="mps-install-logo" src="/app/icons/altravi-a-192.png?v=0.1.96" width="64" height="64" alt="" /><h2 class="mps-install-title">Installa Altravì</h2></div>' +
      '<p class="mps-install-text">Mettila sulla schermata del telefono: la apri con un tocco, come le altre app.</p>' +
      (ios ? stepsIOS() : androidBody()) +
      '<button type="button" class="mps-install-later" id="mps-install-later">Non ora</button>';
    var later = document.getElementById('mps-install-later');
    if (later) later.addEventListener('click', function () {
      try { localStorage.setItem(KEY, String(Date.now())); } catch (_) {}
      card.hidden = true;
    });
    var go = document.getElementById('mps-install-go');
    if (go) go.addEventListener('click', function () {
      if (!deferred) return;
      deferred.prompt();
      deferred.userChoice.then(function () { deferred = null; card.hidden = true; }).catch(function () {});
    });
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    window.__altraviIaEarlyInstall = e;
    render();
  });
  window.addEventListener('appinstalled', function () {
    deferred = null;
    var card = document.getElementById('mps-install');
    if (card) card.hidden = true;
  });

  function start() {
    render();
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      if (document.getElementById('mps-home') || tries > 40) {
        clearInterval(timer);
        render();
      }
    }, 250);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
