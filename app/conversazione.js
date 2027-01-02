/* Altravì — conversazione a voce a mani libere, nella stessa conversazione del testo.
   Modulo separato: usa il campo di scrittura e il pulsante Invia già esistenti,
   quindi ogni frase detta compare nella chat come testo. */
(function () {
  'use strict';
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var form = document.getElementById('composer');
  var input = document.getElementById('msg');
  var send = document.getElementById('btn-send');
  var chat = document.getElementById('chat');
  var nativeToggle = document.getElementById('voice-native');
  if (!form || !input || !send || !chat) return;

  var SILENCE_MS = 2200;
  var SILENCE_LONG_MS = 3000;
  var BARGE_MS = 380;
  var APP_VERSION = '0.1.33';

  /* ---------- Pulsante vicino alla barra di scrittura ---------- */
  var launch = document.createElement('button');
  launch.type = 'button';
  launch.id = 'btn-talk';
  launch.className = 'talk-launch';
  launch.setAttribute('aria-label', 'Parla con Altravì: conversazione a voce');
  launch.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10v4M7 6v12M11 3v18M15 7v10M19 10v4"/></svg><span>Parla con Altravì</span>';
  form.insertBefore(launch, form.firstChild);

  /* ---------- Vista a tutto schermo ---------- */
  var view = document.createElement('div');
  view.id = 'talk-view';
  view.className = 'talk-view';
  view.setAttribute('role', 'dialog');
  view.setAttribute('aria-modal', 'true');
  view.setAttribute('aria-labelledby', 'talk-title');
  view.hidden = true;
  view.innerHTML =
    '<div class="talk-head"><span id="talk-title" class="talk-title">Altravì</span>' +
    '<button type="button" class="talk-exit-top" id="talk-exit-top" aria-label="Chiudi la conversazione a voce"><span aria-hidden="true">✕</span> Chiudi</button></div>' +
    '<div class="talk-sky" aria-hidden="true"><span class="talk-stars talk-stars-a"></span><span class="talk-stars talk-stars-b"></span><span class="talk-nebula"></span></div>' +
    '<div class="talk-stage">' +
      '<div class="talk-avatar" id="talk-avatar" aria-hidden="true">' +
        '<span class="talk-halo"></span><span class="talk-orbit talk-orbit-a"></span><span class="talk-orbit talk-orbit-b"></span>' +
        '<span class="talk-particles"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>' +
        '<span class="talk-level" id="talk-level"></span>' +
        '<span class="talk-ring"></span><span class="talk-ring talk-ring2"></span>' +
        '<span class="talk-face"><img src="/app/icons/avatar-sfera-320.webp?v=0.1.33" alt="" /></span>' +
      '</div>' +
      '<p class="talk-state" id="talk-state" role="status" aria-live="polite"></p>' +
      '<p class="talk-heard" id="talk-heard"></p>' +
      '<div class="talk-log" id="talk-log" aria-live="polite"></div>' +
      '<button type="button" class="talk-done" id="talk-done" hidden>Ho finito di parlare</button>' +
      '<button type="button" class="talk-stop" id="talk-stop" hidden>■ Ferma la voce</button>' +
      '<button type="button" class="talk-resume" id="talk-resume" hidden>Tocca per continuare a parlare</button>' +
      '<details class="talk-diag" id="talk-diag" hidden><summary>Dettagli</summary><code id="talk-diag-text"></code></details>' +
    '</div>' +
    '<div class="talk-actions">' +
      '<button type="button" class="talk-btn talk-mute" id="talk-mute" aria-pressed="false">' +
        '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8"/></svg>' +
        '<span id="talk-mute-label">Spegni il microfono</span></button>' +
      '<button type="button" class="talk-btn talk-exit" id="talk-exit">' +
        '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg>' +
        '<span>Torna a scrivere</span></button>' +
    '</div>';
  document.body.appendChild(view);
  // Usa l'avatar di Altravì presente nella pagina.
  (function useNewAvatar() {
    var src = document.querySelector('.welcome-avatar .avatar') || document.querySelector('.avatar');
    var face = view.querySelector('.talk-face');
    if (!src || !face) return;
    var copy = src.cloneNode(true);
    var n = 0;
    Array.prototype.forEach.call(copy.querySelectorAll('[id]'), function (el) {
      var old = el.getAttribute('id');
      var fresh = 'talk-' + old + '-' + (++n);
      Array.prototype.forEach.call(copy.querySelectorAll('*'), function (x) {
        Array.prototype.forEach.call(['fill', 'stroke', 'clip-path', 'mask', 'filter'], function (attr) {
          if (x.getAttribute(attr) === 'url(#' + old + ')') x.setAttribute(attr, 'url(#' + fresh + ')');
        });
      });
      el.setAttribute('id', fresh);
    });
    copy.removeAttribute('class');
    copy.setAttribute('class', 'avatar talk-avatar-svg');
    face.innerHTML = '';
    face.appendChild(copy);
    face.classList.add('talk-face-svg');
  })();

  var avatar = view.querySelector('#talk-avatar');
  var stopBadge = document.createElement('span');
  stopBadge.className = 'talk-interrupt-stop';
  stopBadge.setAttribute('aria-hidden', 'true');
  stopBadge.innerHTML = '<span>■</span><span class="talk-interrupt-text">Tocca per fermare</span>';
  avatar.appendChild(stopBadge);
  var stateEl = view.querySelector('#talk-state');
  var heardEl = view.querySelector('#talk-heard');
  var logEl = view.querySelector('#talk-log');
  var doneBtn = view.querySelector('#talk-done');
  var resumeBtn = view.querySelector('#talk-resume');
  var stopBtn = view.querySelector('#talk-stop');
  var diagEl = view.querySelector('#talk-diag');
  var diagText = view.querySelector('#talk-diag-text');
  var muteBtn = view.querySelector('#talk-mute');
  var muteLabel = view.querySelector('#talk-mute-label');

  /* ---------- Stato ---------- */
  var open = false;
  var phase = 'idle';
  var muted = false;
  var rec = null;
  var recStarting = false;
  var finalText = '';
  var interimText = '';
  var silenceTimer = null;
  var restartTimer = null;
  var restarts = 0;
  var turn = 0;
  var stream = null;
  var audioCtx = null;
  var analyser = null;
  var levelBuf = null;
  var bargeTimer = null;
  var noiseFloor = 0.01;
  var speakingSince = 0;
  var savedDraft = '';
  var lastFocus = null;
  var wakeLock = null;
  var activeSources = 0;
  var audioGeneration = 0;
  var interruptMonitor = null;
  var interruptedRefs = [];
  var lastAudioAt = 0;
  var voiceRequestedAt = 0;
  var pendingVoice = 0;
  var answerDoneAt = 0;
  var watchTimer = null;
  var chatCountAtSend = 0;
  var blockedNoted = false;
  var micAsked = false;
  var micReady = false;
  var micDenied = false;
  var micPending = null;
  var heardSomething = false;
  var speechStarted = false;
  var deadTimer = null;
  var automaticStart = false;
  var automaticFailure = null;
  function failAutomatic(err) {
    automaticStart = false;
    if (automaticFailure) automaticFailure(err);
    closeView();
  }

  var MSG_TASTIERA = 'Qui non riesco a sentirti con «Parla con Altravì». Tocca «Torna a scrivere», poi tocca il campo dove scrivi e usa il microfono della tastiera per dettare: ti rispondo lo stesso a voce.';
  var MSG_NEGATO = 'Il microfono non è permesso. In Safari tocca «aA» accanto all\'indirizzo, poi Impostazioni sito web, Microfono, e scegli Consenti. Oppure detta con il microfono della tastiera.';
  var MSG_NEGATO_APP = 'Il microfono non è permesso. Chiudi Altravì e riaprila da Safari, poi consenti il microfono quando te lo chiede. Oppure detta con il microfono della tastiera.';
  var MSG_OCCUPATO = 'Il microfono adesso è occupato da un\'altra app. Chiudila e riprova, oppure detta con il microfono della tastiera.';
  function isStandalone() {
    try { return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true; } catch (_) { return false; }
  }
  function deniedMessage() { return isIOS() && isStandalone() ? MSG_NEGATO_APP : MSG_NEGATO; }
  function isIOS() {
    var ua = navigator.userAgent || '';
    return /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function setAudioSession(type) {
    try { if (navigator.audioSession) navigator.audioSession.type = type; } catch (_) {}
  }
  function formatDiag(extra) {
    var envTag = isIOS() ? (isStandalone() ? 'ios-app' : 'ios-safari') : 'other';
    var pathTag = reserveMode ? 'rec' : (SR ? 'sr' : 'none');
    var parts = ['v' + APP_VERSION, envTag, 'path=' + pathTag];
    if (extra) {
      if (extra.mime) parts.push('mime=' + extra.mime);
      if (extra.blobSize != null) parts.push('size=' + extra.blobSize);
      if (extra.maxLevel != null) parts.push('lvl=' + Number(extra.maxLevel).toFixed(3));
      if (extra.ctxState) parts.push('ctx=' + extra.ctxState);
      if (extra.reason) parts.push('stop=' + extra.reason);
      if (extra.status) parts.push('http=' + extra.status);
      if (extra.code) parts.push('code=' + extra.code);
      if (extra.name) parts.push('err=' + extra.name);
    }
    return parts.join(' | ');
  }
  function showDiag(extra) {
    if (!diagEl || !diagText) return;
    diagText.textContent = formatDiag(extra);
    diagEl.open = false;
    diagEl.hidden = false;
  }
  function hideDiag() {
    if (!diagEl) return;
    diagEl.hidden = true;
    diagEl.open = false;
  }
  /* ---------- Sfera animata: respiro, rotazione, reazione alla voce (solo transform/opacity) ---------- */
  var orbRAF = 0;
  var orbLevel = 0;
  var orbOutAnalysers = [];
  var orbBuf = null;
  var reduceMotion = false;
  try { reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (_) {}
  function orbOutputLevel() {
    var best = 0;
    for (var i = orbOutAnalysers.length - 1; i >= 0; i--) {
      var a = orbOutAnalysers[i];
      if (!a.node || a.until < Date.now()) { orbOutAnalysers.splice(i, 1); continue; }
      try {
        if (!orbBuf || orbBuf.length !== a.an.fftSize) orbBuf = new Uint8Array(a.an.fftSize);
        a.an.getByteTimeDomainData(orbBuf);
        var sum = 0;
        for (var j = 0; j < orbBuf.length; j++) { var v = (orbBuf[j] - 128) / 128; sum += v * v; }
        best = Math.max(best, Math.sqrt(sum / orbBuf.length));
      } catch (_) {}
    }
    return best;
  }
  function orbFrame(now) {
    orbRAF = 0;
    if (!open) return;
    var target = 0;
    if (phase === 'speaking') {
      var out = orbOutputLevel();
      if (out > 0) target = Math.min(1, out * 4.2);
      else {
        // iPhone: l'audio passa dall'altoparlante della pagina, senza misura diretta. Onda morbida naturale.
        var t = now / 1000;
        target = 0.42 + 0.22 * Math.sin(t * 7.3) + 0.14 * Math.sin(t * 11.9 + 1.3) + 0.08 * Math.sin(t * 17.1 + 0.4);
        target = Math.max(0.12, Math.min(1, target));
      }
    } else if (phase === 'listening' && !muted) {
      try { target = Math.min(1, (interruptMonitor ? interruptMonitor.level() : level()) * 6); } catch (_) { target = 0; }
    }
    // Salita rapida, discesa morbida: movimento fluido, mai a scatti.
    orbLevel += (target - orbLevel) * (target > orbLevel ? 0.28 : 0.08);
    if (orbLevel < 0.002) orbLevel = 0;
    view.style.setProperty('--lvl', orbLevel.toFixed(3));
    orbRAF = requestAnimationFrame(orbFrame);
  }
  function startOrb() {
    if (reduceMotion || orbRAF) return;
    orbRAF = requestAnimationFrame(orbFrame);
  }
  function stopOrb() {
    if (orbRAF) cancelAnimationFrame(orbRAF);
    orbRAF = 0;
    orbLevel = 0;
    view.style.setProperty('--lvl', '0');
  }
  // Misura il volume dell'audio di Altravì quando passa da Web Audio (Android, computer).
  (function hookOutputLevel() {
    var P = window.AudioBufferSourceNode && window.AudioBufferSourceNode.prototype;
    if (!P || P.__talkLevelHooked) return;
    var start = P.start;
    P.start = function () {
      try {
        var d = this.buffer ? this.buffer.duration : 0;
        if (d > 0.08 && this.context && this.context.createAnalyser) {
          var an = this.context.createAnalyser();
          an.fftSize = 512;
          this.connect(an);
          orbOutAnalysers.push({ an: an, node: this, until: Date.now() + (d + 1) * 1000 });
          if (orbOutAnalysers.length > 6) orbOutAnalysers.shift();
        }
      } catch (_) {}
      return start.apply(this, arguments);
    };
    P.__talkLevelHooked = true;
  })();

  function setPhase(p, text) {
    phase = p;
    view.setAttribute('data-phase', p);
    avatar.setAttribute('data-phase', p);
    if (text != null) stateEl.textContent = text;
    if (stopBtn) stopBtn.hidden = !(p === 'speaking' || p === 'thinking');
    if (p === 'speaking') {
      avatar.removeAttribute('aria-hidden');
      avatar.setAttribute('role', 'button');
      avatar.setAttribute('tabindex', '0');
      avatar.setAttribute('aria-label', 'Tocca la sfera per fermare Altravì e parlare');
      avatar.title = 'Tocca per fermare e parlare';
    } else {
      avatar.setAttribute('aria-hidden', 'true');
      avatar.removeAttribute('role');
      avatar.removeAttribute('tabindex');
      avatar.removeAttribute('aria-label');
      avatar.removeAttribute('title');
    }
  }
  function language() {
    if (!nativeToggle || !nativeToggle.checked) return 'it-IT';
    var l = window.AltraviaRequestLang ? window.AltraviaRequestLang() : 'it';
    return l === 'it' ? 'it-IT' : ({ en: 'en-US', es: 'es-ES', fr: 'fr-FR', de: 'de-DE', ro: 'ro-RO' }[l] || 'it-IT');
  }

  /* ---------- Voce: segue la lettura frase per frase già esistente ---------- */
  function hookVoice() {
    var V = window.AltraviaVoice;
    if (V && !V.__talkWrapped && typeof V.begin === 'function') {
      var begin = V.begin;
      V.begin = function () {
        var s = begin.apply(this, arguments);
        // Nella conversazione a voce Altravì risponde sempre a voce, frase per frase mentre scrive.
        if (open && s && typeof s === 'object') s.active = true;
        return s;
      };
      V.__talkWrapped = true;
    }
  }
  // Conta i pezzi audio in riproduzione, senza toccare voce.js.
  (function hookAudioNodes() {
    var P = window.AudioBufferSourceNode && window.AudioBufferSourceNode.prototype;
    if (P && !P.__talkHooked) {
      var start = P.start;
      P.start = function () {
        var d = this.buffer ? this.buffer.duration : 0;
        if (d > 0.08) {
          activeSources++;
          lastAudioAt = Date.now();
          var node = this, done = false;
          var generation = audioGeneration;
          node.addEventListener('ended', function () {
            if (done) return; done = true;
            if (generation !== audioGeneration) return;
            activeSources = Math.max(0, activeSources - 1);
            lastAudioAt = Date.now();
          });
        }
        return start.apply(this, arguments);
      };
      P.__talkHooked = true;
    }
    var M = window.HTMLMediaElement && window.HTMLMediaElement.prototype;
    if (M && !M.__talkHooked) {
      var play = M.play;
      M.play = function () {
        var el = this;
        if (/^blob:/.test(el.src || el.currentSrc || '')) {
          activeSources++;
          lastAudioAt = Date.now();
          var done = false;
          var generation = audioGeneration;
          var fin = function () { if (done) return; done = true; if (generation !== audioGeneration) return; activeSources = Math.max(0, activeSources - 1); lastAudioAt = Date.now(); };
          el.addEventListener('ended', fin, { once: true });
          el.addEventListener('pause', fin, { once: true });
        }
        return play.apply(this, arguments);
      };
      M.__talkHooked = true;
    }
  })();
  (function hookFetch() {
    var f = window.fetch;
    if (!f || f.__talkHooked) return;
    var wrapped = function (u) {
      var url = typeof u === 'string' ? u : (u && u.url) || '';
      var isVoice = /\/altravi-ia\/voice(\?|$)/.test(url);
      if (isVoice) { pendingVoice++; voiceRequestedAt = Date.now(); }
      var p = f.apply(this, arguments);
      if (isVoice) p.then(function () { pendingVoice = Math.max(0, pendingVoice - 1); voiceRequestedAt = Date.now(); }, function () { pendingVoice = Math.max(0, pendingVoice - 1); voiceRequestedAt = Date.now(); });
      return p;
    };
    wrapped.__talkHooked = true;
    window.fetch = wrapped;
  })();

  function unlockAudio() {
    try {
      var V = window.AltraviaVoice;
      // Sblocca l'audio dentro il tocco senza cambiare audioSession in 'playback' mentre il microfono si apre.
      if (V && V.unlockKeepSession) V.unlockKeepSession();
      else if (V && V.isEnabled && !V.isEnabled()) { V.read('', ''); V.stop(); }
      else if (V && V.prepareSpeech) V.prepareSpeech();
    } catch (_) {}
  }

  /* ---------- Microfono: livello per interrompere Altravì ---------- */
  function askMic() {
    var R = recorder();
    if (R && R.getMicStream) return R.getMicStream();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return null;
    setAudioSession('play-and-record');
    try {
      return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) { return Promise.reject(e); }
  }
  function hasLiveTrack(s) {
    if (!s || !s.getAudioTracks) return false;
    return s.getAudioTracks().some(function (t) { return !t.readyState || t.readyState === 'live'; });
  }
  function openMic() {
    if (stream && hasLiveTrack(stream)) { setAudioSession('play-and-record'); return Promise.resolve(stream); }
    if (stream) closeMic();
    var p = micPending || askMic();
    micPending = null;
    if (!p) return Promise.resolve(null);
    return p.then(function (s) {
      if (!open) { try { s.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {} return null; }
      stream = s;
      // Su iPhone non apriamo un secondo AudioContext: l'ascolto o la registrazione gestiscono già il microfono.
      if (!isIOS()) {
        try {
          var C = window.AudioContext || window.webkitAudioContext;
          if (C) {
            audioCtx = new C();
            var src = audioCtx.createMediaStreamSource(s);
            analyser = audioCtx.createAnalyser();
            analyser.fftSize = 1024;
            src.connect(analyser);
            levelBuf = new Uint8Array(analyser.fftSize);
            if (audioCtx.state !== 'running') { var rp = audioCtx.resume(); if (rp && rp.catch) rp.catch(function () {}); }
          }
        } catch (_) { analyser = null; }
      }
      return s;
    });
  }
  function closeMic() {
    if (stream) { try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {} }
    stream = null;
    if (audioCtx) { try { audioCtx.close(); } catch (_) {} }
    audioCtx = null; analyser = null;
  }
  function setTracksEnabled(on) {
    if (stream) { try { stream.getAudioTracks().forEach(function (t) { t.enabled = on; }); } catch (_) {} }
  }
  function level() {
    if (!analyser || !levelBuf) return 0;
    analyser.getByteTimeDomainData(levelBuf);
    var sum = 0;
    for (var i = 0; i < levelBuf.length; i++) { var v = (levelBuf[i] - 128) / 128; sum += v * v; }
    return Math.sqrt(sum / levelBuf.length);
  }

  /* ---------- Riconoscimento vocale ---------- */
  function stopRecognition() {
    clearTimeout(silenceTimer); silenceTimer = null;
    clearTimeout(restartTimer); restartTimer = null;
    clearTimeout(deadTimer); deadTimer = null;
    var r = rec;
    rec = null;
    recStarting = false;
    if (r) {
      r.onresult = r.onerror = r.onend = r.onstart = null;
      try { r.abort(); } catch (_) {}
    }
  }
  function scheduleSilence() {
    clearTimeout(silenceTimer);
    var t = (finalText + ' ' + interimText).trim();
    if (!t) return;
    var words = t.split(/\s+/).length;
    silenceTimer = setTimeout(function () { endOfSentence(); }, words < 2 ? SILENCE_LONG_MS : SILENCE_MS);
  }
  /* Registrazione + trascrizione: app dalla schermata Home dell'iPhone, ascolto del browser assente o muto. */
  var reserveMode = false;
  var reserveControl = null;
  var reserveCancel = false;
  var emptyRecordings = 0;
  function recorder() { return window.AltraviaRecorder && window.AltraviaRecorder.supported() ? window.AltraviaRecorder : null; }
  function preferRecording() { return !!recorder(); } /* 0.1.40: anche Android registra e trascrive, l'ascolto del browser restava fermo */
  function stopReserve() {
    reserveCancel = true;
    reserveBusy = false;
    if (doneBtn) doneBtn.hidden = true;
    if (reserveControl && reserveControl.stop) reserveControl.stop(false);
    reserveControl = null;
  }
  function keyboardOnly(text, diag) {
    if (doneBtn) doneBtn.hidden = true;
    problem(text || MSG_TASTIERA, diag);
    reserveMode = false;
  }
  function promptResume(msg) {
    if (doneBtn) doneBtn.hidden = true;
    resumeBtn.hidden = false;
    setPhase('listening', msg || 'Tocca per continuare a parlare.');
  }
  function startReserve() {
    var R = recorder();
    if (!open || muted) return;
    if (reserveBusy) return;
    if (audioStillPlaying()) { listenAfterSpeech(400); return; }
    if (!R) { keyboardOnly(MSG_TASTIERA, { code: 'no_recorder' }); return; }
    reserveBusy = true;
    reserveMode = true;
    reserveCancel = false;
    hideDiag();
    resumeBtn.hidden = true;
    stopRecognition();
    setAudioSession('play-and-record');
    setPhase('listening', 'Accendo il microfono…');
    var ready = (stream && hasLiveTrack(stream)) ? Promise.resolve(stream) : openMic();
    ready.then(function (s) {
      if (!open || reserveCancel || muted) { reserveBusy = false; return; }
      if (!s) { reserveBusy = false; keyboardOnly(MSG_TASTIERA, { code: 'no_stream' }); return; }
      setTracksEnabled(true);
      setPhase('listening', 'Ti ascolto… parla pure.');
      heardEl.textContent = '';
      if (doneBtn) doneBtn.hidden = false;
      reserveBusy = true;
      reserveControl = {};
      var ctl = reserveControl;
      return R.record(s, { control: ctl, cancel: function () { return reserveCancel || !open; } }).then(function (out) {
        reserveBusy = false;
        if (reserveControl === ctl) reserveControl = null;
        if (doneBtn) doneBtn.hidden = true;
        if (!open || reserveCancel || out.cancelled) return;
        // Tiene il microfono pronto: riaprirlo dopo la risposta perdeva le prime parole.
        // Durante la risposta le tracce restano spente, così l'altoparlante resta a volume pieno.
        setTracksEnabled(false);
        setAudioSession('playback');
        var hasAudio = out.blob && out.blob.size >= 400;
        var shouldSend = hasAudio && (out.spoke || out.manual || !out.meterUsed);
        if (!shouldSend) {
          emptyRecordings++;
          if (emptyRecordings >= 3) {
            emptyRecordings = 0;
            promptResume('Non ho sentito la voce. Tocca per riprovare.');
            return;
          }
          if (!muted) startReserve();
          return;
        }
        emptyRecordings = 0;
        setPhase('thinking', 'Sto capendo quello che hai detto…');
        return R.transcribe(out.blob, String(language()).split('-')[0].toLowerCase() || 'it').then(function (text) {
          if (!open) return;
          if (!text) {
            emptyRecordings++;
            if (emptyRecordings >= 3) {
              emptyRecordings = 0;
              promptResume('Non ho sentito la voce. Tocca per riprovare.');
              return;
            }
            if (!muted) startReserve();
            return;
          }
          emptyRecordings = 0;
          submitSpoken(text.slice(0, 2000));
        }, function (err) {
          if (!open) return;
          if (window.AltraviaVoiceNotice && err && (err.status === 401 || err.status === 402 || err.status === 429)) window.AltraviaVoiceNotice((err && err.message) || 'La voce non è disponibile in questo momento.');
          var friendly = (err && err.status && err.message) ? err.message : 'Non riesco a raggiungere Altravì per trascrivere la voce. Controlla la connessione e riprova.';
          keyboardOnly(friendly, {
            mime: (err && err.mime) || out.mime,
            blobSize: (err && err.blobSize != null) ? err.blobSize : out.blobSize,
            maxLevel: out.maxLevel,
            ctxState: out.ctxState,
            reason: out.reason,
            status: err && err.status,
            code: err && err.code,
            name: err && err.name
          });
        });
      }, function (err) {
        reserveBusy = false;
        if (doneBtn) doneBtn.hidden = true;
        if (!open) return;
        if (err && err.code === 'mic_ended') {
          closeMic();
          promptResume('Tocca per continuare a parlare.');
          return;
        }
        keyboardOnly(MSG_TASTIERA, { code: (err && err.code) || 'record_err', name: err && err.name });
      });
    }, function (err) {
      reserveBusy = false;
      if (doneBtn) doneBtn.hidden = true;
      if (!open) return;
      var name = err && err.name;
      if (turn > 0) {
        promptResume('Tocca per continuare a parlare.');
        return;
      }
      if (name === 'NotAllowedError' || name === 'SecurityError') { micDenied = true; reserveMode = false; problem(deniedMessage(), { name: name }); }
      else keyboardOnly(MSG_TASTIERA, { name: name || 'mic_err' });
    });
  }
  function startListening() {
    if (!open || muted) return;
    if (interruptMonitor) {
      var keptStream = interruptMonitor.stop(true);
      interruptMonitor = null;
      adoptMic(keptStream);
    }
    if (reserveMode) { startReserve(); return; }
    if (rec || recStarting) return;
    if (!SR) { startReserve(); return; }
    finalText = ''; interimText = '';
    heardSomething = false;
    speechStarted = false;
    clearTimeout(deadTimer); deadTimer = null;
    heardEl.textContent = '';
    resumeBtn.hidden = true;
    if (doneBtn) doneBtn.hidden = true;
    hideDiag();
    setAudioSession('play-and-record');
    var r;
    try { r = new SR(); } catch (_) { problem('Non riesco a usare il microfono adesso. Torna a scrivere la tua domanda.'); return; }
    rec = r;
    recStarting = true;
    r.lang = language();
    r.interimResults = true;
    r.continuous = !isIOS();
    r.maxAlternatives = 1;
    r.onstart = function () { if (rec === r) { recStarting = false; restarts = 0; } };
    r.onspeechstart = function () { if (rec === r) speechStarted = true; };
    r.onaudiostart = function () {
      if (rec !== r || !isIOS()) return;
      // iPhone: a volte l'ascolto parte ma non sente nulla e non dà errori. Dopo qualche secondo lo dico.
      clearTimeout(deadTimer);
      deadTimer = setTimeout(function () {
        if (rec !== r || phase !== 'listening' || heardSomething || speechStarted) return;
        if (recorder()) { stopRecognition(); startReserve(); return; }
        // Non fermo l'ascolto: se la persona parla più tardi, la frase viene presa lo stesso.
        stateEl.dataset.hint = '1';
        stateEl.textContent = 'Ti ascolto… Se parli e non ti sento, tocca «Torna a scrivere» e detta con il microfono della tastiera.';
      }, 8000);
    };
    r.onresult = function (e) {
      if (rec !== r) return;
      var fin = '', inter = '';
      for (var i = 0; i < e.results.length; i++) {
        var t = e.results[i][0].transcript;
        if (e.results[i].isFinal) fin += t + ' '; else inter += t + ' ';
      }
      heardSomething = true;
      if (stateEl.dataset.hint) { delete stateEl.dataset.hint; if (phase === 'listening') stateEl.textContent = 'Ti ascolto… parla pure.'; }
      finalText = fin.replace(/\s+/g, ' ').trim();
      interimText = inter.replace(/\s+/g, ' ').trim();
      heardEl.textContent = (finalText + ' ' + interimText).trim();
      scheduleSilence();
    };
    r.onerror = function (e) {
      if (rec !== r) return;
      if ((e.error === 'service-not-allowed' || (e.error === 'not-allowed' && micReady)) && !(isIOS() && micDenied) && recorder()) {
        // Il telefono non offre l'ascolto automatico qui (per esempio nell'app dalla schermata Home).
        stopRecognition();
        startReserve();
      } else if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        stopRecognition();
        problem(deniedMessage());
      } else if (e.error === 'audio-capture') {
        stopRecognition();
        problem(micReady ? MSG_OCCUPATO : 'Non trovo un microfono su questo dispositivo. Puoi scrivere la tua domanda.');
      } else if (e.error === 'language-not-supported') {
        try { r.lang = 'it-IT'; } catch (_) {}
      }
    };
    r.onend = function () {
      if (rec !== r) return;
      rec = null;
      recStarting = false;
      var t = (finalText + ' ' + interimText).trim();
      if (phase === 'listening' && t) { endOfSentence(); return; }
      if (open && !muted && phase === 'listening') restartSoon();
    };
    try {
      r.start();
      setPhase('listening', 'Ti ascolto… parla pure.');
    } catch (_) {
      rec = null; recStarting = false;
      restartSoon();
    }
  }
  function restartSoon() {
    clearTimeout(restartTimer);
    restarts++;
    if (restarts > 6) {
      restarts = 0;
      resumeBtn.hidden = false;
      setPhase('listening', 'Tocca per continuare a parlare.');
      return;
    }
    restartTimer = setTimeout(function () { if (open && !muted && phase === 'listening') startListening(); }, 250);
  }
  function problem(text, diag) {
    setPhase('problem', text);
    resumeBtn.hidden = true;
    if (doneBtn) doneBtn.hidden = true;
    showDiag(diag);
  }

  function endOfSentence() {
    var text = (finalText + ' ' + interimText).replace(/\s+/g, ' ').trim();
    stopRecognition();
    if (!open) return;
    if (!text || !/[\p{L}\p{N}]/u.test(text)) { if (!muted) startListening(); return; }
    submitSpoken(text.slice(0, 2000));
  }

  /* ---------- Invio nella stessa conversazione ---------- */
  function botMessages() {
    return chat.querySelectorAll('.msg.bot:not(.attesa)');
  }
  /* 0.1.84: non ascoltare mentre Altravì parla e non prendere la sua voce (eco) come una nuova domanda. */
  var recentSpoken = [];
  var listenTimer = null;
  var reserveBusy = false;
  function normSpeech(t) {
    return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function rememberSpoken() {
    var refs = [];
    try { var V = window.AltraviaVoice; if (V && V.spokenText) refs = V.spokenText() || []; } catch (_) {}
    try { var last = lastBotText(); if (last) refs = refs.concat([last]); } catch (_) {}
    refs.forEach(function (t) { t = String(t || '').trim(); if (t) recentSpoken.push({ t: normSpeech(t), at: Date.now() }); });
    recentSpoken = recentSpoken.filter(function (x) { return Date.now() - x.at < 25000; }).slice(-10);
  }
  function isEchoOfAltravi(text) {
    var a = normSpeech(text);
    if (!a) return false;
    var aw = a.split(' ').filter(function (w) { return w.length > 2; });
    return recentSpoken.some(function (x) {
      var b = x.t;
      if (!b) return false;
      if (a.length >= 4 && b.indexOf(a) >= 0) return true;
      if (aw.length < 3) return false;
      var bw = b.split(' ');
      var hit = aw.filter(function (w) { return bw.indexOf(w) >= 0; }).length;
      return hit >= Math.ceil(aw.length * 0.75);
    });
  }
  function audioStillPlaying() {
    try {
      if (window.AltraviaVoice && window.AltraviaVoice.isSpeaking && window.AltraviaVoice.isSpeaking()) return true;
    } catch (_) {}
    return activeSources > 0 || pendingVoice > 0;
  }
  function listenAfterSpeech(delay) {
    clearTimeout(listenTimer);
    listenTimer = setTimeout(function () {
      listenTimer = null;
      if (!open || muted) return;
      if (audioStillPlaying()) { listenAfterSpeech(300); return; }
      if (phase === 'thinking' || phase === 'speaking') return;
      startListening();
    }, delay == null ? 900 : delay);
  }
  function ensureControls() {
    try {
      if (!open) return;
      view.hidden = false;
      ['#talk-exit-top', '#talk-exit', '#talk-mute'].forEach(function (sel) {
        var b = view.querySelector(sel);
        if (!b) return;
        b.hidden = false;
        b.style.removeProperty('display');
        b.style.removeProperty('visibility');
        b.style.removeProperty('opacity');
        b.disabled = false;
      });
      var acts = view.querySelector('.talk-actions');
      if (acts) { acts.hidden = false; acts.style.removeProperty('display'); }
    } catch (_) {}
  }

  function submitSpoken(text) {
    if (isEchoOfAltravi(text)) {
      if (open && !muted) listenAfterSpeech(400);
      return;
    }
    if (send.disabled) {
      setTimeout(function () { if (open) submitSpoken(text); }, 400);
      return;
    }
    turn++;
    var myTurn = turn;
    if (isIOS()) setTracksEnabled(false);
    setAudioSession('playback');
    setPhase('thinking', 'Sto pensando…');
    addLog('Tu', text, 'user');
    heardEl.textContent = '';
    savedDraft = input.value;
    chatCountAtSend = botMessages().length;
    input.value = text;
    try { form.requestSubmit(); } catch (_) { form.dispatchEvent(new Event('submit', { cancelable: true })); }
    if (savedDraft) { input.value = savedDraft; input.dispatchEvent(new Event('input', { bubbles: true })); }
    answerDoneAt = 0;
    blockedNoted = false;
    watchAnswer(myTurn);
  }
  function addLog(who, text, kind) {
    var d = document.createElement('p');
    d.className = 'talk-line talk-' + kind;
    var b = document.createElement('strong');
    b.textContent = who + ': ';
    d.appendChild(b);
    d.appendChild(document.createTextNode(text));
    logEl.appendChild(d);
    while (logEl.children.length > 4) logEl.removeChild(logEl.firstChild);
    logEl.scrollTop = logEl.scrollHeight;
  }
  function lastBotText() {
    var list = botMessages();
    if (!list.length) return '';
    var el = list[list.length - 1];
    var clone = el.cloneNode(true);
    Array.prototype.forEach.call(clone.querySelectorAll('.azioni,.sicura,.more,.nota'), function (n) { n.remove(); });
    return (clone.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function watchAnswer(myTurn) {
    clearInterval(watchTimer);
    var started = Date.now();
    var sawBusy = false;
    var logged = false;
    watchTimer = setInterval(function () {
      if (!open || myTurn !== turn) { clearInterval(watchTimer); return; }
      if (send.disabled) sawBusy = true;
      var bots = botMessages();
      // Risposta arrivata così in fretta da non vedere il pulsante occupato: conta comunque come finita.
      if (!sawBusy && bots.length > chatCountAtSend) sawBusy = true;
      if (!logged && bots.length > chatCountAtSend) {
        var t = lastBotText();
        if (t) heardEl.textContent = t.length > 220 ? '…' + t.slice(-220) : t;
      }
      // Apre già il microfono mentre arriva la prima frase, così è pronto quando Altravì parla.
      if (phase === 'speaking' || phase === 'thinking') rememberSpoken();
      if (activeSources > 0 && phase !== 'speaking') {
        setPhase('speaking', muted ? 'Sto parlando… tocca la sfera per fermarmi.' : 'Sto parlando… di’ «stop» o tocca la sfera per fermarmi.');
        speakingSince = Date.now();
        rememberSpoken();
      }
      var blocked = document.getElementById('voice-blocked');
      if (blocked && !blocked.hidden && !blockedNoted) {
        blockedNoted = true;
        stateEl.textContent = 'Tocca «Tocca per ascoltare» per sentire la voce.';
      }
      if (!sawBusy || send.disabled) return;
      if (!answerDoneAt) answerDoneAt = Date.now();
      var now = Date.now();
      var isError = bots.length > chatCountAtSend && bots[bots.length - 1].classList.contains('error');
      if (!logged && bots.length > chatCountAtSend) {
        logged = true;
        var full = lastBotText();
        if (full) addLog('Altravì', full, isError ? 'error' : 'bot');
        heardEl.textContent = '';
        logged = true;
        if (isError) { clearInterval(watchTimer); finishBargeWatch(); afterAnswer(); return; }
      }
      if (activeSources > 0 || pendingVoice > 0) return;
      var idleFor = now - Math.max(lastAudioAt, voiceRequestedAt, answerDoneAt);
      var spoke = lastAudioAt >= started;
      if ((spoke && idleFor > 700) || (!spoke && now - answerDoneAt > 6000) || now - started > 120000) {
        clearInterval(watchTimer);
        finishBargeWatch();
        afterAnswer();
      }
    }, 120);
  }
  function afterAnswer() {
    if (!open) return;
    rememberSpoken();
    if (muted) { setPhase('muted', 'Microfono spento.'); return; }
    setPhase('listening', 'Ti ascolto… parla pure.');
    listenAfterSpeech(900);
  }

  /* ---------- Interruzione mentre Altravì parla ---------- */
  function adoptMic(st) {
    if (!st) return;
    if (!open || !hasLiveTrack(st)) {
      try { st.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {}
      return;
    }
    if (stream === st) return;
    closeMic();
    stream = st;
    if (!isIOS()) {
      try {
        var C = window.AudioContext || window.webkitAudioContext;
        if (C) {
          audioCtx = new C();
          var src = audioCtx.createMediaStreamSource(st);
          analyser = audioCtx.createAnalyser();
          analyser.fftSize = 1024;
          src.connect(analyser);
          levelBuf = new Uint8Array(analyser.fftSize);
          if (audioCtx.state !== 'running') { var rp = audioCtx.resume(); if (rp && rp.catch) rp.catch(function () {}); }
        }
      } catch (_) { analyser = null; }
    }
  }
  function currentSpoken() {
    var V = window.AltraviaVoice;
    var refs = V && V.spokenText ? V.spokenText() : [];
    if (!refs.length) {
      var last = lastBotText();
      if (last) refs = [last];
    }
    if (refs.length) interruptedRefs = refs.slice();
    return refs;
  }
  function startBargeWatch() {
    stopBargeWatch();
    if (muted || !open) return;
    if (!window.AltraviaInterrupt || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
    var myTurn = turn;
    interruptMonitor = window.AltraviaInterrupt.start({
      ios: isIOS(),
      standalone: isStandalone(),
      refs: currentSpoken,
      previousRefs: function () { return interruptedRefs; },
      isSpeaking: function () { return open && !muted && myTurn === turn && phase === 'speaking'; },
      resumeAudio: function () {
        try { if (window.AltraviaVoice && window.AltraviaVoice.resumeAfterMic) window.AltraviaVoice.resumeAfterMic(); } catch (_) {}
      },
      onInterrupt: function () {
        stopAnswerNow();
        setPhase('listening', 'Ti ascolto… parla pure.');
        heardEl.textContent = '';
        resumeBtn.hidden = true;
        if (doneBtn) doneBtn.hidden = false;
      },
      onUnderstanding: function () {
        if (doneBtn) doneBtn.hidden = true;
      },
      onDone: function (rest, st) {
        interruptMonitor = null;
        if (doneBtn) doneBtn.hidden = true;
        if (!open || muted) {
          if (st) st.getTracks().forEach(function (t) { t.stop(); });
          if (open && muted) setPhase('muted', 'Microfono spento.');
          return;
        }
        if (rest) {
          st && st.getTracks().forEach(function (t) { t.stop(); });
          closeMic();
          setAudioSession('playback');
          submitSpoken(rest.slice(0, 2000));
        } else {
          adoptMic(st);
          startListening();
        }
      }
    });
  }
  function stopBargeWatch() {
    clearInterval(bargeTimer); bargeTimer = null;
    if (interruptMonitor) {
      var m = interruptMonitor;
      interruptMonitor = null;
      m.stop(false);
    }
  }
  function finishBargeWatch() {
    // La risposta è finita: riuso lo stesso microfono per ascoltare la domanda successiva.
    if (!interruptMonitor) return;
    var m = interruptMonitor;
    interruptMonitor = null;
    adoptMic(m.stop(!muted && open));
  }
  function stopAnswerNow() {
    turn++;
    clearInterval(watchTimer);
    try {
      if (window.AltraviaVoice) {
        if (window.AltraviaVoice.interrupt) window.AltraviaVoice.interrupt();
        else window.AltraviaVoice.stop();
      }
    } catch (_) {}
    try { if (window.AltraviaCancelAnswer) window.AltraviaCancelAnswer(); } catch (_) {}
    audioGeneration++;
    activeSources = 0;
    orbOutAnalysers.length = 0;
    orbLevel = 0;
    view.style.setProperty('--lvl', '0');
    setPhase('listening', 'Ti ascolto… parla pure.');
  }
  function stopAllAudio() {
    try {
      if (window.AltraviaVoice) {
        if (window.AltraviaVoice.interrupt) window.AltraviaVoice.interrupt();
        else window.AltraviaVoice.stop();
      }
    } catch (_) {}
    try { if (window.AltraviaCancelAnswer) window.AltraviaCancelAnswer(); } catch (_) {}
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (_) {}
    try {
      Array.prototype.forEach.call(document.querySelectorAll('audio,video'), function (el) {
        if (el.id === 'talk-cam-video') return;
        try { el.pause(); } catch (_) {}
      });
    } catch (_) {}
  }
  function bargeIn() {
    if (!open) return;
    try {
      rememberSpoken();
      clearTimeout(listenTimer); listenTimer = null;
      finishBargeWatch();
      stopAllAudio();
      stopAnswerNow();
      stopRecognition();
      if (reserveMode || reserveBusy) stopReserve();
    } catch (_) {
    } finally {
      ensureControls();
      try {
        if (open) {
          if (muted) { setPhase('muted', 'Microfono spento. Tocca «Chiudi» per uscire.'); }
          else {
            if (preferRecording()) reserveMode = true;
            setPhase('listening', 'Mi sono fermata. Ti ascolto… parla pure.');
            listenAfterSpeech(700);
          }
        }
      } catch (_) {
        try { setPhase('listening', 'Tocca «Chiudi» per uscire.'); } catch (__) {}
      }
      ensureControls();
    }
  }

  /* ---------- Apertura e chiusura ---------- */
  function keepAwake() {
    try {
      if (navigator.wakeLock && navigator.wakeLock.request) navigator.wakeLock.request('screen').then(function (w) { wakeLock = w; }, function () {});
    } catch (_) {}
  }
  function releaseMeterOnIOS() {
    // Su iPhone l'ascolto automatico e il microfono aperto dalla pagina si disturbano: tengo solo l'ascolto.
    if (isIOS() && stream) closeMic();
  }
  function beginAfterMic() {
    if (!open) return;
    if (muted) { setPhase('muted', 'Microfono spento.'); return; }
    if (preferRecording() || reserveMode) { startReserve(); return; }
    if (!SR) { keyboardOnly(); return; }
    releaseMeterOnIOS();
    startListening();
  }
  function micFailed(err) {
    if (!open) return;
    if (automaticStart && automaticFailure) { failAutomatic(err); return; }
    var name = err && err.name;
    if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') {
      micDenied = true;
      if (!SR) { problem(deniedMessage()); return; }
      // L'ascolto automatico può chiedere il permesso per conto suo: provo comunque.
      beginAfterMic();
    } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      if (!SR) { problem('Non trovo un microfono su questo dispositivo. Puoi scrivere la tua domanda.'); return; }
      beginAfterMic();
    } else {
      beginAfterMic();
    }
  }
  function openView() {
    if (open) return;
    // Sblocca audio e AudioContext dentro il tocco, poi chiede il microfono tenendo audioSession='play-and-record'.
    unlockAudio();
    var R0 = recorder();
    if (R0 && R0.primeAudioContext) R0.primeAudioContext();
    var asked = askMic();
    micAsked = !!asked;
    micReady = false;
    micDenied = false;
    hookVoice();
    if (window.AltraviaMic) window.AltraviaMic.cancel();
    open = true;
    muted = false;
    lastFocus = document.activeElement;
    view.hidden = false;
    document.documentElement.classList.add('talk-open');
    logEl.innerHTML = '';
    heardEl.textContent = '';
    if (doneBtn) doneBtn.hidden = true;
    resumeBtn.hidden = true;
    hideDiag();
    emptyRecordings = 0;
    updateMute();
    setPhase('listening', 'Accendo il microfono…');
    startOrb();
    keepAwake();
    view.querySelector('#talk-exit').focus();

    reserveMode = false;
    reserveCancel = false;
    if (!asked) {
      if (preferRecording()) { startReserve(); return; }
      if (!SR) { keyboardOnly(); return; }
      startListening();
      return;
    }
    micPending = asked;
    openMic().then(function (s) {
      if (!open) { closeMic(); return; }
      if (automaticStart && !s && automaticFailure) { failAutomatic(null); return; }
      automaticStart = false;
      if (s) micReady = true;
      beginAfterMic();
    }, micFailed);
  }
  function closeView() {
    if (!open) return;
    open = false;
    automaticStart = false;
    clearTimeout(listenTimer); listenTimer = null;
    stopAllAudio();
    stopOrb();
    turn++;
    stopRecognition();
    stopReserve();
    reserveMode = false;
    stopBargeWatch();
    clearInterval(watchTimer);
    closeMic();
    if (wakeLock) { try { wakeLock.release(); } catch (_) {} wakeLock = null; }
    view.hidden = true;
    document.documentElement.classList.remove('talk-open');
    if (doneBtn) doneBtn.hidden = true;
    hideDiag();
    setAudioSession('auto');
    try { (lastFocus && lastFocus.focus && lastFocus !== document.body ? lastFocus : input).focus({ preventScroll: true }); } catch (_) {}
    window.scrollTo({ top: document.body.scrollHeight });
  }
  function updateMute() {
    muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    muteLabel.textContent = muted ? 'Riaccendi il microfono' : 'Spegni il microfono';
    muteBtn.classList.toggle('is-muted', muted);
  }
  function toggleMute() {
    muted = !muted;
    updateMute();
    setTracksEnabled(!muted);
    if (muted) {
      stopRecognition();
      if (reserveMode) stopReserve();
      stopBargeWatch();
      if (doneBtn) doneBtn.hidden = true;
      if (phase === 'speaking') {
        setAudioSession('playback');
        stateEl.textContent = 'Sto parlando… tocca la sfera per fermarmi.';
      }
      heardEl.textContent = '';
      if (phase === 'listening' || phase === 'problem') setPhase('muted', 'Microfono spento.');
    } else if (phase === 'speaking') {
      stateEl.textContent = 'Sto parlando… di’ «stop» o tocca la sfera per fermarmi.';
      startBargeWatch();
    } else if (phase === 'muted' || phase === 'listening') {
      if (isIOS() && micAsked && !micReady && micDenied && !SR) { problem(deniedMessage()); return; }
      startListening();
    }
  }

  launch.addEventListener('click', openView);
  view.querySelector('#talk-exit').addEventListener('click', closeView);
  view.querySelector('#talk-exit-top').addEventListener('click', closeView);
  muteBtn.addEventListener('click', toggleMute);
  function tapOrb(e) {
    if (!open || (phase !== 'speaking' && phase !== 'thinking' && !audioStillPlaying())) return;
    if (e) { e.preventDefault(); e.stopPropagation(); }
    var R = recorder();
    if (R && R.primeAudioContext) R.primeAudioContext();
    bargeIn();
  }
  avatar.addEventListener('click', tapOrb);
  avatar.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') tapOrb(e);
  });

  if (stopBtn) stopBtn.addEventListener('click', function (e) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    bargeIn();
  });
  if (doneBtn) doneBtn.addEventListener('click', function () {
    if (interruptMonitor && interruptMonitor.following()) { interruptMonitor.finish(); return; }
    if (reserveControl && reserveControl.stop) reserveControl.stop(true);
  });
  resumeBtn.addEventListener('click', function () {
    resumeBtn.hidden = true;
    restarts = 0;
    emptyRecordings = 0;
    unlockAudio();
    var R1 = recorder();
    if (R1 && R1.primeAudioContext) R1.primeAudioContext();
    if ((reserveMode || preferRecording()) && (!stream || !hasLiveTrack(stream))) {
      micPending = askMic();
    }
    startListening();
  });
  document.addEventListener('keydown', function (e) { if (open && e.key === 'Escape') closeView(); });
  document.addEventListener('visibilitychange', function () {
    if (!open) return;
    if (document.hidden) {
      stopRecognition();
      if (interruptMonitor) {
        var following = interruptMonitor.following();
        stopBargeWatch();
        if (following) { if (doneBtn) doneBtn.hidden = true; promptResume(); }
      }
    } else if (!muted && phase === 'listening') {
      if (!interruptMonitor || !interruptMonitor.following()) { keepAwake(); startListening(); }
    }
  });
  window.addEventListener('pagehide', function () { if (open) closeView(); });
  setInterval(function () { if (open) ensureControls(); }, 1000);

  window.AltraviaTalk = {
    open: openView,
    openAutomatically: function () {
      if (open) return;
      automaticStart = true;
      openView();
    },
    onAutomaticFailure: function (fn) { automaticFailure = fn; },
    close: closeView,
    isOpen: function () { return open; },
    phase: function () { return phase; },
    /* 0.1.48: dopo un comando gestito sul telefono (es. «chiudi la fotocamera») torna ad ascoltare. */
    listenAgain: function () {
      if (!open) return;
      turn++;
      clearInterval(watchTimer);
      stopBargeWatch();
      if (muted) { setPhase('muted', 'Microfono spento.'); return; }
      if (phase === 'listening') return;
      startListening();
    },
    supported: function () { return !!(SR || recorder()); }
  };
})();
