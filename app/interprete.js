/* Altravì — Interprete dal vivo (due persone, due lingue, a turno e a voce). v0.1.66 */
(function () {
  var API = 'https://jpunnzgixcghuydstdlt.supabase.co/functions/v1/altravi-ia';
  var LANGS = [
    ['it', 'Italiano'],
    ['en', 'Inglese'],
    ['es', 'Spagnolo'],
    ['fr', 'Francese'],
    ['de', 'Tedesco'],
    ['ro', 'Rumeno'],
    ['pt', 'Portoghese'],
    ['ar', 'Arabo'],
    ['zh', 'Cinese'],
    ['uk', 'Ucraino'],
    ['pl', 'Polacco'],
    ['ru', 'Russo']
  ];
  var LANG_NAME = {};
  LANGS.forEach(function (x) { LANG_NAME[x[0]] = x[1]; });

  var view = document.getElementById('interprete-view');
  var btnOpen = document.getElementById('btn-tool-interprete');
  var btnClose = document.getElementById('interp-close');
  var selA = document.getElementById('interp-lang-a');
  var selB = document.getElementById('interp-lang-b');
  var btnSwap = document.getElementById('interp-swap');
  var logEl = document.getElementById('interp-log');
  var statusEl = document.getElementById('interp-status');
  var btnA = document.getElementById('interp-btn-a');
  var btnB = document.getElementById('interp-btn-b');
  var subA = document.getElementById('interp-sub-a');
  var subB = document.getElementById('interp-sub-b');
  var textInput = document.getElementById('interp-text');
  var sendA = document.getElementById('interp-send-a');
  var sendB = document.getElementById('interp-send-b');
  if (!view || !selA || !selB || !btnA || !btnB) return;

  var micStream = null;
  var activeSide = null;
  var recCtl = null;
  var busy = false;
  var currentAudio = null;

  function fillSelect(sel, def) {
    sel.innerHTML = '';
    LANGS.forEach(function (x) {
      var o = document.createElement('option');
      o.value = x[0];
      o.textContent = x[1];
      if (x[0] === def) o.selected = true;
      sel.appendChild(o);
    });
  }
  fillSelect(selA, 'it');
  fillSelect(selB, 'en');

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

  function setStatus(txt) {
    if (statusEl) statusEl.textContent = txt || '';
  }

  function updateLabels() {
    var a = selA.value, b = selB.value;
    if (subA) subA.textContent = (LANG_NAME[a] || a) + ' → ' + (LANG_NAME[b] || b);
    if (subB) subB.textContent = (LANG_NAME[b] || b) + ' → ' + (LANG_NAME[a] || a);
  }
  updateLabels();

  function stopAudio() {
    if (currentAudio) {
      try { currentAudio.pause(); currentAudio.currentTime = 0; } catch (_) {}
      currentAudio = null;
    }
  }

  function stopMic() {
    if (recCtl && recCtl.stop) { try { recCtl.stop(true); } catch (_) {} }
    recCtl = null;
    activeSide = null;
    btnA.classList.remove('recording');
    btnB.classList.remove('recording');
    var la = btnA.querySelector('.interp-btn-title');
    var lb = btnB.querySelector('.interp-btn-title');
    if (la) la.textContent = 'Io parlo';
    if (lb) lb.textContent = "L'altra persona parla";
  }

  function releaseStream() {
    stopMic();
    if (micStream) {
      try { micStream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {}
      micStream = null;
    }
  }

  function openView() {
    if (window.AltraviaVoice && window.AltraviaVoice.stop) window.AltraviaVoice.stop();
    view.hidden = false;
    document.body.style.overflow = 'hidden';
    setStatus('');
    updateLabels();
  }

  function closeView() {
    stopAudio();
    releaseStream();
    busy = false;
    view.hidden = true;
    document.body.style.overflow = '';
  }

  if (btnOpen) btnOpen.addEventListener('click', openView);
  if (btnClose) btnClose.addEventListener('click', closeView);
  selA.addEventListener('change', updateLabels);
  selB.addEventListener('change', updateLabels);
  if (btnSwap) {
    btnSwap.addEventListener('click', function () {
      var tmp = selA.value;
      selA.value = selB.value;
      selB.value = tmp;
      updateLabels();
    });
  }

  function playBase64Mp3(b64) {
    return new Promise(function (resolve) {
      stopAudio();
      var url = 'data:' + (String(b64).slice(0, 4) === 'UklG' ? 'audio/wav' : 'audio/mpeg') + ';base64,' + b64;
      var a = new Audio(url);
      currentAudio = a;
      a.onended = function () { if (currentAudio === a) currentAudio = null; resolve(true); };
      a.onerror = function () { if (currentAudio === a) currentAudio = null; resolve(false); };
      var p = a.play();
      if (p && p.catch) p.catch(function () { resolve(false); });
    });
  }

  async function fetchVoice(text, targetLang) {
    var headers = { 'Content-Type': 'application/json', 'X-Altravi-Device': deviceId() };
    var tok = getToken();
    if (tok) headers.Authorization = 'Bearer ' + tok;
    var chosen = (window.AltraviaVoice && window.AltraviaVoice.getVoiceChoice) ? window.AltraviaVoice.getVoiceChoice() : 'livia';
    var res = await fetch(API + '/voice', {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({
        enabled: true,
        answerId: 'interp-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
        deviceId: deviceId(),
        text: text.slice(0, 580),
        lang: targetLang,
        exactLang: true,
        native: targetLang !== 'it',
        voice: chosen
      })
    });
    var d = await res.json().catch(function () { return {}; });
    if (res.status === 402 && window.AltraviaPiani) window.AltraviaPiani.showLimit(d && d.error);
    if (!res.ok || !d || !d.ok || !d.audio) return null;
    return d.audio;
  }

  async function translateText(text, from, to) {
    var headers = { 'Content-Type': 'application/json' };
    var tok = getToken();
    if (tok) headers.Authorization = 'Bearer ' + tok;
    var res = await fetch(API + '/translate', {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({ text: text, from: from, to: to })
    });
    var d = await res.json().catch(function () { return {}; });
    if (res.status === 402 && window.AltraviaPiani) {
      window.AltraviaPiani.showLimit(d && d.error);
      throw new Error((d && d.error && d.error.message) || 'Hai usato tutto il limite di questa settimana.');
    }
    if (!res.ok || !d || !d.ok || !d.translation) {
      throw new Error((d && d.error && d.error.message) || 'Non riesco a tradurre adesso. Riprova tra poco.');
    }
    if (window.AltraviaPiani) window.AltraviaPiani.refresh();
    return d.translation;
  }

  function addCard(side, from, to, orig, translated, audioB64) {
    var empty = logEl.querySelector('.interp-empty');
    if (empty) empty.remove();
    var card = document.createElement('div');
    card.className = 'interp-card ' + (side === 'a' ? 'side-a' : 'side-b');
    var meta = document.createElement('div');
    meta.className = 'interp-meta';
    meta.textContent = (side === 'a' ? 'Tu' : "L'altra persona") + ' · ' + (LANG_NAME[from] || from) + ' → ' + (LANG_NAME[to] || to);
    var pOrig = document.createElement('p');
    pOrig.className = 'interp-orig';
    pOrig.textContent = orig;
    var pTr = document.createElement('p');
    pTr.className = 'interp-tr';
    pTr.textContent = translated;
    card.appendChild(meta);
    card.appendChild(pOrig);
    card.appendChild(pTr);
    if (audioB64) {
      var rep = document.createElement('button');
      rep.type = 'button';
      rep.className = 'interp-replay';
      rep.textContent = '🔊 Riascolta';
      rep.addEventListener('click', function () { playBase64Mp3(audioB64); });
      card.appendChild(rep);
    }
    logEl.appendChild(card);
    logEl.scrollTop = logEl.scrollHeight;
  }

  async function processTurn(side, spokenText) {
    var from = side === 'a' ? selA.value : selB.value;
    var to = side === 'a' ? selB.value : selA.value;
    setStatus('Traduco…');
    var translated = await translateText(spokenText, from, to);
    setStatus('Preparo la voce…');
    var audioB64 = await fetchVoice(translated, to);
    addCard(side, from, to, spokenText, translated, audioB64);
    if (audioB64) {
      setStatus('Sto leggendo la traduzione…');
      playBase64Mp3(audioB64).then(function () {
        if (statusEl && statusEl.textContent === 'Sto leggendo la traduzione…') setStatus('');
      });
    } else {
      setStatus('');
    }
  }

  async function handleSpeak(side) {
    if (busy) return;
    if (activeSide === side) {
      stopMic();
      return;
    }
    if (activeSide && activeSide !== side) stopMic();
    stopAudio();

    var Rec = window.AltraviaRecorder;
    if (!Rec || !Rec.supported()) {
      setStatus('Il microfono non è disponibile qui. Puoi scrivere la frase qui sotto.');
      return;
    }
    Rec.primeAudioContext();
    var from = side === 'a' ? selA.value : selB.value;
    var btn = side === 'a' ? btnA : btnB;

    try {
      if (!micStream || !micStream.active) {
        setStatus('Attivo il microfono…');
        micStream = await Rec.getMicStream();
      }
      activeSide = side;
      btn.classList.add('recording');
      var ttl = btn.querySelector('.interp-btn-title');
      if (ttl) ttl.textContent = 'Tocca quando hai finito';
      setStatus('Ti ascolto in ' + (LANG_NAME[from] || from) + '…');
      recCtl = {};
      var res = await Rec.record(micStream, { control: recCtl });
      stopMic();
      if (!res || !res.blob || res.blob.size < 200) {
        setStatus('Non ho sentito niente. Riprova a parlare.');
        return;
      }
      busy = true;
      setStatus('Capisco cosa è stato detto…');
      var text = await Rec.transcribe(res.blob, from);
      if (!text) {
        setStatus('Non ho capito le parole. Riprova.');
        return;
      }
      await processTurn(side, text);
    } catch (err) {
      stopMic();
      setStatus((err && err.message) || 'Non riesco a usare il microfono adesso.');
    } finally {
      busy = false;
    }
  }

  async function handleTyped(side) {
    if (busy) return;
    var t = (textInput && textInput.value || '').trim();
    if (!t) return;
    busy = true;
    try {
      textInput.value = '';
      await processTurn(side, t);
    } catch (err) {
      setStatus((err && err.message) || 'Non riesco a tradurre adesso.');
    } finally {
      busy = false;
    }
  }

  btnA.addEventListener('click', function () { handleSpeak('a'); });
  btnB.addEventListener('click', function () { handleSpeak('b'); });
  if (sendA) sendA.addEventListener('click', function () { handleTyped('a'); });
  if (sendB) sendB.addEventListener('click', function () { handleTyped('b'); });
})();
