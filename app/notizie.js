/* Altravì — Le notizie del giorno a voce (generali o per argomento). v0.1.66 */
(function () {
  var API = 'https://jpunnzgixcghuydstdlt.supabase.co/functions/v1/altravi-ia';
  var dlg = document.getElementById('dlg-notizie');
  var btnOpen = document.getElementById('btn-tool-notizie');
  var btnPlay = document.getElementById('notizie-play');
  var textEl = document.getElementById('notizie-testo');
  var metaEl = document.getElementById('notizie-meta');
  var fontiEl = document.getElementById('notizie-fonti');
  var statusEl = document.getElementById('notizie-stato');
  if (!dlg || !btnPlay || !textEl) return;

  var currentTopic = 'generali';
  var currentSummary = '';
  var audioByTopic = {};
  var currentAudio = null;
  var loading = false;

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

  function stopAudio() {
    if (currentAudio) {
      try { currentAudio.pause(); currentAudio.currentTime = 0; } catch (_) {}
      currentAudio = null;
    }
    btnPlay.textContent = '🔊 Ascolta';
    btnPlay.classList.remove('playing');
  }

  function formatTime(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return 'Aggiornato alle ' + d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  }

  function playBase64(b64) {
    stopAudio();
    var a = new Audio('data:' + (String(b64).slice(0, 4) === 'UklG' ? 'audio/wav' : 'audio/mpeg') + ';base64,' + b64);
    currentAudio = a;
    btnPlay.textContent = '⏹ Ferma';
    btnPlay.classList.add('playing');
    a.onended = function () { if (currentAudio === a) stopAudio(); };
    a.onerror = function () { if (currentAudio === a) stopAudio(); };
    var p = a.play();
    if (p && p.catch) p.catch(function () {
      if (statusEl) statusEl.textContent = 'Tocca «Ascolta» per avviare la voce.';
      stopAudio();
    });
  }

  async function speakCurrent() {
    if (currentAudio) { stopAudio(); return; }
    if (!currentSummary) return;
    var chosen = (window.AltraviaVoice && window.AltraviaVoice.getVoiceChoice) ? window.AltraviaVoice.getVoiceChoice() : 'livia';
    var cacheKey = currentTopic + ':' + chosen + ':' + currentSummary.slice(0, 40);
    if (audioByTopic[cacheKey]) {
      playBase64(audioByTopic[cacheKey]);
      return;
    }
    btnPlay.disabled = true;
    btnPlay.textContent = 'Preparo la voce…';
    try {
      var headers = { 'Content-Type': 'application/json', 'X-Altravi-Device': deviceId() };
      var tok = getToken();
      if (tok) headers.Authorization = 'Bearer ' + tok;
      var res = await fetch(API + '/voice', {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({
          enabled: true,
          answerId: 'notizie-' + currentTopic + '-' + Date.now(),
          deviceId: deviceId(),
          text: currentSummary.slice(0, 580),
          lang: 'it',
          exactLang: true,
          native: false,
          voice: chosen
        })
      });
      var d = await res.json().catch(function () { return {}; });
      if (res.status === 402 && window.AltraviaPiani) {
        try { dlg.close(); } catch (_) {}
        window.AltraviaPiani.showLimit(d && d.error);
        return;
      }
      if (!res.ok || !d || !d.ok || !d.audio) {
        if (statusEl) statusEl.textContent = (d && d.error && d.error.message) || 'Non riesco a leggere le notizie a voce adesso.';
        stopAudio();
        return;
      }
      audioByTopic[cacheKey] = d.audio;
      if (statusEl) statusEl.textContent = '';
      if (window.AltraviaPiani) window.AltraviaPiani.refresh();
      playBase64(d.audio);
    } catch (_) {
      if (statusEl) statusEl.textContent = 'Errore di connessione. Riprova tra poco.';
      stopAudio();
    } finally {
      btnPlay.disabled = false;
    }
  }

  function renderSources(sources) {
    if (!fontiEl) return;
    fontiEl.innerHTML = '';
    var list = (sources || []).filter(function (s) { return s && /^https?:\/\//i.test(String(s.url || '')); });
    if (!list.length) { fontiEl.hidden = true; return; }
    fontiEl.hidden = false;
    var lbl = document.createElement('span');
    lbl.className = 'notizie-fonti-lbl';
    lbl.textContent = 'Fonti: ';
    fontiEl.appendChild(lbl);
    list.forEach(function (s, i) {
      if (i > 0) fontiEl.appendChild(document.createTextNode(' · '));
      var a = document.createElement('a');
      a.href = s.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = s.outlet || s.title;
      a.title = s.title || s.outlet || '';
      fontiEl.appendChild(a);
    });
  }

  async function loadTopic(topic) {
    if (loading) return;
    loading = true;
    currentTopic = topic;
    currentSummary = '';
    stopAudio();
    Array.prototype.forEach.call(dlg.querySelectorAll('.notizie-topic'), function (b) {
      var act = b.getAttribute('data-topic') === topic;
      b.classList.toggle('active', act);
      b.setAttribute('aria-pressed', act ? 'true' : 'false');
    });
    textEl.textContent = 'Raccolgo le notizie di oggi…';
    if (metaEl) metaEl.textContent = '';
    if (fontiEl) { fontiEl.innerHTML = ''; fontiEl.hidden = true; }
    if (statusEl) statusEl.textContent = '';
    btnPlay.disabled = true;

    try {
      var headers = { 'Content-Type': 'application/json' };
      var tok = getToken();
      if (tok) headers.Authorization = 'Bearer ' + tok;
      var res = await fetch(API + '/news', {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({ topic: topic })
      });
      var d = await res.json().catch(function () { return {}; });
      if (res.status === 402 && window.AltraviaPiani) {
        try { dlg.close(); } catch (_) {}
        window.AltraviaPiani.showLimit(d && d.error);
        return;
      }
      if (!res.ok || !d || !d.ok || !d.summary) {
        textEl.textContent = (d && d.error && d.error.message) || 'Non riesco a caricare le notizie adesso. Riprova tra poco.';
        return;
      }
      currentSummary = d.summary;
      textEl.textContent = d.summary;
      if (metaEl) metaEl.textContent = formatTime(d.updatedAt);
      renderSources(d.sources);
      btnPlay.disabled = false;
      if (window.AltraviaPiani) window.AltraviaPiani.refresh();
    } catch (_) {
      textEl.textContent = 'Errore di connessione. Riprova tra poco.';
    } finally {
      loading = false;
    }
  }

  function openDialog() {
    if (window.AltraviaVoice && window.AltraviaVoice.stop) window.AltraviaVoice.stop();
    try { if (!dlg.open) dlg.showModal(); } catch (_) { dlg.setAttribute('open', ''); }
    loadTopic(currentTopic);
  }

  if (btnOpen) btnOpen.addEventListener('click', openDialog);
  btnPlay.addEventListener('click', speakCurrent);
  Array.prototype.forEach.call(dlg.querySelectorAll('.notizie-topic'), function (b) {
    b.addEventListener('click', function () { loadTopic(b.getAttribute('data-topic') || 'generali'); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-close="dlg-notizie"]'), function (b) {
    b.addEventListener('click', function () { stopAudio(); try { dlg.close(); } catch (_) { dlg.removeAttribute('open'); } });
  });
  dlg.addEventListener('close', stopAudio);
})();
