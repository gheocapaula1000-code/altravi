/* Altravì 0.1.73 — Pulsanti rapidi + Prima di uscire + Archivio documenti + Scrivi una lettera (Normattiva) + Diario vocale */
(function () {
  var API = 'https://jpunnzgixcghuydstdlt.supabase.co/functions/v1/altravi-ia';

  // Cattura subito eventuale ?invito=CODICE dall'URL
  try {
    var usp = new URLSearchParams(location.search);
    var inv = usp.get('invito');
    if (inv && /^[a-zA-Z0-9]{4,24}$/.test(inv)) {
      localStorage.setItem('altravia_invite_code', inv.toUpperCase());
    }
  } catch (_) {}

  function getToken() {
    try {
      var s = JSON.parse(localStorage.getItem('altravia_session') || 'null');
      return (s && s.access_token) || '';
    } catch (_) { return ''; }
  }

  function handleAuthErr(res, data) {
    if (res.status === 401) {
      if (window.Altravia && window.Altravia.login) window.Altravia.login();
      return true;
    }
    if (res.status === 402 && window.AltraviaPiani && window.AltraviaPiani.showLimit) {
      window.AltraviaPiani.showLimit(data && data.error);
      return true;
    }
    return false;
  }

  async function apiReq(path, method, body) {
    var tok = getToken();
    if (!tok) {
      if (window.Altravia && window.Altravia.login) window.Altravia.login();
      return { ok: false, status: 401, data: {} };
    }
    var opts = { method: method || 'GET', headers: { Authorization: 'Bearer ' + tok } };
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    var res = await fetch(API + path, opts);
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) handleAuthErr(res, data);
    return { ok: res.ok, status: res.status, data: data };
  }

  // Registratore vocale riutilizzabile (per Prima di uscire + Diario vocale)
  function startVoiceTranscribe(btn, onText, statusEl) {
    if (btn._rec) {
      try { btn._rec.stop(); } catch (_) {}
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (statusEl) statusEl.textContent = 'Microfono non disponibile su questo dispositivo.';
      return;
    }
    var shared = window.AltraviaRecorder;
    var mic = shared && shared.getMicStream ? shared.getMicStream() : navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    mic.then(function (stream) {
      var chunks = [];
      var rec;
      try {
        var mime = shared && shared.pickType ? shared.pickType() : '';
        rec = mime && window.MediaRecorder ? new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 128000 }) : new MediaRecorder(stream);
      } catch (_) {
        rec = new MediaRecorder(stream);
      }
      btn._rec = rec;
      var origLabel = btn.textContent;
      btn.classList.add('rec');
      btn.textContent = 'Stop';
      if (statusEl) statusEl.textContent = 'Ti ascolto… premi Stop quando hai finito.';
      rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = async function () {
        btn._rec = null;
        btn.classList.remove('rec');
        btn.textContent = origLabel;
        stream.getTracks().forEach(function (t) { t.stop(); });
        if (!chunks.length) return;
        if (statusEl) statusEl.textContent = 'Trascrivo la tua voce…';
        try {
          var blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
          var tok = getToken();
          var r = await fetch(API + '/transcribe', {
            method: 'POST',
            headers: { Authorization: 'Bearer ' + tok, 'Content-Type': blob.type || 'audio/webm', 'X-Altravi-Lang': 'it' },
            body: blob,
          });
          var d = await r.json().catch(function () { return {}; });
          if (!r.ok) { handleAuthErr(r, d); if (statusEl) statusEl.textContent = (d.error && d.error.message) || 'Non ho capito bene, riprova.'; return; }
          var txt = String(d.text || '').trim();
          if (txt) {
            if (statusEl) statusEl.textContent = '';
            onText(txt);
          } else if (statusEl) statusEl.textContent = 'Non ho sentito parole, riprova.';
        } catch (_) {
          if (statusEl) statusEl.textContent = 'Errore di connessione durante la trascrizione.';
        }
      };
      rec.start();
    }).catch(function () {
      if (statusEl) statusEl.textContent = 'Consenti il microfono per parlare.';
    });
  }

  // ---------- e. 6 pulsanti rapidi visibili sulla schermata principale ----------
  var quickPrompts = {
    email: "Aiutami a scrivere un'email chiara ed educata: ",
    traduci: "Traduci questo testo in italiano (o in inglese se è già in italiano): ",
    idee: "Dammi 5 idee concrete per: ",
    organizza: "Aiutami a organizzare passo passo: ",
    codice: "Scrivimi il codice semplice e funzionante per: ",
  };

  function wireQuickBar() {
    var bar = document.getElementById('quick-actions');
    if (!bar) return;
    bar.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-quick]') : null;
      if (!btn) return;
      var q = btn.getAttribute('data-quick');
      if (q === 'analizza') {
        var inp = document.getElementById('file-attach');
        if (inp) inp.click();
        return;
      }
      var box = document.getElementById('q') || document.querySelector('textarea');
      if (box) {
        box.value = quickPrompts[q] || '';
        box.focus();
        box.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
  }

  // ---------- b. Prima di uscire + Lista della spesa ----------
  var chkTab = 'uscire';
  var chkData = { uscire: [], spesa: [] };

  function renderChecklist() {
    var ul = document.getElementById('f2-chk-list');
    if (!ul) return;
    var items = chkData[chkTab] || [];
    ul.innerHTML = '';
    items.forEach(function (it, idx) {
      var li = document.createElement('li');
      li.className = 'f2-item' + (it.done ? ' done' : '');
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = !!it.done;
      cb.onchange = function () {
        it.done = cb.checked;
        li.classList.toggle('done', it.done);
        saveChecklist();
      };
      var span = document.createElement('span');
      span.className = 'f2-item-text';
      span.textContent = it.text;
      span.title = 'Tocca per modificare';
      span.onclick = function () {
        var nv = prompt('Modifica voce:', it.text);
        if (nv !== null && nv.trim()) {
          it.text = nv.trim().slice(0, 120);
          renderChecklist();
          saveChecklist();
        }
      };
      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'f2-del';
      del.textContent = '×';
      del.setAttribute('aria-label', 'Elimina');
      del.onclick = function () {
        items.splice(idx, 1);
        renderChecklist();
        saveChecklist();
      };
      li.appendChild(cb);
      li.appendChild(span);
      li.appendChild(del);
      ul.appendChild(li);
    });
  }

  async function saveChecklist() {
    await apiReq('/checklist', 'POST', { kind: chkTab, items: chkData[chkTab] || [] });
  }

  async function openChecklist() {
    var dlg = document.getElementById('dlg-uscire');
    if (!dlg) return;
    var st = document.getElementById('f2-chk-status');
    if (st) st.textContent = 'Carico le tue liste…';
    try { dlg.showModal(); } catch (_) { dlg.setAttribute('open', ''); }
    var r = await apiReq('/checklist', 'GET');
    if (r.ok && r.data && r.data.ok) {
      chkData.uscire = r.data.uscire || [];
      chkData.spesa = r.data.spesa || [];
      if (st) st.textContent = '';
      renderChecklist();
    } else if (st) {
      st.textContent = (r.data && r.data.error && r.data.error.message) || '';
    }
  }

  function wireChecklist() {
    var btnOpen = document.getElementById('btn-tool-uscire');
    if (btnOpen) btnOpen.addEventListener('click', openChecklist);
    var tabs = document.querySelectorAll('#dlg-uscire [data-chk-tab]');
    tabs.forEach(function (b) {
      b.addEventListener('click', function () {
        chkTab = b.getAttribute('data-chk-tab') === 'spesa' ? 'spesa' : 'uscire';
        tabs.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        renderChecklist();
      });
    });
    var addBtn = document.getElementById('f2-chk-add');
    var inp = document.getElementById('f2-chk-input');
    function addText(raw) {
      var parts = String(raw || '').split(/[,;\n]+/).map(function (s) { return s.trim(); }).filter(Boolean);
      if (!parts.length) return;
      parts.forEach(function (p) {
        chkData[chkTab].push({ id: 'i_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), text: p.slice(0, 120), done: false, fixed: false });
      });
      if (inp) inp.value = '';
      renderChecklist();
      saveChecklist();
    }
    if (addBtn && inp) {
      addBtn.addEventListener('click', function () { addText(inp.value); });
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); addText(inp.value); } });
    }
    var micBtn = document.getElementById('f2-chk-mic');
    if (micBtn) {
      micBtn.addEventListener('click', function () {
        startVoiceTranscribe(micBtn, addText, document.getElementById('f2-chk-status'));
      });
    }
    var resetBtn = document.getElementById('f2-chk-reset');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        (chkData[chkTab] || []).forEach(function (it) { it.done = false; });
        renderChecklist();
        saveChecklist();
      });
    }
  }

  // ---------- c. Archivio documenti (stile Filogik) ----------
  var archCat = 'Tutti';

  async function loadArchive() {
    var listEl = document.getElementById('f2-arch-list');
    var st = document.getElementById('f2-arch-status');
    var q = (document.getElementById('f2-arch-search') || {}).value || '';
    if (st) st.textContent = 'Carico i documenti…';
    var qs = '?category=' + encodeURIComponent(archCat) + (q.trim() ? '&q=' + encodeURIComponent(q.trim()) : '');
    var r = await apiReq('/archive' + qs, 'GET');
    if (!listEl) return;
    listEl.innerHTML = '';
    if (!r.ok || !r.data || !r.data.ok) {
      if (st) st.textContent = (r.data && r.data.error && r.data.error.message) || '';
      return;
    }
    var items = r.data.items || [];
    if (st) st.textContent = items.length ? (items.length + ' documenti in archivio') : 'Nessun documento trovato.';
    items.forEach(function (d) {
      var card = document.createElement('div');
      card.className = 'f2-card';
      var head = document.createElement('div');
      head.className = 'f2-card-head';
      var title = document.createElement('strong');
      title.textContent = d.title || 'Documento';
      var badge = document.createElement('span');
      badge.className = 'f2-badge';
      badge.textContent = d.category || 'Altro';
      head.appendChild(title);
      head.appendChild(badge);
      var meta = document.createElement('div');
      meta.className = 'f2-meta';
      meta.textContent = (d.doc_date || (d.created_at || '').slice(0, 10)) + (d.source_url ? ' · Link' : '');
      var sum = document.createElement('p');
      sum.style.margin = '6px 0';
      sum.style.fontSize = '0.9rem';
      sum.textContent = d.summary || (d.content || '').slice(0, 160);
      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'f2-del';
      del.textContent = 'Elimina';
      del.onclick = async function () {
        await apiReq('/archive?id=' + encodeURIComponent(d.id), 'DELETE');
        loadArchive();
      };
      card.appendChild(head);
      card.appendChild(meta);
      card.appendChild(sum);
      if (d.source_url) {
        var a = document.createElement('a');
        a.href = d.source_url;
        a.target = '_blank';
        a.rel = 'noopener';
        a.textContent = 'Apri link';
        a.style.marginRight = '12px';
        card.appendChild(a);
      }
      card.appendChild(del);
      listEl.appendChild(card);
    });
  }

  function wireArchive() {
    var btnOpen = document.getElementById('btn-tool-archivio');
    var dlg = document.getElementById('dlg-archivio');
    if (btnOpen && dlg) {
      btnOpen.addEventListener('click', function () {
        try { dlg.showModal(); } catch (_) { dlg.setAttribute('open', ''); }
        loadArchive();
      });
    }
    var cats = document.querySelectorAll('#dlg-archivio [data-arch-cat]');
    cats.forEach(function (b) {
      b.addEventListener('click', function () {
        archCat = b.getAttribute('data-arch-cat') || 'Tutti';
        cats.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        loadArchive();
      });
    });
    var search = document.getElementById('f2-arch-search');
    if (search) {
      var timer = null;
      search.addEventListener('input', function () {
        clearTimeout(timer);
        timer = setTimeout(loadArchive, 260);
      });
    }
    var archFile = document.getElementById('f2-arch-file');
    if (archFile) {
      archFile.addEventListener('change', function () {
        var name = document.getElementById('f2-arch-file-name');
        if (name) name.textContent = (archFile.files && archFile.files[0]) ? archFile.files[0].name : 'Nessun file scelto';
      });
    }
    var saveBtn = document.getElementById('f2-arch-save');
    if (saveBtn) {
      saveBtn.addEventListener('click', async function () {
        var st = document.getElementById('f2-arch-status');
        var title = (document.getElementById('f2-arch-title') || {}).value || '';
        var link = (document.getElementById('f2-arch-link') || {}).value || '';
        var text = (document.getElementById('f2-arch-text') || {}).value || '';
        var fileInp = document.getElementById('f2-arch-file');
        var file = fileInp && fileInp.files && fileInp.files[0];
        var sourceType = link ? 'link' : (file ? (/^image\//.test(file.type) ? 'photo' : 'file') : 'note');
        if (file && !text) {
          if (!title) title = file.name;
          if (/text|csv|json/.test(file.type) || /.(txt|csv|md)$/i.test(file.name)) {
            text = await file.text();
          } else {
            text = 'File caricato: ' + file.name + ' (' + Math.round(file.size / 1024) + ' KB)';
          }
        }
        if (st) st.textContent = 'Archivio e metto in ordine automaticamente…';
        var r = await apiReq('/archive', 'POST', { title: title, content: text, sourceUrl: link, sourceType: sourceType });
        if (r.ok && r.data && r.data.ok) {
          if (document.getElementById('f2-arch-title')) document.getElementById('f2-arch-title').value = '';
          if (document.getElementById('f2-arch-link')) document.getElementById('f2-arch-link').value = '';
          if (document.getElementById('f2-arch-text')) document.getElementById('f2-arch-text').value = '';
          if (fileInp) fileInp.value = '';
          if (document.getElementById('f2-arch-file-name')) document.getElementById('f2-arch-file-name').textContent = 'Nessun file scelto';
          if (st) st.textContent = 'Salvato in «' + (r.data.item.category || 'Altro') + '».';
          loadArchive();
        } else if (st) {
          st.textContent = (r.data && r.data.error && r.data.error.message) || 'Non riesco a salvare.';
        }
      });
    }
  }

  // ---------- d. Scrivi una lettera (stile Wyloni + Normattiva) ----------
  function wireLegalLetter() {
    var btnOpen = document.getElementById('btn-tool-lettera-legale');
    var dlg = document.getElementById('dlg-lettera-legale');
    if (btnOpen && dlg) {
      btnOpen.addEventListener('click', function () {
        try { dlg.showModal(); } catch (_) { dlg.setAttribute('open', ''); }
      });
    }
    var btnGen = document.getElementById('f2-let-go');
    if (btnGen) {
      btnGen.addEventListener('click', async function () {
        var st = document.getElementById('f2-let-status');
        var outEl = document.getElementById('f2-let-out');
        var copyBtn = document.getElementById('f2-let-copy');
        var tipo = (document.getElementById('f2-let-tipo') || {}).value || 'reclamo';
        var mitt = (document.getElementById('f2-let-mitt') || {}).value || '';
        var dest = (document.getElementById('f2-let-dest') || {}).value || '';
        var det = (document.getElementById('f2-let-det') || {}).value || '';
        if (st) st.textContent = 'Controllo le norme vigenti su Normattiva e preparo la lettera…';
        btnGen.disabled = true;
        try {
          var r = await apiReq('/lettera-legale', 'POST', { tipo: tipo, mittente: mitt, destinatario: dest, dettagli: det });
          if (r.ok && r.data && r.data.ok) {
            if (outEl) { outEl.textContent = r.data.letter; outEl.hidden = false; }
            if (copyBtn) copyBtn.hidden = false;
            if (st) st.textContent = 'Pronta! Norme controllate il ' + r.data.checkedDate + ' (' + (r.data.verifiedCount || 0) + ' articoli verificati su Normattiva).';
            if (window.AltraviaPiani) window.AltraviaPiani.refresh();
          } else if (st) {
            st.textContent = (r.data && r.data.error && r.data.error.message) || 'Non riesco a preparare la lettera adesso.';
          }
        } finally {
          btnGen.disabled = false;
        }
      });
    }
    var copyBtn = document.getElementById('f2-let-copy');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        var outEl = document.getElementById('f2-let-out');
        if (outEl && navigator.clipboard) {
          navigator.clipboard.writeText(outEl.textContent || '').then(function () {
            var st = document.getElementById('f2-let-status');
            if (st) st.textContent = 'Lettera copiata! Ora puoi incollarla in email, PEC o documento.';
          });
        }
      });
    }
  }

  // ---------- f. Diario vocale ----------
  async function loadDiary() {
    var listEl = document.getElementById('f2-dia-list');
    var st = document.getElementById('f2-dia-status');
    var q = (document.getElementById('f2-dia-search') || {}).value || '';
    var dFilter = (document.getElementById('f2-dia-date') || {}).value || '';
    var qs = '?q=' + encodeURIComponent(q.trim()) + (dFilter ? '&date=' + encodeURIComponent(dFilter) : '');
    var r = await apiReq('/diary' + qs, 'GET');
    if (!listEl) return;
    listEl.innerHTML = '';
    if (!r.ok || !r.data || !r.data.ok) {
      if (st) st.textContent = (r.data && r.data.error && r.data.error.message) || '';
      return;
    }
    var items = r.data.items || [];
    if (st) st.textContent = items.length ? (items.length + ' pagine nel diario') : 'Nessuna pagina salvata.';
    items.forEach(function (it) {
      var card = document.createElement('div');
      card.className = 'f2-card';
      var head = document.createElement('div');
      head.className = 'f2-card-head';
      var dt = document.createElement('span');
      dt.className = 'f2-badge';
      dt.textContent = it.entry_date || '';
      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'f2-del';
      del.textContent = 'Elimina';
      del.onclick = async function () {
        await apiReq('/diary?id=' + encodeURIComponent(it.id), 'DELETE');
        loadDiary();
      };
      head.appendChild(dt);
      head.appendChild(del);
      var p = document.createElement('p');
      p.style.margin = '6px 0 0';
      p.style.whiteSpace = 'pre-wrap';
      p.textContent = it.content || '';
      card.appendChild(head);
      card.appendChild(p);
      listEl.appendChild(card);
    });
  }

  function wireDiary() {
    var btnOpen = document.getElementById('btn-tool-diario');
    var dlg = document.getElementById('dlg-diario');
    if (btnOpen && dlg) {
      btnOpen.addEventListener('click', function () {
        try { dlg.showModal(); } catch (_) { dlg.setAttribute('open', ''); }
        loadDiary();
      });
    }
    var micBtn = document.getElementById('f2-dia-mic');
    var txtEl = document.getElementById('f2-dia-text');
    if (micBtn && txtEl) {
      micBtn.addEventListener('click', function () {
        startVoiceTranscribe(micBtn, function (t) {
          txtEl.value = (txtEl.value ? txtEl.value + ' ' : '') + t;
        }, document.getElementById('f2-dia-status'));
      });
    }
    var saveBtn = document.getElementById('f2-dia-save');
    if (saveBtn && txtEl) {
      saveBtn.addEventListener('click', async function () {
        var st = document.getElementById('f2-dia-status');
        if (!txtEl.value.trim()) { if (st) st.textContent = 'Parla o scrivi qualcosa prima di salvare.'; return; }
        if (st) st.textContent = 'Salvo nel diario…';
        var r = await apiReq('/diary', 'POST', { content: txtEl.value.trim() });
        if (r.ok && r.data && r.data.ok) {
          txtEl.value = '';
          if (st) st.textContent = 'Pagina salvata nel diario!';
          loadDiary();
        } else if (st) {
          st.textContent = (r.data && r.data.error && r.data.error.message) || 'Non riesco a salvare.';
        }
      });
    }
    var search = document.getElementById('f2-dia-search');
    var dDate = document.getElementById('f2-dia-date');
    if (search) { var tmr = null; search.addEventListener('input', function () { clearTimeout(tmr); tmr = setTimeout(loadDiary, 250); }); }
    if (dDate) dDate.addEventListener('change', loadDiary);
  }

  function init() {
    wireQuickBar();
    wireChecklist();
    wireArchive();
    wireLegalLetter();
    wireDiary();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
