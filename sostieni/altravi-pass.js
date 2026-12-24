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

/* Caselle obbligatorie (Condizioni + Privacy, art. 59 comma 1 lett. o) — bloccano i pulsanti dei Pass finché non sono spuntate */
(function () {
  'use strict';
  var box = document.getElementById('consenso-art59');
  var terms = document.getElementById('termini-check');
  var check = document.getElementById('art59-check');
  var msg = document.getElementById('art59-msg');
  if (!box || !check || !terms) return;
  var CONF = '[Conferma attivazione immediata e rinuncia recesso art. 59 lett. o]';
  var CONF_T = '[Accetto Condizioni di vendita e Informativa privacy]';
  var section = document.getElementById('pass');
  var links = [];
  if (section) section.querySelectorAll('.tier .cta a, .upgrade a').forEach(function (a) {
    var h = a.getAttribute('href') || '';
    if (h.indexOf('wa.me/') !== -1 || h.indexOf('mailto:') === 0 || h.indexOf('buy.stripe.com') !== -1) links.push(a);
  });
  function allOk() { return terms.checked && check.checked; }
  function appendTag(t, tag) { return t.indexOf(tag) === -1 ? (t ? t + '\n' : '') + tag : t; }
  function addConfirm(a) {
    if (a.dataset.art59done) return;
    var h = a.getAttribute('href') || '';
    try {
      if (h.indexOf('wa.me/') !== -1) {
        var u = new URL(h);
        var t = u.searchParams.get('text') || '';
        t = appendTag(appendTag(t ? t + '\n' : '', CONF_T), CONF);
        u.searchParams.set('text', t);
        a.setAttribute('href', u.toString());
        a.dataset.art59done = '1';
      } else if (h.indexOf('mailto:') === 0) {
        var qi = h.indexOf('?');
        var base = qi === -1 ? h : h.slice(0, qi);
        var params = new URLSearchParams(qi === -1 ? '' : h.slice(qi + 1));
        var b = params.get('body') || '';
        b = appendTag(appendTag(b ? b + '\n' : '', CONF_T), CONF);
        params.set('body', b);
        a.setAttribute('href', base + '?' + params.toString().replace(/\+/g, '%20'));
        a.dataset.art59done = '1';
      }
    } catch (e) {}
  }
  function sync() {
    var ok = allOk();
    box.classList.toggle('ok', ok);
    if (ok) { box.classList.remove('warn', 'pulse'); if (msg) msg.hidden = true; }
    links.forEach(function (a) {
      if (ok) { a.removeAttribute('aria-disabled'); addConfirm(a); }
      else a.setAttribute('aria-disabled', 'true');
    });
  }
  function block(e, a) {
    if (allOk()) { addConfirm(a); return; }
    e.preventDefault();
    e.stopPropagation();
    if (msg) {
      if (!terms.checked && !check.checked) msg.textContent = 'Spunta prima le due caselle qui sopra per accettare le condizioni e confermare l’attivazione immediata del servizio digitale.';
      else if (!terms.checked) msg.textContent = 'Spunta prima la casella qui sopra per accettare le Condizioni di vendita e l’Informativa privacy.';
      else msg.textContent = 'Spunta prima la casella qui sopra per confermare l’attivazione immediata del servizio digitale.';
      msg.hidden = false;
    }
    box.classList.add('warn');
    box.classList.remove('pulse');
    void box.offsetWidth;
    box.classList.add('pulse');
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    var target = !terms.checked ? terms : check;
    setTimeout(function () { try { target.focus({ preventScroll: true }); } catch (x) { target.focus(); } }, reduce ? 0 : 600);
  }
  links.forEach(function (a) {
    a.addEventListener('click', function (e) { block(e, a); });
    a.addEventListener('auxclick', function (e) { block(e, a); });
  });
  terms.checked = false;
  check.checked = false;
  terms.addEventListener('change', sync);
  check.addEventListener('change', sync);
  sync();
})();
