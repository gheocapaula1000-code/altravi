/* Altravì — registrazione della voce
   Per iPhone (Safari e app dalla schermata Home) e per tutti i browser dove l'ascolto
   del browser non c'è o non funziona: registra la voce con il microfono consentito,
   la manda al servizio di Altravì che la trasforma in testo, e consegna il testo. */
(function () {
  'use strict';
  var API = (window.__ALTRAVIA_API) || 'https://jpunnzgixcghuydstdlt.supabase.co/functions/v1/altravi-ia';
  var MAX_MS = 30000;
  var SILENCE_MS = 2600;
  var NO_SPEECH_MS = 9000;
  var BASELINE_MS = 350;
  var MIN_SPEECH_THRESHOLD = 0.012;
  var sharedCtx = null;

  function isIOS() {
    var ua = navigator.userAgent || '';
    return /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function setAudioSession(type) {
    try { if (navigator.audioSession) navigator.audioSession.type = type; } catch (_) {}
  }
  function supported() {
    var C = window.AudioContext || window.webkitAudioContext;
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && (window.MediaRecorder || C));
  }
  function pickType() {
    var types = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/ogg'];
    for (var i = 0; i < types.length; i++) {
      try { if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(types[i])) return types[i]; } catch (_) {}
    }
    return '';
  }
  function normalizeMime(raw) {
    var t = String(raw || '').split(';')[0].trim().toLowerCase();
    if (!t || t === 'application/octet-stream' || /^audio\/mp4a/.test(t)) return 'audio/mp4';
    return t;
  }
  function deviceId() {
    try {
      var v = localStorage.getItem('altravia_device');
      if (!v) { v = 'd' + Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('altravia_device', v); }
      return v;
    } catch (_) { return ''; }
  }

  /* Va chiamata dentro il tocco dell'utente: così su iPhone AudioContext parte in stato "running"
     e il rilevamento di quando smetti di parlare funziona subito senza aspettare il timeout. */
  function primeAudioContext() {
    try {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      if (!sharedCtx || sharedCtx.state === 'closed') sharedCtx = new C();
      if (sharedCtx.state !== 'running' && sharedCtx.resume) {
        var p = sharedCtx.resume();
        if (p && p.catch) p.catch(function () {});
      }
      return sharedCtx;
    } catch (_) {
      return null;
    }
  }

  /* Chiede il microfono con audioSession 'play-and-record' e fallback a { audio: true }
     nel caso il dispositivo non accetti i vincoli avanzati. */
  function getMicStream() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return null;
    setAudioSession('play-and-record');
    var p;
    try {
      p = navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      return Promise.reject(e);
    }
    return p.catch(function (err) {
      var name = err && err.name;
      if (name === 'OverconstrainedError' || name === 'TypeError' || name === 'ConstraintNotSatisfiedError') {
        setAudioSession('play-and-record');
        return navigator.mediaDevices.getUserMedia({ audio: true });
      }
      throw err;
    });
  }

  function makeRecorder(stream, type) {
    if (!window.MediaRecorder) return makeWavRecorder(stream);
    var opts = { audioBitsPerSecond: 128000 };
    if (type) opts.mimeType = type;
    try { return new MediaRecorder(stream, opts); } catch (_) {}
    try { return type ? new MediaRecorder(stream, { mimeType: type }) : new MediaRecorder(stream); } catch (e) {
      if (window.AudioContext || window.webkitAudioContext) return makeWavRecorder(stream);
      throw e;
    }
  }

  function encodeWav(chunks, sampleRate) {
    var length = chunks.reduce(function (n, c) { return n + c.length; }, 0);
    var buffer = new ArrayBuffer(44 + length * 2);
    var view = new DataView(buffer);
    function str(o, t) { for (var i = 0; i < t.length; i++) view.setUint8(o + i, t.charCodeAt(i)); }
    str(0, 'RIFF'); view.setUint32(4, 36 + length * 2, true); str(8, 'WAVE');
    str(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    str(36, 'data'); view.setUint32(40, length * 2, true);
    var off = 44;
    chunks.forEach(function (c) {
      for (var i = 0; i < c.length; i++, off += 2) {
        var v = Math.max(-1, Math.min(1, c[i]));
        view.setInt16(off, v < 0 ? v * 0x8000 : v * 0x7fff, true);
      }
    });
    return new Blob([buffer], { type: 'audio/wav' });
  }

  /* Ultima risorsa, se il browser non registra con MediaRecorder: WAV dal microfono. */
  function makeWavRecorder(stream) {
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) throw new Error('recorder');
    var ctx = new C();
    var src = ctx.createMediaStreamSource(stream);
    var proc = ctx.createScriptProcessor(4096, 1, 1);
    var chunks = [];
    var rec = {
      state: 'inactive',
      mimeType: 'audio/wav',
      ondataavailable: null,
      onstop: null,
      onerror: null,
      start: function () {
        rec.state = 'recording';
        proc.onaudioprocess = function (e) { chunks.push(new Float32Array(e.inputBuffer.getChannelData(0))); };
        src.connect(proc);
        proc.connect(ctx.destination);
        if (ctx.state !== 'running' && ctx.resume) { var p = ctx.resume(); if (p && p.catch) p.catch(function () {}); }
      },
      stop: function () {
        if (rec.state === 'inactive') return;
        rec.state = 'inactive';
        try { proc.disconnect(); src.disconnect(); } catch (_) {}
        var blob = encodeWav(chunks, ctx.sampleRate || 48000);
        if (rec.ondataavailable) rec.ondataavailable({ data: blob });
        try { ctx.close(); } catch (_) {}
        if (rec.onstop) rec.onstop();
      }
    };
    return rec;
  }

  /* Registra finché la persona smette di parlare. onLevel facoltativo. */
  function record(stream, opts) {
    opts = opts || {};
    return new Promise(function (resolve, reject) {
      var tracks = stream && stream.getAudioTracks ? stream.getAudioTracks() : [];
      var hasLive = tracks.some(function (t) { return !t.readyState || t.readyState === 'live'; });
      if (!tracks.length || !hasLive) {
        var me = new Error('Microfono non attivo');
        me.code = 'mic_ended';
        reject(me);
        return;
      }
      var type = pickType();
      var mr;
      try {
        mr = makeRecorder(stream, type);
      } catch (e1) {
        if (!type) { e1.code = 'mr_init'; reject(e1); return; }
        try { mr = new MediaRecorder(stream); type = ''; } catch (e2) { e2.code = 'mr_init'; reject(e2); return; }
      }
      var chunks = [];
      var ctx = null, ownsCtx = false, sourceNode = null, analyser = null, buf = null, timer = null;
      var started = Date.now(), spoke = false, quietSince = 0, stopped = false;
      var manualStop = false, stopReason = 'done';
      var meterEverLive = false, maxLevel = 0, noiseFloor = 0.006, baseSum = 0, baseCount = 0;
      try {
        if (sharedCtx && sharedCtx.state !== 'closed') {
          ctx = sharedCtx;
          ownsCtx = false;
        } else {
          var C = window.AudioContext || window.webkitAudioContext;
          if (C) { ctx = new C(); ownsCtx = true; }
        }
        if (ctx) {
          analyser = ctx.createAnalyser();
          analyser.fftSize = 1024;
          sourceNode = ctx.createMediaStreamSource(stream);
          sourceNode.connect(analyser);
          buf = new Uint8Array(analyser.fftSize);
          if (ctx.state !== 'running' && ctx.resume) { var p = ctx.resume(); if (p && p.catch) p.catch(function () {}); }
        }
      } catch (_) { analyser = null; sourceNode = null; if (ownsCtx && ctx) { try { ctx.close(); } catch (__) {} } ctx = null; }
      function cleanupAudio() {
        if (sourceNode) { try { sourceNode.disconnect(); } catch (_) {} sourceNode = null; }
        if (analyser) { try { analyser.disconnect(); } catch (_) {} analyser = null; }
        if (ownsCtx && ctx) { try { ctx.close(); } catch (_) {} ctx = null; }
      }
      function level() {
        if (!analyser || !buf) return 0;
        analyser.getByteTimeDomainData(buf);
        var sum = 0;
        for (var i = 0; i < buf.length; i++) { var v = (buf[i] - 128) / 128; sum += v * v; }
        return Math.sqrt(sum / buf.length);
      }
      function stop(reason) {
        if (stopped) return;
        stopped = true;
        if (reason) stopReason = reason;
        clearInterval(timer);
        try { if (mr.state !== 'inactive') mr.stop(); } catch (_) {}
      }
      mr.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      mr.onerror = function (e) {
        stopped = true;
        clearInterval(timer);
        cleanupAudio();
        var err = (e && e.error) || new Error('recorder');
        if (!err.code) err.code = 'mr_error';
        reject(err);
      };
      mr.onstop = function () {
        clearInterval(timer);
        var ctxState = ctx ? (ctx.state || 'unknown') : 'none';
        cleanupAudio();
        var mime = normalizeMime(mr.mimeType || type || 'audio/mp4');
        var blob = new Blob(chunks, { type: mime });
        var durationMs = Date.now() - started;
        blob.__seconds = durationMs / 1000;
        resolve({
          blob: blob,
          spoke: spoke,
          manual: manualStop,
          meterUsed: meterEverLive,
          maxLevel: maxLevel,
          noiseFloor: noiseFloor,
          ctxState: ctxState,
          mime: mime,
          blobSize: blob.size,
          durationMs: durationMs,
          reason: stopReason,
          cancelled: !!opts.cancelled
        });
      };
      // Su iPhone (audio/mp4) mr.start() senza timeslice produce un unico contenitore MP4 pulito e valido.
      if (isIOS()) {
        try { mr.start(); } catch (e3) {
          try { mr.start(250); } catch (e4) { cleanupAudio(); e4.code = 'mr_start'; reject(e4); return; }
        }
      } else {
        try { mr.start(250); } catch (e3) {
          try { mr.start(); } catch (e4) { cleanupAudio(); e4.code = 'mr_start'; reject(e4); return; }
        }
      }
      timer = setInterval(function () {
        if (opts.cancel && opts.cancel()) { opts.cancelled = true; stop('cancel'); return; }
        var now = Date.now();
        var elapsed = now - started;
        var live = !!(analyser && ctx && (!ctx.state || ctx.state === 'running'));
        if (live) {
          meterEverLive = true;
          var l = level();
          if (l > maxLevel) maxLevel = l;
          if (opts.onLevel) opts.onLevel(l);
          if (elapsed <= BASELINE_MS) {
            baseSum += l;
            baseCount++;
            noiseFloor = Math.min(0.03, Math.max(0.004, baseSum / baseCount));
          } else {
            var threshold = Math.max(MIN_SPEECH_THRESHOLD, noiseFloor * 1.7);
            if (l > threshold) {
              spoke = true;
              quietSince = 0;
            } else if (spoke) {
              if (!quietSince) quietSince = now;
              else if (now - quietSince >= SILENCE_MS) stop('silence');
            } else {
              noiseFloor = Math.min(0.03, Math.max(0.004, noiseFloor * 0.92 + l * 0.08));
            }
          }
        }
        if (!spoke && meterEverLive && elapsed >= NO_SPEECH_MS) stop('no_speech');
        if (elapsed >= MAX_MS) stop('max');
      }, 100);
      if (opts.control) {
        opts.control.stop = function (manual) {
          if (manual) manualStop = true;
          stop(manual ? 'manual' : 'control');
        };
      }
    });
  }

  function transcribe(blob, lang) {
    var base = API.replace(/\/(ask)?$/, '');
    var mime = normalizeMime(blob && blob.type);
    var headers = {
      'Content-Type': mime,
      'X-Altravi-Device': deviceId(),
      'X-Altravi-Lang': String(lang || 'it').indexOf('-') >= 0 ? lang : ((lang || 'it') === 'it' ? 'it-IT' : lang),
      'X-Altravi-Seconds': String(Math.max(1, Math.round((blob && blob.__seconds) || 1)))
    };
    try {
      var raw = localStorage.getItem('altravia_session');
      var sess = raw ? JSON.parse(raw) : null;
      if (sess && sess.access_token) headers.Authorization = 'Bearer ' + sess.access_token;
    } catch (_) {}
    return fetch(base + '/transcribe', {
      method: 'POST',
      headers: headers,
      body: blob
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok || !data || data.ok !== true) {
          if (res.status === 402 && window.AltraviaPiani) {
            window.AltraviaPiani.showLimit(data && data.error);
          }
          var err = new Error((data && data.error && data.error.message) || 'Non sono riuscita a capire la voce. Riprova oppure scrivi la tua domanda.');
          err.status = res.status;
          err.code = (data && data.error && data.error.code) || ('http_' + res.status);
          err.mime = mime;
          err.blobSize = blob ? blob.size : 0;
          throw err;
        }
        if (window.AltraviaPiani) window.AltraviaPiani.refresh();
        return String(data.text || '').trim();
      });
    }, function (err) {
      if (err) {
        if (!err.code) err.code = err.name || 'network';
        err.mime = mime;
        err.blobSize = blob ? blob.size : 0;
      }
      throw err;
    });
  }

  window.AltraviaRecorder = {
    supported: supported,
    primeAudioContext: primeAudioContext,
    getMicStream: getMicStream,
    record: record,
    transcribe: transcribe,
    pickType: pickType,
    normalizeMime: normalizeMime
  };
})();
