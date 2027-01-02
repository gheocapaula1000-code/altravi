(function () {
  var API = 'https://jpunnzgixcghuydstdlt.supabase.co/functions/v1/altravi-ia';
  var activeTool = null;

  var TOOL_INFO = {
    compagnia: {
      label: '💬 Fai due chiacchiere',
      hint: 'Parla o scrivi ad Altravì: ti ascolta, ti risponde a voce e si ricorda quello che le racconti.',
      placeholder: 'Parla o scrivi ad Altravì: come va oggi?'
    },
    medicine: {
      label: '💊 Le mie medicine',
      hint: 'Chiedi spiegazioni semplici su un foglietto illustrativo o sugli orari delle medicine. Per dosi e salute chiedi sempre al medico o al farmacista.',
      placeholder: 'Scrivi il nome della medicina o fotografa il foglietto…'
    },
    riassumi: {
      label: '📝 Riassumi',
      hint: 'Incolla un link, oppure allega un PDF o un messaggio vocale di WhatsApp con il «+». Ti scrivo un riassunto breve con i punti principali.',
      placeholder: 'Es. Riassumi questo link: https://…  Oppure allega un PDF o un vocale'
    },
    studio: {
      label: '📚 Studia con me',
      hint: 'Scrivi un argomento, oppure allega appunti o un PDF. Ti spiego tutto in modo semplice e poi, se vuoi, ti faccio un quiz.',
      placeholder: 'Es. Spiegami la fotosintesi. Oppure: fammi un quiz sulla Rivoluzione francese'
    },
    fisco: {
      label: '🧾 Tasse e Partita IVA',
      hint: 'Forfettario, F24, INPS, 730, ISEE, IVA estera o scadenze: scrivi la tua domanda o allega il documento.',
      placeholder: 'Es. Quanto pago di tasse e INPS nel forfettario su 35.000 €? Oppure allega un F24…'
    },
    lettera: {
      label: '📄 Lettere spiegate',
      hint: 'Allega la foto o il PDF della lettera/bolletta, oppure incolla il testo qui sotto.',
      placeholder: 'Incolla il testo della lettera o aggiungi una foto/PDF con la graffetta…'
    },
    truffa: {
      label: '🛡️ È una truffa?',
      hint: 'Incolla qui l’SMS, l’email o il link, oppure allega una schermata del messaggio sospetto.',
      placeholder: 'Incolla il messaggio o il link sospetto (oppure allega una schermata)…'
    },
    modulo: {
      label: '📝 Aiutami col modulo',
      hint: 'Fotografa o allega il modulo (ISEE, bonus, disdetta, iscrizione) o dimmi qual è.',
      placeholder: 'Allega la foto/PDF del modulo o scrivi quale modulo devi compilare…'
    },
    bolletta: {
      label: '💡 Controlla bolletta',
      hint: 'Allega la foto o il PDF della bolletta (luce, gas, acqua, telefono) o scrivi importo e consumi.',
      placeholder: 'Allega la bolletta o scrivi fornitore, importo, periodo e consumi…'
    },
    reclamo: {
      label: '✉️ Lettera di reclamo',
      hint: 'Dimmi con chi hai avuto il problema (azienda, data, importo) e scrivo subito la lettera o PEC pronta da inviare.',
      placeholder: 'Es. Voglio contestare una bolletta troppo alta o chiedere rimborso per un disservizio…'
    },
    contratto: {
      label: '🔍 Controlla contratto',
      hint: 'Allega il contratto o incolla le clausole: controllo penali, rinnovi automatici, costi nascosti e truffe.',
      placeholder: 'Allega il contratto/preventivo o incolla il testo da controllare…'
    },
    diritti: {
      label: '💶 Bonus e diritti',
      hint: 'Dimmi la tua situazione (famiglia, ISEE indicativo, lavoro, età) e ti dico quali aiuti e bonus puoi chiedere.',
      placeholder: 'Es. Famiglia di 3 persone con ISEE circa 14.000 €: quali bonus posso chiedere?'
    },
    ricongiungimento: {
      label: '👨‍👩‍👧 Ricongiungimento familiare',
      hint: 'Dimmi chi vuoi far venire in Italia, il tuo reddito annuo e la dimensione della casa: controllo i requisiti e i documenti.',
      placeholder: 'Es. Voglio far venire moglie e un figlio in Italia, ho reddito di 13.000 € e casa di 60 mq…'
    },
    bandi: {
      label: '🏛️ Bandi e contributi',
      hint: 'Dimmi che attività hai, in che regione sei e cosa vuoi finanziare: cerco i contributi adatti e preparo la bozza.',
      placeholder: 'Es. Ho una piccola attività in Veneto e voglio comprare attrezzature nuove: quali bandi ci sono?'
    }
  };

  var banner = document.getElementById('tool-banner');
  var bannerText = document.getElementById('tool-banner-text');
  var bannerClose = document.getElementById('tool-banner-close');
  var input = document.getElementById('msg') || document.getElementById('q');
  var defaultPlaceholder = input ? input.placeholder : '';

  function getToken() {
    try {
      var raw = localStorage.getItem('altravia_session');
      if (!raw) return '';
      var s = JSON.parse(raw);
      return (s && s.access_token) || '';
    } catch (_) { return ''; }
  }

  function setActiveTool(id) {
    activeTool = TOOL_INFO[id] ? id : null;
    Array.prototype.forEach.call(document.querySelectorAll('.tool-btn[data-tool]'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-tool') === activeTool);
    });
    if (banner && bannerText) {
      if (activeTool) {
        bannerText.textContent = TOOL_INFO[activeTool].label + ' — ' + TOOL_INFO[activeTool].hint;
        banner.hidden = false;
      } else {
        banner.hidden = true;
      }
    }
    if (input) {
      input.placeholder = activeTool ? TOOL_INFO[activeTool].placeholder : defaultPlaceholder;
      if (activeTool) input.focus();
    }
  }

  if (bannerClose) bannerClose.addEventListener('click', function () { setActiveTool(null); });

  Array.prototype.forEach.call(document.querySelectorAll('.tool-btn[data-tool]'), function (b) {
    b.addEventListener('click', function () {
      var t = b.getAttribute('data-tool');
      setActiveTool(activeTool === t ? null : t);
    });
  });

  // ---- E) LE MIE SCADENZE ----
  var dlgDl = document.getElementById('dlg-deadlines');
  var dlList = document.getElementById('dl-list');
  var dlWeek = document.getElementById('dl-week');
  var dlMsg = document.getElementById('dl-msg');
  var dlForm = document.getElementById('dl-form');
  var dlTitle = document.getElementById('dl-title');
  var dlSender = document.getElementById('dl-sender');
  var dlDate = document.getElementById('dl-date');
  var dlAmount = document.getElementById('dl-amount');
  var dlClearAll = document.getElementById('dl-clear-all');

  function makeIcs(item) {
    var d = (item.due_date || new Date().toISOString().slice(0, 10)).replace(/-/g, '');
    var summary = (item.title || 'Scadenza Altravì').replace(/[\r\n]/g, ' ');
    var desc = ((item.sender ? 'Da: ' + item.sender + ' ' : '') + (item.amount ? 'Importo: ' + item.amount : '')).trim();
    var ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Altravì//Scadenze//IT',
      'BEGIN:VEVENT',
      'DTSTART;VALUE=DATE:' + d,
      'DTEND;VALUE=DATE:' + d,
      'SUMMARY:' + summary,
      'DESCRIPTION:' + desc,
      'END:VEVENT', 'END:VCALENDAR'
    ].join('\r\n');
    var blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'scadenza-altravi-' + d + '.ics';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
  }

  async function loadDeadlines() {
    if (!dlList) return;
    var tok = getToken();
    if (!tok) {
      dlWeek.hidden = true;
      dlList.innerHTML = '<p class="muted">Entra con la tua email per salvare e vedere le tue scadenze su tutti i tuoi dispositivi.</p>';
      return;
    }
    dlList.innerHTML = '<p class="muted">Carico le tue scadenze…</p>';
    try {
      var res = await fetch(API + '/deadlines', { headers: { Authorization: 'Bearer ' + tok } });
      var data = await res.json();
      if (!res.ok || !data.ok) {
        dlList.innerHTML = '<p class="muted">' + ((data && data.error && data.error.message) || 'Non riesco a caricare le scadenze.') + '</p>';
        return;
      }
      var items = data.deadlines || [];
      var now = new Date();
      var in7 = new Date(now.getTime() + 7 * 86400000).toISOString().slice(0, 10);
      var today = now.toISOString().slice(0, 10);
      var soon = items.filter(function (x) { return !x.done && x.due_date && x.due_date <= in7; });
      if (soon.length) {
        dlWeek.hidden = false;
        dlWeek.innerHTML = '<strong>Questa settimana devi:</strong> ' + soon.map(function (x) {
          return x.title + (x.due_date < today ? ' (scaduta il ' + x.due_date + ')' : ' (entro il ' + x.due_date + ')');
        }).join(' · ');
      } else {
        dlWeek.hidden = false;
        dlWeek.textContent = items.length ? 'Questa settimana non hai scadenze urgenti.' : 'Nessuna scadenza salvata. Quando Altravì legge una lettera o bolletta, puoi salvarla qui con un tocco.';
      }
      dlList.innerHTML = '';
      items.forEach(function (it) {
        var row = document.createElement('div');
        row.className = 'dl-item' + (it.done ? ' done' : '');
        var info = document.createElement('div');
        info.innerHTML = '<strong>' + (it.title || '').replace(/</g, '&lt;') + '</strong>' +
          '<div class="dl-meta">' +
          [it.sender, it.due_date ? ('Scadenza: ' + it.due_date) : '', it.amount].filter(Boolean).join(' · ').replace(/</g, '&lt;') +
          '</div>';
        var acts = document.createElement('div');
        acts.className = 'dl-actions';
        var bDone = document.createElement('button');
        bDone.type = 'button';
        bDone.textContent = it.done ? '↩ Riapri' : '✓ Fatta';
        bDone.addEventListener('click', async function () {
          await fetch(API + '/deadlines', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
            body: JSON.stringify({ id: it.id, done: !it.done })
          });
          loadDeadlines();
        });
        var bCal = document.createElement('button');
        bCal.type = 'button';
        bCal.textContent = '🔔 Promemoria';
        bCal.addEventListener('click', function () { makeIcs(it); });
        var bDel = document.createElement('button');
        bDel.type = 'button';
        bDel.textContent = '🗑';
        bDel.setAttribute('aria-label', 'Elimina scadenza');
        bDel.addEventListener('click', async function () {
          await fetch(API + '/deadlines?id=' + encodeURIComponent(it.id), {
            method: 'DELETE',
            headers: { Authorization: 'Bearer ' + tok }
          });
          loadDeadlines();
        });
        acts.appendChild(bDone);
        if (it.due_date) acts.appendChild(bCal);
        acts.appendChild(bDel);
        row.appendChild(info);
        row.appendChild(acts);
        dlList.appendChild(row);
      });
    } catch (_) {
      dlList.innerHTML = '<p class="muted">Errore di connessione nel caricare le scadenze.</p>';
    }
  }

  function openDeadlines(prefill) {
    if (!dlgDl) return;
    if (dlMsg) dlMsg.textContent = '';
    if (prefill && dlTitle) {
      dlTitle.value = prefill.title || '';
      if (dlSender) dlSender.value = prefill.sender || '';
      if (dlDate) dlDate.value = prefill.due_date || '';
      if (dlAmount) dlAmount.value = prefill.amount || '';
    }
    try { if (!dlgDl.open) dlgDl.showModal(); } catch (_) { dlgDl.setAttribute('open', ''); }
    loadDeadlines();
  }

  var btnDeadlines = document.getElementById('btn-tool-deadlines');
  if (btnDeadlines) btnDeadlines.addEventListener('click', function () { openDeadlines(); });

  if (dlForm) {
    dlForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      var tok = getToken();
      if (!tok) { if (dlMsg) dlMsg.textContent = 'Prima entra con la tua email (tasto Accedi in alto).'; return; }
      var title = (dlTitle.value || '').trim();
      if (!title) return;
      if (dlMsg) dlMsg.textContent = 'Salvo…';
      var res = await fetch(API + '/deadlines', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
        body: JSON.stringify({
          title: title,
          sender: (dlSender && dlSender.value.trim()) || undefined,
          due_date: (dlDate && dlDate.value) || undefined,
          amount: (dlAmount && dlAmount.value.trim()) || undefined
        })
      });
      if (res.ok) {
        dlTitle.value = ''; if (dlSender) dlSender.value = ''; if (dlDate) dlDate.value = ''; if (dlAmount) dlAmount.value = '';
        if (dlMsg) dlMsg.textContent = 'Scadenza salvata!';
        loadDeadlines();
      } else {
        if (dlMsg) dlMsg.textContent = 'Non riesco a salvare adesso.';
      }
    });
  }

  if (dlClearAll) {
    dlClearAll.addEventListener('click', async function () {
      var tok = getToken();
      if (!tok) return;
      if (!confirm('Vuoi cancellare tutte le tue scadenze salvate?')) return;
      await fetch(API + '/deadlines?id=all', { method: 'DELETE', headers: { Authorization: 'Bearer ' + tok } });
      loadDeadlines();
    });
  }

  // ---- H) CREA UN'IMMAGINE ----
  var dlgImg = document.getElementById('dlg-image');
  var imgForm = document.getElementById('img-form');
  var imgPrompt = document.getElementById('img-prompt');
  var imgMsg = document.getElementById('img-msg');
  var imgBtn = document.getElementById('img-submit');
  var btnToolImg = document.getElementById('btn-tool-image');
  var chat = document.getElementById('chat');

  if (btnToolImg && dlgImg) {
    btnToolImg.addEventListener('click', function () {
      if (imgMsg) imgMsg.textContent = '';
      try { if (!dlgImg.open) dlgImg.showModal(); } catch (_) { dlgImg.setAttribute('open', ''); }
      if (imgPrompt) imgPrompt.focus();
    });
  }

  Array.prototype.forEach.call(document.querySelectorAll('.img-chip'), function (c) {
    c.addEventListener('click', function () {
      if (imgPrompt) { imgPrompt.value = c.textContent; imgPrompt.focus(); }
    });
  });

  if (imgForm) {
    imgForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      var p = (imgPrompt && imgPrompt.value || '').trim();
      if (!p) return;
      if (imgBtn) imgBtn.disabled = true;
      if (imgMsg) imgMsg.textContent = 'Sto creando la tua immagine (ci vuole qualche secondo)…';
      try {
        var headers = { 'Content-Type': 'application/json' };
        var tok = getToken();
        if (tok) headers.Authorization = 'Bearer ' + tok;
        var res = await fetch(API + '/image', { method: 'POST', headers: headers, body: JSON.stringify({ prompt: p }) });
        var data = await res.json();
        if (res.status === 402 && window.AltraviaPiani) {
          try { dlgImg.close(); } catch (_) {}
          window.AltraviaPiani.showLimit(data && data.error);
          return;
        }
        if (!res.ok || !data.ok || !data.image) {
          if (imgMsg) imgMsg.textContent = (data && data.error && data.error.message) || 'Non riesco a creare l’immagine adesso.';
          return;
        }
        try { dlgImg.close(); } catch (_) {}
        if (imgPrompt) imgPrompt.value = '';
        if (window.AltraviaPiani) window.AltraviaPiani.refresh();
        // Mostra l'immagine nella chat con tasto Scarica
        var intro = document.getElementById('intro');
        if (intro) intro.hidden = true;
        var ex = document.getElementById('examples');
        if (ex) ex.hidden = true;
        if (chat) {
          var u = document.createElement('div');
          u.className = 'msg user';
          u.textContent = '🎨 Crea un’immagine: ' + p;
          chat.appendChild(u);
          var b = document.createElement('div');
          b.className = 'msg bot';
          b.innerHTML = '<div class="sicura alta">🎨 Immagine pronta</div>' +
            '<div class="gen-img-wrap"><img class="gen-img" src="' + data.image + '" alt="Immagine creata da Altravì" /></div>' +
            '<div class="azioni"><a class="scarica-img" href="' + data.image + '" download="altravi-immagine.png">⬇ Scarica immagine</a></div>';
          chat.appendChild(b);
          b.scrollIntoView({ behavior: 'smooth', block: 'end' });
        }
      } catch (_) {
        if (imgMsg) imgMsg.textContent = 'Errore di connessione. Riprova tra poco.';
      } finally {
        if (imgBtn) imgBtn.disabled = false;
      }
    });
  }

  // ---- RITOCCA UNA FOTO (prima/dopo, scarica e Condividi) ----
  var dlgRit = document.getElementById('dlg-ritocca');
  var ritForm = document.getElementById('ritocca-form');
  var ritFile = document.getElementById('ritocca-file');
  var ritPrev = document.getElementById('ritocca-anteprima');
  var ritPrompt = document.getElementById('ritocca-prompt');
  var ritMsg = document.getElementById('ritocca-msg');
  var ritBtn = document.getElementById('ritocca-submit');
  var btnToolRit = document.getElementById('btn-tool-ritocca');
  var ritPhotoDataUrl = '';

  function ridimensionaFoto(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onerror = function () { reject(new Error('read')); };
      r.onload = function () {
        var du = String(r.result || '');
        if (!/^data:image\/(jpeg|png|webp);base64,/i.test(du)) { reject(new Error('type')); return; }
        var img = new Image();
        img.onerror = function () { resolve(du); };
        img.onload = function () {
          try {
            var w = img.naturalWidth || img.width;
            var h = img.naturalHeight || img.height;
            var maxDim = 1280;
            if (Math.max(w, h) <= maxDim && du.length < 1800000) { resolve(du); return; }
            var scale = Math.min(1, maxDim / Math.max(w, h, 1));
            var c = document.createElement('canvas');
            c.width = Math.max(1, Math.round(w * scale));
            c.height = Math.max(1, Math.round(h * scale));
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            resolve(c.toDataURL('image/jpeg', 0.88));
          } catch (_) { resolve(du); }
        };
        img.src = du;
      };
      r.readAsDataURL(file);
    });
  }

  if (btnToolRit && dlgRit) {
    btnToolRit.addEventListener('click', function () {
      if (ritMsg) ritMsg.textContent = '';
      try { if (!dlgRit.open) dlgRit.showModal(); } catch (_) { dlgRit.setAttribute('open', ''); }
    });
  }

  if (ritFile) {
    ritFile.addEventListener('change', async function () {
      var f = ritFile.files && ritFile.files[0];
      if (!f) return;
      if (ritMsg) ritMsg.textContent = '';
      try {
        ritPhotoDataUrl = await ridimensionaFoto(f);
        if (ritPrev) { ritPrev.src = ritPhotoDataUrl; ritPrev.hidden = false; }
      } catch (_) {
        ritPhotoDataUrl = '';
        if (ritPrev) ritPrev.hidden = true;
        if (ritMsg) ritMsg.textContent = 'Scegli una foto in formato JPG, PNG o WebP.';
      }
    });
  }

  Array.prototype.forEach.call(document.querySelectorAll('.ritocca-chip'), function (c) {
    c.addEventListener('click', function () {
      if (ritPrompt) { ritPrompt.value = c.textContent; ritPrompt.focus(); }
    });
  });

  if (ritForm) {
    ritForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      var p = (ritPrompt && ritPrompt.value || '').trim();
      if (!ritPhotoDataUrl) {
        if (ritMsg) ritMsg.textContent = 'Scegli prima una foto da ritoccare.';
        return;
      }
      if (!p) return;
      if (ritBtn) ritBtn.disabled = true;
      if (ritMsg) ritMsg.textContent = 'Sto ritoccando la tua foto (ci vuole qualche secondo)…';
      try {
        var headers = { 'Content-Type': 'application/json' };
        var tok = getToken();
        if (tok) headers.Authorization = 'Bearer ' + tok;
        var res = await fetch(API + '/image-edit', {
          method: 'POST',
          headers: headers,
          body: JSON.stringify({ prompt: p, image: ritPhotoDataUrl })
        });
        var data = await res.json();
        if (res.status === 401) {
          if (ritMsg) ritMsg.textContent = (data && data.error && data.error.message) || 'Per ritoccare una foto accedi con la tua email.';
          return;
        }
        if (res.status === 402 && window.AltraviaPiani) {
          try { dlgRit.close(); } catch (_) {}
          window.AltraviaPiani.showLimit(data && data.error);
          return;
        }
        if (!res.ok || !data.ok || !data.image) {
          if (ritMsg) ritMsg.textContent = (data && data.error && data.error.message) || 'Non riesco a ritoccare la foto adesso.';
          return;
        }
        var primaUrl = ritPhotoDataUrl;
        try { dlgRit.close(); } catch (_) {}
        if (ritPrompt) ritPrompt.value = '';
        if (ritFile) ritFile.value = '';
        if (ritPrev) { ritPrev.hidden = true; ritPrev.removeAttribute('src'); }
        ritPhotoDataUrl = '';
        if (window.AltraviaPiani) window.AltraviaPiani.refresh();
        var intro = document.getElementById('intro');
        if (intro) intro.hidden = true;
        var ex = document.getElementById('examples');
        if (ex) ex.hidden = true;
        if (chat) {
          var u = document.createElement('div');
          u.className = 'msg user';
          u.textContent = '✨ Ritocca una foto: ' + p;
          chat.appendChild(u);
          var b = document.createElement('div');
          b.className = 'msg bot';
          b.innerHTML =
            '<div class="ritocca-confronto">' +
              '<figure class="ritocca-col"><figcaption>Prima</figcaption><img class="ritocca-prima" src="' + primaUrl + '" alt="Foto originale" /></figure>' +
              '<figure class="ritocca-col"><figcaption>Dopo</figcaption><img class="gen-img ritocca-dopo" src="' + data.image + '" alt="Foto ritoccata da Altravì" /></figure>' +
            '</div>' +
            '<div class="azioni"><a class="scarica-img" href="' + data.image + '" download="altravi-foto-ritoccata.png">⬇ Scarica foto</a></div>';
          chat.appendChild(b);
          b.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      } catch (_) {
        if (ritMsg) ritMsg.textContent = 'Errore di connessione. Riprova tra poco.';
      } finally {
        if (ritBtn) ritBtn.disabled = false;
      }
    });
  }

  // ---- G) GUARDA CON ME (FOTOCAMERA DAL VIVO + VOCE, MAX 1 FRAME OGNI 3 SECONDI) ----
  var liveView = document.getElementById('live-view');
  var liveVideo = document.getElementById('live-video');
  var liveStatus = document.getElementById('live-status');
  var liveReply = document.getElementById('live-reply');
  var liveAskBtn = document.getElementById('live-ask-btn');
  var liveCloseBtn = document.getElementById('live-close');
  var btnToolLive = document.getElementById('btn-tool-live');
  var liveStream = null;
  var lastFrameTs = 0;
  var liveBusy = false;

  function stopLive() {
    if (liveStream) {
      liveStream.getTracks().forEach(function (t) { try { t.stop(); } catch (_) {} });
      liveStream = null;
    }
    if (liveView) liveView.hidden = true;
    if (window.AltraviaVoice) window.AltraviaVoice.stop();
  }

  async function startLive() {
    if (!liveView || !liveVideo) return;
    liveView.hidden = false;
    if (liveReply) liveReply.hidden = true;
    if (liveStatus) liveStatus.textContent = 'Apro la fotocamera…';
    try {
      liveStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
      liveVideo.srcObject = liveStream;
      await liveVideo.play();
      if (liveStatus) liveStatus.textContent = 'Inquadra e tocca «Chiedi a voce» (oppure «Cosa vedi?»).';
    } catch (_) {
      if (liveStatus) liveStatus.textContent = 'Non riesco ad aprire la fotocamera dal vivo su questo dispositivo. Usa «Inquadra e chiedi».';
    }
  }

  function grabLiveFrame() {
    if (!liveVideo || !liveVideo.videoWidth) return null;
    var now = Date.now();
    if (now - lastFrameTs < 3000) return 'RATE_LIMIT';
    lastFrameTs = now;
    var c = document.createElement('canvas');
    var scale = Math.min(1, 960 / Math.max(liveVideo.videoWidth, liveVideo.videoHeight));
    c.width = Math.round(liveVideo.videoWidth * scale);
    c.height = Math.round(liveVideo.videoHeight * scale);
    c.getContext('2d').drawImage(liveVideo, 0, 0, c.width, c.height);
    var dataUrl = c.toDataURL('image/jpeg', 0.78);
    return dataUrl.split(',')[1];
  }

  async function askLive(spokenQuestion) {
    if (liveBusy) return;
    var b64 = grabLiveFrame();
    if (b64 === 'RATE_LIMIT') {
      if (liveStatus) liveStatus.textContent = 'Aspetta un attimo (al massimo una foto ogni 3 secondi).';
      return;
    }
    if (!b64) {
      if (liveStatus) liveStatus.textContent = 'Fotocamera non pronta.';
      return;
    }
    liveBusy = true;
    if (liveStatus) liveStatus.textContent = 'Sto guardando e preparo la risposta…';
    try {
      var headers = { 'Content-Type': 'application/json' };
      var tok = getToken();
      if (tok) headers.Authorization = 'Bearer ' + tok;
      var res = await fetch(API, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({
          tool: 'live',
          message: spokenQuestion || 'Cosa stai vedendo in questo momento? Dimmi la cosa più utile.',
          attachments: [{ name: 'live.jpg', type: 'image/jpeg', data: b64 }]
        })
      });
      var data = await res.json();
      if (res.status === 402 && window.AltraviaPiani) {
        stopLive();
        window.AltraviaPiani.showLimit(data && data.error);
        return;
      }
      if (res.ok && data && data.ok && data.reply) {
        if (liveReply) { liveReply.textContent = data.reply; liveReply.hidden = false; }
        if (liveStatus) liveStatus.textContent = 'Pronto per la prossima domanda.';
        if (window.AltraviaVoice) window.AltraviaVoice.read(data.reply, spokenQuestion || '');
        if (window.AltraviaPiani) window.AltraviaPiani.refresh();
      } else {
        if (liveStatus) liveStatus.textContent = (data && data.error && data.error.message) || 'Non riesco a rispondere adesso.';
      }
    } catch (_) {
      if (liveStatus) liveStatus.textContent = 'Errore di connessione. Riprova.';
    } finally {
      liveBusy = false;
    }
  }

  if (btnToolLive) btnToolLive.addEventListener('click', startLive);
  if (liveCloseBtn) liveCloseBtn.addEventListener('click', stopLive);

  var liveLookBtn = document.getElementById('live-look-btn');
  if (liveLookBtn) liveLookBtn.addEventListener('click', function () { askLive(''); });

  var liveRecActive = false;
  var liveRecCtl = null;
  var liveMicStream = null;
  function stopLiveMic() {
    liveRecActive = false;
    liveRecCtl = null;
    if (liveMicStream) { try { liveMicStream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {} liveMicStream = null; }
    if (liveAskBtn) liveAskBtn.textContent = '🎤 Chiedi a voce';
  }
  if (liveAskBtn) {
    liveAskBtn.addEventListener('click', function () {
      if (liveRecActive) {
        if (liveRecCtl && liveRecCtl.stop) { liveRecCtl.stop(true); return; }
        stopLiveMic();
        return;
      }
      var ua = navigator.userAgent || '';
      var ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      var R = window.AltraviaRecorder && window.AltraviaRecorder.supported() ? window.AltraviaRecorder : null;
      if ((ios || !SR) && R) {
        if (R.primeAudioContext) R.primeAudioContext();
        var micP = R.getMicStream ? R.getMicStream() : navigator.mediaDevices.getUserMedia({ audio: true });
        liveRecActive = true;
        liveAskBtn.textContent = '⏹️ Ferma e chiedi';
        if (liveStatus) liveStatus.textContent = '🎤 Ti ascolto… parla ora';
        micP.then(function (s) {
          if (!liveRecActive) { try { s.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {} return; }
          liveMicStream = s;
          liveRecCtl = {};
          return R.record(s, { control: liveRecCtl, cancel: function () { return !liveRecActive; } }).then(function (out) {
            stopLiveMic();
            if (!out || !out.blob || out.blob.size < 200 || (!out.spoke && !out.manual && out.meterUsed)) {
              if (liveStatus) liveStatus.textContent = 'Non ho sentito bene. Tocca di nuovo o usa «Cosa vedi?».';
              return;
            }
            if (liveStatus) liveStatus.textContent = 'Sto capendo la tua domanda…';
            return R.transcribe(out.blob, 'it').then(function (text) {
              if (text) askLive(text);
              else if (liveStatus) liveStatus.textContent = 'Non ho sentito bene. Tocca di nuovo o usa «Cosa vedi?».';
            }, function () {
              if (liveStatus) liveStatus.textContent = 'Non sono riuscita a capire la voce. Riprova o usa «Cosa vedi?».';
            });
          });
        }, function () {
          stopLiveMic();
          if (liveStatus) liveStatus.textContent = 'Microfono non disponibile. Usa «Cosa vedi?» oppure consenti il microfono.';
        });
        return;
      }
      if (!SR) {
        var q = prompt('Cosa vuoi chiedere su quello che stai inquadrando?');
        if (q !== null) askLive(q.trim());
        return;
      }
      var rec = new SR();
      rec.lang = 'it-IT';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      if (liveStatus) liveStatus.textContent = '🎤 Ti ascolto… parla ora';
      rec.onresult = function (ev) {
        var txt = ev.results && ev.results[0] && ev.results[0][0] ? ev.results[0][0].transcript : '';
        askLive(txt);
      };
      rec.onerror = function () {
        if (liveStatus) liveStatus.textContent = 'Non ho sentito bene. Tocca di nuovo o usa «Cosa vedi?».';
      };
      try { rec.start(); } catch (_) { askLive(''); }
    });
  }

  Array.prototype.forEach.call(document.querySelectorAll('[data-close="dlg-deadlines"], [data-close="dlg-image"], [data-close="dlg-ritocca"], [data-close="dlg-plan"]'), function (btn) {
    btn.addEventListener('click', function () {
      var id = btn.getAttribute('data-close');
      var el = id && document.getElementById(id);
      if (el) { try { el.close(); } catch (_) { el.removeAttribute('open'); } }
    });
  });

  window.AltraviaStrumenti = {
    getTool: function () { return activeTool; },
    setTool: setActiveTool,
    openDeadlines: openDeadlines
  };
  window.AltraviTools = { activate: function (id) { setActiveTool(id); } };
})();
