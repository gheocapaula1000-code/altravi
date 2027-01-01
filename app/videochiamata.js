/* Altravì — «Videochiamata» a schermo intero, mani libere, sfera viva, fotocamera piccola e limite sul piano Gratis. v0.1.69 */
(function () {
  'use strict';

  var API = 'https://jpunnzgixcghuydstdlt.supabase.co/functions/v1/altravi-ia';
  var GRATIS_MAX_SEC = 180; // 3 minuti max per chiamata sul piano Gratis
  var VISUAL_RE = /\b(vedi|vedo|guarda|guardami|inquadra|cos['’]?[eè]|che\s+cos['’]?[eè]|questo|questa|questi|queste|leggi|leggimi|colore|qui|qua|davanti|foglio|lettera|bolletta|etichetta|schermo|oggetto|mano|viso|faccia|stanza|vestito|bottiglia|medicina|scatola|foto|sembra|come\s+sto|mi\s+sta)\b/i;

  var overlay = document.getElementById('vc-overlay');
  var btnOpen = document.getElementById('btn-tool-videochiamata');
  var videoEl = document.getElementById('vc-video');
  var pipEl = document.getElementById('vc-pip');
  var snapBadge = document.getElementById('vc-snap-badge');
  var orbEl = document.getElementById('vc-orb');
  var statusEl = document.getElementById('vc-status');
  var captionEl = document.getElementById('vc-caption');
  var timerEl = document.getElementById('vc-timer');
  var limitEl = document.getElementById('vc-limit');
  var btnMic = document.getElementById('vc-btn-mic');
  var btnFlip = document.getElementById('vc-btn-flip');
  var btnClose = document.getElementById('vc-btn-close');
  if (!overlay || !orbEl || !btnClose) return;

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

  function setState(st, msg) {
    orbEl.classList.remove('vc-listening', 'vc-thinking', 'vc-speaking', 'vc-muted');
    orbEl.classList.add('vc-' + st);
    if (statusEl && msg) statusEl.textContent = msg;
  }

  function fmtTime(sec) {
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function stopListening() {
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
        audio: true
      });
    } catch (_) {
      // Fallback solo microfono se la fotocamera non è disponibile
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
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
    if (VISUAL_RE.test(text || '')) return true;
    // Al massimo un fotogramma iniziale o ogni 3 turni, mai di continuo
    return idx === 1 || (idx > 1 && idx % 3 === 0);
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
    if (!res.ok || !d || !d.ok || !d.audio) return false;

    return await new Promise(function (resolve) {
      var a = new Audio('data:audio/mpeg;base64,' + d.audio);
      audioEl = a;
      setState('speaking', 'Altravì sta parlando…');
      var finish = function () {
        if (audioEl === a) audioEl = null;
        resolve(true);
      };
      a.onended = finish;
      a.onerror = finish;
      var p = a.play();
      if (p && p.catch) {
        p.catch(function () {
          // Autoplay bloccato in browser headless: mostra comunque animazione breve e continua il giro
          setTimeout(finish, 900);
        });
      }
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
    if (captionEl) captionEl.textContent = 'Tu: ' + clean;
    setState('thinking', 'Ci penso…');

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
        stream: false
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
        setState('muted', 'Hai usato tutto il limite di questa settimana.');
        if (captionEl) captionEl.textContent = (d && d.error && d.error.message) || 'Hai usato tutto il limite di questa settimana.';
        if (window.AltraviaPiani) window.AltraviaPiani.showLimit(d && d.error);
        return { ok: false, status: 402 };
      }
      if (!res.ok || !d || !d.reply) {
        if (captionEl) captionEl.textContent = (d && d.error && d.error.message) || 'Non ho capito bene, riprova pure.';
        return { ok: false, status: res.status };
      }

      if (d.conversationId) conversationId = d.conversationId;
      history.push({ role: 'user', text: clean });
      history.push({ role: 'assistant', text: d.reply });
      if (captionEl) captionEl.textContent = d.reply;

      var spoke = await speakReply(d.reply);
      if (window.AltraviaPiani) window.AltraviaPiani.refresh();
      return { ok: true, reply: d.reply, sentFrame: sentFrame, spoke: spoke, turnIndex: turnIndex };
    } catch (_) {
      if (captionEl) captionEl.textContent = 'Connessione lenta, riprova pure.';
      return { ok: false };
    } finally {
      busyTurn = false;
      if (active) {
        if (muted) setState('muted', 'Microfono spento');
        else beginListening();
      }
    }
  }

  function startRecorderFallback() {
    if (!active || muted || busyTurn || !stream || !window.MediaRecorder) return;
    var audioTracks = stream.getAudioTracks ? stream.getAudioTracks() : [];
    if (!audioTracks.length) return;
    setState('listening', 'Ti ascolto… parla pure');
    try {
      var audioOnly = new MediaStream(audioTracks);
      var chunks = [];
      recorder = new MediaRecorder(audioOnly);
      recorder.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      recorder.onstop = async function () {
        if (!active || muted || busyTurn || !chunks.length) return;
        var blob = new Blob(chunks, { type: recorder && recorder.mimeType ? recorder.mimeType : 'audio/webm' });
        if (blob.size < 1800) { beginListening(); return; }
        setState('thinking', 'Ascolto quello che hai detto…');
        try {
          var b64 = await new Promise(function (res) {
            var rd = new FileReader();
            rd.onloadend = function () { res(String(rd.result || '')); };
            rd.readAsDataURL(blob);
          });
          var headers = { 'Content-Type': 'application/json' };
          var tok = getToken();
          if (tok) headers.Authorization = 'Bearer ' + tok;
          var r = await fetch(API + '/transcribe', {
            method: 'POST',
            headers: headers,
            body: JSON.stringify({ audio: b64, lang: 'it' })
          });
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
          if ((spokeAt && now - spokeAt > 1300) || (now - started > 5500)) {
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
    setState('listening', 'Ti ascolto… parla pure');

    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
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
        if (captionEl && (gotFinal || interim)) captionEl.textContent = 'Tu: ' + (gotFinal + ' ' + interim).trim();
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
    maxSeconds = GRATIS_MAX_SEC;
    try {
      var tok = getToken();
      if (!tok) return;
      var r = await fetch(API + '/plan', { headers: { Authorization: 'Bearer ' + tok } });
      var j = await r.json().catch(function () { return {}; });
      if (j && j.plan && j.plan !== 'gratis') maxSeconds = 0;
    } catch (_) {}
    if (limitEl) {
      limitEl.hidden = !maxSeconds;
      if (maxSeconds) limitEl.textContent = 'Piano Gratis · max 3:00';
    }
  }

  async function openCall() {
    if (active) return;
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
    if (captionEl) captionEl.textContent = 'Parla pure: ti ascolto senza dover toccare nulla.';
    if (timerEl) timerEl.textContent = '00:00';
    setState('listening', 'Avvio fotocamera e microfono…');

    await Promise.all([startCamera('user'), detectPlanLimit()]);
    if (!active) return;

    callTick = setInterval(function () {
      var elapsed = Math.floor((Date.now() - startedAt) / 1000);
      if (timerEl) timerEl.textContent = fmtTime(elapsed);
      if (maxSeconds > 0 && elapsed >= maxSeconds) {
        stopListening();
        setState('muted', 'Tempo massimo della videochiamata Gratis raggiunto (3 minuti).');
        if (captionEl) captionEl.textContent = 'Sul piano Gratis ogni videochiamata dura fino a 3 minuti. Puoi aprirne un’altra o passare a Base, Plus o Max.';
        clearInterval(callTick);
        callTick = null;
      }
    }, 1000);

    beginListening();
  }

  function closeCall() {
    active = false;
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
