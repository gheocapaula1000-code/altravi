/* Altravì — apertura diretta della conversazione a voce e guida per Siri e Google. */
(function () {
  'use strict';
  var T = window.AltraviaTalk;
  if (!T) return;
  var LINK = 'https://altravi.com/?voce=1';
  var ua = navigator.userAgent || '';
  var ios = /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var params = new URLSearchParams(location.search);
  var direct = params.get('voce') === '1' || /^\/parla(\/|\/index\.html)?$/.test(location.pathname);

  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function openDialog(d) {
    if (d.open) return;
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  }
  function closeDialog(d) {
    if (!d.open) return;
    if (d.close) d.close(); else d.removeAttribute('open');
  }
  function cleanAddress() {
    if (!direct) return;
    direct = false;
    try {
      var u = new URL(location.href);
      u.searchParams.delete('voce');
      if (/^\/parla(\/|\/index\.html)?$/.test(u.pathname)) u.pathname = '/';
      history.replaceState(history.state, '', u.pathname + u.search + u.hash);
    } catch (_) {}
  }

  var micIcon = '<svg viewBox="0 0 24 24" width="42" height="42" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/></svg>';

  var gate = el('dialog', 'av-gate');
  gate.id = 'av-gate';
  gate.setAttribute('aria-labelledby', 'av-gate-title');
  gate.innerHTML =
    '<div class="av-gate-inner">' +
      '<img class="av-gate-logo" src="' + ((document.querySelector('.welcome-avatar .avatar') || {}).src || '/app/icons/avatar-sfera-320.webp') + '" alt="" width="112" height="112">' +
      '<h1 id="av-gate-title">Parla con Altravì</h1>' +
      '<p id="av-gate-text" role="status" aria-live="polite">Un momento, mi preparo ad ascoltarti…</p>' +
      '<button type="button" id="av-tap" class="av-tap" hidden>' + micIcon + '<span>Tocca per parlare</span></button>' +
      '<button type="button" id="av-cancel" class="av-secondary">Preferisco scrivere</button>' +
    '</div>';
  document.body.appendChild(gate);
  var tap = gate.querySelector('#av-tap');
  var gateText = gate.querySelector('#av-gate-text');
  var cancelled = false;
  var sequence = 0;

  function cancelGate() {
    cancelled = true;
    sequence++;
    closeDialog(gate);
    cleanAddress();
  }
  function showTap(message) {
    if (cancelled) return;
    gateText.textContent = message || (ios
      ? 'L’iPhone ha bisogno di un tocco per attivare l’audio. Tocca il pulsante e poi parla: ti rispondo ad alta voce.'
      : 'Il telefono ha bisogno di un tocco per attivare il microfono o l’audio. Tocca il pulsante e poi parla: ti rispondo ad alta voce.');
    tap.hidden = false;
    openDialog(gate);
    try { tap.focus({ preventScroll: true }); } catch (_) {}
  }
  tap.addEventListener('click', function () {
    cancelled = false;
    sequence++;
    closeDialog(gate);
    // Tutto avviene dentro questo tocco, per attivare audio e microfono.
    T.open();
  });
  gate.querySelector('#av-cancel').addEventListener('click', cancelGate);
  gate.addEventListener('cancel', function (e) { e.preventDefault(); cancelGate(); });
  gate.addEventListener('keydown', function (e) { if (e.key === 'Escape') e.stopPropagation(); });

  function withTimeout(p, ms, fallback) {
    return new Promise(function (resolve) {
      var timer = setTimeout(function () { resolve(fallback); }, ms);
      Promise.resolve(p).then(function (v) { clearTimeout(timer); resolve(v); }, function () { clearTimeout(timer); resolve(fallback); });
    });
  }
  function audioAllowed() {
    try {
      var V = window.AltraviaVoice;
      var R = window.AltraviaRecorder;
      // Su iPhone Safari blocca l'audio finché la persona non tocca lo schermo.
      // Chiedere un tocco subito evita che la prima risposta resti senza voce.
      if (ios && !(navigator.userActivation && navigator.userActivation.hasBeenActive)) {
        return Promise.resolve(false);
      }
      var p = V && V.checkAutomaticAudio ? V.checkAutomaticAudio() : Promise.resolve(false);
      var c = R && R.primeAudioContext ? R.primeAudioContext() : null;
      var recording = !c || c.state === 'running' ? Promise.resolve(true) :
        Promise.resolve(c.resume()).then(function () { return c.state === 'running'; });
      return withTimeout(Promise.all([p, recording]), 700, [false, false]).then(function (ok) {
        return !!ok[0] && !!ok[1] && (!c || c.state === 'running');
      });
    } catch (_) { return Promise.resolve(false); }
  }
  function microphonePermission() {
    try {
      if (!navigator.permissions || !navigator.permissions.query) return Promise.resolve('unknown');
      return withTimeout(navigator.permissions.query({ name: 'microphone' }).then(function (p) { return p.state; }), 500, 'unknown');
    } catch (_) { return Promise.resolve('unknown'); }
  }

  if (T.onAutomaticFailure) {
    T.onAutomaticFailure(function (err) {
      var name = err && err.name;
      showTap(name === 'NotAllowedError' || name === 'SecurityError'
        ? 'Non riesco ancora a usare il microfono. Tocca il pulsante e scegli «Consenti» se il telefono te lo chiede.'
        : 'Tocca il pulsante per attivare il microfono e cominciare a parlare.');
    });
  }

  var talk = document.getElementById('talk-view');
  if (talk && direct) {
    var wasOpen = !talk.hidden;
    new MutationObserver(function () {
      var now = !talk.hidden;
      if (wasOpen && !now && !gate.open) cleanAddress();
      wasOpen = now;
    }).observe(talk, { attributes: true, attributeFilter: ['hidden'] });
  }

  async function startDirect() {
    var my = ++sequence;
    tap.hidden = true;
    openDialog(gate);
    var results = await Promise.all([audioAllowed(), microphonePermission()]);
    if (cancelled || my !== sequence) return;
    if (!results[0]) { showTap(); return; }
    if (results[1] === 'denied') {
      showTap('Il microfono non è ancora permesso. Tocca il pulsante e consenti l’uso del microfono, oppure consenti il microfono per Altravì nelle impostazioni del telefono.');
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { showTap(); return; }
    closeDialog(gate);
    T.openAutomatically();
  }

  /* ---------- Guida ---------- */
  var guide = el('dialog', 'av-guide');
  guide.id = 'av-guide';
  guide.setAttribute('aria-labelledby', 'av-guide-title');
  guide.innerHTML =
    '<div class="av-guide-inner">' +
      '<div class="av-guide-head"><h2 id="av-guide-title">Apri Altravì con la voce</h2>' +
      '<button type="button" class="av-close" id="av-guide-close" aria-label="Chiudi la guida">✕</button></div>' +
      '<div class="av-tabs" role="tablist" aria-label="Scegli il tuo telefono">' +
        '<button type="button" role="tab" id="av-tab-iphone" aria-controls="av-panel-iphone">iPhone</button>' +
        '<button type="button" role="tab" id="av-tab-android" aria-controls="av-panel-android">Android</button>' +
      '</div>' +
      '<section id="av-panel-iphone" role="tabpanel" aria-labelledby="av-tab-iphone" tabindex="0" hidden>' +
        '<p class="av-intro">Lo prepari una sola volta, sul tuo iPhone.</p>' +
        '<div class="av-linkbox"><p id="av-address">https://altravi.com/?voce=1</p>' +
          '<button type="button" class="av-primary" id="av-copy">Copia l’indirizzo</button>' +
          '<p id="av-copy-status" role="status" aria-live="polite"></p></div>' +
        '<ol class="av-steps">' +
          '<li>Tocca <strong>«Copia l’indirizzo»</strong>. Apri l’app <strong>Comandi Rapidi</strong> dell’iPhone e crea un nuovo comando con il <strong>+</strong>.</li>' +
          '<li>Cerca e aggiungi l’azione <strong>«Apri URL»</strong>, poi incolla l’indirizzo che hai copiato.</li>' +
          '<li>Tocca il nome in alto, scegli <strong>«Rinomina»</strong> e scrivi soltanto <strong>«Altravì»</strong>. Poi salva con <strong>«Fine»</strong>.</li>' +
          '<li>Da ora di’ <strong>«Ehi Siri, Altravì»</strong>. Altravì si aprirà pronta per parlare: se te lo chiede, tocca <strong>«Tocca per parlare»</strong>.</li>' +
        '</ol>' +
        '<p class="av-fallback">Se a volte non funziona, cambia il nome in <strong>«Apri Altravì»</strong> e di’ <strong>«Ehi Siri, Apri Altravì»</strong>.</p>' +
        '<a class="av-outline" href="shortcuts://create-shortcut" id="av-shortcuts">Apri Comandi Rapidi</a>' +
      '</section>' +
      '<section id="av-panel-android" role="tabpanel" aria-labelledby="av-tab-android" tabindex="0" hidden>' +
        '<p>Aggiungi Altravì al telefono: aprila in Chrome, tocca i <strong>tre puntini</strong> in alto a destra e poi <strong>«Installa app»</strong> o <strong>«Aggiungi a schermata Home»</strong>.</p>' +
        '<p class="av-phrase">Poi di’ <strong>«Ok Google, apri Altravì»</strong>.</p>' +
        '<p>Puoi provare anche <strong>«Hey Google, Altravì»</strong>, ma non funziona su tutti i telefoni. Quando Altravì si apre, tocca <strong>«Parla con Altravì»</strong>.</p>' +
        '<p>Per parlare subito, tieni premuta l’icona di Altravì e tocca <strong>«Parla con Altravì»</strong>.</p>' +
      '</section>' +
      '<a class="av-try" id="av-try" href="https://altravi.com/?voce=1">Prova adesso a parlare</a>' +
      '<button type="button" class="av-secondary" id="av-guide-done">Chiudi</button>' +
    '</div>';
  document.body.appendChild(guide);

  var tabs = ['iphone', 'android'];
  function select(which, focus) {
    tabs.forEach(function (t) {
      var b = document.getElementById('av-tab-' + t);
      var active = t === which;
      b.setAttribute('aria-selected', active ? 'true' : 'false');
      b.tabIndex = active ? 0 : -1;
      document.getElementById('av-panel-' + t).hidden = !active;
      if (active && focus) b.focus();
    });
  }
  tabs.forEach(function (t, i) {
    var b = document.getElementById('av-tab-' + t);
    b.addEventListener('click', function () { select(t, false); });
    b.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        select(tabs[(i + 1) % tabs.length], true);
      }
    });
  });
  function showGuide() {
    select(ios ? 'iphone' : 'android', false);
    openDialog(guide);
    guide.scrollTop = 0;
    var inner = guide.firstElementChild;
    if (inner) inner.scrollTop = 0;
  }
  function hideGuide() { closeDialog(guide); }
  document.getElementById('av-guide-close').addEventListener('click', hideGuide);
  document.getElementById('av-guide-done').addEventListener('click', hideGuide);
  guide.addEventListener('click', function (e) { if (e.target === guide) hideGuide(); });
  guide.addEventListener('keydown', function (e) { if (e.key === 'Escape') e.stopPropagation(); });

  function copied(ok) {
    document.getElementById('av-copy-status').textContent = ok
      ? 'Indirizzo copiato.'
      : 'Tieni premuto l’indirizzo qui sopra e scegli «Copia».';
  }
  function fallbackCopy() {
    var ok = false;
    var area = document.createElement('textarea');
    area.value = LINK;
    area.setAttribute('readonly', '');
    area.className = 'av-copy-area';
    guide.appendChild(area);
    try {
      area.select();
      area.setSelectionRange(0, LINK.length);
      ok = document.execCommand('copy');
    } catch (_) {}
    area.remove();
    document.getElementById('av-copy').focus({ preventScroll: true });
    if (!ok) {
      try {
        var range = document.createRange();
        range.selectNodeContents(document.getElementById('av-address'));
        var s = window.getSelection();
        s.removeAllRanges(); s.addRange(range);
      } catch (_) {}
    }
    copied(ok);
  }
  document.getElementById('av-copy').addEventListener('click', function () {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(LINK).then(function () { copied(true); }, fallbackCopy);
      } else fallbackCopy();
    } catch (_) { fallbackCopy(); }
  });
  document.getElementById('av-try').addEventListener('click', function (e) {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    hideGuide();
    var mine = document.getElementById('dlg-mine');
    if (mine) closeDialog(mine);
    cancelled = false;
    sequence++;
    T.open();
  });

  var mine = document.querySelector('#dlg-mine .sheet-inner');
  if (mine) {
    var card = el('button', 'av-card', '<span><strong>Apri Altravì con la voce</strong><small>Scopri come chiamarla con Siri o Google</small></span><span aria-hidden="true">›</span>');
    card.type = 'button';
    card.id = 'av-mine-card';
    card.addEventListener('click', showGuide);
    var before = document.getElementById('mine-msg');
    if (before && before.parentNode === mine) mine.insertBefore(card, before);
    else mine.appendChild(card);
  }
  window.AltraviaAperturaVocale = { showGuide: showGuide };

  if (direct) {
    tap.hidden = true;
    openDialog(gate);
    if (document.readyState === 'complete') startDirect();
    else window.addEventListener('load', function () { if (!cancelled) startDirect(); }, { once: true });
  }
})();
