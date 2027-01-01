/* Altravì 0.1.52 — interrompere Altravì a voce mentre parla.
   Il microfono resta aperto con cancellazione dell'eco. Si ferma solo con le parole previste. */
(function () {
  'use strict';
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var COMMANDS = [
    'fermati un attimo', 'fermati un momento', 'fermati', 'un attimo', 'stop', 'basta',
    'aspetta', 'ascoltami', 'zitto', 'zitta'
  ].map(function (c) { return c.split(' '); });
  var FILLERS = ['altravi', 'ehi', 'eh', 'ehm', 'ok', 'okay', 'no', 'ma', 'dai', 'oh', 'scusa', 'scusami'];
  var TAIL = new Set(['per', 'favore', 'piacere', 'altravi', 'adesso', 'ora', 'subito', 'ti', 'prego', 'grazie', 'un', 'po', 'un', 'momento', 'attimo']);
  var sessions = null;
  var requests = [];
  var blockedUntil = 0;

  function norm(t) {
    return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }
  function words(t) { return norm(t).match(/[a-z0-9]+/g) || []; }
  function tokens(t) {
    var out = [], re = /[\p{L}\p{N}]+/gu, m;
    t = String(t || '');
    while ((m = re.exec(t))) out.push({ w: norm(m[0]), start: m.index, end: re.lastIndex });
    return out;
  }
  function commandAt(a, i) {
    for (var k = 0; k < COMMANDS.length; k++) {
      var c = COMMANDS[k], ok = true;
      for (var j = 0; j < c.length; j++) if (a[i + j] !== c[j]) { ok = false; break; }
      if (ok) return c.length;
    }
    return 0;
  }
  function near(a, b) {
    if (a === b) return true;
    if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > 1) return false;
    var i = 0, j = 0, d = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++d > 1) return false;
      if (a.length >= b.length) i++;
      if (b.length >= a.length) j++;
    }
    return d + (a.length - i) + (b.length - j) <= 1;
  }
  function contains(ref, a, fuzzy) {
    if (!a.length) return false;
    var r = words(ref);
    for (var i = 0; i + a.length <= r.length; i++) {
      var ok = true;
      for (var j = 0; j < a.length; j++) {
        if (r[i + j] !== a[j] && !(fuzzy && a.length > 1 && near(r[i + j], a[j]))) { ok = false; break; }
      }
      if (ok) return true;
    }
    return false;
  }
  // Le trascrizioni dell'eco, soprattutto se iniziate a metà frase, possono sbagliare qualche parola.
  function similarEcho(ref, a) {
    if (a.length < 2) return false;
    var r = words(ref);
    for (var i = 0; i < r.length; i++) {
      var good = 0, bad = 0;
      for (var j = 0; j < a.length; j++) {
        var x = a[j], y = r[i + j] || '';
        var last = j === a.length - 1;
        var partial = last && !!y && x.length >= 2 && y.length >= 2 &&
          (y.indexOf(x) === 0 || x.indexOf(y) === 0);
        if (x === y || near(x, y) || partial) good++;
        else bad++;
      }
      if (bad === 0) return true;
    }
    return false;
  }
  function isEcho(text, refs) {
    var a = Array.isArray(text) ? text : words(text);
    if (!a.length) return false;
    return (refs || []).some(function (ref) { return contains(ref, a, true) || similarEcho(ref, a); });
  }
  function prefixOk(a, refs) {
    var i = 0;
    while (i < a.length && FILLERS.indexOf(a[i]) >= 0) i++;
    if (i === a.length) return true;
    var rest = a.slice(i);
    if (isEcho(rest, refs)) return true;
    // Eco iniziale seguito dal nome di Altravì.
    for (var k = rest.length - 1; k > 0; k--) {
      if (FILLERS.indexOf(rest[k]) < 0) break;
      if (FILLERS.slice(0).indexOf(rest[k]) >= 0 && isEcho(rest.slice(0, k), refs) && rest.slice(k).every(function (w) { return FILLERS.indexOf(w) >= 0; })) return true;
    }
    return false;
  }
  function detect(text, refs) {
    var tk = tokens(text), a = tk.map(function (t) { return t.w; });
    if (!a.length || isEcho(a, refs)) return null;
    for (var i = 0; i < a.length; i++) {
      var n = commandAt(a, i);
      if (!n) continue;
      if (!prefixOk(a.slice(0, i), refs)) continue;
      var j = i + n;
      while (j < a.length) {
        var more = commandAt(a, j);
        if (more) { j += more; continue; }
        if (a[j] === 'altravi' || a[j] === 'e' && j + 1 < a.length && commandAt(a, j + 1)) { j++; continue; }
        break;
      }
      var tail = a.slice(j);
      var onlyStop = !tail.length || tail.every(function (w) { return TAIL.has(w); });
      var rest = onlyStop ? '' : String(text).slice(tk[j].start).replace(/^[\s,.;:!?…-]+/, '').trim();
      return { rest: rest, text: String(text) };
    }
    return null;
  }

  function setSession(type) {
    try { if (navigator.audioSession && navigator.audioSession.type !== type) navigator.audioSession.type = type; } catch (_) {}
  }
  function stopTracks(st) {
    if (st) try { st.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {}
  }
  function live(st) {
    return !!(st && st.getAudioTracks && st.getAudioTracks().some(function (t) { return t.readyState === 'live'; }));
  }

  function start(opts) {
    var R = window.AltraviaRecorder;
    var s = {
      closed: false, following: false, finishing: false, stream: null, seg: null, last: null,
      pool: [], pre: [], preSamples: 0, clock: 0, ctx: null, ownCtx: false,
      rec: null, srOff: false, srText: '', srAt: -1, srResults: {}, lastRotate: -1,
      noise: 0.004, voiceRun: 0, fallbackOff: false, inflight: 0
    };
    sessions = s;
    var installedIOS = opts.ios && opts.standalone;

    function valid() { return !s.closed && sessions === s; }
    function refs() {
      try { return opts.refs() || []; } catch (_) { return []; }
    }

    /* Registrazioni compresse preparate in anticipo, per non perdere l'inizio della parola. */
    function newClip() {
      if (!window.MediaRecorder || !live(s.stream)) return null;
      var mr = null, type = R && R.pickType ? R.pickType() : '';
      try {
        var o = { audioBitsPerSecond: 24000 };
        if (type) o.mimeType = type;
        mr = new MediaRecorder(s.stream, o);
      } catch (_) {
        try { mr = type ? new MediaRecorder(s.stream, { mimeType: type }) : new MediaRecorder(s.stream); }
        catch (__) { try { mr = new MediaRecorder(s.stream); } catch (___) { return null; } }
      }
      var c = { mr: mr, chunks: [], start: s.clock, promise: null, resolve: null };
      mr.ondataavailable = function (e) { if (e.data && e.data.size) c.chunks.push(e.data); };
      c.promise = new Promise(function (resolve) { c.resolve = resolve; });
      function done() {
        var mime = (mr.mimeType || type || 'audio/webm').split(';')[0];
        var b = new Blob(c.chunks, { type: mime });
        b.__seconds = Math.max(0.5, (c.end != null ? c.end : s.clock) - c.start);
        c.resolve(b.size >= 400 ? b : null);
      }
      mr.onstop = done;
      mr.onerror = function () { c.resolve(null); };
      try { mr.start(); } catch (_) { return null; }
      return c;
    }
    function endClip(c) {
      if (!c) return Promise.resolve(null);
      if (c.end != null) return c.promise;
      c.end = s.clock;
      try {
        if (c.mr.state !== 'inactive') c.mr.stop();
        else c.resolve(null);
      } catch (_) { c.resolve(null); }
      return Promise.race([
        c.promise,
        new Promise(function (resolve) { setTimeout(function () { resolve(null); }, 1200); })
      ]);
    }
    function discardPair(p) {
      if (!p) return;
      endClip(p.a);
      if (p.b !== p.a) endClip(p.b);
    }
    function clearPool() {
      s.pool.forEach(discardPair);
      s.pool = [];
    }
    function rotate(force) {
      if (!valid() || !s.stream || Date.now() < blockedUntil && s.srOff) return;
      if (!force && s.clock - s.lastRotate < 0.7) return;
      s.lastRotate = s.clock;
      var a = newClip();
      if (!a) return;
      // La seconda registrazione conserva tutta la frase se la prima serve a riconoscere subito il comando.
      var b = newClip();
      s.pool.push({ a: a, b: b || a, start: s.clock });
      // Tengo solo ciò che serve per avere circa mezzo secondo prima della voce.
      while (s.pool.length > 1 && s.clock - s.pool[1].start >= 0.65) discardPair(s.pool.shift());
      while (s.pool.length > 4) discardPair(s.pool.shift());
    }

    function wav(seg) {
      if (!seg || !seg.parts.length || !s.rate) return null;
      var rate = s.rate, target = 16000;
      var total = 0;
      seg.parts.forEach(function (p) { total += p.length; });
      var ratio = rate / target;
      var n = Math.floor(total / ratio);
      var input = new Float32Array(total), off = 0;
      seg.parts.forEach(function (p) { input.set(p, off); off += p.length; });
      var buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
      function str(o, t) { for (var i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); }
      str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
      v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, target, true); v.setUint32(28, target * 2, true);
      v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true);
      for (var i = 0; i < n; i++) {
        var from = Math.floor(i * ratio), to = Math.min(total, Math.max(from + 1, Math.floor((i + 1) * ratio)));
        var sum = 0;
        for (var k = from; k < to; k++) sum += input[k];
        var x = Math.max(-1, Math.min(1, sum / (to - from)));
        v.setInt16(44 + i * 2, x < 0 ? x * 32768 : x * 32767, true);
      }
      var b = new Blob([buf], { type: 'audio/wav' });
      b.__seconds = n / target;
      return b;
    }
    function snapshot(seg, full) {
      if (!seg) return Promise.resolve(null);
      if (seg.finalAudio) return seg.finalAudio;
      var p;
      if (!full) {
        p = endClip(seg.a);
      } else {
        p = endClip(seg.b);
        if (seg.a !== seg.b) endClip(seg.a);
        seg.closed = true;
        seg.finalAudio = p;
      }
      // Se la registrazione compressa non riesce, uso l'audio raccolto direttamente.
      var copy = { parts: seg.parts.slice() };
      return p.then(function (b) { return b || wav(full ? seg : copy); });
    }

    function beginSeg() {
      var pair = null;
      // Scelgo l'ultima coppia iniziata almeno un quarto di secondo prima della voce.
      for (var i = s.pool.length - 1; i >= 0; i--) {
        if (s.clock - s.pool[i].start >= 0.3) { pair = s.pool[i]; break; }
      }
      if (!pair && s.pool.length) pair = s.pool[0];
      s.pool.forEach(function (p) { if (p !== pair) discardPair(p); });
      s.pool = [];
      if (!pair) {
        var a = newClip(), b = newClip();
        pair = { a: a, b: b || a, start: s.clock };
      }
      var parts = s.pre.map(function (p) { return p; });
      s.seg = {
        start: s.clock - s.preSamples / (s.rate || 48000),
        a: pair.a, b: pair.b, parts: parts,
        lastVoice: s.clock, voiced: 0, early: false, closed: false,
        busy: false, pending: false, known: '', knownUntil: -1, knownSource: '',
        checkedUntil: -1, srSeen: false
      };
      return s.seg;
    }

    function canRequest() {
      var now = Date.now();
      requests = requests.filter(function (t) { return now - t < 60000; });
      return !s.fallbackOff && now >= blockedUntil && requests.length < 8 && s.inflight < 2 && R && R.transcribe;
    }

    function check(seg, full) {
      if (!valid() || s.following || !seg) return;
      if (seg.busy) {
        if (full) seg.pending = true;
        else if (seg.closed) seg.pending = true;
        return;
      }
      if (!opts.isSpeaking()) {
        // La registrazione può cominciare appena Altravì chiede l'audio: non interrompe prima che parli.
        if (full) { /* la frase precedente non è un'interruzione */ }
        return;
      }
      // Se l'ascolto del browser sta già ricevendo questa frase, non serve mandarla al servizio.
      if (seg.srSeen) {
        if (full) {
          // Lasciamo al riconoscitore un istante per l'ultimo risultato.
          setTimeout(function () {
            if (!valid() || s.following || !opts.isSpeaking()) return;
            if (seg.srText && attempt(seg, seg.srText, 'browser', seg.srUntil)) return;
          }, 150);
        }
        return;
      }
      if (!canRequest()) return;
      var until = seg.lastVoice;
      if (full && seg.checkedUntil >= seg.lastVoice - 0.12) return;
      if (full && seg.checkedUntil >= 0 && seg.previousText && isEcho(seg.previousText, refs()) &&
          seg.lastVoice - seg.checkedUntil < 0.35) return;
      seg.busy = true;
      if (!full) seg.early = true;
      requests.push(Date.now());
      s.inflight++;
      var audio = snapshot(seg, full);
      var capturedRefs = refs();
      audio.then(function (b) {
        if (!valid() || s.following) return '';
        if (!b) return '';
        return R.transcribe(b, 'it');
      }).then(function (text) {
        seg.busy = false;
        s.inflight--;
        if (!valid() || s.following) return;
        text = String(text || '').trim();
        seg.checkedUntil = until;
        seg.previousText = text;
        if (text) {
          // Confronto con ciò che Altravì diceva quando ho raccolto l'audio e con ciò che dice ora.
          if (attempt(seg, text, 'server', until, capturedRefs.concat(refs()))) return;
        }
        if (seg.pending) {
          seg.pending = false;
          check(seg, true);
        } else if (!seg.closed && seg.lastVoice - until > 1.4 && !seg.srSeen) {
          // Discorso lungo senza pausa: controllo anche il seguito.
          seg.early = false;
        }
      }, function (err) {
        seg.busy = false;
        s.inflight--;
        if (err && (err.status === 429 || err.status === 402 || err.status === 401 || err.status === 403)) {
          s.fallbackOff = true;
          blockedUntil = Date.now() + (err.status === 429 ? 60000 : 120000);
        }
      });
    }

    function attempt(seg, text, source, until, reference) {
      if (!valid() || s.following || !opts.isSpeaking()) return false;
      var hit = detect(text, reference || refs());
      if (!hit) return false;
      if (!seg) seg = s.seg || (s.last && s.clock - s.last.lastVoice < 1.5 ? s.last : beginSeg());
      // Se il comando è arrivato per una frase già chiusa e intanto ne è iniziata un'altra, unisco l'audio.
      if (s.seg && seg !== s.seg) {
        var next = s.seg;
        var merged = {
          start: seg.start, a: null, b: null, parts: seg.parts.concat(next.parts),
          lastVoice: Math.max(seg.lastVoice, next.lastVoice), voiced: seg.voiced + next.voiced,
          closed: false, known: '', knownUntil: -1
        };
        discardPair({ a: seg.a, b: seg.b });
        discardPair({ a: next.a, b: next.b });
        s.seg = merged;
        seg = merged;
      }
      s.following = true;
      s.follow = seg;
      seg.known = text;
      seg.knownUntil = until != null ? until : seg.lastVoice;
      seg.knownSource = source;
      stopSR();
      clearPool();
      opts.onInterrupt(api);
      if (valid() && s.following) {
        // Anche se il processore audio si ferma, non resto bloccato.
        s.followStarted = Date.now();
        s.followTimer = setInterval(function () {
          if (!valid() || !s.following) return;
          if (Date.now() - s.followStarted > 32000 || (s.lastAudioTick && Date.now() - s.lastAudioTick > 2500)) finishFollow();
        }, 500);
      }
      return true;
    }

    function finishFollow() {
      if (!valid() || !s.following || s.finishing) return;
      s.finishing = true;
      clearInterval(s.followTimer);
      var seg = s.follow;
      opts.onUnderstanding();
      var p;
      var extra = seg.voiced > 0 && seg.lastVoice > seg.knownUntil + 0.18;
      if (!extra && seg.known) p = Promise.resolve(seg.known);
      else {
        var audio;
        if (seg.finalAudio && seg.knownSource !== 'merged' && false) audio = seg.finalAudio;
        else if (seg.b && !seg.closed) audio = snapshot(seg, true);
        else if (seg.finalAudio) audio = seg.finalAudio;
        else audio = Promise.resolve(wav(seg));
        p = audio.then(function (b) {
          if (!valid()) return '';
          if (!b) return seg.known || '';
          return R.transcribe(b, 'it');
        }).then(function (t) { return t || seg.known || ''; }, function () { return seg.known || ''; });
      }
      p.then(function (text) {
        if (!valid()) return;
        text = String(text || '').trim();
        var hit = detect(text, []);
        var rest = '';
        if (hit) rest = hit.rest;
        else {
          var before = detect(seg.known, []);
          if (before && before.rest) rest = before.rest;
          else if (text && !isEcho(text, opts.previousRefs ? opts.previousRefs() : [])) {
            // La trascrizione finale può avere scritto il comando in modo diverso.
            var initial = words(seg.known);
            if (words(text).length > initial.length + 1) rest = text;
          }
        }
        var st = release(true);
        opts.onDone(rest, st);
      });
    }

    function onAudio(data) {
      if (!valid() || s.finishing) return;
      s.lastAudioTick = Date.now();
      var chunk = new Float32Array(data);
      var dt = chunk.length / s.rate;
      s.clock += dt;
      var sum = 0;
      for (var i = 0; i < chunk.length; i++) sum += chunk[i] * chunk[i];
      var l = Math.sqrt(sum / chunk.length);
      var threshold = Math.max(0.016, Math.min(0.05, s.noise * 2.8));
      var voice = l > threshold;
      s.level = l;

      if (s.following) {
        var f = s.follow;
        if (s.seg === f && !f.closed) {
          f.parts.push(chunk);
          if (voice) { f.lastVoice = s.clock; f.voiced += dt; }
        } else if (voice) {
          // La frase si era chiusa prima che arrivasse la trascrizione: conservo anche il seguito.
          if (!f.reopened) {
            f.reopened = true;
            f.a = null; f.b = null; f.closed = false; f.finalAudio = null;
            f.parts = f.parts.concat(s.pre);
          }
          f.parts.push(chunk);
          f.lastVoice = s.clock;
          f.voiced += dt;
          s.seg = f;
        } else if (f.reopened && s.seg === f) {
          f.parts.push(chunk);
        }
        s.pre.push(chunk); s.preSamples += chunk.length; trimPre();
        var silence = s.following ? 1.35 : 1.35;
        if (s.clock - f.lastVoice >= silence || s.clock - f.start >= 30) finishFollow();
        return;
      }

      if (s.seg) {
        var seg = s.seg;
        seg.parts.push(chunk);
        if (voice) { seg.lastVoice = s.clock; seg.voiced += dt; }
        var quiet = s.clock - seg.lastVoice;
        var duration = s.clock - seg.start;
        if (quiet >= 0.4 || duration >= 4.5) {
          closeSeg();
        } else if (!seg.busy && duration >= 1.05 && seg.voiced >= 0.65 && (!seg.early || (!seg.closed && seg.checkedUntil >= 0 && seg.lastVoice - seg.checkedUntil > 1.5))) {
          // Controllo già l'inizio, senza aspettare che finisca una frase lunga.
          if (!seg.early) {
            delayCheck(seg, false);
          } else if (duration < 4 && !seg.srSeen) {
            // Il primo file compresso è già stato usato: il controllo finale usa il secondo.
          }
        }
      } else {
        if (!voice) s.noise = Math.min(0.03, s.noise * 0.96 + l * 0.04);
        if (voice) s.voiceRun += dt; else s.voiceRun = 0;
        s.pre.push(chunk); s.preSamples += chunk.length; trimPre();
        if (s.voiceRun >= 0.08) {
          var started = beginSeg();
          started.voiced = s.voiceRun;
          started.lastVoice = s.clock;
          s.voiceRun = 0;
        } else rotate(false);
        return;
      }
      s.pre.push(chunk); s.preSamples += chunk.length; trimPre();
    }
    function trimPre() {
      while (s.pre.length && s.preSamples - s.pre[0].length >= (s.rate || 48000) * 0.4) {
        s.preSamples -= s.pre.shift().length;
      }
    }
    function delayCheck(seg, full) {
      if (!full) seg.early = true;
      var useBrowser = !!s.rec && !s.srOff;
      if (!useBrowser) { check(seg, full); return; }
      setTimeout(function () {
        if (!valid() || s.following) return;
        check(seg, full || seg.closed);
      }, full ? 280 : 180);
    }
    function closeSeg() {
      var seg = s.seg;
      if (!seg) return;
      s.seg = null;
      // Salvo subito il file completo: nel frattempo può iniziare un altro pezzo.
      snapshot(seg, true);
      s.last = seg;
      if (seg.voiced >= 0.12) delayCheck(seg, true);
      rotate(true);
    }

    function stopSR() {
      clearTimeout(s.srTimer);
      clearTimeout(s.srWatch);
      var r = s.rec;
      s.rec = null;
      if (r) {
        r.onresult = r.onerror = r.onend = r.onstart = null;
        try { r.abort(); } catch (_) {}
      }
    }
    function startSR() {
      if (!valid() || s.following || s.srOff || !SR) return;
      var r;
      try { r = new SR(); } catch (_) { s.srOff = true; return; }
      s.rec = r;
      r.lang = 'it-IT';
      r.interimResults = true;
      r.continuous = !opts.ios;
      r.maxAlternatives = 1;
      var seen = {};
      var began = Date.now();
      r.onstart = function () {
        clearTimeout(s.srWatch);
        if (valid()) opts.resumeAudio && opts.resumeAudio();
      };
      r.onresult = function (e) {
        if (!valid() || s.rec !== r || s.following) return;
        for (var i = e.resultIndex || 0; i < e.results.length; i++) {
          var text = String(e.results[i][0].transcript || '').trim();
          if (!text || seen[i] === text) continue;
          seen[i] = text;
          if (!opts.isSpeaking()) continue;
          // Il riconoscitore a volte aggiunge la frase nuova a quella precedente nello stesso risultato.
          var previous = r.__last && r.__last[i];
          r.__last = r.__last || {};
          r.__last[i] = text;
          var seg = s.seg || (s.last && s.clock - s.last.lastVoice < 1.2 ? s.last : null);
          s.srText = text; s.srAt = s.clock;
          if (seg) {
            seg.srSeen = true;
            seg.srText = text;
            seg.srUntil = seg.lastVoice;
          }
          if (attempt(seg, text, 'browser', seg ? seg.lastVoice : s.clock)) return;
          if (previous && text.indexOf(previous) === 0 && text.length > previous.length) {
            var added = text.slice(previous.length).trim();
            if (added && attempt(seg, added, 'browser', seg ? seg.lastVoice : s.clock)) return;
          }
        }
      };
      r.onerror = function (e) {
        if (s.rec !== r) return;
        if (e.error === 'no-speech' || e.error === 'aborted') return;
        // Errore definitivo: continua la registrazione con il microfono già aperto.
        s.srOff = true;
        stopSR();
      };
      r.onend = function () {
        if (s.rec !== r) return;
        s.rec = null;
        if (!valid() || s.following || s.srOff) return;
        if (Date.now() - began < 700) s.quickEnds = (s.quickEnds || 0) + 1;
        else s.quickEnds = 0;
        if (s.quickEnds >= 3) { s.srOff = true; return; }
        s.srTimer = setTimeout(startSR, 180);
      };
      try { r.start(); } catch (_) { s.rec = null; s.srOff = true; return; }
      clearTimeout(s.srWatch);
      s.srWatch = setTimeout(function () {
        if (!valid() || s.rec !== r) return;
        // Nessun avvio: passo al metodo di riserva.
        s.srOff = true;
        stopSR();
      }, 3500);
    }

    function release(keep) {
      if (s.closed) return null;
      s.closed = true;
      clearInterval(s.followTimer);
      stopSR();
      clearPool();
      [s.seg, s.last, s.follow].forEach(function (g) {
        if (g) { endClip(g.a); if (g.b !== g.a) endClip(g.b); }
      });
      try { if (s.processor) { s.processor.onaudioprocess = null; s.processor.disconnect(); } } catch (_) {}
      try { if (s.source) s.source.disconnect(); } catch (_) {}
      try { if (s.zero) s.zero.disconnect(); } catch (_) {}
      if (s.ownCtx && s.ctx) { try { s.ctx.close(); } catch (_) {} }
      if (sessions === s) sessions = null;
      var st = s.stream;
      s.stream = null;
      if (keep && live(st)) return st;
      stopTracks(st);
      return null;
    }

    var api = {
      stop: function (keep) { return release(!!keep); },
      following: function () { return valid() && s.following; },
      finish: finishFollow,
      stream: function () { return s.stream; },
      level: function () { return s.level || 0; }
    };

    setSession('play-and-record');
    var p;
    try {
      p = navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
    } catch (e) { p = Promise.reject(e); }
    p.then(function (st) {
      if (!valid()) { stopTracks(st); return; }
      s.stream = st;
      try {
        st.getAudioTracks().forEach(function (t) {
          var settings = t.getSettings ? t.getSettings() : {};
          if (t.applyConstraints && (settings.echoCancellation === false || settings.noiseSuppression === false)) {
            var ap = t.applyConstraints({ echoCancellation: true, noiseSuppression: true });
            if (ap && ap.catch) ap.catch(function () {});
          }
        });
      } catch (_) {}
      try {
        var C = window.AudioContext || window.webkitAudioContext;
        s.ctx = R && R.primeAudioContext ? R.primeAudioContext() : null;
        if (!s.ctx && C) { s.ctx = new C(); s.ownCtx = true; }
        var c = s.ctx;
        if (c) {
          s.rate = c.sampleRate;
          s.source = c.createMediaStreamSource(st);
          s.processor = c.createScriptProcessor(2048, 1, 1);
          s.zero = c.createGain();
          s.zero.gain.value = 0;
          s.processor.onaudioprocess = function (e) {
            try { onAudio(e.inputBuffer.getChannelData(0)); } catch (err) { console.error(err); }
          };
          s.source.connect(s.processor);
          s.processor.connect(s.zero);
          s.zero.connect(c.destination);
          if (c.state !== 'running') { var rp = c.resume(); if (rp && rp.catch) rp.catch(function () {}); }
        }
      } catch (_) {}
      rotate(true);
      if (opts.resumeAudio) opts.resumeAudio();
      if (!installedIOS && SR) startSR();
      else s.srOff = true;
    }, function () {
      if (!valid()) return;
      // Se il microfono della pagina non si apre, provo almeno l'ascolto del browser; resta anche il tocco.
      if (!installedIOS && SR) startSR();
    });
    return api;
  }

  window.AltraviaInterrupt = {
    start: start,
    detect: detect,
    duplex: function () { return !!(sessions && !sessions.closed); }
  };
})();
