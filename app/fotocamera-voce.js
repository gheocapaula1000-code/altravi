/* Altravì 0.1.48 — nella conversazione a voce: «apri la fotocamera e dimmi cosa vedi».
   Riconosce la frase dal testo trascritto, apre la fotocamera posteriore dentro «Parla con Altravì»,
   prende un fotogramma e lo manda con la domanda al percorso delle foto già esistente (stesso conteggio).
   Mentre la fotocamera è aperta, ogni nuova domanda porta un fotogramma nuovo. */
(function () {
  'use strict';
  var form = document.getElementById('composer');
  var input = document.getElementById('msg');
  var view = document.getElementById('talk-view');
  if (!form || !input || !view) return;

  var PERM_KEY = 'altravia_camera_ok';
  var stream = null;
  var camOpen = false;      // fotocamera accesa e visibile
  var camWanted = false;    // richiesta in corso o aperta
  var pendingAsk = null;    // domanda da mandare appena la fotocamera è pronta
  var opening = null;
  var resend = false;
  var bypass = false;
  var lastHandledText = null;
  var lastHandledAt = 0;
  var frameCount = 0;

  function norm(s) {
    return String(s || '').toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[’'`]/g, ' ')
      .replace(/[^a-z0-9 ]+/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  function talkOpen() { return !!(window.AltraviaTalk && window.AltraviaTalk.isOpen && window.AltraviaTalk.isOpen()); }

  var CLOSE_RE = /\b(chiudi|chiudere|spegni|spegnere|togli|ferma|basta|disattiva|nascondi)\b( la| il)?\s*(foto ?camera|fotocamera|camera|telecamera|video)\b|\b(foto ?camera|fotocamera|camera)\b.*\b(chiudi|spegni|basta)\b/;
  var OPEN_RE = /\b(apri|aprire|accendi|accendere|attiva|attivare|usa|avvia)\b.*\b(foto ?camera|fotocamera|camera|telecamera)\b/;
  var SEE_RE = /^(e |allora |ok |adesso |ora |dai )*(guarda|guardami|guarda qui|guarda questo|guarda qua|guarda un po|inquadra|inquadra questo|inquadra qui|cosa vedi|che cosa vedi|cosa stai vedendo|che cosa stai vedendo|dimmi cosa vedi|dimmi che cosa vedi|cos e questo|cosa e questo|che cos e questo|cos e questa|cosa e questa|che cos e|cos e|leggimi questo|leggimi questa|leggimi qua|leggilo|leggimelo|riesci a vedere|vedi questo|vedi qualcosa|cosa c e qui|cosa c e davanti|dimmi cosa c e)\b/;
  var SEE_ANY_RE = /\b(cosa vedi|che cosa vedi|dimmi cosa vedi|inquadra|leggimi quest[oa]|guarda (questo|questa|qui|qua))\b/;

  function intent(text) {
    var t = norm(text);
    if (!t) return null;
    if (CLOSE_RE.test(t)) return 'close';
    if (OPEN_RE.test(t)) return 'open';
    if (SEE_RE.test(t) && t.split(' ').length <= 8 && !/^guarda (che|se|come|quando)\b/.test(t)) return 'see';
    if (t.split(' ').length <= 7 && SEE_ANY_RE.test(t)) return 'see';
    return null;
  }

  /* ---------- Interfaccia dentro la conversazione a voce ---------- */
  var layer = document.createElement('div');
  layer.id = 'talk-cam';
  layer.className = 'talk-cam';
  layer.hidden = true;
  layer.innerHTML =
    '<video id="talk-cam-video" playsinline muted autoplay></video>' +
    '<button type="button" class="talk-cam-close" id="talk-cam-close" aria-label="Chiudi la fotocamera">✕</button>' +
    '<p class="talk-cam-hint" id="talk-cam-hint" role="status" aria-live="polite"></p>' +
    '<button type="button" class="talk-cam-tap" id="talk-cam-tap" hidden>Tocca per aprire la fotocamera</button>';
  view.appendChild(layer);
  var video = layer.querySelector('#talk-cam-video');
  var hint = layer.querySelector('#talk-cam-hint');
  var tapBtn = layer.querySelector('#talk-cam-tap');
  video.setAttribute('playsinline', '');
  video.setAttribute('muted', '');
  video.muted = true;

  function setState(text) {
    var s = document.getElementById('talk-state');
    if (s && text) s.textContent = text;
  }

  function stopStream() {
    if (stream) { try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {} }
    stream = null;
    try { video.srcObject = null; } catch (_) {}
  }
  function closeCamera() {
    camOpen = false;
    camWanted = false;
    pendingAsk = null;
    opening = null;
    stopStream();
    layer.hidden = true;
    tapBtn.hidden = true;
    view.classList.remove('talk-cam-on');
  }

  function requestCamera() {
    return navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } },
      audio: false
    });
  }
  function cameraReady(s) {
    if (!camWanted || !talkOpen()) { try { s.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {} return; }
    stream = s;
    try { localStorage.setItem(PERM_KEY, '1'); } catch (_) {}
    video.srcObject = s;
    var p = video.play();
    if (p && p.catch) p.catch(function () {});
    camOpen = true;
    tapBtn.hidden = true;
    hint.textContent = 'Ti sto guardando. Chiedimi pure, oppure di’ «chiudi la fotocamera».';
    var ask = pendingAsk;
    pendingAsk = null;
    waitFrame().then(function () {
      if (!camOpen) return;
      if (ask != null) sendWithFrame(ask);
    });
  }
  function cameraFailed(err) {
    if (!camWanted) return;
    var name = err && err.name;
    tapBtn.hidden = false;
    if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') {
      var remembered = false;
      try { remembered = localStorage.getItem(PERM_KEY) === '1'; } catch (_) {}
      hint.textContent = remembered
        ? 'La fotocamera non è permessa. Controlla il permesso della fotocamera per Altravì nelle impostazioni del telefono, poi tocca il pulsante.'
        : 'Per guardare mi serve il permesso della fotocamera. Tocca il pulsante e scegli «Consenti».';
    } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
      hint.textContent = 'Non trovo una fotocamera su questo dispositivo.';
      tapBtn.hidden = true;
    } else {
      hint.textContent = 'Non riesco ad aprire la fotocamera da sola. Tocca il pulsante per aprirla.';
    }
    setState('Tocca «Tocca per aprire la fotocamera».');
  }
  function openCamera(question) {
    camWanted = true;
    pendingAsk = question;
    layer.hidden = false;
    view.classList.add('talk-cam-on');
    tapBtn.hidden = true;
    hint.textContent = 'Apro la fotocamera…';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      hint.textContent = 'Questo telefono non mi lascia usare la fotocamera da qui.';
      return;
    }
    // La conversazione a voce è partita con un tocco: provo subito. Se il telefono vuole un tocco, mostro il pulsante.
    opening = requestCamera();
    opening.then(cameraReady, cameraFailed);
  }
  tapBtn.addEventListener('click', function () {
    tapBtn.hidden = true;
    hint.textContent = 'Apro la fotocamera…';
    camWanted = true;
    requestCamera().then(cameraReady, cameraFailed);
  });
  layer.querySelector('#talk-cam-close').addEventListener('click', function () {
    closeCamera();
    setState('Ho chiuso la fotocamera. Ti ascolto…');
  });

  function waitFrame() {
    return new Promise(function (resolve) {
      var start = Date.now();
      (function check() {
        if (video.videoWidth && video.readyState >= 2) {
          // Un attimo perché la messa a fuoco si sistemi.
          setTimeout(resolve, 350);
          return;
        }
        if (Date.now() - start > 6000) { resolve(); return; }
        setTimeout(check, 80);
      })();
    });
  }
  function grabFrame() {
    if (!video.videoWidth) return null;
    var w = video.videoWidth, h = video.videoHeight;
    var scale = Math.min(1, 1280 / Math.max(w, h, 1));
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * scale));
    c.height = Math.max(1, Math.round(h * scale));
    c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
    var url = c.toDataURL('image/jpeg', 0.82);
    var b64 = url.split(',')[1] || '';
    if (!b64) return null;
    frameCount++;
    return { name: 'fotocamera-voce.jpg', type: 'image/jpeg', data: b64, previewUrl: url, size: Math.floor(b64.length * 0.75), isImage: true };
  }

  function questionFor(text, first) {
    var t = String(text || '').trim();
    var n = norm(t);
    if (first && (/^(apri|accendi|attiva|usa|avvia)( la| il)? (foto ?camera|fotocamera|camera|telecamera)( per favore)?$/.test(n) || !t)) {
      return 'Guarda con la fotocamera: cosa vedi? Descrivilo in modo semplice e breve, parlando.';
    }
    return t + ' (Guarda la foto appena presa dalla fotocamera e rispondi in modo breve, come in una conversazione a voce.)';
  }

  function sendWithFrame(text, first) {
    var shot = grabFrame();
    var A = window.AltraviaAttachments;
    if (shot && A && A.addShot) A.addShot(shot);
    input.value = shot ? questionFor(text, first) : (String(text || '').trim() || 'Cosa vedi?');
    resend = true;
    try { form.requestSubmit(); } catch (_) { form.dispatchEvent(new Event('submit', { cancelable: true })); }
    bypass = false;
    hint.textContent = shot ? 'Ho guardato. Puoi chiedermi altro, oppure dire «chiudi la fotocamera».' : 'La fotocamera non è ancora pronta.';
  }

  function sayLocal(text) {
    // Risposta breve detta a voce senza passare dal servizio (es. chiusura).
    try {
      if (window.AltraviaVoice && window.AltraviaVoice.read) window.AltraviaVoice.read(text, '');
    } catch (_) {}
  }

  form.addEventListener('submit', function (e) {
    if (bypass) return;
    if (!talkOpen()) return;
    var text = String(input.value || '').trim();
    if (resend) { resend = false; return; }
    var what = intent(text);
    var now = Date.now();
    // La stessa frase arrivata due volte in un attimo (fine frase + «Ho finito di parlare») conta una volta sola.
    if ((camOpen || camWanted || what) && text === lastHandledText && now - lastHandledAt < 2500) {
      e.preventDefault(); e.stopImmediatePropagation();
      return;
    }
    lastHandledText = text; lastHandledAt = now;

    if (what === 'close' && (camOpen || camWanted)) {
      e.preventDefault(); e.stopImmediatePropagation();
      closeCamera();
      sayLocal('Ho chiuso la fotocamera.');
      setState('Ho chiuso la fotocamera.');
      setTimeout(function () {
        if (talkOpen() && window.AltraviaTalk.listenAgain) window.AltraviaTalk.listenAgain();
        setState('Ho chiuso la fotocamera. Ti ascolto…');
      }, 1800);
      return;
    }
    if (what === 'close') return; // nessuna fotocamera aperta: domanda normale

    if (camOpen) {
      // Fotocamera aperta: ogni domanda usa un fotogramma nuovo.
      e.preventDefault(); e.stopImmediatePropagation();
      waitFrame().then(function () { if (camOpen) sendWithFrame(text, false); });
      return;
    }
    if (camWanted) {
      // Apertura in corso o in attesa del tocco: la domanda parte appena la fotocamera è pronta.
      e.preventDefault(); e.stopImmediatePropagation();
      pendingAsk = text;
      return;
    }
    if (what === 'open' || what === 'see') {
      e.preventDefault(); e.stopImmediatePropagation();
      openCamera(text);
    }
  }, true);

  // Se si esce dalla conversazione a voce, si spegne anche la fotocamera.
  new MutationObserver(function () {
    if (view.hidden && (camOpen || camWanted)) closeCamera();
  }).observe(view, { attributes: true, attributeFilter: ['hidden'] });
  window.addEventListener('pagehide', function () { if (camOpen || camWanted) closeCamera(); });

  window.AltraviaTalkCamera = {
    intent: intent,
    isOpen: function () { return camOpen; },
    frames: function () { return frameCount; },
    close: closeCamera
  };
})();
