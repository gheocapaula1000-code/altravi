/* Altravì — «Videochiamata» a schermo intero, mani libere, sfera viva, fotocamera piccola e limite di durata sul server. v0.1.73 */
(function () {
  'use strict';

  var API = 'https://jpunnzgixcghuydstdlt.supabase.co/functions/v1/altravi-ia';
  var vcSessionId = '';
  var VISUAL_RE = /\b(vedi|vedo|guarda|guardami|inquadra|cos['’]?[eè]|che\s+cos['’]?[eè]|questo|questa|questi|queste|leggi|leggimi|colore|qui|qua|davanti|foglio|lettera|bolletta|etichetta|schermo|oggetto|mano|viso|faccia|stanza|vestito|bottiglia|medicina|scatola|foto|sembra|come\s+sto|mi\s+sta)\b/i;

  var overlay = document.getElementById('vc-overlay');
  var btnOpen = document.getElementById('btn-tool-videochiamata');
  var videoEl = document.getElementById('vc-video');
  var pipEl = document.getElementById('vc-pip');
  var snapBadge = document.getElementById('vc-snap-badge');
  var orbEl = document.getElementById('vc-orb');
  var statusEl = document.getElementById('vc-status');
  var timerEl = document.getElementById('vc-timer');
  var limitEl = document.getElementById('vc-limit');
  var btnMic = document.getElementById('vc-btn-mic');
  var btnFlip = document.getElementById('vc-btn-flip');
  var btnClose = document.getElementById('vc-btn-close');
  if (!overlay || !orbEl || !btnClose) return;

  var vcVoiceError = '';
  var vcPlayback = null;
  var active = false;
  var muted = false;
  var facing = 'user';
  var stream = null;
  var audioEl = null;
  var recog = null;
  var recorder = null;
  var vadTimer = null;
  var audioCtx = null;
  var callTick = null;
  var startedAt = 0;
  var maxSeconds = 0; // 0 = illimitata (piani paganti)
  var turnIndex = 0;
  var busyTurn = false;
  var history = [];
  var conversationId = null;

  function getToken() {
    try {
      var s = JSON.parse(localStorage.getItem('altravia_session') || 'null');
      return s && s.access_token ? s.access_token : null;
    } catch (_) { return null; }
  }

  function deviceId() {
    try {
      var id = localStorage.getItem('altravi-device');
      if (!id) { id = 'd-' + Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('altravi-device', id); }
      return id;
    } catch (_) { return 'web'; }
  }

  var STATUS = { listening: 'Ti ascolto…', thinking: 'Sto pensando…', speaking: 'Sto parlando…', muted: 'Microfono spento' };
  function setState(st, msg) {
    orbEl.classList.remove('vc-listening', 'vc-thinking', 'vc-speaking', 'vc-muted');
    orbEl.classList.add('vc-' + st);
    orbEl.setAttribute('data-phase', st === 'muted' ? 'muted' : st);
    if (statusEl) statusEl.textContent = msg || STATUS[st] || '';
  }

  function fmtTime(sec) {
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  var callGeneration = 0;
  function stopListening() {
    if (typeof sharedRecording !== 'undefined' && sharedRecording) {
      var oldRecording = sharedRecording;
      sharedRecording = null;
      try { if (oldRecording.stop) oldRecording.stop(false); } catch (_) {}
    }
    if (recog) {
      try { recog.onend = null; recog.onerror = null; recog.onresult = null; recog.abort(); } catch (_) {}
      recog = null;
    }
    if (vadTimer) { clearInterval(vadTimer); vadTimer = null; }
    if (recorder && recorder.state !== 'inactive') {
      try { recorder.ondataavailable = null; recorder.onstop = null; recorder.stop(); } catch (_) {}
    }
    recorder = null;
    if (audioCtx) { try { audioCtx.close(); } catch (_) {} audioCtx = null; }
  }

  function stopAudio() {
    if (audioEl) {
      try { audioEl.pause(); audioEl.currentTime = 0; audioEl.onended = null; audioEl.onerror = null; } catch (_) {}
      audioEl = null;
    }
  }

  function stopStream() {
    if (stream) {
      try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {}
      stream = null;
    }
    if (videoEl) { try { videoEl.srcObject = null; } catch (_) {} }
  }

  async function startCamera(wantFacing) {
    facing = wantFacing || facing;
    stopStream();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (pipEl) pipEl.hidden = true;
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facing }, width: { ideal: 640 }, height: { ideal: 480 } },
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
    } catch (_) {
      // Fallback solo microfono se la fotocamera non è disponibile
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      } catch (_) {
        stream = null;
      }
    }
    var hasVideo = !!(stream && stream.getVideoTracks && stream.getVideoTracks().length);
    if (pipEl) pipEl.hidden = !hasVideo;
    if (videoEl && hasVideo) {
      videoEl.srcObject = stream;
      videoEl.classList.toggle('vc-mirror', facing === 'user');
      try { await videoEl.play(); } catch (_) {}
    }
  }

  function shouldSendFrame(text, idx) {
    if (!videoEl || !stream || !stream.getVideoTracks || !stream.getVideoTracks().length) return false;
    if (videoEl.videoWidth < 20 || videoEl.videoHeight < 20) return false;
    // Invia l'immagine solo quando la domanda riguarda ciò che la fotocamera mostra.
    if (VISUAL_RE.test(text || '')) return true;
    return /\b(mostro|mostrarti|mostra|riconosci|identifica|indosso|tengo|quell[oaie]|dimmi cosa|cosa c['’]?è|che c['’]?è|puoi vedere|riesci a vedere|vedo|look|see this)\b/i.test(text || '');
  }

  function captureFrameDataUrl() {
    if (!videoEl || !videoEl.videoWidth) return null;
    try {
      var maxW = 640;
      var scale = Math.min(1, maxW / videoEl.videoWidth);
      var w = Math.max(1, Math.round(videoEl.videoWidth * scale));
      var h = Math.max(1, Math.round(videoEl.videoHeight * scale));
      var c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      c.getContext('2d').drawImage(videoEl, 0, 0, w, h);
      if (snapBadge) {
        snapBadge.hidden = false;
        setTimeout(function () { if (snapBadge) snapBadge.hidden = true; }, 1600);
      }
      return c.toDataURL('image/jpeg', 0.72);
    } catch (_) { return null; }
  }

  async function speakReply(text) {
    stopAudio();
    vcVoiceError = '';
    var chosen = (window.AltraviaVoice && window.AltraviaVoice.getVoiceChoice) ? window.AltraviaVoice.getVoiceChoice() : 'livia';
    var headers = { 'Content-Type': 'application/json', 'X-Altravi-Device': deviceId() };
    var tok = getToken();
    if (tok) headers.Authorization = 'Bearer ' + tok;
    var res = await fetch(API + '/voice', {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({
        text: String(text || '').slice(0, 550),
        enabled: true,
        answerId: 'vc-' + Date.now(),
        deviceId: deviceId(),
        lang: 'it',
        exactLang: true,
        native: false,
        voice: chosen
      })
    });
    var d = await res.json().catch(function () { return {}; });
    if (!active) return false;
    if (!res.ok || !d || !d.ok || !d.audio) {
      vcVoiceError = (d && d.error && d.error.message) || '';
      return false;
    }

    var blobUrl = '';
    try {
      var bin = atob(d.audio), bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      if (window.AltraviaMp3Lead) blobUrl = URL.createObjectURL(window.AltraviaMp3Lead(bytes.buffer));
    } catch (_) {}
    return await new Promise(function (resolve) {
      var playbackSrc = blobUrl || ('data:' + (String(d.audio).slice(0, 4) === 'UklG' ? 'audio/wav' : 'audio/mpeg') + ';base64,' + d.audio);
      var a = vcPlayback || new Audio();
      vcPlayback = a;
      a.src = playbackSrc;
      try { a.load(); } catch (_) {}
      a.preload = 'auto';
      a.setAttribute('playsinline', '');
      audioEl = a;
      setState('speaking');
      var ended = false, began = false, timer = null;
      var cleanup = function () {
        clearTimeout(timer);
        if (blobUrl) { try { URL.revokeObjectURL(blobUrl); } catch (_) {} blobUrl = ''; }
        if (audioEl === a) audioEl = null;
      };
      var finish = function (ok) {
        if (ended) return;
        ended = true;
        cleanup();
        resolve(ok !== false);
      };
      var begin = function () {
        if (began || ended) return;
        began = true;
        clearTimeout(timer);
        if (!active) { finish(false); return; }
        try {
          var p = a.play();
          if (p && p.catch) p.catch(function (e) {
            vcVoiceError = e && /notallowed/i.test(String(e.name)) ? 'Il telefono ha bloccato la voce. Chiudi e riapri la videochiamata toccando il pulsante.' : 'Non sono riuscita a riprodurre la voce. Riprova.';
            finish(false);
          });
        } catch (_) { finish(false); }
      };
      a.onended = function () { finish(true); };
      a.onerror = function () { finish(false); };
      a.addEventListener('canplaythrough', begin, { once: true });
      if (a.readyState >= 4) begin();
      else timer = setTimeout(begin, 700);
    });
  }

  async function handleTurn(spokenText) {
    var clean = String(spokenText || '').trim();
    if (!active || busyTurn || !clean) {
      if (active && !muted && !busyTurn) beginListening();
      return;
    }
    busyTurn = true;
    stopListening();
    turnIndex++;
    setState('thinking');

    try {
      var tok = getToken();
      var headers = { 'Content-Type': 'application/json' };
      if (tok) headers.Authorization = 'Bearer ' + tok;

      var payload = {
        message: clean,
        history: history.slice(-6),
        deviceId: deviceId(),
        conversationId: conversationId,
        tool: 'videochiamata',
        vcSessionId: vcSessionId,
        stream: false,
        spoken: true,
        lang: 'it'
      };
      var sentFrame = false;
      if (shouldSendFrame(clean, turnIndex)) {
        var frameUrl = captureFrameDataUrl();
        if (frameUrl) {
          payload.attachments = [{ name: 'fotocamera.jpg', type: 'image/jpeg', data: frameUrl }];
          sentFrame = true;
        }
      }

      var res = await fetch(API, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(payload)
      });
      var d = await res.json().catch(function () { return {}; });
      if (!active) return { ok: false };

      if (res.status === 402) {
        setState('muted', 'Limite della settimana finito.');
        if (window.AltraviaPiani) window.AltraviaPiani.showLimit(d && d.error);
        return { ok: false, status: 402 };
      }
      if (!res.ok || !d || !d.reply) {
        if (window.AltraviaVoiceNotice) window.AltraviaVoiceNotice((d && d.error && d.error.message) || 'Non sono riuscita a rispondere. Riprova a parlare.');
        return { ok: false, status: res.status };
      }

      if (d.conversationId) conversationId = d.conversationId;
      history.push({ role: 'user', text: clean });
      history.push({ role: 'assistant', text: d.reply });

      var spoke = false;
      try { spoke = await speakReply(d.reply); } catch (_) { spoke = false; }
      if (active && !spoke && window.AltraviaVoiceNotice) window.AltraviaVoiceNotice(vcVoiceError || 'Non sono riuscita a riprodurre la risposta. Chiudi e riapri la videochiamata per riprovare.');
      vcVoiceError = '';
      if (window.AltraviaPiani) window.AltraviaPiani.refresh();
      return { ok: true, reply: d.reply, sentFrame: sentFrame, spoke: spoke, turnIndex: turnIndex };
    } catch (_) {
      return { ok: false };
    } finally {
      busyTurn = false;
      if (active) {
        if (muted) setState('muted', 'Microfono spento');
        else beginListening();
      }
    }
  }

  var sharedRecording = null;
  function startSharedRecording() {
    var R = window.AltraviaRecorder;
    var tracks = stream && stream.getAudioTracks ? stream.getAudioTracks() : [];
    if (!active || muted || busyTurn || !tracks.length) return;
    setState('listening');
    var control = {};
    sharedRecording = control;
    var cancelled = function () { return sharedRecording !== control || !active; };
    R.record(new MediaStream(tracks), { control: control, cancel: cancelled }).then(function (out) {
      if (cancelled()) return;
      sharedRecording = null;
      if (muted || busyTurn) return;
      var hasAudio = out && out.blob && out.blob.size >= 400;
      if (!hasAudio || !(out.spoke || out.manual || !out.meterUsed)) {
        beginListening();
        return;
      }
      setState('thinking');
      var thisCall = callGeneration;
      return R.transcribe(out.blob, 'it-IT').then(function (text) {
        if (!active || thisCall !== callGeneration) return;
        if (text && text.trim()) handleTurn(text.trim());
        else if (!muted) beginListening();
      }, function (err) {
        if (!active || thisCall !== callGeneration) return;
        var message = (err && err.message) || 'Non sono riuscita a trascrivere la voce. Riprova.';
        if (window.AltraviaVoiceNotice) window.AltraviaVoiceNotice(message);
        setState('muted', message);
        muted = true;
        if (btnMic) { btnMic.classList.add('is-muted'); btnMic.textContent = '🎙️ Microfono spento'; btnMic.setAttribute('aria-pressed', 'true'); }
      });
    }).catch(function () {
      if (sharedRecording === control) sharedRecording = null;
      if (active && !muted) {
        setState('muted', 'Il microfono si è interrotto. Tocca il microfono per riprovare.');
        muted = true;
        if (btnMic) { btnMic.classList.add('is-muted'); btnMic.textContent = '🎙️ Microfono spento'; btnMic.setAttribute('aria-pressed', 'true'); }
      }
    });
  }

  function startRecorderFallback() {
    if (window.AltraviaRecorder && window.AltraviaRecorder.supported()) {
      startSharedRecording();
      return;
    }
    if (!active || muted || busyTurn || !stream || !window.MediaRecorder) return;
    var audioTracks = stream.getAudioTracks ? stream.getAudioTracks() : [];
    if (!audioTracks.length) return;
    setState('listening');
    try {
      var audioOnly = new MediaStream(audioTracks);
      var chunks = [];
      recorder = new MediaRecorder(audioOnly);
      recorder.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      recorder.onstop = async function () {
        if (!active || muted || busyTurn || !chunks.length) return;
        var blob = new Blob(chunks, { type: recorder && recorder.mimeType ? recorder.mimeType : 'audio/webm' });
        if (blob.size < 1800) { beginListening(); return; }
        setState('thinking');
        try {
          var headers = {
            'Content-Type': blob.type || 'audio/webm',
            'X-Altravi-Lang': 'it-IT',
            'X-Altravi-Device': deviceId(),
            'X-Altravi-Seconds': String(Math.max(1, Math.round((Date.now() - started) / 1000)))
          };
          var tok = getToken();
          if (tok) headers.Authorization = 'Bearer ' + tok;
          var r = await fetch(API + '/transcribe', { method: 'POST', headers: headers, body: blob });
          if (!r.ok) {
            var problem = await r.json().catch(function () { return {}; });
            var message = (problem && problem.error && problem.error.message) || (r.status === 401 ? 'L’accesso è scaduto. Entra di nuovo per continuare a parlare.' : 'Non sono riuscita a trascrivere la voce. Riprova.');
            if (window.AltraviaVoiceNotice) window.AltraviaVoiceNotice(message);
            if (r.status === 401 || r.status === 402 || r.status === 429) {
              muted = true;
              setState('muted', message);
              if (btnMic) { btnMic.classList.add('is-muted'); btnMic.textContent = '🎙️ Microfono spento'; btnMic.setAttribute('aria-pressed', 'true'); }
            } else if (active && !muted) beginListening();
            return;
          }
          var j = await r.json().catch(function () { return {}; });
          if (j && j.text && j.text.trim()) handleTurn(j.text.trim());
          else if (active && !muted) beginListening();
        } catch (_) {
          if (active && !muted) beginListening();
        }
      };
      recorder.start();

      // Rilevamento silenzio semplice (max 5,5 s per turno)
      var started = Date.now();
      var spokeAt = 0;
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AC();
        var src = audioCtx.createMediaStreamSource(audioOnly);
        var an = audioCtx.createAnalyser();
        an.fftSize = 512;
        src.connect(an);
        var buf = new Uint8Array(an.fftSize);
        vadTimer = setInterval(function () {
          if (!recorder || recorder.state !== 'recording') { clearInterval(vadTimer); vadTimer = null; return; }
          an.getByteTimeDomainData(buf);
          var sum = 0;
          for (var i = 0; i < buf.length; i++) { var v = (buf[i] - 128) / 128; sum += v * v; }
          var rms = Math.sqrt(sum / buf.length);
          var now = Date.now();
          if (rms > 0.03) spokeAt = now;
          if ((spokeAt && now - spokeAt > 2400) || (now - started > 15000)) {
            clearInterval(vadTimer); vadTimer = null;
            try { recorder.stop(); } catch (_) {}
          }
        }, 160);
      } catch (_) {
        setTimeout(function () { if (recorder && recorder.state === 'recording') try { recorder.stop(); } catch (_) {} }, 4500);
      }
    } catch (_) {}
  }

  function beginListening() {
    if (!active || muted || busyTurn) return;
    stopListening();
    setState('listening');

    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    // La registrazione inviata al servizio trascrive meglio l'italiano e riduce il rumore.
    if ((window.MediaRecorder && stream && stream.getAudioTracks && stream.getAudioTracks().length) || !SR) {
      startRecorderFallback();
      return;
    }
    try {
      var r = new SR();
      r.lang = 'it-IT';
      r.continuous = false;
      r.interimResults = true;
      var gotFinal = '';
      r.onresult = function (ev) {
        var interim = '';
        for (var i = ev.resultIndex; i < ev.results.length; i++) {
          var t = ev.results[i][0] ? ev.results[i][0].transcript : '';
          if (ev.results[i].isFinal) gotFinal += ' ' + t;
          else interim += t;
        }
      };
      r.onerror = function (ev) {
        if (!active || muted || busyTurn) return;
        if (ev && (ev.error === 'network' || ev.error === 'service-not-allowed')) {
          startRecorderFallback();
        }
      };
      r.onend = function () {
        if (!active || muted || busyTurn) return;
        var text = gotFinal.trim();
        if (text) handleTurn(text);
        else setTimeout(function () { if (active && !muted && !busyTurn) beginListening(); }, 350);
      };
      recog = r;
      r.start();
    } catch (_) {
      startRecorderFallback();
    }
  }

  async function detectPlanLimit() {
    vcSessionId = 'vc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    maxSeconds = 0;
    try {
      var rp = await fetch(API + '/plan', { headers: { Authorization: 'Bearer ' + (getToken() || '') } });
      var jp = rp.ok ? await rp.json() : null;
      if (jp && jp.ok && !jp.has_full_features) {
        closeCall();
        if (window.AltraviaPiani && window.AltraviaPiani.openUpgrade) {
          window.AltraviaPiani.openUpgrade('La videochiamata è inclusa nei piani Anziano e Famiglia.');
        }
        return;
      }
    } catch (_) {}
  }

  async function openCall() {
    if (active) return;
    if (window.AltraviaRecorder && window.AltraviaRecorder.primeAudioContext) window.AltraviaRecorder.primeAudioContext();
    try {
      if (!vcPlayback) {
        vcPlayback = new Audio();
        vcPlayback.setAttribute('playsinline', '');
        vcPlayback.preload = 'auto';
      }
      vcPlayback.src = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQQAAAABAAEA';
      var unlocked = vcPlayback.play();
      if (unlocked && unlocked.catch) unlocked.catch(function () {});
    } catch (_) {}
    if (window.AltraviaVoice && window.AltraviaVoice.stop) window.AltraviaVoice.stop();
    active = true;
    muted = false;
    turnIndex = 0;
    busyTurn = false;
    history = [];
    conversationId = null;
    startedAt = Date.now();
    overlay.hidden = false;
    document.body.classList.add('vc-open');
    if (btnMic) { btnMic.classList.remove('is-muted'); btnMic.textContent = '🎙️ Microfono attivo'; btnMic.setAttribute('aria-pressed', 'false'); }
    if (timerEl) timerEl.textContent = '00:00';
    setState('listening', 'Un attimo…');

    await Promise.all([startCamera('user'), detectPlanLimit()]);
    if (!active) return;

    callTick = setInterval(function () {
      var elapsed = Math.floor((Date.now() - startedAt) / 1000);
      if (timerEl) timerEl.textContent = fmtTime(elapsed);
      if (maxSeconds > 0 && elapsed >= maxSeconds) {
        stopListening();
        setState('muted', 'Hai raggiunto la durata massima di questa videochiamata. Puoi avviarne una nuova.');
        clearInterval(callTick);
        callTick = null;
      }
    }, 1000);

    beginListening();
  }

  function closeCall() {
    active = false;
    callGeneration++;
    busyTurn = false;
    if (callTick) { clearInterval(callTick); callTick = null; }
    stopListening();
    stopAudio();
    stopStream();
    overlay.hidden = true;
    document.body.classList.remove('vc-open');
  }

  function toggleMic() {
    muted = !muted;
    if (btnMic) {
      btnMic.classList.toggle('is-muted', muted);
      btnMic.textContent = muted ? '🔇 Microfono spento' : '🎙️ Microfono attivo';
      btnMic.setAttribute('aria-pressed', muted ? 'true' : 'false');
    }
    if (muted) {
      stopListening();
      setState('muted', 'Microfono spento');
    } else if (!busyTurn) {
      beginListening();
    }
  }

  async function flipCamera() {
    var next = facing === 'user' ? 'environment' : 'user';
    await startCamera(next);
  }

  if (btnOpen) btnOpen.addEventListener('click', openCall);
  btnClose.addEventListener('click', closeCall);
  if (btnMic) btnMic.addEventListener('click', toggleMic);
  if (btnFlip) btnFlip.addEventListener('click', flipCamera);

  window.AltraviaVideochiamata = {
    open: openCall,
    close: closeCall,
    sendTurn: handleTurn,
    shouldSendFrame: shouldSendFrame,
    isActive: function () { return active; }
  };
})();
