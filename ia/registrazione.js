/* Altravì — registrazione della voce
   Per i telefoni dove l'ascolto automatico del browser non c'è o non sente nulla:
   registra la voce con il microfono già consentito, la manda al servizio di Altravì
   che la trasforma in testo, e consegna il testo alla conversazione. */
(function () {
  'use strict';
  var API = (window.__ALTRAVIA_API) || 'https://jpunnzgixcghuydstdlt.supabase.co/functions/v1/altravi-ia';
  var MAX_MS = 30000;
  var SILENCE_MS = 1400;
  var NO_SPEECH_MS = 8000;

  function supported() {
    return !!(window.MediaRecorder && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }
  function pickType() {
    var types = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
    for (var i = 0; i < types.length; i++) {
      try { if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(types[i])) return types[i]; } catch (_) {}
    }
    return '';
  }
  function deviceId() {
    try {
      var v = localStorage.getItem('altravia_device');
      if (!v) { v = 'd' + Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('altravia_device', v); }
      return v;
    } catch (_) { return ''; }
  }

  /* Registra finché la persona smette di parlare. onLevel facoltativo. */
  function record(stream, opts) {
    opts = opts || {};
    return new Promise(function (resolve, reject) {
      var type = pickType();
      var mr;
      try { mr = type ? new MediaRecorder(stream, { mimeType: type }) : new MediaRecorder(stream); } catch (e) { reject(e); return; }
      var chunks = [];
      var ctx = null, analyser = null, buf = null, timer = null;
      var started = Date.now(), spoke = false, quietSince = 0, stopped = false;
      try {
        var C = window.AudioContext || window.webkitAudioContext;
        if (C) {
          ctx = new C();
          analyser = ctx.createAnalyser();
          analyser.fftSize = 1024;
          ctx.createMediaStreamSource(stream).connect(analyser);
          buf = new Uint8Array(analyser.fftSize);
          if (ctx.state !== 'running' && ctx.resume) { var p = ctx.resume(); if (p && p.catch) p.catch(function () {}); }
        }
      } catch (_) { analyser = null; }
      function level() {
        if (!analyser) return 1; // senza misura ci si ferma solo al tempo massimo o a mano
        analyser.getByteTimeDomainData(buf);
        var sum = 0;
        for (var i = 0; i < buf.length; i++) { var v = (buf[i] - 128) / 128; sum += v * v; }
        return Math.sqrt(sum / buf.length);
      }
      function stop() {
        if (stopped) return;
        stopped = true;
        clearInterval(timer);
        try { if (mr.state !== 'inactive') mr.stop(); } catch (_) {}
      }
      mr.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      mr.onerror = function (e) { stopped = true; clearInterval(timer); if (ctx) try { ctx.close(); } catch (_) {} reject(e.error || new Error('recorder')); };
      mr.onstop = function () {
        clearInterval(timer);
        if (ctx) try { ctx.close(); } catch (_) {}
        var blob = new Blob(chunks, { type: mr.mimeType || type || 'audio/mp4' });
        blob.__seconds = (Date.now() - started) / 1000;
        resolve({ blob: blob, spoke: spoke, cancelled: !!opts.cancelled });
      };
      try { mr.start(250); } catch (e) { reject(e); return; }
      timer = setInterval(function () {
        if (opts.cancel && opts.cancel()) { opts.cancelled = true; stop(); return; }
        var now = Date.now();
        var l = level();
        if (opts.onLevel) opts.onLevel(l);
        if (l > 0.035) { spoke = true; quietSince = 0; }
        else if (spoke) { if (!quietSince) quietSince = now; else if (now - quietSince >= SILENCE_MS) stop(); }
        if (!spoke && now - started >= NO_SPEECH_MS) stop();
        if (now - started >= MAX_MS) stop();
      }, 100);
      if (opts.control) opts.control.stop = stop;
    });
  }

  function transcribe(blob, lang) {
    var base = API.replace(/\/(ask)?$/, '');
    return fetch(base + '/transcribe', {
      method: 'POST',
      headers: { 'Content-Type': (blob.type || 'audio/mp4').split(';')[0], 'X-Altravi-Device': deviceId(), 'X-Altravi-Lang': lang || 'it', 'X-Altravi-Seconds': String(Math.max(1, Math.round((blob.__seconds || 1)))) },
      body: blob
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok || !data || data.ok !== true) {
          var err = new Error((data && data.error && data.error.message) || 'Non sono riuscita a capire la voce. Riprova oppure scrivi la tua domanda.');
          err.status = res.status;
          throw err;
        }
        return String(data.text || '').trim();
      });
    });
  }

  window.AltraviaRecorder = { supported: supported, record: record, transcribe: transcribe, pickType: pickType };
})();
