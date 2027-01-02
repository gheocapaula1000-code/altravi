/* Altravì — legge le risposte frase per frase, solo se la voce è attiva. */
(function () {
  'use strict';
  var API = ((window.__ALTRAVIA_API) || 'https://jpunnzgixcghuydstdlt.supabase.co/functions/v1/altravi-ia').replace(/\/ask$/, '') + '/voice';
  var MAX = 1200;
  var enabled = true;
  var native = false;
  // 0.1.81: scelta della voce, «livia» (predefinita) oppure «andrea». Al servizio si manda solo il nome.
  var VOCI = ['livia', 'andrea'];
  var voceScelta = 'livia';
  try {
    var vs = localStorage.getItem('altravia_voce_scelta');
    if (vs === 'roberto') { vs = 'andrea'; localStorage.setItem('altravia_voce_scelta', vs); }
    if (VOCI.indexOf(vs) >= 0) voceScelta = vs;
  } catch (_) {}
  var ctx = null;
  var htmlAudio = null;
  var current = null;
  var mediaUnlock = null;
  // Solo nella memoria di questa pagina: riascoltare non consuma altro credito.
  var replay = new Map();
  var latest = null;
  var toggle = document.getElementById('btn-voice');
  var nativeToggle = document.getElementById('voice-native');
  var status = document.getElementById('voice-status');
  function isIOS() {
    var ua = navigator.userAgent || '';
    return /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function useHtmlAudio() { return isIOS(); }
  function setAudioSession(type) {
    try { if (navigator.audioSession) navigator.audioSession.type = type; } catch (_) {}
  }

  try { native = localStorage.getItem('altravia_voice_native') === '1'; } catch (_) {}
  try { enabled = localStorage.getItem('altravia_voice_enabled') !== '0'; } catch (_) {}
  function wantsVoice(spoken) {
    return enabled;
  }
  if (nativeToggle) nativeToggle.checked = native;

  function device() {
    try { return localStorage.getItem('altravia_device') || ''; } catch (_) { return ''; }
  }
  function id() {
    return 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  function say(text) { if (status) { status.textContent = text || ''; status.hidden = !text; } }
  function norm(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

  function unlock(keepSession) {
    if (!keepSession) setAudioSession(window.AltraviaInterrupt && window.AltraviaInterrupt.duplex() ? 'play-and-record' : 'playback');
    if (!useHtmlAudio()) {
      try {
        var C = window.AudioContext || window.webkitAudioContext;
        if (C) {
          if (!ctx || ctx.state === 'closed') ctx = new C();
          if (ctx.state !== 'running') { var p = ctx.resume(); if (p && p.catch) p.catch(function () {}); }
          var b = ctx.createBuffer(1, 1, 22050);
          var src = ctx.createBufferSource();
          src.buffer = b; src.connect(ctx.destination); src.start(0);
          return;
        }
      } catch (_) { ctx = null; }
    }
    try {
      if (!htmlAudio) {
        htmlAudio = new Audio();
        htmlAudio.setAttribute('playsinline', '');
        htmlAudio.playsInline = true;
        htmlAudio.preload = 'auto';
      }
      htmlAudio.muted = false;
      htmlAudio.volume = 1;
      htmlAudio.src = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQQAAAABAAEA';
      var q = htmlAudio.play(); mediaUnlock = q; if (q && q.catch) q.catch(function () {});
    } catch (_) {}
  }

  function requestLang() {
    var toggleNative = document.getElementById('voice-native');
    if (toggleNative && toggleNative.checked) {
      var l = String(navigator.language || 'it').split('-')[0].toLowerCase();
      if (['it','en','es','fr','de','ro'].indexOf(l) >= 0) return l;
    }
    return 'it';
  }
  window.AltraviaRequestLang = requestLang;

  // Un breve silenzio iniziale dà tempo all'uscita audio di attivarsi, senza tagliare la prima parola.
  function mp3WithLead(buffer) {
    try {
      var bytes = new Uint8Array(buffer);
      if (bytes.length > 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) {
        return new Blob([buffer], { type: 'audio/wav' });
      }
      var at = 0;
      if (bytes.length > 10 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
        at = 10 + ((bytes[6] & 127) << 21 | (bytes[7] & 127) << 14 | (bytes[8] & 127) << 7 | (bytes[9] & 127));
      }
      var start = -1;
      for (var i = at; i < Math.min(bytes.length - 4, at + 256); i++) {
        if (bytes[i] === 0xff && (bytes[i + 1] & 0xe0) === 0xe0) { start = i; break; }
      }
      if (start < 0) return new Blob([buffer], { type: 'audio/mpeg' });
      var h1 = bytes[start + 1], h2 = bytes[start + 2], h3 = bytes[start + 3];
      var ver = (h1 >> 3) & 3, layer = (h1 >> 1) & 3;
      var bi = (h2 >> 4) & 15, si = (h2 >> 2) & 3;
      if (layer !== 1 || ver === 1 || bi === 0 || bi === 15 || si === 3) return new Blob([buffer], { type: 'audio/mpeg' });
      var rates1 = [0,32,40,48,56,64,80,96,112,128,160,192,224,256,320];
      var rates2 = [0,8,16,24,32,40,48,56,64,80,96,112,128,144,160];
      var bitrate = (ver === 3 ? rates1 : rates2)[bi] * 1000;
      var sample = [44100,48000,32000][si] / (ver === 3 ? 1 : ver === 2 ? 2 : 4);
      var samples = ver === 3 ? 1152 : 576;
      var length = Math.floor(samples / 8 * bitrate / sample);
      var count = Math.ceil(0.35 * sample / samples);
      var lead = new Uint8Array(length * count + 0);
      for (var j = 0; j < count; j++) {
        var o = j * length;
        lead[o] = 0xff;
        lead[o + 1] = h1 | 1;
        lead[o + 2] = h2 & 0xfd;
        lead[o + 3] = h3 & 0xc0;
      }
      return new Blob([lead, bytes.slice(at)], { type: 'audio/mpeg' });
    } catch (_) {
      return new Blob([buffer], { type: 'audio/mpeg' });
    }
  }
  window.AltraviaMp3Lead = mp3WithLead;

  function bufferWithLead(c, audio) {
    try {
      var lead = Math.ceil(c.sampleRate ? audio.sampleRate * 0.35 : 0);
      var tail = Math.ceil(audio.sampleRate * 0.08);
      var out = c.createBuffer(audio.numberOfChannels, audio.length + lead + tail, audio.sampleRate);
      for (var ch = 0; ch < audio.numberOfChannels; ch++) out.getChannelData(ch).set(audio.getChannelData(ch), lead);
      return out;
    } catch (_) { return audio; }
  }

  function notice(message, isVoiceView) {
    if (!message) return;
    say(message);
    var el = document.getElementById('altravia-voice-notice');
    if (!el) {
      el = document.createElement('div');
      el.id = 'altravia-voice-notice';
      el.setAttribute('role', 'alert');
      el.style.cssText = 'position:fixed;left:12px;right:12px;top:70px;z-index:2147483000;max-width:560px;margin:0 auto;padding:12px 14px;border-radius:12px;background:#fff;color:#211a35;border:1px solid #b9aee0;box-shadow:0 4px 18px rgba(0,0,0,.25);font:600 15px/1.4 system-ui,sans-serif;';
      document.body.appendChild(el);
    }
    el.textContent = message + ' ';
    var close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Chiudi';
    close.style.cssText = 'margin-left:8px;padding:3px 8px;cursor:pointer;';
    close.onclick = function () { el.hidden = true; };
    el.appendChild(close);
    el.hidden = false;
    clearTimeout(notice.timer);
    notice.timer = setTimeout(function () { el.hidden = true; }, 12000);
  }
  window.AltraviaVoiceNotice = notice;

  function clean(s) {
    return norm(String(s || '')
      // «altravi.com» e i suoi percorsi si leggono «Altravì punto com», senza slash; il nome con l'accento finale.
      .replace(/\[([^\]]+)\]\((?:https?:\/\/)?(?:www\.)?altrav[iì]\.(?:com|it)[^)]*\)/gi, '$1')
      .replace(/(?:https?:\/\/)?(?:www\.)?altrav[iì]\s*(?:\.\s*|\s+punto\s+)(?:com|it)\b(?:\/[a-z0-9_-]+)*\/?/gi, 'Altravì punto com')
      .replace(/https?:\/\/\S+/gi, ' ')
      .replace(/\b((?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:it|com|eu|org|net|app|io))\/[^\s]*/gi, '$1')
      .replace(/\baltra[\s\-]?v[iì]\b/gi, 'Altravì')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/^\s*(?:[-*•]|\d+[.)])\s+/gm, '')
      .replace(/[#*_~`>|]/g, ' ')
      .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, ' '));
  }

  // Divide solo dopo una frase completa. I decimali e gli elenchi numerati non si spezzano.
  function take(buffer, flush) {
    var out = [];
    var start = 0;
    var re = /[.!?…]+[»”"')\]]*(?=\s)|\n+/g;
    var m;
    while ((m = re.exec(buffer)) !== null) {
      var end = m.index + m[0].length;
      var part = buffer.slice(start, end);
      if (/^\s*\d+[.)]\s*$/.test(part)) continue;
      if (/\b(?:es|ecc|sig|sig\.ra|dott|dott\.ssa|art|pag|n|p)\.\s*$/i.test(part.trim()) && !flush) continue;
      if (part.trim()) out.push(part.trim());
      start = end;
    }
    var rest = buffer.slice(start);
    // Una frase che finisce qui può partire subito, senza aspettare la parola successiva.
    // Anche le frasi che finiscono con un numero («fa 96.») o con le virgolette («"gracias".») partono subito.
    if (!flush && /(?:[A-Za-zÀ-ÿ]{2,}|\d|[»”"')\]])[.!?…]+[»”"')\]]*$/.test(rest.trim()) &&
        !/\b(?:ecc|sig|dott|art|pag|sigg|cfr|prof)\.$/i.test(rest.trim()) &&
        !/^\d+[.)]$/.test(rest.trim())) {
      out.push(rest.trim()); rest = '';
    }
    if (flush && rest.trim()) { out.push(rest.trim()); rest = ''; }
    return { parts: out, rest: rest };
  }

  function stopPlayback(s) {
    if (!s) return;
    clearButtonState();
    s.stopped = true;
    s.queue = [];
    s.ctrl.abort();
    if (s.source) { try { s.source.onended = null; s.source.stop(); } catch (_) {} s.source = null; }
    if (htmlAudio) { try { htmlAudio.pause(); } catch (_) {} try { htmlAudio.removeAttribute('src'); htmlAudio.load(); } catch (_) {} }
    if (s.url) { try { URL.revokeObjectURL(s.url); } catch (_) {} s.url = null; }
    if (s.finishPlay) { var f = s.finishPlay; s.finishPlay = null; f(); }
  }
  function stop() {
    stopPlayback(current);
    current = null;
  }

  function create(question, manual, spoken) {
    stop();
    clearButtons();
    say('');
    var s = {
      id: id(), question: question || '', pending: '', text: '', queue: [], chars: 0,
      playing: false, stopped: false, ctrl: new AbortController(), limited: false,
      spoken: !!spoken, manual: !!manual, active: wantsVoice(spoken) || !!manual, native: native, budget: { chars: 0 }
    };
    current = s;
    if (!manual) latest = s;
    return s;
  }

  function decode(b64) {
    var bin = atob(b64);
    var a = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return a.buffer;
  }

  function fetchItem(s, item) {
    if (item.promise) return item.promise;
    var cacheKey = JSON.stringify([item.text, !!s.native, s.question, voceScelta]);
    if (replay.has(cacheKey)) {
      item.promise = Promise.resolve().then(function () {
        var buf = decode(replay.get(cacheKey));
        if (ctx && !useHtmlAudio()) return new Promise(function (resolve, reject) { ctx.decodeAudioData(buf, resolve, reject); });
        return { buffer: buf };
      });
      item.promise.catch(function () {});
      return item.promise;
    }
    item.promise = (async function () {
    var auth = window.AltraviaSession;
    if (auth) await auth.ensure();
    var headers = { 'Content-Type': 'application/json' };
    try {
      var session = auth ? auth.get() : JSON.parse(localStorage.getItem('altravia_session') || 'null');
      if (session && session.access_token) headers.Authorization = 'Bearer ' + session.access_token;
    } catch (_) {}
    var sendVoice = function () {
      return fetch(API, {
        method: 'POST',
        headers: headers,
        keepalive: false,
        body: JSON.stringify({ text: item.text, enabled: true, answerId: s.id, deviceId: device(), native: s.native, question: s.question.slice(0, 500), voice: voceScelta, lang: (!s.manual && (s.spoken || (window.AltraviaTalk && window.AltraviaTalk.isOpen && window.AltraviaTalk.isOpen()))) ? requestLang() : '', replyLang: s.replyLang || '', uiLang: requestLang() }),
        signal: s.ctrl.signal
      });
    };
    var response = await sendVoice();
    if (response.status === 401 && auth && headers.Authorization) {
      if (await auth.refresh(headers.Authorization.replace(/^Bearer /, ''))) {
        var renewed = auth.get();
        if (renewed && renewed.access_token) {
          headers.Authorization = 'Bearer ' + renewed.access_token;
          response = await sendVoice();
        }
      }
    }
    return response;
    })().then(async function (res) {
      var d = null;
      try { d = await res.json(); } catch (_) {}
      if (!res.ok || !d || !d.ok || !d.audio) {
        if (res.status === 402 && window.AltraviaPiani) {
          window.AltraviaPiani.showLimit(d && d.error);
        }
        var e = new Error((d && d.error && d.error.message) || (res.status === 404
          ? 'La voce non è ancora attiva. Puoi continuare a leggere le risposte.'
          : 'La voce non funziona in questo momento. Puoi continuare a leggere la risposta.'));
        throw e;
      }
      if (window.AltraviaPiani) window.AltraviaPiani.refresh();
      replay.set(cacheKey, d.audio);
      if (replay.size > 30) replay.delete(replay.keys().next().value);
      var buf = decode(d.audio);
      if (ctx && !useHtmlAudio()) return await new Promise(function (resolve, reject) { ctx.decodeAudioData(buf, resolve, reject); });
      return { buffer: buf };
    });
    item.promise.catch(function () {});
    return item.promise;
  }

  var blockedBtn = document.getElementById('voice-blocked');
  var blockedRetry = null;
  function showBlocked(retry) {
    blockedRetry = retry;
    if (blockedBtn) blockedBtn.hidden = false;
  }
  function hideBlocked(retry) {
    if (retry && blockedRetry !== retry) return;
    blockedRetry = null;
    if (blockedBtn) blockedBtn.hidden = true;
  }
  if (blockedBtn) blockedBtn.addEventListener('click', function () {
    if (ctx) unlock();
    if (blockedRetry) blockedRetry();
  });

  function playbackSession() {
    return window.AltraviaInterrupt && window.AltraviaInterrupt.duplex() ? 'play-and-record' : 'playback';
  }
  async function play(s, audio) {
    if (s.stopped || current !== s) return;
    setAudioSession(playbackSession());
    if (ctx && !useHtmlAudio()) {
      await new Promise(function (resolve) {
        var c = ctx;
        var src = c.createBufferSource();
        var started = false, ended = false, timer = null;
        s.source = src;
        src.buffer = bufferWithLead(c, audio);
        src.connect(c.destination);

        function finish() {
          if (ended) return;
          ended = true;
          clearTimeout(timer);
          if (c.removeEventListener) c.removeEventListener('statechange', changed);
          hideBlocked(retry);
          if (s.source === src) s.source = null;
          if (s.finishPlay === finish) s.finishPlay = null;
          resolve();
        }
        function start() {
          if (started || ended || s.stopped || current !== s) return;
          try {
            src.start(c.currentTime + 0.04);
            started = true;
          } catch (_) { showBlocked(retry); return; }
          clearTimeout(timer);
          if (c.state === 'running') hideBlocked(retry);
        }
        function check() {
          if (ended || s.stopped || current !== s) return;
          if (c.state === 'running') {
            start();
            if (started) hideBlocked(retry);
          } else showBlocked(retry);
        }
        function changed() {
          if (ended) return;
          if (c.state === 'running') check();
          else if (started) showBlocked(retry);
        }
        function retry() {
          if (ended || s.stopped || current !== s) return;
          // Avvia subito il suono dentro il tocco della persona, riusando l'audio già ricevuto.
          start();
          clearTimeout(timer);
          timer = setTimeout(check, 250);
        }
        s.finishPlay = finish;
        src.onended = finish;
        if (c.addEventListener) c.addEventListener('statechange', changed);
        if (c.state === 'running') { start(); return; }
        timer = setTimeout(check, 200);
        try {
          var p = c.resume();
          if (p && p.catch) p.catch(check);
        } catch (_) { check(); }
      });
      return;
    }
    await new Promise(function (resolve, reject) {
      if (!htmlAudio) {
        htmlAudio = new Audio();
        htmlAudio.setAttribute('playsinline', '');
        htmlAudio.playsInline = true;
      }
      htmlAudio.muted = false;
      htmlAudio.volume = 1;
      if (s.url) { try { URL.revokeObjectURL(s.url); } catch (_) {} }
      htmlAudio.preload = 'auto';
      htmlAudio.setAttribute('playsinline', '');
      s.url = URL.createObjectURL(mp3WithLead(audio.buffer));
      htmlAudio.src = s.url;
      var ended = false;
      var done = function () {
        if (ended) return;
        ended = true;
        hideBlocked(retry);
        if (s.url) { try { URL.revokeObjectURL(s.url); } catch (_) {} s.url = null; }
        if (s.finishPlay === done) s.finishPlay = null;
        resolve();
      };
      var retry = function () {
        if (s.stopped || current !== s) return;
        attempt();
      };
      var attempt = function () {
        try {
          var p = htmlAudio.play();
          if (p && p.then) p.then(function () { hideBlocked(retry); }, function (e) {
            if (s.stopped || current !== s) return;
            if (e && /notallowed/i.test(String(e.name))) showBlocked(retry);
            else { hideBlocked(retry); s.finishPlay = null; reject(e); }
          });
          else hideBlocked(retry);
        } catch (e) {
          if (e && /notallowed/i.test(String(e.name))) showBlocked(retry);
          else { hideBlocked(retry); s.finishPlay = null; reject(e); }
        }
      };
      s.finishPlay = done;
      htmlAudio.onended = function () { done(); };
      htmlAudio.onerror = function () {
        if (s.stopped || current !== s) { done(); return; }
        notice('Non sono riuscita a riprodurre la voce. Tocca «Ascolta» sotto la risposta per riprovare.');
        done();
      };
      var launched = false, loadTimer = null;
      var element = htmlAudio;
      var launch = function () {
        if (launched || ended) return;
        launched = true;
        clearTimeout(loadTimer);
        element.removeEventListener('canplaythrough', launch);
        if (s.stopped || current !== s) { done(); return; }
        try { if (element.currentTime) element.currentTime = 0; } catch (_) {}
        attempt();
      };
      var previousDone = done;
      s.finishPlay = function () {
        clearTimeout(loadTimer);
        element.removeEventListener('canplaythrough', launch);
        launched = true;
        previousDone();
      };
      element.addEventListener('canplaythrough', launch);
      try { element.load(); } catch (_) {}
      if (element.readyState >= 4) launch();
      else loadTimer = setTimeout(launch, 700);
    });
  }

  async function pump(s) {
    if (s.playing || s.stopped || current !== s) return;
    s.playing = true;
    try {
      while (!s.stopped && current === s && s.queue.length) {
        var item = s.queue.shift();
        var p = fetchItem(s, item);
        if (s.queue.length) fetchItem(s, s.queue[0]);
        var playing = false;
        // Quando arriva la frase successiva mentre parla, preparala in anticipo.
        var audio = await p;
        if (s.stopped || current !== s) break;
        s.speaking = true;
        if (s.currentItem && s.currentItem !== item) { s.previousItem = s.currentItem; s.changedAt = Date.now(); }
        s.currentItem = item;
        // Prepara la frase successiva se è arrivata mentre si generava la prima.
        if (s.queue.length) fetchItem(s, s.queue[0]);
        playing = true;
        await play(s, audio);
        s.speaking = false;
      }
    } catch (e) {
      if (!s.stopped && current === s) {
    say((e && e.message && !/abort/i.test(e.message)) ? e.message : '');
    notice((e && e.message && !/abort/i.test(e.message)) ? e.message : 'La voce si è interrotta. Tocca «Ascolta» sotto la risposta per riprovare.');
        if (e && (e.name === 'TypeError' || e.name === 'EncodingError')) say('La voce non funziona in questo momento. Puoi continuare a leggere la risposta.');
        if (e && /not allowed|notallowed/i.test(String(e.name) + String(e.message))) say('Tocca «Ascolta» sotto la risposta per sentire la voce.');
        s.queue = [];
        s.blocked = true;
        s.active = false;
      }
    } finally {
      if (current === s) clearButtons();
      s.playing = false;
      s.speaking = false;
    }
  }

  function pieces(text) {
    var out = [];
    while (text.length > 500) {
      var cut = text.lastIndexOf(' ', 500);
      if (cut < 100) cut = 500;
      out.push(text.slice(0, cut).trim());
      text = text.slice(cut).trim();
    }
    if (text) out.push(text);
    return out;
  }

  // La voce non racconta il lavoro interno né nomina altre intelligenze artificiali.
  function spokenOnly(sentence) {
    var t = clean(sentence);
    t = t.replace(/^(?:correggo|mi correggo|correzione|correction|corrección|rectifico)\s*[:,–—-]\s*/i, '');
    t = t.replace(/^(?:dopo\s+(?:aver|avere)\s+(?:ricontrollato|controllato|verificato)(?:\s+la\s+(?:mia\s+)?risposta)?|dopo\s+un\s+(?:ulteriore\s+)?(?:ricontrollo|controllo)|after\s+(?:double[- ])?checking(?:\s+(?:my|the)\s+answer)?|después\s+de\s+(?:revisar|comprobar))\s*[,:-]\s*/i, '');
    var meta = [
      /^(?:(?:ho|abbiamo)\s+(?:appena\s+)?(?:ricontrollato|controllato|verificato|corretto)\s+(?:di nuovo\s+)?(?:la\s+)?(?:mia\s+)?risposta|(?:ricontrollando|controllando|verificando)\s+(?:la\s+)?(?:mia\s+)?risposta)[.!…]*$/i,
      /^(?:ho|abbiamo)\s+(?:appena\s+)?ricontrollato(?:\s+tutto)?[.!…]*$/i,
      /^(?:correggo|mi correggo|correzione|correction|corrección)[.!…]*$/i,
      /^(?:aspett[ai](?:\s+un\s+(?:attimo|momento))?[, ]+)?(?:sto|stiamo)\s+(?:ricontrollando|controllando\s+la\s+risposta|verificando\s+la\s+risposta)[.!…]*$/i,
      /\b(?:(?:ho|abbiamo)\s+(?:consultato|interpellato|interrogato|confrontato)|secondo\s+le?|in\s+base\s+alle?)\b[^.!?]{0,80}\b(?:altre\s+|altri\s+)?(?:AI|IA|intelligenze|modelli|bozze)\b/i,
      /\b(?:altre|altri)\s+(?:AI|IA|intelligenze\s+artificiali|modelli\s+di\s+intelligenza\s+artificiale)\b/i
    ];
    if (meta.some(function (re) { return re.test(t); })) return '';
    t = t.replace(/\b(?:ChatGPT|OpenAI|Gemini|Claude|Anthropic|Grok|xAI|Mistral|DeepSeek|ElevenLabs)\b/gi, 'Altravì');
    return t;
  }

  function enqueue(s, sentence) {
    if (!s || !s.active || s.stopped || current !== s || s.limited) return;
    var t = spokenOnly(sentence);
    if (!t || !/[\p{L}\p{N}]/u.test(t)) return;
    var list = pieces(t);
    for (var i = 0; i < list.length; i++) {
      var x = list[i];
      if (s.budget.chars + x.length > MAX) {
        s.limited = true;
        say('Leggo solo l\'inizio delle risposte lunghe. Il resto puoi leggerlo sullo schermo.');
        break;
      }
      s.budget.chars += x.length;
      s.queue.push({ text: x });
    }
    if (s.playing && s.speaking && s.queue.length === 1) fetchItem(s, s.queue[0]);
    pump(s);
  }

  function append(s, chunk) {
    if (!s) return;
    s.text += String(chunk || '');
    s.pending += String(chunk || '');
    var r = take(s.pending, false);
    s.pending = r.rest;
    r.parts.forEach(function (p) { enqueue(s, p); });
  }

  function comparable(s) {
    return String(s || '').normalize('NFC').toLowerCase().replace(/[\p{P}\s]/gu, '');
  }
  function sameSpeech(a, b) {
    return comparable(a) === comparable(b) || comparable(clean(a)) === comparable(clean(b));
  }

  function finish(s, full) {
    if (!s) return;
    var text = typeof full === 'string' ? full : s.text;
    var same = sameSpeech(text, s.text);
    s.finalText = text;
    if (same) {
      if (s.pending.trim()) {
        var rest = s.budget.chars === 0 && !s.corrected ? text : s.pending;
        s.pending = '';
        enqueue(s, rest);
      }
      s.text = text;
      s.finished = true;
      return;
    }
    correct(s, text);
    s.finished = true;
  }

  function correct(s, text) {
    if (!s) return;
    text = String(text || '');
    if (sameSpeech(text, s.text)) {
      // Solo maiuscole, punteggiatura o spazi: la lettura continua senza ripetere.
      if (s.budget.chars === 0 && s.pending.trim()) s.pending = text;
      s.text = text;
      s.finalText = text;
      return;
    }
    var started = s.budget.chars > 0;
    var playbackDone = started && !s.playing && s.queue.length === 0 && !clean(s.pending);
    s.text = text;
    s.finalText = text;
    s.pending = '';
    s.corrected = true;
    s.finished = true;
    if (!s.active || s.stopped || current !== s) return;
    if (playbackDone) {
      // La persona ha già ascoltato: resta silenziosa, con «Ascolta» sotto il nuovo testo.
      clearButtonState();
      return;
    }
    var budget = s.budget;
    // Fermare la lettura precedente e leggere solo la risposta corretta, nello stesso limite.
    stopPlayback(s);
    hideBlocked();
    var n = {
      id: s.id, question: s.question, pending: '', text: text, finalText: text, queue: [], chars: 0,
      playing: false, stopped: false, ctrl: new AbortController(), limited: false,
      manual: s.manual, spoken: s.spoken, replyLang: s.replyLang || '', active: true, native: s.native, budget: budget, finished: true, corrected: true
    };
    current = n;
    if (latest === s) latest = n;
    s.next = n;
    take(text, true).parts.forEach(function (p) { enqueue(n, p); });
  }

  function resolve(s) { while (s && s.next) s = s.next; return s; }

  function read(text, question) {
    unlock();
    var s = create(question, true);
    append(s, text || '');
    finish(s, text || '');
    return s;
  }

  function begin(question, spoken) {
    if (wantsVoice(spoken)) unlock();
    return create(question, false, !!spoken);
  }

  function turnOn(question) {
    // Se la persona attiva la voce durante una risposta, legge la parte non ancora completata
    // oppure l'ultima risposta, se già terminata.
    var s = latest;
    if (s && !s.finished) {
      var n = create(s.question, false, s.spoken);
      s.next = n;
      append(n, s.text);
      return;
    }
    if (s && s.finalText) read(s.finalText, s.question);
  }

  function clearButtonState() {
    Array.prototype.forEach.call(document.querySelectorAll('.ascolta'), function (b) { b.textContent = '🔊 Ascolta'; });
  }
  function clearButtons() {
    Array.prototype.forEach.call(document.querySelectorAll('.ascolta'), function (b) { b.textContent = '🔊 Ascolta'; });
  }

  function update() {
    if (!toggle) return;
    toggle.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    toggle.textContent = enabled ? '🔊 Voce attiva' : '🔇 Voce spenta';
    toggle.setAttribute('aria-label', enabled ? 'Voce attiva. Tocca per spegnere' : 'Voce spenta. Tocca per attivare');
  }

  function unlockOnGesture() {
    try { unlock(true); } catch (_) {}
  }
  document.addEventListener('pointerdown', unlockOnGesture, true);
  document.addEventListener('touchend', unlockOnGesture, true);
  document.addEventListener('keydown', unlockOnGesture, true);

  if (toggle) toggle.addEventListener('click', function () {
    enabled = !enabled;
    try { localStorage.setItem('altravia_voice_enabled', enabled ? '1' : '0'); } catch (_) {}
    update();
    if (enabled) { unlock(); turnOn(); }
    else { stop(); say(''); }
  });
  // Sblocca l'audio durante il tocco o il tasto Invio, prima di qualsiasi attesa.
  var composer = document.getElementById('composer');
  function unlockForSend(e) {
    if (!wantsVoice(false) || !composer) return;
    if (e.target && e.target.closest && e.target.closest('#btn-mic')) return;
    var input = document.getElementById('msg');
    var send = document.getElementById('btn-send');
    if (!input || !input.value.trim() || (send && send.disabled)) return;
    if (e.type === 'keydown') {
      if (e.target !== input || (e.key !== 'Enter' && e.keyCode !== 13) || e.shiftKey || e.isComposing) return;
    }
    unlock();
  }
  if (composer) {
    composer.addEventListener('submit', unlockForSend, true);
    composer.addEventListener('keydown', unlockForSend, true);
    var sendButton = document.getElementById('btn-send');
    if (sendButton) sendButton.addEventListener('click', unlockForSend, true);
  }

  if (nativeToggle) nativeToggle.addEventListener('change', function () {
    native = !!nativeToggle.checked;
    try { localStorage.setItem('altravia_voice_native', native ? '1' : '0'); } catch (_) {}
    if (current) current.native = native;
  });
  // 0.1.52: «Voce» nel menu laterale, con Livia e Andrea e un piccolo ascolto di prova.
  var esempioAudio = null;
  var esempioBottone = null;
  function fermaEsempio() {
    if (esempioAudio) { try { esempioAudio.pause(); } catch (_) {} esempioAudio = null; }
    if (esempioBottone) { esempioBottone.textContent = '▶ Ascolta'; esempioBottone.setAttribute('aria-pressed', 'false'); esempioBottone = null; }
  }
  function costruisciSceltaVoce() {
    if (document.getElementById('lato-voce')) return true;
    var guide = document.getElementById('lato-guide');
    if (!guide || !guide.parentNode) return false;
    var sez = document.createElement('div');
    sez.className = 'lato-sezione';
    sez.id = 'lato-voce';
    sez.setAttribute('role', 'radiogroup');
    sez.setAttribute('aria-labelledby', 'lato-voce-titolo');
    var tit = document.createElement('div');
    tit.className = 'lato-titolo';
    tit.id = 'lato-voce-titolo';
    var ic = document.createElement('span'); ic.className = 'v-ico'; ic.textContent = '🗣️'; ic.setAttribute('aria-hidden', 'true');
    tit.appendChild(ic);
    var tt = document.createElement('span'); tt.textContent = 'Voce';
    tit.appendChild(tt);
    sez.appendChild(tit);
    var sp = document.createElement('p');
    sp.className = 'lato-spiega';
    sp.textContent = 'Scegli la voce con cui Altravì ti risponde.';
    sez.appendChild(sp);
    var stato = document.createElement('p');
    stato.className = 'lato-voce-stato';
    stato.id = 'lato-voce-stato';
    stato.setAttribute('role', 'status');
    stato.hidden = true;
    var righe = {};
    function aggiorna() {
      VOCI.forEach(function (v) {
        var r = righe[v];
        var scelta = v === voceScelta;
        r.box.classList.toggle('scelta', scelta);
        r.radio.setAttribute('aria-checked', scelta ? 'true' : 'false');
        r.radio.tabIndex = scelta ? 0 : -1;
        r.segno.textContent = scelta ? '●' : '○';
      });
    }
    function scegli(v) {
      if (VOCI.indexOf(v) < 0 || v === voceScelta) return;
      voceScelta = v;
      try { localStorage.setItem('altravia_voce_scelta', v); } catch (_) {}
      aggiorna();
    }
    function ascolta(v, b) {
      if (esempioBottone === b) { fermaEsempio(); return; }
      fermaEsempio();
      try { stop(); } catch (_) {}
      var a = new Audio('/app/voci/esempio-' + v + '.mp3?v=0.1.81');
      esempioAudio = a; esempioBottone = b;
      b.textContent = '■ Ferma'; b.setAttribute('aria-pressed', 'true');
      stato.hidden = true;
      a.addEventListener('ended', fermaEsempio);
      var p = a.play();
      if (p && p.catch) p.catch(function () {
        fermaEsempio();
        stato.textContent = 'Non riesco a far sentire l\'esempio adesso. Riprova tra poco.';
        stato.hidden = false;
      });
    }
    [['livia', 'Livia', 'femminile'], ['andrea', 'Andrea', 'maschile']].forEach(function (x) {
      var v = x[0];
      var box = document.createElement('div');
      box.className = 'lato-voce-riga';
      var radio = document.createElement('button');
      radio.type = 'button';
      radio.className = 'lato-voce-scelta';
      radio.id = 'lato-voce-' + v;
      radio.setAttribute('role', 'radio');
      var segno = document.createElement('span');
      segno.className = 'lato-voce-segno';
      segno.setAttribute('aria-hidden', 'true');
      radio.appendChild(segno);
      var nome = document.createElement('span');
      nome.className = 'lato-voce-nome';
      nome.textContent = x[1] + ' — ' + x[2];
      radio.appendChild(nome);
      var desc = document.createElement('span');
      desc.className = 'lato-voce-desc';
      desc.textContent = '';
      desc.hidden = true;
      radio.appendChild(desc);
      radio.setAttribute('aria-label', x[1] + ', ' + x[2].toLowerCase());
      radio.addEventListener('click', function () { scegli(v); });
      radio.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
          e.preventDefault();
          var altro = v === 'livia' ? 'andrea' : 'livia';
          scegli(altro);
          righe[altro].radio.focus();
        }
      });
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'lato-voce-ascolta';
      b.id = 'lato-voce-ascolta-' + v;
      b.textContent = '▶ Ascolta';
      b.setAttribute('aria-pressed', 'false');
      b.setAttribute('aria-label', 'Ascolta la voce ' + x[1]);
      b.addEventListener('click', function () { ascolta(v, b); });
      box.appendChild(radio);
      box.appendChild(b);
      sez.appendChild(box);
      righe[v] = { box: box, radio: radio, segno: segno };
    });
    sez.appendChild(stato);
    // 0.1.52: «Condividi Altravì» nel menu laterale, apre la pagina per tutti /condividi/.
    var cond = document.createElement('a');
    cond.className = 'menu-voce storico-secondario lato-link lato-condividi';
    cond.id = 'lato-condividi';
    cond.href = '/condividi/';
    var cic = document.createElement('span');
    cic.className = 'v-ico';
    cic.textContent = '📤';
    cic.setAttribute('aria-hidden', 'true');
    cond.appendChild(cic);
    var ct = document.createElement('span');
    ct.className = 'menu-testo';
    ct.textContent = 'Condividi Altravì';
    cond.appendChild(ct);
    sez.appendChild(cond);
    guide.parentNode.insertBefore(sez, guide);
    aggiorna();
    return true;
  }
  if (!costruisciSceltaVoce()) {
    var attesa = new MutationObserver(function () { if (costruisciSceltaVoce()) attesa.disconnect(); });
    attesa.observe(document.documentElement, { childList: true, subtree: true });
    document.addEventListener('DOMContentLoaded', function () { if (costruisciSceltaVoce()) attesa.disconnect(); });
  }
  window.addEventListener('pagehide', fermaEsempio);

  window.addEventListener('pagehide', stop);
  update();

  var api = {
    begin: begin,
    setLanguage: function (s, lang) { s = resolve(s); if (s && lang) s.replyLang = String(lang); },
    append: function (s, c) { append(resolve(s), c); },
    finish: function (s, t) { finish(resolve(s), t); },
    correct: function (s, t) { correct(resolve(s), t); },
    read: read,
    stop: stop,
    prepareSpeech: function () { if (wantsVoice(true)) unlock(false); },
    unlockKeepSession: function () { unlock(true); },
    checkAutomaticAudio: function () {
      mediaUnlock = null;
      unlock(true);
      if (useHtmlAudio()) {
        if (!htmlAudio) return Promise.resolve(false);
        return Promise.resolve(mediaUnlock).then(function () { return true; }, function () { return false; });
      }
      if (!ctx) return Promise.resolve(false);
      var c = ctx;
      if (c.state === 'running') return Promise.resolve(true);
      return Promise.resolve(c.resume()).then(function () { return c.state === 'running'; }, function () { return false; });
    },
    fail: function (s) { s = resolve(s); if (s) { s.finished = true; if (current === s) stop(); } },
    reset: function () { stop(); latest = null; replay.clear(); say(''); clearButtons(); },
    isEnabled: function () { return enabled; },
    isSpeaking: function () { return !!(current && current.speaking && !current.stopped); },
    spokenText: function () {
      if (!current || current.stopped) return [];
      var out = [];
      if (current.currentItem) out.push(current.currentItem.text);
      if (current.previousItem && Date.now() - (current.changedAt || 0) < 1800) out.push(current.previousItem.text);
      return out;
    },
    interrupt: function () {
      stop();
      hideBlocked();
      say('');
      try { if (window.speechSynthesis && window.speechSynthesis.speaking) window.speechSynthesis.cancel(); } catch (_) {}
    },
    resumeAfterMic: function () {
      var s = current;
      if (!s || s.stopped) return;
      try {
        if (useHtmlAudio() && htmlAudio && s.url && s.speaking && htmlAudio.paused && !htmlAudio.ended && htmlAudio.currentTime > 0) {
          var resume = htmlAudio.play();
          if (resume && resume.catch) resume.catch(function () {});
        }
      } catch (_) {}
      try {
        if (ctx && !useHtmlAudio() && ctx.state !== 'running') {
          var p = ctx.resume(); if (p && p.catch) p.catch(function () {});
        }
      } catch (_) {}
    },
    split: take,
    getVoiceChoice: function () { return voceScelta; }
  };
  window.AltraviaVoice = api;
})();
