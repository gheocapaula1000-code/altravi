/* Altravì — «Crea una canzone» (30 s, testi su misura, player, download MP3 e Condividi con marchio). v0.1.68 */
(function () {
  var API = 'https://jpunnzgixcghuydstdlt.supabase.co/functions/v1/altravi-ia';
  var dlg = document.getElementById('dlg-canzone');
  var btnOpen = document.getElementById('btn-tool-canzone');
  var form = document.getElementById('canzone-form');
  var temaEl = document.getElementById('canzone-tema');
  var testoEl = document.getElementById('canzone-testo');
  var btnGo = document.getElementById('canzone-submit');
  var statusEl = document.getElementById('canzone-stato');
  var chat = document.getElementById('chat');
  var examples = document.getElementById('examples');
  var btnNew = document.getElementById('btn-new');
  if (!dlg || !form || !btnGo) return;

  var selectedStyle = 'pop';
  var busy = false;

  function getToken() {
    try {
      var s = JSON.parse(localStorage.getItem('altravia_session') || 'null');
      return s && s.access_token ? s.access_token : null;
    } catch (_) { return null; }
  }

  function b64ToBlobUrl(b64, mime) {
    var bin = atob(b64);
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return URL.createObjectURL(new Blob([arr], { type: mime || 'audio/mpeg' }));
  }

  function setStyle(st) {
    selectedStyle = st || 'pop';
    Array.prototype.forEach.call(dlg.querySelectorAll('.canzone-stile'), function (b) {
      var act = b.getAttribute('data-style') === selectedStyle;
      b.classList.toggle('active', act);
      b.setAttribute('aria-pressed', act ? 'true' : 'false');
    });
  }

  function openDialog() {
    if (window.AltraviaVoice && window.AltraviaVoice.stop) window.AltraviaVoice.stop();
    if (statusEl) statusEl.textContent = '';
    try { if (!dlg.open) dlg.showModal(); } catch (_) { dlg.setAttribute('open', ''); }
    setTimeout(function () { if (temaEl) temaEl.focus(); }, 60);
  }

  function closeDialog() {
    try { dlg.close(); } catch (_) { dlg.removeAttribute('open'); }
  }

  function appendSongToChat(data) {
    if (!chat) return;
    if (examples) examples.hidden = true;
    if (btnNew) btnNew.hidden = false;

    var url = b64ToBlobUrl(data.audio, data.mime || 'audio/mpeg');
    var safeName = String(data.title || 'canzone-altravi').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'canzone-altravi';

    var msg = document.createElement('div');
    msg.className = 'msg bot';

    var wrap = document.createElement('div');
    wrap.className = 'gen-song-wrap';

    var head = document.createElement('div');
    head.className = 'song-head';
    var hTitle = document.createElement('strong');
    hTitle.textContent = '🎵 ' + (data.title || 'La tua canzone');
    var badge = document.createElement('span');
    badge.className = 'song-badge';
    badge.textContent = (data.styleLabel || 'Pop') + ' · ~' + (data.durationSec || 30) + ' s';
    head.appendChild(hTitle);
    head.appendChild(badge);
    wrap.appendChild(head);

    var audio = document.createElement('audio');
    audio.className = 'gen-audio';
    audio.controls = true;
    audio.preload = 'auto';
    audio.src = url;
    audio.setAttribute('data-filename', safeName + '.mp3');
    wrap.appendChild(audio);

    if (data.lyrics) {
      var lyr = document.createElement('pre');
      lyr.className = 'song-lyrics';
      lyr.textContent = data.lyrics;
      wrap.appendChild(lyr);
    }

    var azioni = document.createElement('div');
    azioni.className = 'azioni';

    var dl = document.createElement('a');
    dl.className = 'scarica-song';
    dl.href = url;
    dl.download = safeName + '.mp3';
    dl.textContent = '⬇ Scarica MP3';
    azioni.appendChild(dl);

    wrap.appendChild(azioni);
    msg.appendChild(wrap);
    chat.appendChild(msg);
    try { msg.scrollIntoView({ behavior: 'smooth', block: 'end' }); } catch (_) {}
  }

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (busy) return;
    var topic = (temaEl && temaEl.value || '').trim();
    var lyrics = (testoEl && testoEl.value || '').trim();
    if (!topic && !lyrics) {
      if (statusEl) statusEl.textContent = 'Scrivi un tema, un’occasione oppure il tuo testo.';
      return;
    }
    var tok = getToken();
    if (!tok) {
      if (statusEl) statusEl.textContent = 'Prima entra con la tua email (tasto Accedi in alto).';
      return;
    }

    busy = true;
    btnGo.disabled = true;
    btnGo.textContent = 'Compongo la canzone…';
    if (statusEl) statusEl.textContent = 'Compongo musica e voce (circa 30 secondi di canzone): ci vuole circa un minuto…';

    try {
      var res = await fetch(API + '/song', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
        body: JSON.stringify({ topic: topic, lyrics: lyrics, style: selectedStyle })
      });
      var d = await res.json().catch(function () { return {}; });
      if (res.status === 402 && window.AltraviaPiani) {
        closeDialog();
        window.AltraviaPiani.showLimit(d && d.error);
        return;
      }
      if (!res.ok || !d || !d.ok || !d.audio) {
        if (statusEl) statusEl.textContent = (d && d.error && d.error.message) || 'Non riesco a creare la canzone adesso. Riprova tra poco.';
        return;
      }
      if (temaEl) temaEl.value = '';
      if (testoEl) testoEl.value = '';
      if (statusEl) statusEl.textContent = '';
      closeDialog();
      appendSongToChat(d);
      if (window.AltraviaPiani) window.AltraviaPiani.refresh();
    } catch (_) {
      if (statusEl) statusEl.textContent = 'Errore di connessione. Riprova tra poco.';
    } finally {
      busy = false;
      btnGo.disabled = false;
      btnGo.textContent = '🎵 Crea la canzone';
    }
  });

  if (btnOpen) btnOpen.addEventListener('click', openDialog);
  Array.prototype.forEach.call(dlg.querySelectorAll('.canzone-stile'), function (b) {
    b.addEventListener('click', function () { setStyle(b.getAttribute('data-style')); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-close="dlg-canzone"]'), function (b) {
    b.addEventListener('click', closeDialog);
  });
})();
