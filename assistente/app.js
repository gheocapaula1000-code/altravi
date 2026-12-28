/* Altravì Assistente — interfaccia */
(function () {
  'use strict';
  var E = window.assistantEngine;
  var $ = function (id) { return document.getElementById(id); };
  var APP_VERSION = '1.0.5';

  // ---------------- impostazioni (solo sul telefono) ----------------
  var KEY = 'altravi-assistente-impostazioni';
  var MAX_CONTACTS = 5;
  var settings = { familyName: '', familyPhone: '', contacts: [], speak: true, xl: true };
  try { var saved = JSON.parse(localStorage.getItem(KEY) || 'null'); if (saved) settings = Object.assign(settings, saved); } catch (e) {}
  function saveSettings() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) {} }
  function cleanContact(c) {
    return { name: String((c && c.name) || '').trim().slice(0, 40), role: String((c && c.role) || '').trim().slice(0, 20), phone: String((c && c.phone) || '').trim().slice(0, 25) };
  }
  // Rubrica familiari: migra il singolo contatto salvato nelle versioni 1.0.0 / 1.0.1
  (function migrateContacts() {
    var changed = false;
    if (!Array.isArray(settings.contacts)) { settings.contacts = []; changed = true; }
    settings.contacts = settings.contacts.filter(function (c) { return c && typeof c === 'object'; }).map(cleanContact);
    var oldName = String(settings.familyName || '').trim();
    var oldPhone = String(settings.familyPhone || '').trim();
    if (!settings.contacts.length && (oldName || oldPhone)) {
      settings.contacts.push({ name: oldName, role: '', phone: oldPhone });
      changed = true;
    }
    if (settings.contacts.length > MAX_CONTACTS) { settings.contacts = settings.contacts.slice(0, MAX_CONTACTS); changed = true; }
    if (changed) saveSettings();
  })();
  function contacts() { return settings.contacts.filter(function (c) { return c.name || c.phone; }); }
  function applySettings() { document.documentElement.classList.toggle('xl', !!settings.xl); }
  applySettings();

  function famName() { var c = contacts()[0]; return c ? c.name : (settings.familyName || '').trim(); }
  function famLabel() { return famName() || 'un familiare'; }

  function todayIso() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // ---------------- voce: lettura ad alta voce ----------------
  var synth = window.speechSynthesis;
  var currentSpeech = '';
  var italianVoice = null;
  // Voci "novelty" / robotiche di Apple: da evitare
  var NOVELTY = /\b(Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox)\b/i;
  var PREFERRED = /enhanced|premium|natural|neural|google italiano|federica|paola|alice|elsa|isabella/i;
  function voiceScore(v) {
    var name = String(v.name || '');
    var lang = String(v.lang || '').replace('_', '-');
    var score = 0;
    if (PREFERRED.test(name)) score += 1000;
    // ordine di preferenza tra le voci migliori
    var order = ['premium', 'enhanced', 'neural', 'natural', 'google italiano', 'federica', 'alice', 'elsa', 'isabella', 'paola'];
    for (var i = 0; i < order.length; i++) { if (name.toLowerCase().indexOf(order[i]) !== -1) { score += (order.length - i) * 10; break; } }
    if (v.default) score += 20;
    if (/^it-IT$/i.test(lang)) score += 10;
    if (v.localService) score += 1;
    return score;
  }
  function pickVoice() {
    if (!synth) return;
    var vs = synth.getVoices() || [];
    if (!vs.length) return;
    var it = vs.filter(function (v) { return /^it-IT$/i.test(String(v.lang || '').replace('_', '-')); });
    if (!it.length) it = vs.filter(function (v) { return /^it/i.test(String(v.lang || '')); });
    var good = it.filter(function (v) { return !NOVELTY.test(String(v.name || '')); });
    var pool = good.length ? good : it;
    if (!pool.length) { italianVoice = null; return; }
    var best = pool[0], bestScore = voiceScore(pool[0]);
    for (var i = 1; i < pool.length; i++) {
      var sc = voiceScore(pool[i]);
      if (sc > bestScore) { best = pool[i]; bestScore = sc; }
    }
    italianVoice = best;
  }
  if (synth) { pickVoice(); try { synth.addEventListener('voiceschanged', pickVoice); } catch (e) { synth.onvoiceschanged = pickVoice; } }
  function speak(text) {
    if (!synth || !text) return;
    currentSpeech = text;
    try {
      if (!italianVoice) pickVoice();
      synth.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'it-IT';
      if (italianVoice) u.voice = italianVoice;
      u.rate = 0.9;
      u.pitch = 1.0;
      synth.speak(u);
    } catch (e) {}
  }
  function stopSpeak() { if (synth) try { synth.cancel(); } catch (e) {} }

  function speakControls() {
    if (!synth) return '';
    return '<div class="speak" role="group" aria-label="Lettura ad alta voce">' +
      '<button type="button" class="btn btn-secondary" data-speak="play">🔊 Ascolta</button>' +
      '<button type="button" class="btn btn-secondary" data-speak="pause">⏸️ Pausa</button>' +
      '<button type="button" class="btn btn-secondary" data-speak="repeat">🔁 Ripeti</button></div>';
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-speak]');
    if (!b || !synth) return;
    var a = b.getAttribute('data-speak');
    try {
      if (a === 'play') { if (synth.paused) synth.resume(); else speak(currentSpeech); }
      else if (a === 'pause') { if (synth.speaking && !synth.paused) synth.pause(); else if (synth.paused) synth.resume(); }
      else if (a === 'repeat') speak(currentSpeech);
    } catch (e) {}
  });

  // ---------------- navigazione ----------------
  var screens = { home: 'screen-home', parla: 'screen-parla', foto: 'screen-foto', bonus: 'screen-bonus' };
  var current = 'home';
  function show(name, push) {
    if (name === 'screenshot') { name = 'foto'; screenshotMode = true; } else if (name === 'foto') { screenshotMode = false; }
    if (!screens[name]) name = 'home';
    stopSpeak();
    stopMic();
    Object.keys(screens).forEach(function (k) { $(screens[k]).hidden = (k !== name); });
    current = name;
    if (name === 'foto') updateFotoLead();
    if (push !== false) { try { history.pushState({ s: name }, '', '#' + name); } catch (e) {} }
    window.scrollTo(0, 0);
    var h = $(screens[name]).querySelector('h1');
    if (h && name !== 'home') { h.setAttribute('tabindex', '-1'); try { h.focus({ preventScroll: true }); } catch (e) {} }
  }
  window.addEventListener('popstate', function (e) {
    var s = (e.state && e.state.s) || (location.hash || '#home').slice(1);
    show(s, false);
  });
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-go]');
    if (!b) return;
    var go = b.getAttribute('data-go');
    if (go === 'bonus-start') { show('bonus'); resetWizard(); return; }
    show(go);
  });
  $('btn-home').addEventListener('click', function () { show('home'); });

  // ---------------- WhatsApp / email ----------------
  // Il messaggio salvato è neutro ("Ciao, ..."): il nome giusto viene messo per ogni familiare
  function neutralGreeting(text) {
    var t = String(text || '');
    var first = famName();
    if (first && t.indexOf('Ciao ' + first + ',') === 0) return 'Ciao,' + t.slice(('Ciao ' + first + ',').length);
    return t;
  }
  function greet(text, name) {
    var t = neutralGreeting(text);
    if (name && t.indexOf('Ciao,') === 0) return 'Ciao ' + name + ',' + t.slice(5);
    return t;
  }
  function contactTitle(c) {
    var n = c.name || 'familiare';
    return n + (c.role ? ' (' + c.role + ')' : '');
  }
  function waButtonsHtml(text) {
    var list = contacts();
    var html = '<div class="wa-group" data-wa-text="' + esc(neutralGreeting(text)) + '">';
    if (list.length === 0) {
      html += '<a class="btn btn-wa btn-block" href="' + esc(E.buildWhatsApp({ phone: '', text: greet(text, '') })) + '" target="_blank" rel="noopener">💬 Avvisa un familiare su WhatsApp</a>';
      html += '<button type="button" class="link-btn" data-open-settings>Salva i tuoi familiari per avvisarli con un tocco</button>';
    } else if (list.length === 1) {
      var c = list[0];
      html += '<a class="btn btn-wa btn-block" href="' + esc(E.buildWhatsApp({ phone: c.phone, text: greet(text, c.name) })) + '" target="_blank" rel="noopener">💬 ' + esc(c.name ? 'Avvisa ' + c.name + ' su WhatsApp' : 'Avvisa un familiare su WhatsApp') + '</a>';
      if (!c.phone) html += '<button type="button" class="link-btn" data-open-settings>Aggiungi il numero WhatsApp di ' + esc(c.name || 'questo familiare') + '</button>';
    } else {
      html += '<p class="wa-title">💬 Chi vuoi avvisare su WhatsApp?</p>';
      list.forEach(function (c) {
        html += '<a class="btn btn-wa btn-block" href="' + esc(E.buildWhatsApp({ phone: c.phone, text: greet(text, c.name) })) + '" target="_blank" rel="noopener">💬 Avvisa ' + esc(contactTitle(c)) + '</a>';
      });
    }
    html += '</div>';
    return html;
  }
  function waButton(text) { return waButtonsHtml(text); }
  function refreshWaGroups() {
    document.querySelectorAll('.wa-group').forEach(function (g) {
      var tmp = document.createElement('div');
      tmp.innerHTML = waButtonsHtml(g.getAttribute('data-wa-text') || '');
      g.replaceWith(tmp.firstChild);
    });
  }
  function mailButton(email) {
    var href = E.buildMailto(email || {});
    return '<a class="btn btn-mail btn-block" href="' + esc(href) + '">✉️ Apri email pronta da inviare</a>';
  }
  function genericFamilySummary(title) {
    return 'Ciao' + (famName() ? ' ' + famName() : '') + ', ti scrivo da Altravì. Ho bisogno di una mano con: ' + title + '. Grazie.';
  }

  // ---------------- PARLA ----------------
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var rec = null, listening = false;
  function setMicStatus(t) { $('mic-status').textContent = t; }
  function stopMic() {
    if (rec && listening) { try { rec.stop(); } catch (e) {} }
    listening = false;
    $('mic').classList.remove('listening');
  }
  $('mic').addEventListener('click', function () {
    if (!SR) {
      setMicStatus('Il microfono non è disponibile su questo telefono. Scrivi la domanda qui sotto.');
      $('q').focus();
      return;
    }
    if (listening) { stopMic(); setMicStatus('Tocca il microfono e parla'); return; }
    stopSpeak();
    try {
      rec = new SR();
      rec.lang = 'it-IT';
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;
      var finalText = '';
      rec.onstart = function () { listening = true; $('mic').classList.add('listening'); setMicStatus('Ti ascolto… parla pure'); $('heard').hidden = true; };
      rec.onresult = function (ev) {
        var txt = '';
        for (var i = 0; i < ev.results.length; i++) txt += ev.results[i][0].transcript;
        finalText = txt;
        $('heard').hidden = false; $('heard').textContent = '«' + txt + '»';
      };
      rec.onerror = function (ev) {
        listening = false; $('mic').classList.remove('listening');
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') setMicStatus('Il microfono non è permesso. Scrivi la domanda qui sotto.');
        else if (ev.error === 'no-speech') setMicStatus('Non ho sentito niente. Tocca di nuovo e parla.');
        else setMicStatus('Non riesco a usare il microfono adesso. Scrivi la domanda qui sotto.');
      };
      rec.onend = function () {
        listening = false; $('mic').classList.remove('listening');
        if (finalText.trim()) { setMicStatus('Ho sentito. Ecco la risposta:'); answer(finalText.trim()); }
        else if (/Ti ascolto/.test($('mic-status').textContent)) setMicStatus('Tocca il microfono e parla');
      };
      rec.start();
    } catch (e) {
      setMicStatus('Non riesco a usare il microfono adesso. Scrivi la domanda qui sotto.');
    }
  });
  if (!SR) setMicStatus('Scrivi la tua domanda qui sotto, oppure tocca una domanda veloce');

  $('btn-ask').addEventListener('click', function () {
    var v = $('q').value.trim();
    if (!v) { $('q').focus(); return; }
    answer(v);
  });
  $('q').addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('btn-ask').click(); } });
  document.querySelectorAll('.chip').forEach(function (c) {
    c.addEventListener('click', function () { var q = c.getAttribute('data-q'); $('q').value = q; answer(q); });
  });

  function answer(q) {
    E.answerQuestion(q, { familyName: famName(), today: todayIso() }).then(function (a) {
      var box = $('answer');
      var html = '';
      if (a.document) { box.innerHTML = renderDocument(a.document, 'parla'); box.hidden = false; afterResult(box, a.document.speech); return; }
      html += '<div class="rcard"><h2>' + esc(a.title) + '</h2>' + a.text.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</div>';
      html += '<div class="rcard"><h2>👣 Cosa fare adesso</h2><ol class="steps">' + a.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol></div>';
      html += speakControls();
      html += '<div class="next">';
      (a.links || []).forEach(function (l) { html += '<a class="btn btn-primary btn-block" href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.label) + ' ↗</a>'; });
      (a.actions || []).forEach(function (act) {
        if (act === 'foto') html += '<button type="button" class="btn btn-primary btn-block" data-go="foto">📷 Fotografa il documento o l\'SMS</button>';
        if (act === 'screenshot') html += '<button type="button" class="btn btn-secondary btn-block" data-go="screenshot">📸 Carica lo screenshot della schermata</button>';
        if (act === 'bonus') html += '<button type="button" class="btn btn-primary btn-block" data-go="bonus-start">🏛️ Controlla i tuoi bonus</button>';
        if (act === 'whatsapp') html += waButton(genericFamilySummary(a.title));
      });
      html += '<button type="button" class="btn btn-secondary btn-block" data-again="parla">🎙️ Fai un\'altra domanda</button>';
      html += '</div>';
      box.innerHTML = html;
      box.hidden = false;
      afterResult(box, a.speech);
    });
  }

  function afterResult(box, speech) {
    currentSpeech = speech || '';
    if (settings.speak && speech) speak(speech);
    setTimeout(function () { box.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
  }

  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-again]');
    if (!b) return;
    var w = b.getAttribute('data-again');
    if (w === 'parla') { $('answer').hidden = true; $('q').value = ''; $('heard').hidden = true; setMicStatus(SR ? 'Tocca il microfono e parla' : 'Scrivi la tua domanda qui sotto'); window.scrollTo(0, 0); }
    if (w === 'foto') { $('doc-result').hidden = true; $('progress').hidden = true; window.scrollTo(0, 0); }
    if (w === 'bonus') { resetWizard(); window.scrollTo(0, 0); }
  });

  // ---------------- FOTO / OCR ----------------
  var screenshotMode = false;
  function updateFotoLead() {
    $('foto-title').textContent = screenshotMode ? 'Carica lo screenshot della schermata' : 'Fotografa una lettera, bolletta o SMS';
    $('foto-lead').textContent = screenshotMode ? 'Scegli lo screenshot dalla galleria: ti spiego cosa c\'è scritto e dove premere.' : 'Scatta una foto oppure scegli un file. La leggo io e ti spiego tutto in parole semplici.';
  }

  function setProgress(pct, label) {
    pct = Math.max(0, Math.min(100, Math.round(pct)));
    $('bar-fill').style.width = pct + '%';
    $('bar').setAttribute('aria-valuenow', String(pct));
    $('progress-pct').textContent = pct + '%';
    if (label) $('progress-label').textContent = label;
  }

  var tessPromise = null;
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = src; s.async = true;
      s.onload = res; s.onerror = function () { rej(new Error('caricamento fallito')); };
      document.head.appendChild(s);
    });
  }
  function loadTesseract() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (!tessPromise) tessPromise = loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js').then(function () { return window.Tesseract; });
    return tessPromise;
  }

  function statusLabel(st) {
    if (/loading tesseract core|initializing tesseract|loading language|initializing api/.test(st)) return 'Preparo la lettura (solo la prima volta)…';
    if (/recognizing/.test(st)) return 'Sto leggendo il testo…';
    return 'Sto leggendo il documento…';
  }

  function ocrImage(src) {
    return loadTesseract().then(function (T) {
      return T.recognize(src, 'ita', {
        logger: function (m) {
          var base = /recognizing/.test(m.status) ? 30 : 5;
          var span = /recognizing/.test(m.status) ? 68 : 25;
          setProgress(base + (m.progress || 0) * span, statusLabel(m.status || ''));
        }
      });
    }).then(function (r) { return (r && r.data && r.data.text) || ''; });
  }

  // PDF: estrazione del testo direttamente nel telefono
  function pdfText(file) {
    setProgress(10, 'Apro il PDF…');
    return import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.min.mjs').then(function (pdfjs) {
      pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.worker.min.mjs';
      return file.arrayBuffer().then(function (buf) { return pdfjs.getDocument({ data: buf }).promise; }).then(function (pdf) {
        var pages = Math.min(pdf.numPages, 5), text = '', chain = Promise.resolve();
        for (var i = 1; i <= pages; i++) {
          (function (n) {
            chain = chain.then(function () { return pdf.getPage(n); }).then(function (p) { return p.getTextContent(); }).then(function (tc) {
              text += tc.items.map(function (it) { return it.str; }).join(' ') + '\n';
              setProgress(10 + (n / pages) * 80, 'Leggo la pagina ' + n + ' di ' + pages + '…');
            });
          })(i);
        }
        return chain.then(function () { return { text: text, pdf: pdf }; });
      });
    });
  }

  // se il PDF è una scansione senza testo, trasformo la prima pagina in immagine e uso la lettura foto
  function pdfFirstPageToImage(pdf) {
    return pdf.getPage(1).then(function (p) {
      var vp = p.getViewport({ scale: 2 });
      var c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
      return p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise.then(function () { return c; });
    });
  }

  function showPreview(src) {
    var img = $('preview');
    if (src) { img.src = src; img.hidden = false; } else { img.hidden = true; img.removeAttribute('src'); }
  }

  function startProgress(previewSrc) {
    $('doc-result').hidden = true;
    $('progress').hidden = false;
    showPreview(previewSrc);
    setProgress(2, 'Sto aprendo il documento…');
    $('progress').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function fail(msg, steps) {
    $('progress').hidden = true;
    var box = $('doc-result');
    box.innerHTML = '<div class="rcard light yellow"><span class="dot" aria-hidden="true"></span><div><strong>' + esc(msg) + '</strong></div></div>' +
      '<div class="rcard"><h2>👣 Cosa fare adesso</h2><ol class="steps">' + (steps || ['Riprova con una foto.', 'Oppure prova uno degli esempi qui sopra.']).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol></div>' +
      '<div class="next"><button type="button" class="btn btn-primary btn-block" data-again="foto">📷 Riprova con un\'altra foto</button>' + waButton(genericFamilySummary('un documento che non riesco a leggere')) + '</div>';
    box.hidden = false;
  }

  function finishText(text) {
    setProgress(100, 'Fatto!');
    return E.analyzeDocument(text, { familyName: famName(), today: todayIso() }).then(function (r) {
      r.rawText = text;
      setTimeout(function () {
        $('progress').hidden = true;
        var box = $('doc-result');
        box.innerHTML = renderDocument(r, 'foto');
        box.hidden = false;
        afterResult(box, r.speech);
      }, 250);
    });
  }

  function handleFile(file) {
    if (!file) return;
    var isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
    if (isPdf) {
      startProgress(null);
      pdfText(file).then(function (res) {
        if (res.text.replace(/\s/g, '').length >= 20) return finishText(res.text);
        setProgress(40, 'Il PDF è una scansione: leggo la pagina come una foto…');
        return pdfFirstPageToImage(res.pdf).then(function (c) { showPreview(c.toDataURL('image/png')); return ocrImage(c); }).then(finishText);
      }).catch(function () {
        fail('Non riesco a leggere questo PDF.', ['Fai uno screenshot della pagina del PDF.', 'Tocca "Scegli una foto o un PDF" e carica lo screenshot.', 'Oppure fotografa il foglio stampato.']);
      });
      return;
    }
    var url = URL.createObjectURL(file);
    startProgress(url);
    ocrImage(file).then(finishText).catch(function () {
      fail('Non riesco a leggere la foto adesso.', ['Controlla che ci sia connessione internet per la prima lettura.', 'Riprova con una foto più nitida.', 'Oppure prova uno degli esempi.']);
    });
  }

  $('file-camera').addEventListener('change', function (e) { handleFile(e.target.files[0]); e.target.value = ''; });
  $('file-pick').addEventListener('change', function (e) { handleFile(e.target.files[0]); e.target.value = ''; });
  document.querySelectorAll('.example').forEach(function (b) {
    b.addEventListener('click', function () {
      var name = b.getAttribute('data-example');
      var src = '/assistente/esempi/' + name + '.png';
      startProgress(src);
      ocrImage(src).then(finishText).catch(function () {
        fail('Non riesco a leggere l\'esempio adesso.', ['Controlla la connessione internet.', 'Riprova tra poco.']);
      });
    });
  });

  var LEVELS = {
    green: { icon: '🟢', label: 'Tutto regolare' },
    yellow: { icon: '🟡', label: 'Scadenza da ricordare' },
    red: { icon: '🔴', label: 'Attenzione' }
  };

  function renderDocument(r, from) {
    var L = LEVELS[r.level] || LEVELS.yellow;
    var redLabel = /truffa/i.test(r.title) ? 'Probabile truffa' : L.label;
    var html = '';
    html += '<div class="rcard"><h2>📄 Cos\'è</h2><p><strong>' + esc(r.title) + '</strong></p>' + r.whatIs.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</div>';
    html += '<div class="rcard light ' + esc(r.level) + '"><span class="dot" aria-hidden="true"></span><div><strong>' + L.icon + ' ' + esc(r.level === 'red' ? redLabel : L.label) + '</strong>' +
      (r.reasons && r.reasons.length ? '<ul>' + r.reasons.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') + '</div></div>';
    html += '<div class="rcard"><h2>👣 Cosa fare adesso</h2><ol class="steps">' + r.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol></div>';
    html += speakControls();
    html += '<div class="next">';
    html += mailButton(r.email);
    html += waButton(r.whatsappText || genericFamilySummary(r.title));
    html += '</div>';
    if (r.rawText) html += '<details class="details"><summary>Vedi o correggi il testo che ho letto</summary><textarea class="fix-text ocr-text" rows="6" aria-label="Testo del documento">' + esc(r.rawText) + '</textarea><button type="button" class="btn btn-secondary btn-block" data-reanalyze="1">Analizza di nuovo questo testo</button></details>';
    html += '<div class="next" style="margin-top:12px"><button type="button" class="btn btn-secondary btn-block" data-again="' + (from === 'parla' ? 'parla' : 'foto') + '">' + (from === 'parla' ? '🎙️ Fai un\'altra domanda' : '📷 Leggi un altro documento') + '</button><button type="button" class="btn btn-secondary btn-block" data-go="home">🏠 Torna all\'inizio</button></div>';
    return html;
  }

  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-reanalyze]');
    if (!b) return;
    var ta = b.parentNode.querySelector('.fix-text');
    var box = b.closest('.result');
    var from = box && box.id === 'answer' ? 'parla' : 'foto';
    E.analyzeDocument(ta ? ta.value : '', { familyName: famName(), today: todayIso() }).then(function (r) {
      r.rawText = ta ? ta.value : '';
      box.innerHTML = renderDocument(r, from);
      afterResult(box, r.speech);
    });
  });

  // ---------------- BONUS ----------------
  var profile = {};
  var wizStep = 1;
  function renderWizard() {
    document.querySelectorAll('.wiz').forEach(function (w) { w.hidden = (+w.getAttribute('data-step') !== wizStep); });
    $('wiz-step-label').textContent = 'Domanda ' + wizStep + ' di 4';
    $('wiz-bar').style.width = (wizStep * 25) + '%';
    $('wiz-back').hidden = wizStep === 1;
    $('bonus-wizard').hidden = false;
  }
  function resetWizard() { profile = {}; wizStep = 1; $('bonus-result').hidden = true; renderWizard(); }
  document.querySelectorAll('.choice').forEach(function (c) {
    c.addEventListener('click', function () {
      profile[c.getAttribute('data-k')] = c.getAttribute('data-v');
      if (wizStep < 4) { wizStep++; renderWizard(); }
      else showBonus();
    });
  });
  $('wiz-back').addEventListener('click', function () { if (wizStep > 1) { wizStep--; renderWizard(); } });

  function showBonus() {
    var list = E.filterBonus(profile);
    $('bonus-wizard').hidden = true;
    var html = '<div class="rcard"><h2>🎁 Bonus da controllare per te</h2><p>Ho trovato ' + list.length + ' ' + (list.length === 1 ? 'possibilità' : 'possibilità') + '. Sono indicazioni semplici: il diritto vero lo conferma l\'ente o il CAF.</p></div>';
    list.forEach(function (b) {
      html += '<div class="rcard bonus"><h2>' + esc(b.name) + '</h2><p>' + esc(b.desc) + '</p>' + (b.note ? '<p class="muted">' + esc(b.note) + '</p>' : '') + '<a href="' + esc(b.url) + '" target="_blank" rel="noopener">Apri la pagina ufficiale ↗</a></div>';
    });
    var speech = 'Ho trovato questi bonus da controllare: ' + list.map(function (b) { return b.name; }).join(', ') + '.';
    html += speakControls();
    html += '<div class="next">';
    html += '<a class="btn btn-primary btn-block" href="https://dirittiok.com/" target="_blank" rel="noopener">🔎 Controlla tutti i tuoi diritti su DirittiOk</a>';
    html += waButton('Ciao' + (famName() ? ' ' + famName() : '') + ', ti scrivo da Altravì. Ho controllato i bonus e risultano da verificare: ' + list.map(function (b) { return b.name; }).join(', ') + '. Mi aiuti a fare domanda?');
    html += '<button type="button" class="btn btn-secondary btn-block" data-again="bonus">🔄 Ricomincia il controllo bonus</button>';
    html += '</div>';
    var box = $('bonus-result');
    box.innerHTML = html;
    box.hidden = false;
    afterResult(box, speech);
  }

  // ---------------- IMPOSTAZIONI / RUBRICA FAMILIARI ----------------
  var dlg = $('settings');
  var editIndex = -1;
  var chosenRole = '';
  var pendingRemove = -1;

  function setRole(role) {
    chosenRole = role || '';
    var known = ['Figlio', 'Figlia', 'Parente', 'Caregiver'];
    var isOther = !!chosenRole && known.indexOf(chosenRole) === -1;
    document.querySelectorAll('#c-roles .role').forEach(function (b) {
      var r = b.getAttribute('data-role');
      b.setAttribute('aria-pressed', (r === chosenRole || (isOther && r === 'Altro')) ? 'true' : 'false');
    });
    var other = $('c-role-other');
    other.hidden = !(chosenRole === 'Altro' || isOther);
    other.value = isOther ? chosenRole : '';
  }
  function renderContacts() {
    var list = contacts();
    var box = $('contacts-list');
    if (!list.length) {
      box.innerHTML = '<p class="muted contacts-empty">Nessun familiare salvato. Tocca "Aggiungi un familiare".</p>';
    } else {
      box.innerHTML = list.map(function (c, i) {
        var html = '<div class="contact" data-i="' + i + '">' +
          '<div class="contact-info"><strong>' + esc(c.name || 'Senza nome') + '</strong>' +
          (c.role ? '<span class="contact-role">' + esc(c.role) + '</span>' : '') +
          '<span class="contact-phone">' + esc(c.phone || 'Numero mancante') + '</span></div>';
        if (pendingRemove === i) {
          html += '<p class="contact-confirm">Vuoi togliere ' + esc(c.name || 'questo familiare') + '?</p>' +
            '<div class="contact-actions"><button type="button" class="btn btn-danger btn-sm" data-c-remove-yes="' + i + '">Sì, togli</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-c-remove-no="1">No, tieni</button></div>';
        } else {
          html += '<div class="contact-actions"><button type="button" class="btn btn-secondary btn-sm" data-c-edit="' + i + '">Modifica</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-c-remove="' + i + '">Togli</button></div>';
        }
        return html + '</div>';
      }).join('');
    }
    var add = $('contact-add');
    add.hidden = list.length >= MAX_CONTACTS;
    if (list.length >= MAX_CONTACTS) {
      if (!$('contacts-max')) box.insertAdjacentHTML('beforeend', '<p class="muted" id="contacts-max">Hai salvato il massimo di 5 familiari.</p>');
    }
  }
  function openContactForm(i) {
    editIndex = (typeof i === 'number') ? i : -1;
    var c = editIndex >= 0 ? contacts()[editIndex] : { name: '', role: '', phone: '' };
    $('contact-form-title').textContent = editIndex >= 0 ? 'Modifica familiare' : 'Nuovo familiare';
    $('c-name').value = c.name || '';
    $('c-phone').value = c.phone || '';
    setRole(c.role || '');
    $('contact-msg').hidden = true;
    $('contact-form').hidden = false;
    $('contact-add').hidden = true;
    setTimeout(function () { try { $('c-name').focus({ preventScroll: true }); } catch (e) {} $('contact-form').scrollIntoView({ block: 'nearest' }); }, 30);
  }
  function closeContactForm() {
    $('contact-form').hidden = true;
    editIndex = -1;
    renderContacts();
  }
  function showContactMsg(t) { var m = $('contact-msg'); m.textContent = t; m.hidden = false; }

  function openSettings() {
    pendingRemove = -1;
    closeContactForm();
    $('opt-speak').checked = !!settings.speak;
    $('opt-xl').checked = !!settings.xl;
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  }
  function closeSettings() {
    settings.speak = $('opt-speak').checked;
    settings.xl = $('opt-xl').checked;
    saveSettings();
    applySettings();
    if (!settings.speak) stopSpeak();
    refreshWaGroups();
    if (dlg.close) dlg.close(); else dlg.removeAttribute('open');
  }
  $('btn-settings').addEventListener('click', function () { renderReminderSetting(); openSettings(); });
  $('settings-close').addEventListener('click', closeSettings);
  dlg.addEventListener('close', function () { refreshWaGroups(); });
  document.addEventListener('click', function (ev) { if (ev.target.closest('[data-open-settings]')) { renderReminderSetting(); openSettings(); } });

  $('contact-add').addEventListener('click', function () { if (contacts().length < MAX_CONTACTS) openContactForm(-1); });
  $('contact-cancel').addEventListener('click', closeContactForm);
  $('c-roles').addEventListener('click', function (ev) {
    var b = ev.target.closest('.role');
    if (!b) return;
    var r = b.getAttribute('data-role');
    setRole(chosenRole === r ? '' : r);
    if (r === 'Altro') setTimeout(function () { $('c-role-other').focus(); }, 30);
  });
  $('contact-save').addEventListener('click', function () {
    var name = $('c-name').value.trim().slice(0, 40);
    var phone = $('c-phone').value.trim().slice(0, 25);
    var role = chosenRole === 'Altro' ? $('c-role-other').value.trim().slice(0, 20) : chosenRole;
    if (!name) { showContactMsg('Scrivi il nome del familiare.'); $('c-name').focus(); return; }
    if (phone.replace(/\D/g, '').length < 6) { showContactMsg('Scrivi il numero WhatsApp del familiare.'); $('c-phone').focus(); return; }
    var c = { name: name, role: role || '', phone: phone };
    if (editIndex >= 0) settings.contacts[editIndex] = c;
    else {
      if (settings.contacts.length >= MAX_CONTACTS) { showContactMsg('Puoi salvare al massimo 5 familiari.'); return; }
      settings.contacts.push(c);
    }
    settings.familyName = settings.contacts[0] ? settings.contacts[0].name : '';
    settings.familyPhone = settings.contacts[0] ? settings.contacts[0].phone : '';
    saveSettings();
    closeContactForm();
    refreshWaGroups();
  });
  $('contacts-list').addEventListener('click', function (ev) {
    var t = ev.target.closest('button');
    if (!t) return;
    if (t.hasAttribute('data-c-edit')) { pendingRemove = -1; openContactForm(+t.getAttribute('data-c-edit')); return; }
    if (t.hasAttribute('data-c-remove')) { pendingRemove = +t.getAttribute('data-c-remove'); renderContacts(); return; }
    if (t.hasAttribute('data-c-remove-no')) { pendingRemove = -1; renderContacts(); return; }
    if (t.hasAttribute('data-c-remove-yes')) {
      var i = +t.getAttribute('data-c-remove-yes');
      settings.contacts.splice(i, 1);
      settings.familyName = settings.contacts[0] ? settings.contacts[0].name : '';
      settings.familyPhone = settings.contacts[0] ? settings.contacts[0].phone : '';
      pendingRemove = -1;
      saveSettings();
      renderContacts();
      refreshWaGroups();
    }
  });
  ['opt-speak', 'opt-xl'].forEach(function (id) {
    $(id).addEventListener('change', function () {
      settings.speak = $('opt-speak').checked;
      settings.xl = $('opt-xl').checked;
      saveSettings();
      applySettings();
      if (!settings.speak) stopSpeak();
    });
  });


  // ---------------- STO BENE (check-in giornaliero) ----------------
  var CHECKIN_KEY = 'altravi-assistente-stobene';
  var checkinHistory = [];
  try { var ch = JSON.parse(localStorage.getItem(CHECKIN_KEY) || '[]'); if (Array.isArray(ch)) checkinHistory = ch.filter(function (x) { return x && /^\d{4}-\d{2}-\d{2}$/.test(x.date); }); } catch (e) {}
  function saveCheckins() { try { localStorage.setItem(CHECKIN_KEY, JSON.stringify(checkinHistory)); } catch (e) {} }
  function nowHM() { var d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function pruneCheckins() {
    var limit = new Date(); limit.setDate(limit.getDate() - 6);
    var min = limit.getFullYear() + '-' + String(limit.getMonth() + 1).padStart(2, '0') + '-' + String(limit.getDate()).padStart(2, '0');
    var before = checkinHistory.length;
    checkinHistory = checkinHistory.filter(function (x) { return x.date >= min && x.date <= todayIso(); });
    checkinHistory.sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    if (checkinHistory.length !== before) saveCheckins();
  }
  function todayCheckin() { var t = todayIso(); for (var i = 0; i < checkinHistory.length; i++) if (checkinHistory[i].date === t) return checkinHistory[i]; return null; }
  function reminderTime() { return /^\d{2}:\d{2}$/.test(settings.reminder || '') ? settings.reminder : '10:00'; }
  function shortDate(iso) { var p = iso.split('-'); return p[2] + '/' + p[1]; }
  function checkinMessage(time) { return 'Ciao, ti scrivo da Altravì: oggi alle ' + time + ' tutto a posto, sto bene.'; }

  function renderCheckin(showWa) {
    pruneCheckins();
    var today = todayCheckin();
    var btn = $('btn-stobene'), done = $('checkin-done'), late = $('checkin-late');
    if (!today) {
      btn.hidden = false;
      done.hidden = true;
      late.hidden = !(nowHM() >= reminderTime());
      btn.classList.toggle('late', !late.hidden);
      return;
    }
    btn.hidden = true;
    done.hidden = false;
    $('checkin-ok-text').textContent = 'Oggi stai bene · confermato alle ' + today.time;
    var wa = $('checkin-wa');
    if (showWa || !wa.innerHTML) { wa.innerHTML = waButtonsHtml(checkinMessage(today.time)); wa.hidden = false; $('checkin-reopen').hidden = true; }
    var prev = checkinHistory.filter(function (x) { return x.date !== today.date; }).slice(0, 6);
    $('checkin-history').textContent = prev.length ? 'Ultimi check-in salvati sul telefono: ' + prev.map(function (x) { return shortDate(x.date) + ' alle ' + x.time; }).join(' · ') : 'I check-in restano salvati solo sul tuo telefono.';
  }
  function hideCheckinWa() {
    if (todayCheckin() && !$('checkin-done').hidden) { $('checkin-wa').hidden = true; $('checkin-reopen').hidden = false; }
  }
  $('btn-stobene').addEventListener('click', function () {
    if (!todayCheckin()) {
      checkinHistory.push({ date: todayIso(), time: nowHM() });
      saveCheckins();
    }
    $('checkin-wa').innerHTML = '';
    renderCheckin(true);
    if (settings.speak) speak('Perfetto, ho segnato che oggi stai bene.');
    setTimeout(function () { $('checkin-done').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, 60);
  });
  $('checkin-reopen').addEventListener('click', function () {
    $('checkin-wa').hidden = false;
    $('checkin-reopen').hidden = true;
  });
  // quando si tocca un bottone WhatsApp del check-in, al ritorno si può riaprire l'elenco per un altro familiare
  $('checkin-wa').addEventListener('click', function (ev) { if (ev.target.closest('a.btn-wa')) setTimeout(hideCheckinWa, 800); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) renderCheckin(false); });
  window.addEventListener('pageshow', function () { renderCheckin(false); });
  setInterval(function () { renderCheckin(false); }, 60 * 1000);

  function renderReminderSetting() {
    var t = reminderTime();
    $('reminder-time').value = t;
    document.querySelectorAll('#reminder-quick .role').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-time') === t ? 'true' : 'false'); });
  }
  function setReminder(t) {
    if (!/^\d{2}:\d{2}$/.test(t || '')) return;
    settings.reminder = t;
    saveSettings();
    renderReminderSetting();
    renderCheckin(false);
  }
  $('reminder-quick').addEventListener('click', function (ev) { var b = ev.target.closest('[data-time]'); if (b) setReminder(b.getAttribute('data-time')); });
  $('reminder-time').addEventListener('change', function () { setReminder($('reminder-time').value); });
  renderCheckin(false);

  // ---------------- INSTALLAZIONE ----------------
  var deferredPrompt = null;
  var installBox = $('install');
  function isStandalone() { return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true; }
  var dismissed = false;
  try { dismissed = localStorage.getItem('altravi-assistente-install-no') === '1'; } catch (e) {}
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    if (isStandalone() || dismissed) return;
    installBox.hidden = false; $('install-android').hidden = false; $('install-ios').hidden = true;
  });
  $('btn-install').addEventListener('click', function () {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then(function () { deferredPrompt = null; installBox.hidden = true; }).catch(function () {});
  });
  window.addEventListener('appinstalled', function () { installBox.hidden = true; });
  $('install-close').addEventListener('click', function () { installBox.hidden = true; try { localStorage.setItem('altravi-assistente-install-no', '1'); } catch (e) {} });
  var ua = navigator.userAgent || '';
  var isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIOS && !isStandalone() && !dismissed) { installBox.hidden = false; $('install-ios').hidden = false; $('install-android').hidden = true; }

  // ---------------- SERVICE WORKER + aggiornamenti ----------------
  var waitingWorker = null;
  if ('serviceWorker' in navigator) {
    var hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (hadController && !window.__altraviAssistReload) { window.__altraviAssistReload = true; location.reload(); }
    });
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/assistente/sw.js', { scope: '/assistente/' }).then(function (reg) {
        if (reg.waiting && navigator.serviceWorker.controller) { waitingWorker = reg.waiting; $('upd').hidden = false; }
        reg.addEventListener('updatefound', function () {
          var nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', function () {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) { waitingWorker = nw; $('upd').hidden = false; }
          });
        });
        setInterval(function () { reg.update().catch(function () {}); }, 30 * 60 * 1000);
      }).catch(function () {});
    });
  }
  $('upd-btn').addEventListener('click', function () {
    if (waitingWorker) { try { waitingWorker.postMessage({ type: 'SKIP_WAITING' }); } catch (e) {} }
    setTimeout(function () { location.reload(); }, 1200);
  });

  // ---------------- TRASCINA PER AGGIORNARE ----------------
  (function () {
    var ptr = $('ptr');
    var label = ptr.querySelector('.ptr-label');
    var startY = 0, dist = 0, pulling = false, threshold = 80;
    function atTop() { return (window.scrollY || document.documentElement.scrollTop || 0) <= 0; }
    document.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1 || !atTop() || dlg.open) { pulling = false; return; }
      startY = e.touches[0].clientY; dist = 0; pulling = true;
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (!pulling) return;
      dist = e.touches[0].clientY - startY;
      if (dist <= 0 || !atTop()) { ptr.classList.remove('show'); return; }
      if (e.cancelable) e.preventDefault();
      ptr.classList.add('show');
      ptr.style.transform = 'translate(-50%,' + Math.min(dist * 0.5, 64) + 'px)';
      label.textContent = dist >= threshold ? 'Rilascia per aggiornare' : 'Trascina verso il basso per aggiornare';
    }, { passive: false });
    function end() {
      if (!pulling) return;
      pulling = false;
      ptr.style.transform = '';
      if (dist >= threshold && atTop()) {
        ptr.classList.add('show', 'loading');
        label.textContent = 'Aggiornamento…';
        setTimeout(function () { location.reload(); }, 350);
      } else ptr.classList.remove('show');
      dist = 0;
    }
    document.addEventListener('touchend', end, { passive: true });
    document.addEventListener('touchcancel', function () { pulling = false; ptr.classList.remove('show'); ptr.style.transform = ''; }, { passive: true });
  })();

  // apri la schermata indicata nell'indirizzo
  var initial = (location.hash || '').slice(1);
  try { history.replaceState({ s: 'home' }, '', location.pathname + location.search); } catch (e) {}
  if (initial && (screens[initial] || initial === 'screenshot')) show(initial);
  window.__altraviAssistente = { version: APP_VERSION };
})();
