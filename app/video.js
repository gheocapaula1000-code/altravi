/* Altravì — Crea un video (video brevi di 6 secondi). v0.1.66 */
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

  // Senza abbonamento: i video sono nei piani a pagamento. Si mostra una riga gentile e il tasto per vedere i piani.
  function showPaidNote(el, daFoto) {
    if (!el) return;
    el.textContent = '';
    var span = document.createElement('span');
    span.textContent = daFoto
      ? 'Rendere vive le foto è disponibile con i piani a pagamento. '
      : 'I video sono disponibili con i piani a pagamento. ';
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'link-btn video-piani';
    b.textContent = 'Vedi i piani';
    b.addEventListener('click', function () {
      closeDlg();
      closeFoto();
      if (window.AltraviaPiani && window.AltraviaPiani.open) window.AltraviaPiani.open();
    });
    el.appendChild(span);
    el.appendChild(b);
  }

  function refreshLeft() {
    if (!left) return;
    left.textContent = '';
    if (!getToken()) { left.textContent = 'Per creare un video entra con la tua email.'; return; }
    fetch(API + '/video/info', { method: 'GET', headers: headers() }).then(function (r) { return r.json(); }).then(function (d) {
      if (!d || !d.ok) return;
      if (!d.consentito) showPaidNote(left, false);
    }).catch(function () {});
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

  function addUserMsg(p, daFoto) {
    hideIntro();
    if (!chat) return null;
    var u = document.createElement('div');
    u.className = 'msg user';
    u.textContent = daFoto ? ('✨ Rendi viva la foto' + (p ? ': ' + p : '')) : ('🎬 Crea un video: ' + p);
    chat.appendChild(u);
    return u;
  }

  function addProgress(formatoScelto, daFoto) {
    if (!chat) return null;
    var b = document.createElement('div');
    b.className = 'msg bot video-progress';
    b.innerHTML = '<div class="sicura alta">' + (daFoto ? '✨ Sto rendendo viva la tua foto' : '🎬 Sto creando il tuo video') + '</div>' +
      '<div class="video-attesa' + (formatoScelto === 'orizzontale' ? ' orizzontale' : '') + '"><div class="video-barra"><span></span></div></div>' +
      '<p class="video-stato" role="status" aria-live="polite">Ci vuole circa un minuto. Puoi continuare a usare Altravì nel frattempo.</p>';
    chat.appendChild(b);
    b.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
    title.textContent = data.daFoto ? '✨ La tua foto è viva' : '🎬 Video pronto';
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
    card.scrollIntoView({ behavior: 'smooth', block: 'start' });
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

  function startVideo(payload, p, f, daFoto, msgEl, btnEl, closeFn, clearFn) {
    if (btnEl) btnEl.disabled = true;
    if (msgEl) msgEl.textContent = daFoto ? 'Avvio: sto preparando la tua foto…' : 'Avvio la creazione del video…';
    fetch(API + '/video', { method: 'POST', headers: headers(), body: JSON.stringify(payload) })
      .then(function (r) { return r.json().then(function (d) { return { status: r.status, data: d }; }); })
      .then(function (res) {
        var d = res.data || {};
        if (res.status === 402 && d.error && d.error.code === 'plan_limit_exhausted' && window.AltraviaPiani) {
          closeFn();
          window.AltraviaPiani.showLimit(d.error);
          return;
        }
        if (res.status === 401) {
          if (msgEl) msgEl.textContent = daFoto ? 'Per rendere viva una foto entra con la tua email.' : 'Per creare un video entra con la tua email.';
          return;
        }
        if (d.error && d.error.code === 'video_plan_required') {
          showPaidNote(msgEl, daFoto);
          return;
        }
        if (!d.ok || !d.id) {
          if (msgEl) msgEl.textContent = (d.error && d.error.message) || (daFoto ? 'Non riesco a rendere viva la foto adesso.' : 'Non riesco a creare il video adesso.');
          return;
        }
        closeFn();
        if (clearFn) clearFn();
        addUserMsg(p, daFoto);
        var card = addProgress(f, daFoto);
        savePending({ id: d.id, prompt: p, formato: f, daFoto: daFoto, started: Date.now() });
        poll(d.id, card, Date.now());
      })
      .catch(function () { if (msgEl) msgEl.textContent = 'Errore di connessione. Riprova tra poco.'; })
      .then(function () { if (btnEl) btnEl.disabled = false; });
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
    startVideo({ prompt: p, formato: f }, p, f, false, msg, submit, closeDlg, function () { if (promptEl) promptEl.value = ''; });
  });

  // ---- RENDI VIVA UNA FOTO (da una foto a un breve video) ----
  var btnFoto = document.getElementById('btn-tool-foto-viva');
  var dlgFoto = document.getElementById('dlg-foto-viva');
  var fotoForm = document.getElementById('foto-viva-form');
  var fotoFile = document.getElementById('foto-viva-file');
  var fotoPrev = document.getElementById('foto-viva-anteprima');
  var fotoPrompt = document.getElementById('foto-viva-prompt');
  var fotoMsg = document.getElementById('foto-viva-msg');
  var fotoBtn = document.getElementById('foto-viva-submit');
  var fotoLeft = document.getElementById('foto-viva-left');
  var fotoData = '';

  function closeFoto() { if (dlgFoto) { try { dlgFoto.close(); } catch (_) { dlgFoto.removeAttribute('open'); } } }

  function shrinkPhoto(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var max = 1280;
        var sc = Math.min(1, max / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
        var c = document.createElement('canvas');
        c.width = Math.max(1, Math.round((img.naturalWidth || img.width) * sc));
        c.height = Math.max(1, Math.round((img.naturalHeight || img.height) * sc));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.88));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('foto')); };
      img.src = url;
    });
  }

  if (btnFoto && dlgFoto) {
    btnFoto.addEventListener('click', function () {
      if (fotoMsg) fotoMsg.textContent = '';
      try { if (!dlgFoto.open) dlgFoto.showModal(); } catch (_) { dlgFoto.setAttribute('open', ''); }
      if (fotoLeft) {
        fotoLeft.textContent = '';
        if (!getToken()) fotoLeft.textContent = 'Per rendere viva una foto entra con la tua email.';
        else fetch(API + '/video/info', { method: 'GET', headers: headers() }).then(function (r) { return r.json(); }).then(function (d) {
          if (!d || !d.ok) return;
          if (!d.consentito) showPaidNote(fotoLeft, true);
        }).catch(function () {});
      }
    });
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-close="dlg-foto-viva"]'), function (b) {
    b.addEventListener('click', closeFoto);
  });

  if (fotoFile) {
    fotoFile.addEventListener('change', function () {
      var f = fotoFile.files && fotoFile.files[0];
      fotoData = '';
      if (fotoPrev) { fotoPrev.hidden = true; fotoPrev.removeAttribute('src'); }
      if (!f) return;
      if (f.type && !/^image\/(jpeg|png|webp)$/i.test(f.type)) {
        if (fotoMsg) fotoMsg.textContent = 'Scegli una foto in formato JPG, PNG o WebP.';
        return;
      }
      if (fotoMsg) fotoMsg.textContent = 'Preparo la foto…';
      shrinkPhoto(f).then(function (d) {
        fotoData = d;
        if (fotoPrev) { fotoPrev.src = d; fotoPrev.hidden = false; }
        if (fotoMsg) fotoMsg.textContent = '';
      }, function () {
        if (fotoMsg) fotoMsg.textContent = 'Non riesco a leggere questa foto. Provane un\'altra.';
      });
    });
  }

  if (fotoForm) {
    fotoForm.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!getToken()) {
        if (fotoMsg) fotoMsg.textContent = 'Per rendere viva una foto entra con la tua email.';
        return;
      }
      if (!fotoData) {
        if (fotoMsg) fotoMsg.textContent = 'Prima scegli una foto.';
        return;
      }
      var p = (fotoPrompt && fotoPrompt.value || '').trim();
      startVideo({ modo: 'foto', foto: fotoData, prompt: p }, p, 'foto', true, fotoMsg, fotoBtn, closeFoto, function () {
        fotoData = '';
        if (fotoFile) fotoFile.value = '';
        if (fotoPrompt) fotoPrompt.value = '';
        if (fotoPrev) { fotoPrev.hidden = true; fotoPrev.removeAttribute('src'); }
      });
    });
  }

  // Se la pagina è stata chiusa mentre il video si preparava, riprende da dove era.
  var pending = readPending();
  if (pending && pending.id && getToken()) {
    addUserMsg(pending.prompt || '', pending.daFoto);
    var card = addProgress(pending.formato, pending.daFoto);
    poll(pending.id, card, pending.started || Date.now());
  }
})();
