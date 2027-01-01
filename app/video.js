/* Altravì — Crea un video (video brevi di 6 secondi). v0.1.53 */
(function () {
  var API = 'https://jpunnzgixcghuydstdlt.supabase.co/functions/v1/altravi-ia';
  var POLL_MS = 5000;
  var MAX_WAIT_MS = 10 * 60 * 1000;
  var PENDING_KEY = 'altravia_video_in_corso';

  var btn = document.getElementById('btn-tool-video');
  var dlg = document.getElementById('dlg-video');
  var form = document.getElementById('video-form');
  var promptEl = document.getElementById('video-prompt');
  var msg = document.getElementById('video-msg');
  var submit = document.getElementById('video-submit');
  var left = document.getElementById('video-left');
  var chat = document.getElementById('chat');
  if (!btn || !dlg || !form) return;

  function getToken() {
    try {
      var raw = localStorage.getItem('altravia_session');
      if (!raw) return '';
      var s = JSON.parse(raw);
      return (s && s.access_token) || '';
    } catch (_) { return ''; }
  }

  function headers() {
    var h = { 'Content-Type': 'application/json' };
    var tok = getToken();
    if (tok) h.Authorization = 'Bearer ' + tok;
    return h;
  }

  function formato() {
    var r = form.querySelector('input[name="video-formato"]:checked');
    return r && r.value === 'orizzontale' ? 'orizzontale' : 'verticale';
  }

  function openDlg() {
    if (msg) msg.textContent = '';
    try { if (!dlg.open) dlg.showModal(); } catch (_) { dlg.setAttribute('open', ''); }
    if (promptEl) promptEl.focus();
    refreshLeft();
  }

  function closeDlg() { try { dlg.close(); } catch (_) { dlg.removeAttribute('open'); } }

  function refreshLeft() {
    if (!left) return;
    if (!getToken()) { left.textContent = 'Per creare un video entra con la tua email.'; return; }
    fetch(API + '/video/info', { method: 'GET', headers: headers() }).then(function (r) { return r.json(); }).then(function (d) {
      if (!d || !d.ok) { left.textContent = ''; return; }
      if (!d.massimo) { left.textContent = 'I video sono disponibili con i piani a pagamento.'; return; }
      left.textContent = 'Video rimasti questo mese: ' + d.rimasti + ' su ' + d.massimo + '.';
    }).catch(function () { left.textContent = ''; });
  }

  btn.addEventListener('click', openDlg);

  Array.prototype.forEach.call(document.querySelectorAll('.video-chip'), function (c) {
    c.addEventListener('click', function () {
      if (promptEl) { promptEl.value = c.textContent; promptEl.focus(); }
    });
  });

  Array.prototype.forEach.call(document.querySelectorAll('[data-close="dlg-video"]'), function (b) {
    b.addEventListener('click', closeDlg);
  });

  function hideIntro() {
    var intro = document.getElementById('intro');
    if (intro) intro.hidden = true;
    var ex = document.getElementById('examples');
    if (ex) ex.hidden = true;
  }

  function addUserMsg(p) {
    hideIntro();
    if (!chat) return null;
    var u = document.createElement('div');
    u.className = 'msg user';
    u.textContent = '🎬 Crea un video: ' + p;
    chat.appendChild(u);
    return u;
  }

  function addProgress(formatoScelto) {
    if (!chat) return null;
    var b = document.createElement('div');
    b.className = 'msg bot video-progress';
    b.innerHTML = '<div class="sicura alta">🎬 Sto creando il tuo video</div>' +
      '<div class="video-attesa' + (formatoScelto === 'orizzontale' ? ' orizzontale' : '') + '"><div class="video-barra"><span></span></div></div>' +
      '<p class="video-stato" role="status" aria-live="polite">Ci vuole circa un minuto. Puoi continuare a usare Altravì nel frattempo.</p>';
    chat.appendChild(b);
    b.scrollIntoView({ behavior: 'smooth', block: 'end' });
    return b;
  }

  function setProgress(card, text) {
    var s = card && card.querySelector('.video-stato');
    if (s) s.textContent = text;
  }

  function savePending(obj) {
    try { if (obj) localStorage.setItem(PENDING_KEY, JSON.stringify(obj)); else localStorage.removeItem(PENDING_KEY); } catch (_) {}
  }
  function readPending() {
    try { return JSON.parse(localStorage.getItem(PENDING_KEY) || 'null'); } catch (_) { return null; }
  }

  function showError(card, text) {
    if (!card) return;
    card.classList.remove('video-progress');
    card.innerHTML = '';
    var p = document.createElement('p');
    p.textContent = text;
    card.appendChild(p);
  }

  function showVideo(card, data) {
    if (!card) return;
    card.classList.remove('video-progress');
    card.innerHTML = '';
    var title = document.createElement('div');
    title.className = 'sicura alta';
    title.textContent = '🎬 Video pronto';
    card.appendChild(title);
    var wrap = document.createElement('div');
    wrap.className = 'gen-video-wrap' + (data.formato === 'orizzontale' ? ' orizzontale' : '');
    var v = document.createElement('video');
    v.className = 'gen-video';
    v.controls = true;
    v.playsInline = true;
    v.setAttribute('playsinline', '');
    v.preload = 'metadata';
    v.src = data.video;
    wrap.appendChild(v);
    card.appendChild(wrap);
    var azioni = document.createElement('div');
    azioni.className = 'azioni';
    var dl = document.createElement('button');
    dl.type = 'button';
    dl.className = 'scarica-video';
    dl.textContent = '⬇ Scarica video';
    dl.addEventListener('click', function () { downloadVideo(data.video, dl); });
    azioni.appendChild(dl);
    var sh = document.createElement('button');
    sh.type = 'button';
    sh.className = 'condividi-video';
    sh.textContent = '↗ Condividi';
    sh.addEventListener('click', function () { shareVideo(data.video, sh); });
    azioni.appendChild(sh);
    card.appendChild(azioni);
    card.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }

  function fetchBlob(url) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error('rete'); return r.blob(); });
  }

  function downloadVideo(url, btnEl) {
    var old = btnEl.textContent;
    btnEl.textContent = 'Preparo il file…';
    fetchBlob(url).then(function (blob) {
      var a = document.createElement('a');
      var obj = URL.createObjectURL(blob);
      a.href = obj;
      a.download = 'altravi-video.mp4';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(obj); a.remove(); }, 4000);
      btnEl.textContent = old;
    }).catch(function () {
      window.open(url, '_blank', 'noopener');
      btnEl.textContent = old;
    });
  }

  function shareVideo(url, btnEl) {
    var old = btnEl.textContent;
    btnEl.textContent = 'Preparo il video…';
    fetchBlob(url).then(function (blob) {
      var file = null;
      try { file = new File([blob], 'altravi-video.mp4', { type: 'video/mp4' }); } catch (_) {}
      if (file && navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
        return navigator.share({ files: [file], title: 'Video creato con Altravì', text: 'Fatto con Altravì — altravi.com' }).catch(function () {});
      }
      if (navigator.share) return navigator.share({ title: 'Video creato con Altravì', text: 'Fatto con Altravì — altravi.com', url: url }).catch(function () {});
      return downloadVideo(url, btnEl);
    }).catch(function () {
      window.open(url, '_blank', 'noopener');
    }).then(function () { btnEl.textContent = old; });
  }

  function poll(id, card, started) {
    if (Date.now() - started > MAX_WAIT_MS) {
      savePending(null);
      showError(card, 'Il video ci sta mettendo troppo. Riprova tra qualche minuto: se non è riuscito, non ti conto niente.');
      return;
    }
    fetch(API + '/video/status', { method: 'POST', headers: headers(), body: JSON.stringify({ id: id }) })
      .then(function (r) { return r.json().then(function (d) { return { status: r.status, data: d }; }); })
      .then(function (res) {
        var d = res.data || {};
        if (res.status === 401) {
          savePending(null);
          showError(card, 'L’accesso è scaduto. Entra di nuovo con la tua email per vedere il tuo video.');
          return;
        }
        if (!d.ok) {
          savePending(null);
          showError(card, (d.error && d.error.message) || 'Non trovo questo video.');
          return;
        }
        if (d.status === 'pronto' && d.video) {
          savePending(null);
          showVideo(card, d);
          if (window.AltraviaPiani) window.AltraviaPiani.refresh();
          return;
        }
        if (d.status === 'errore') {
          savePending(null);
          showError(card, d.message || 'Non sono riuscita a creare questo video. Non ti ho contato niente.');
          return;
        }
        var sec = Number(d.elapsed || Math.round((Date.now() - started) / 1000));
        setProgress(card, sec < 45
          ? 'Ci vuole circa un minuto. Puoi continuare a usare Altravì nel frattempo.'
          : 'Ci vuole ancora un po’. Puoi continuare a usare Altravì nel frattempo.');
        setTimeout(function () { poll(id, card, started); }, POLL_MS);
      })
      .catch(function () {
        setProgress(card, 'Connessione lenta: riprovo tra qualche secondo…');
        setTimeout(function () { poll(id, card, started); }, POLL_MS * 2);
      });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var p = (promptEl && promptEl.value || '').trim();
    if (!p) return;
    if (!getToken()) {
      if (msg) msg.textContent = 'Per creare un video entra con la tua email.';
      return;
    }
    var f = formato();
    if (submit) submit.disabled = true;
    if (msg) msg.textContent = 'Avvio la creazione del video…';
    fetch(API + '/video', { method: 'POST', headers: headers(), body: JSON.stringify({ prompt: p, formato: f }) })
      .then(function (r) { return r.json().then(function (d) { return { status: r.status, data: d }; }); })
      .then(function (res) {
        var d = res.data || {};
        if (res.status === 402 && d.error && (d.error.code === 'plan_limit_exhausted' || d.error.code === 'video_plan_required' || d.error.code === 'video_month_exhausted') && window.AltraviaPiani && d.error.code === 'plan_limit_exhausted') {
          closeDlg();
          window.AltraviaPiani.showLimit(d.error);
          return;
        }
        if (res.status === 401) {
          if (msg) msg.textContent = 'Per creare un video entra con la tua email.';
          return;
        }
        if (!d.ok || !d.id) {
          if (msg) msg.textContent = (d.error && d.error.message) || 'Non riesco a creare il video adesso.';
          return;
        }
        closeDlg();
        if (promptEl) promptEl.value = '';
        addUserMsg(p);
        var card = addProgress(f);
        savePending({ id: d.id, prompt: p, formato: f, started: Date.now() });
        poll(d.id, card, Date.now());
      })
      .catch(function () { if (msg) msg.textContent = 'Errore di connessione. Riprova tra poco.'; })
      .then(function () { if (submit) submit.disabled = false; });
  });

  // Se la pagina è stata chiusa mentre il video si preparava, riprende da dove era.
  var pending = readPending();
  if (pending && pending.id && getToken()) {
    addUserMsg(pending.prompt || '');
    var card = addProgress(pending.formato);
    poll(pending.id, card, pending.started || Date.now());
  }
})();
