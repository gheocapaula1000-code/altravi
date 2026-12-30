/* Altravì Assistente 1.1.4 — Piano Completo, Gratis/Base, Controllo truffe, Buongiorno, Modalità facile, Vista Famiglia */
(function () {
  'use strict';

  var B = window.__altraviBridge;
  if (!B) return;

  var $ = function (id) { return document.getElementById(id); };
  var esc = B.esc;

  // ---------------- Chiavi locali ----------------
  var EASY_KEY = 'altravi-assistente-easy-mode';
  var PLAN_KEY = 'altravi-assistente-plan-cache';
  var VOICE_PREF_KEY = 'altravi-assistente-natural-voice';
  var BUONGIORNO_KEY = 'altravi-assistente-buongiorno-day';
  var SCAM_LOG_KEY = 'altravi-assistente-scam-alerts';
  var FAMILY_CONSENT_KEY = 'altravi-assistente-family-consent';
  var WA_CONSENT_KEY = 'altravi-assistente-wa-consent';
  var MEDS_KEY = 'altravi-assistente-medicine';
  var MEDS_TAKEN_KEY = 'altravi-assistente-medicine-prese';
  var DUE_KEY = 'altravi-assistente-scadenze';
  var CHECKIN_KEY = 'altravi-assistente-stobene';

  function loadJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }
  function saveJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  function cleanPhone(raw) {
    var d = String(raw || '').replace(/[^\d+]/g, '');
    if (d.indexOf('00') === 0) d = '+' + d.slice(2);
    if (d.indexOf('+') === 0) d = d.slice(1);
    if (/^3\d{8,9}$/.test(d)) d = '39' + d;
    return d;
  }

  function waLink(phone, text) {
    var num = cleanPhone(phone);
    var encoded = encodeURIComponent(String(text || '').trim());
    return num ? ('https://wa.me/' + num + '?text=' + encoded) : ('https://wa.me/?text=' + encoded);
  }

  function trustedContacts(limit) {
    var list = (B.contacts ? B.contacts() : []).filter(function (c) { return c && (c.phone || c.name); });
    return list.slice(0, limit || 3);
  }

  // ---------------- Stato piano (sincronizzato con assistente-plan) ----------------
  var salesLiveNow = false;
  var planState = loadJson(PLAN_KEY, {
    plan: 'free',
    planLabel: 'Gratis',
    usage: { requestsUsed: 0, requestsLimit: 5, voiceSecondsUsed: 0, voiceLimitSeconds: 0, whatsappSent: 0, whatsappLimit: 0 },
    memberCount: 1,
    maxMembers: 1,
    inviteCode: null,
    whatsappCloudEnabled: false,
    stripeTestModeOnly: true
  });

  function isCompleto() { return planState.plan === 'completo'; }
  function naturalVoiceWanted() {
    var v = localStorage.getItem(VOICE_PREF_KEY);
    return v === null ? true : v === '1';
  }

  function refreshPlanFromServer() {
    return B.coreCall('assistente-plan', { action: 'status' }, 15000).then(function (data) {
      if (data && data.ok) {
        planState = {
          plan: data.plan || 'free',
          planLabel: data.planLabel || (data.plan === 'completo' ? 'Completo' : data.plan === 'base' ? 'Base' : 'Gratis'),
          usage: data.usage || planState.usage,
          memberCount: data.memberCount || 1,
          maxMembers: data.maxMembers || (data.plan === 'completo' ? 2 : 1),
          inviteCode: data.inviteCode || null,
          whatsappCloudEnabled: !!data.whatsappCloudEnabled,
          stripeTestModeOnly: true,
          warnings: data.warnings || [],
          chat: data.chat || null,
          isOwner: data.isOwner !== false
        };
        salesLiveNow = data.salesLive === true;
        saveJson(PLAN_KEY, planState);
        renderPlanScreen();
        updateMultiPhotoHint();
      }
      return planState;
    }).catch(function () {
      renderPlanScreen();
      updateMultiPhotoHint();
      return planState;
    });
  }

  // ---------------- Voce naturale ElevenLabs con cache riascolti + fallback telefono ----------------
  var audioCache = {};
  var activeAudio = null;

  function stopNaturalVoice() {
    if (activeAudio) {
      try { activeAudio.pause(); activeAudio.currentTime = 0; } catch (e) {}
      activeAudio = null;
    }
  }

  window.__altraviNaturalVoice = {
    isActive: function () { return false; }, // voce naturale ElevenLabs spenta finché i piani a pagamento non sono pronti
    stop: stopNaturalVoice,
    speak: function (text, fallbackFn) {
      var clean = String(text || '').trim();
      if (!clean) return false;
      stopNaturalVoice();

      if (audioCache[clean]) {
        try {
          activeAudio = new Audio(audioCache[clean]);
          activeAudio.play().catch(function () { if (fallbackFn) fallbackFn(); });
          return true;
        } catch (e) {
          if (fallbackFn) fallbackFn();
          return false;
        }
      }

      B.coreCall('assistente-voice', { text: clean }, 25000).then(function (res) {
        if (res && res.usage) {
          planState.usage = Object.assign({}, planState.usage, {
            voiceSecondsUsed: res.usage.voiceSecondsUsed,
            voiceLimitSeconds: res.usage.voiceLimitSeconds
          });
          saveJson(PLAN_KEY, planState);
        }
        if (res && res.fallbackToPhoneVoice) {
          showVoiceBanner(res.notice || 'Hai usato i 15 minuti di voce naturale di questo mese: continuo con la voce gratuita del telefono.');
          if (fallbackFn) fallbackFn();
          return;
        }
        if (res && res.warning) showVoiceBanner(res.warning);
        if (res && res.audioBase64) {
          var src = 'data:' + (res.mimeType || 'audio/mpeg') + ';base64,' + res.audioBase64;
          audioCache[clean] = src;
          activeAudio = new Audio(src);
          activeAudio.play().catch(function () { if (fallbackFn) fallbackFn(); });
        } else {
          if (fallbackFn) fallbackFn();
        }
      }).catch(function () {
        if (fallbackFn) fallbackFn();
      });
      return true;
    }
  };

  function showVoiceBanner(msg) {
    var el = $('voice-notice');
    if (!el || !msg) return;
    el.textContent = msg;
    el.hidden = false;
  }

  // ---------------- 1. MODALITÀ FACILE (3 tasti grandi + testo grandissimo) ----------------
  function applyEasyMode(on) {
    document.documentElement.classList.toggle('easy-mode', !!on);
    try { localStorage.setItem(EASY_KEY, on ? '1' : '0'); } catch (e) {}
    var panel = $('easy-mode-panel');
    var normal = $('home-normal-content');
    var toggleBtn = $('btn-easy-toggle');
    var optEasy = $('opt-easy');
    if (panel) panel.hidden = !on;
    if (normal) normal.hidden = !!on;
    if (toggleBtn) {
      toggleBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      toggleBtn.textContent = on ? 'Mostra tutto' : 'Modalità facile (3 tasti)';
    }
    if (optEasy) optEasy.checked = !!on;
  }

  var initialEasy = localStorage.getItem(EASY_KEY) === '1';
  applyEasyMode(initialEasy);

  var easyToggle = $('btn-easy-toggle');
  if (easyToggle) {
    easyToggle.addEventListener('click', function () {
      applyEasyMode(!document.documentElement.classList.contains('easy-mode'));
    });
  }
  var easyExit = $('btn-easy-exit');
  if (easyExit) {
    easyExit.addEventListener('click', function () { applyEasyMode(false); });
  }
  var optEasy = $('opt-easy');
  if (optEasy) {
    optEasy.addEventListener('change', function () { applyEasyMode(!!optEasy.checked); });
  }

  // ---------------- 2. BUONGIORNO PROATTIVO (promemoria oggi: medicine, scadenze, Sto bene) ----------------
  function buildBuongiorno() {
    var hour = new Date().getHours();
    var saluto = hour < 13 ? 'Buongiorno' : (hour < 18 ? 'Buon pomeriggio' : 'Buonasera');
    var today = B.todayIso();
    var meds = loadJson(MEDS_KEY, []);
    var takenMap = loadJson(MEDS_TAKEN_KEY, {});
    var takenToday = takenMap[today] || {};
    var medsLeft = Array.isArray(meds) ? meds.filter(function (m) { return m && !takenToday[m.id]; }) : [];

    var dues = loadJson(DUE_KEY, []);
    var openDues = Array.isArray(dues) ? dues.filter(function (d) { return d && !d.done; }) : [];
    var dueToday = openDues.filter(function (d) { return d.dateIso && d.dateIso <= today; });
    var dueSoon = openDues.filter(function (d) {
      if (!d.dateIso) return false;
      var diff = Math.round((new Date(d.dateIso + 'T00:00:00') - new Date(today + 'T00:00:00')) / 86400000);
      return diff > 0 && diff <= 3;
    });

    var checkin = loadJson(CHECKIN_KEY, {});
    var checkedToday = !!(checkin && checkin.lastDate === today);

    var bullets = [];
    var speechParts = [saluto + '!'];
    if (medsLeft.length) {
      var names = medsLeft.slice(0, 3).map(function (m) { return m.name + (m.time ? ' alle ' + m.time : ''); }).join(', ');
      bullets.push('💊 Medicine da prendere oggi: ' + names);
      speechParts.push('Oggi hai ' + medsLeft.length + (medsLeft.length === 1 ? ' medicina da prendere: ' : ' medicine da prendere: ') + names + '.');
    } else if (Array.isArray(meds) && meds.length) {
      bullets.push('💊 Tutte le medicine di oggi sono già segnate.');
    }
    if (dueToday.length) {
      bullets.push('📅 Scadenze o appuntamenti di oggi: ' + dueToday.slice(0, 2).map(function (d) { return d.title; }).join(', '));
      speechParts.push('Ricorda per oggi: ' + dueToday.slice(0, 2).map(function (d) { return d.title; }).join(', ') + '.');
    } else if (dueSoon.length) {
      bullets.push('📅 Nei prossimi giorni: ' + dueSoon[0].title + ' (' + dueSoon[0].dateIso + ')');
      speechParts.push('Nei prossimi giorni hai: ' + dueSoon[0].title + '.');
    }
    if (!checkedToday) {
      bullets.push('💚 Ricorda di toccare «Sto bene» per tranquillizzare i tuoi familiari.');
      speechParts.push('Quando vuoi, tocca il tasto Sto bene per tranquillizzare la famiglia.');
    }
    if (speechParts.length === 1) {
      bullets.push('✨ Oggi non hai scadenze urgenti. Se ricevi una lettera o un messaggio strano, controlliamolo insieme.');
      speechParts.push('Oggi non hai scadenze urgenti. Se arriva una lettera o un messaggio strano, controlliamolo insieme.');
    }

    return { title: saluto + '!', bullets: bullets, speech: speechParts.join(' ') };
  }

  function renderBuongiorno() {
    var card = $('buongiorno-card');
    if (!card) return;
    var info = buildBuongiorno();
    var titleEl = $('buongiorno-title');
    var listEl = $('buongiorno-list');
    if (titleEl) titleEl.textContent = info.title;
    if (listEl) {
      listEl.innerHTML = info.bullets.map(function (b) { return '<li>' + esc(b) + '</li>'; }).join('');
    }
    card.hidden = false;

    var speakBtn = $('btn-buongiorno-speak');
    if (speakBtn && !speakBtn._bound) {
      speakBtn._bound = true;
      speakBtn.addEventListener('click', function () {
        B.speak(buildBuongiorno().speech, false);
      });
    }

    // Lettura automatica una sola volta al giorno all'apertura (se lettura vocale attiva)
    var today = B.todayIso();
    if (B.settings && B.settings.speak && localStorage.getItem(BUONGIORNO_KEY) !== today) {
      try { localStorage.setItem(BUONGIORNO_KEY, today); } catch (e) {}
      setTimeout(function () {
        if (document.visibilityState !== 'hidden') {
          B.speak(info.speech, true);
        }
      }, 900);
    }
  }
  renderBuongiorno();

  // ---------------- 3. CONTROLLO TRUFFE DEDICATO (sempre gratis, semaforo + Chiedi a un familiare) ----------------
  function saveScamAlert(level, summary) {
    var list = loadJson(SCAM_LOG_KEY, []);
    if (!Array.isArray(list)) list = [];
    list.unshift({
      at: new Date().toISOString(),
      level: level,
      summary: String(summary || '').slice(0, 140)
    });
    saveJson(SCAM_LOG_KEY, list.slice(0, 10));
    syncFamilySnapshotIfConsented();
  }

  function renderScamResult(res) {
    var box = $('truffa-result');
    if (!box) return;
    var level = res.level || 'yellow';
    var badgeText = level === 'red'
      ? '🔴 È una truffa, non rispondere'
      : (level === 'green' ? '🟢 Sembra a posto' : '🟡 Attenzione');
    var badgeClass = level === 'red' ? 'semaforo-red' : (level === 'green' ? 'semaforo-green' : 'semaforo-yellow');
    var title = res.title || badgeText;
    var whatIs = Array.isArray(res.whatIs) ? res.whatIs : [String(res.whatIs || '')].filter(Boolean);
    var reasons = Array.isArray(res.reasons) ? res.reasons : [];
    var steps = Array.isArray(res.steps) ? res.steps : [];

    var family = trustedContacts(3);
    var waSummary = 'Ciao, puoi dare un\'occhiata a questo messaggio che ho ricevuto? Altravì dice: ' + badgeText + ' — ' + title + '. ' + (whatIs[0] || '');
    var familyHtml = '';
    if (family.length) {
      familyHtml = family.map(function (c) {
        return '<a class="btn btn-wa btn-block" target="_blank" rel="noopener" href="' + esc(waLink(c.phone, waSummary)) + '">💬 Chiedi a ' + esc(c.name || 'un familiare') + ' su WhatsApp</a>';
      }).join('');
    } else {
      familyHtml = '<a class="btn btn-wa btn-block" target="_blank" rel="noopener" href="' + esc(waLink('', waSummary)) + '">💬 Chiedi a un familiare su WhatsApp</a>';
    }

    box.innerHTML =
      '<div class="semaforo ' + badgeClass + '">' + esc(badgeText) + '</div>' +
      '<h2>' + esc(title) + '</h2>' +
      (whatIs.length ? '<p>' + esc(whatIs.join(' ')) + '</p>' : '') +
      (reasons.length ? '<h3>Perché</h3><ul class="steps">' + reasons.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') +
      (steps.length ? '<h3>Cosa fare adesso</h3><ol class="steps">' + steps.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>' : '') +
      '<div class="next">' + familyHtml + '</div>' +
      '<p class="privacy">ℹ️ Controllo informativo gratuito: non sostituisce banca, poste o forze dell\'ordine. Nel dubbio non cliccare e non dare codici.</p>';
    box.hidden = false;
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });

    if (level === 'red' || level === 'yellow') {
      saveScamAlert(level, title);
    }
    if (B.settings && B.settings.speak) {
      B.speak((res.speech || (badgeText + '. ' + title + '. ' + (steps[0] || ''))), false);
    }
  }

  function localScamFallback(text) {
    var t = String(text || '').toLowerCase();
    var redHit = /(spid|pin|otp|codice|iban|carta bloccata|conto bloccato|pacco fermo|poste|inps|agenzia delle entrate|bit\.ly|tinyurl|clicca qui|urgente|entro 24 ore|mamma ho rotto il telefono|nuovo numero)/i.test(t);
    var linkHit = /https?:\/\/|www\.|\.[a-z]{2,4}\//i.test(t);
    if (redHit) {
      return {
        level: 'red',
        title: 'Molto probabilmente è una truffa',
        whatIs: ['Questo messaggio usa frasi tipiche delle truffe per metterti fretta o chiederti dati e soldi.'],
        reasons: ['Contiene richieste urgenti, link sospetti o richieste di codici/soldi.'],
        steps: ['Non rispondere e non cliccare nessun link.', 'Non dare mai PIN, codici OTP o password.', 'Se riguarda banca, Poste o un figlio, chiama tu il numero vero.']
      };
    }
    if (linkHit) {
      return {
        level: 'yellow',
        title: 'Fai attenzione prima di cliccare',
        whatIs: ['Il messaggio contiene un link esterno: meglio verificare prima con un familiare.'],
        reasons: ['Un messaggio con link può portare a un sito falso.'],
        steps: ['Non inserire dati personali.', 'Chiedi prima a un familiare con il tasto WhatsApp qui sotto.']
      };
    }
    return {
      level: 'green',
      title: 'Non vedo segnali tipici di truffa',
      whatIs: ['Nel testo non compaiono richieste di soldi, codici o link sospetti.'],
      reasons: ['Nessuna richiesta urgente o link strano rilevato.'],
      steps: ['Se comunque non riconosci chi scrive, chiedi conferma a un familiare.']
    };
  }

  var btnCheckScam = $('btn-truffa-check');
  if (btnCheckScam) {
    btnCheckScam.addEventListener('click', function () {
      var text = ($('truffa-text') ? $('truffa-text').value : '').trim();
      var msg = $('truffa-msg');
      if (!text) {
        if (msg) { msg.textContent = 'Incolla qui il testo del messaggio, oppure carica uno screenshot qui sotto.'; msg.hidden = false; }
        return;
      }
      if (msg) msg.hidden = true;
      btnCheckScam.disabled = true;
      btnCheckScam.textContent = 'Sto controllando…';
      B.coreCall('assistente-analyze-document', { action: 'scam', scamCheck: true, text: text, source: 'sms' }, 30000).then(function (data) {
        renderScamResult({
          level: data.level,
          title: data.title,
          whatIs: data.whatIs,
          reasons: data.redFlags || data.reasons,
          steps: data.steps,
          speech: data.speech
        });
      }).catch(function () {
        renderScamResult(localScamFallback(text));
      }).finally(function () {
        btnCheckScam.disabled = false;
        btnCheckScam.textContent = '🛡️ Controlla se è una truffa (gratis)';
      });
    });
  }

  var scamFile = $('truffa-file');
  if (scamFile) {
    scamFile.addEventListener('change', function () {
      var f = scamFile.files && scamFile.files[0];
      if (!f) return;
      var msg = $('truffa-msg');
      if (msg) { msg.textContent = 'Sto controllando lo screenshot…'; msg.hidden = false; }
      B.compressImage(f, 1280, 0.82).then(function (img) {
        return B.coreCall('assistente-analyze-document', { action: 'scam', scamCheck: true, imageBase64: img.base64, mimeType: img.mimeType, source: 'screenshot' }, 35000);
      }).then(function (data) {
        if (msg) msg.hidden = true;
        renderScamResult({
          level: data.level,
          title: data.title,
          whatIs: data.whatIs,
          reasons: data.redFlags || data.reasons,
          steps: data.steps,
          speech: data.speech
        });
      }).catch(function () {
        if (msg) { msg.textContent = 'Servizio online non raggiungibile: incolla il testo del messaggio qui sopra per il controllo sul telefono.'; msg.hidden = false; }
      }).finally(function () { scamFile.value = ''; });
    });
  }

  // ---------------- 4. MULTI-FOTO (fino a 3 foto per documento — Piano Completo) ----------------
  function updateMultiPhotoHint() {
    var hint = $('multi-photo-hint');
    if (!hint) return;
    hint.textContent = 'Puoi caricare fino a 3 foto insieme per lo stesso documento.';
  }
  updateMultiPhotoHint();

  var multiInput = $('file-multi');
  if (multiInput) {
    multiInput.addEventListener('change', function () {
      var files = Array.prototype.slice.call(multiInput.files || []);
      if (!files.length) return;
      var maxPhotos = 3;
      var notice = $('multi-photo-msg');
      if (files.length > 3) {
        if (notice) { notice.textContent = 'Puoi caricare al massimo 3 foto per documento.'; notice.hidden = false; }
        multiInput.value = '';
        return;
      }
      if (files.length > maxPhotos) {
        if (notice) { notice.textContent = 'Con il piano ' + planState.planLabel + ' puoi mandare 1 foto alla volta. Nel piano Completo fino a 3 foto insieme.'; notice.hidden = false; }
        multiInput.value = '';
        return;
      }
      if (notice) { notice.textContent = 'Sto leggendo ' + files.length + (files.length === 1 ? ' foto…' : ' foto insieme…'); notice.hidden = false; }
      Promise.all(files.map(function (f) { return B.compressImage(f, 1280, 0.8); })).then(function (imgs) {
        var thumbs = $('multi-photo-thumbs');
        if (thumbs) {
          thumbs.innerHTML = imgs.map(function (im, i) {
            return '<img src="' + im.dataUrl + '" alt="Pagina ' + (i + 1) + '" class="multi-thumb" />';
          }).join('');
          thumbs.hidden = false;
        }
        return B.coreCall('assistente-analyze-document', {
          action: 'document',
          images: imgs.map(function (im) { return { imageBase64: im.base64, mimeType: im.mimeType }; })
        }, 45000);
      }).then(function (data) {
        if (notice) notice.hidden = true;
        if (B.showRemoteResult) B.showRemoteResult(data, '');
      }).catch(function (err) {
        if (notice) { notice.textContent = (err && err.userMessage) || 'Non sono riuscito a leggere le foto insieme. Riprova o carica una pagina alla volta.'; notice.hidden = false; }
      }).finally(function () { multiInput.value = ''; });
    });
  }

  // ---------------- 5. BOZZE RISPOSTE, RECLAMI E PEC (Piano Completo — solo testo) ----------------
  var btnDraft = $('btn-bozza-genera');
  function renderDraftAccess() {
    if (!btnDraft) return;
    var allowed = isCompleto();
    btnDraft.hidden = !allowed;
    var note = $('bozza-plan-note');
    if (note) {
      note.hidden = allowed;
      note.textContent = 'Le bozze di risposte, reclami e PEC sono incluse nel piano Completo (11,90 € al mese).';
    }
  }

  function draftFromResponse(data, recipientEmail) {
    if (!data || typeof data !== 'object') return null;
    var d = data.draft && typeof data.draft === 'object' ? data.draft : data;
    var body = typeof d.body === 'string' ? d.body.trim() : '';
    if (!body) return null;
    var subject = typeof d.subject === 'string' && d.subject.trim() ? d.subject.trim() : 'Richiesta di chiarimenti';
    var tips = Array.isArray(d.tips) ? d.tips : (Array.isArray(d.checklist) ? d.checklist : data.checklist);
    var mailto = '';
    // Ricostruisce il collegamento dal testo mostrato, che può essere stato corretto.
    if (recipientEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)) {
      mailto = 'mailto:' + encodeURIComponent(recipientEmail) + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    }
    var disclaimer = data.disclaimer || '';
    if (data.source === 'template') disclaimer = 'Non è stato possibile preparare il testo con il servizio intelligente: ecco una bozza semplice da controllare.';
    else if (!disclaimer) disclaimer = data.aiDisclaimer || '';
    return { draft: { subject: subject, body: body, tips: Array.isArray(tips) ? tips : [] }, mailto: mailto, disclaimer: disclaimer };
  }

  if (btnDraft) {
    btnDraft.addEventListener('click', function () {
      var kind = ($('bozza-kind') ? $('bozza-kind').value : 'risposta');
      var recipient = ($('bozza-recipient') ? $('bozza-recipient').value : '').trim();
      var recipientEmail = ($('bozza-email') ? $('bozza-email').value : '').trim();
      var senderName = ($('bozza-sender') ? $('bozza-sender').value : '').trim();
      var details = ($('bozza-details') ? $('bozza-details').value : '').trim();
      var msg = $('bozza-msg');
      var out = $('bozza-result');

      if (details.length < 8) {
        if (msg) { msg.textContent = 'Scrivi in poche parole cosa è successo e cosa vuoi chiedere.'; msg.hidden = false; }
        return;
      }
      if (msg) msg.hidden = true;
      btnDraft.disabled = true;
      btnDraft.textContent = 'Sto preparando la bozza…';

      if (out) { out.hidden = true; out.innerHTML = ''; }
      var requestFacts = kind === 'disdetta' ? ('Richiesta di disdetta o rimborso. ' + details) : details;
      B.coreCall('assistente-draft', {
        kind: kind === 'disdetta' ? 'reclamo' : kind,
        recipient: recipient,
        recipientEmail: recipientEmail,
        senderName: senderName,
        facts: requestFacts,
        details: details
      }, 45000).then(function (data) {
        var parsed = draftFromResponse(data, recipientEmail);
        if (!parsed) {
          if (msg) { msg.textContent = 'Non è arrivata una bozza completa. Riprova tra poco.'; msg.hidden = false; }
          return;
        }
        renderDraftOutput(parsed.draft, parsed.mailto, parsed.disclaimer);
        if ($('bozza-result')) $('bozza-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
      }).catch(function (err) {
        if (err && (err.status === 403 || err.status === 429)) {
          if (msg) { msg.textContent = err.userMessage || (err.status === 403 ? 'Le bozze di risposte, reclami e PEC sono incluse nel piano Completo (11,90 € al mese).' : 'Aspetta un momento e riprova.'); msg.hidden = false; }
          return;
        }
        // Fallback locale chiaro se offline
        var subj = (kind === 'pec' ? 'PEC — ' : (kind === 'reclamo' ? 'Reclamo — ' : '')) + (recipient ? ('Richiesta a ' + recipient) : 'Richiesta chiarimenti');
        var body = 'Gentile ' + (recipient || 'Servizio Clienti') + ',\n\n' +
          'le scrivo in merito a quanto segue: ' + details + '\n\n' +
          'Chiedo gentilmente un riscontro scritto chiaro e tempestivo.\n\n' +
          'Cordiali saluti,\n' + (senderName || '[Il tuo nome e cognome]');
        var mailto = recipientEmail ? ('mailto:' + encodeURIComponent(recipientEmail) + '?subject=' + encodeURIComponent(subj) + '&body=' + encodeURIComponent(body)) : null;
        renderDraftOutput({ subject: subj, body: body, tips: ['Controlla nomi, date e codici cliente prima di inviare.', 'Altravì non invia nulla al posto tuo.'] }, mailto, 'Bozza di testo preparata in locale. Controllala prima di inviare.');
      }).finally(function () {
        btnDraft.disabled = false;
        btnDraft.textContent = '✍️ Prepara la bozza di testo';
      });
    });
  }

  function renderDraftOutput(draft, mailtoUrl, disclaimer) {
    var out = $('bozza-result');
    if (!out || !draft) return;
    var fullText = 'Oggetto: ' + draft.subject + '\n\n' + draft.body;
    out.innerHTML =
      '<div class="card">' +
      '<h2>Bozza pronta da controllare</h2>' +
      '<p class="label">Oggetto</p>' +
      '<p class="draft-subject">' + esc(draft.subject) + '</p>' +
      '<p class="label">Testo</p>' +
      '<textarea id="bozza-copy-area" rows="8" readonly>' + esc(draft.body) + '</textarea>' +
      '<div class="next">' +
      '<button type="button" class="btn btn-primary btn-block" id="btn-bozza-copy">📋 Copia testo</button>' +
      (mailtoUrl ? '<a class="btn btn-secondary btn-block" href="' + esc(mailtoUrl) + '">✉️ Apri nella tua email</a>' : '') +
      '</div>' +
      (Array.isArray(draft.tips) && draft.tips.length ? '<ul class="steps">' + draft.tips.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '') +
      '<p class="privacy">ℹ️ ' + esc(disclaimer || 'Altravì prepara solo il testo: lo controlli e lo mandi tu. Aiuto informativo, non sostituisce CAF o avvocato.') + '</p>' +
      '</div>';
    out.hidden = false;
    var copyBtn = $('btn-bozza-copy');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(fullText).then(function () { copyBtn.textContent = '✅ Testo copiato!'; });
        } else {
          var ta = $('bozza-copy-area');
          if (ta) { ta.select(); document.execCommand('copy'); copyBtn.textContent = '✅ Testo copiato!'; }
        }
      });
    }
  }

  // ---------------- 6. AIUTO SOS POTENZIATO (WhatsApp + chiamata diretta ai familiari, niente call center) ----------------
  function enhanceAiutoScreen() {
    var box = $('aiuto-sos-direct');
    if (!box) return;
    var fam = trustedContacts(3);
    if (!fam.length) {
      box.innerHTML = '<p class="muted">Non hai ancora salvato nessun familiare. Tocca <strong>Familiare</strong> in alto a destra per aggiungere fino a 3 persone di fiducia.</p>';
      return;
    }
    var sosText = '🆘 Ho bisogno di aiuto adesso, per favore chiamami appena puoi.';
    box.innerHTML = fam.map(function (c) {
      var label = c.name || 'Familiare';
      var tel = cleanPhone(c.phone);
      return '<div class="sos-contact">' +
        '<strong>' + esc(label) + (c.role ? ' (' + esc(c.role) + ')' : '') + '</strong>' +
        '<div class="sos-actions">' +
        '<a class="btn btn-wa" target="_blank" rel="noopener" href="' + esc(waLink(c.phone, sosText)) + '">💬 Scrivi su WhatsApp</a>' +
        (tel ? '<a class="btn btn-secondary" href="tel:+' + esc(tel) + '">📞 Chiama</a>' : '') +
        '</div></div>';
    }).join('');
  }
  enhanceAiutoScreen();

  // ---------------- 7. VISTA FAMIGLIA (solo con consenso esplicito dell'anziano, revocabile in 1 tocco) ----------------
  function getFamilyConsent() { return localStorage.getItem(FAMILY_CONSENT_KEY) === '1'; }

  function buildFamilyPayload() {
    var today = B.todayIso();
    var checkin = loadJson(CHECKIN_KEY, {});
    var meds = loadJson(MEDS_KEY, []);
    var takenMap = loadJson(MEDS_TAKEN_KEY, {});
    var takenToday = takenMap[today] || {};
    var medsTaken = Array.isArray(meds) ? meds.filter(function (m) { return m && !!takenToday[m.id]; }).length : 0;
    var dues = loadJson(DUE_KEY, []);
    var openDues = Array.isArray(dues) ? dues.filter(function (d) { return d && !d.done; }).slice(0, 5) : [];
    var scams = loadJson(SCAM_LOG_KEY, []);
    return {
      lastCheckinAt: checkin && checkin.lastDate ? (checkin.lastDate + (checkin.lastTime ? ' ' + checkin.lastTime : '')) : null,
      medsTakenToday: medsTaken,
      medsTotalToday: Array.isArray(meds) ? meds.length : 0,
      upcomingDeadlines: openDues.map(function (d) { return { title: d.title, dateIso: d.dateIso }; }),
      scamAlerts: Array.isArray(scams) ? scams.slice(0, 5) : []
    };
  }

  function syncFamilySnapshotIfConsented() {
    if (!getFamilyConsent()) return;
    var snap = buildFamilyPayload();
    B.coreCall('assistente-family', Object.assign({ action: 'sync', consent: true }, snap), 15000).catch(function () {});
  }

  function renderFamilyScreen() {
    var toggle = $('family-consent-toggle');
    var content = $('family-view-content');
    var offNote = $('family-view-off');
    var consented = getFamilyConsent();
    if (toggle) toggle.checked = consented;
    if (content) content.hidden = !consented;
    if (offNote) offNote.hidden = consented;
    if (!consented || !content) return;

    var snap = buildFamilyPayload();
    var lastCheckin = snap.lastCheckinAt ? ('Ultimo «Sto bene»: ' + snap.lastCheckinAt) : 'Nessun «Sto bene» registrato finora';
    var medsLine = snap.medsTotalToday ? ('Medicine oggi: ' + snap.medsTakenToday + ' su ' + snap.medsTotalToday) : 'Nessuna medicina inserita';
    var dueHtml = snap.upcomingDeadlines.length
      ? '<ul class="steps">' + snap.upcomingDeadlines.map(function (d) { return '<li><strong>' + esc(d.title) + '</strong> (' + esc(d.dateIso || 'senza data') + ')</li>'; }).join('') + '</ul>'
      : '<p class="muted">Nessuna scadenza aperta.</p>';
    var scamHtml = snap.scamAlerts.length
      ? '<ul class="steps">' + snap.scamAlerts.map(function (s) {
          var icon = s.level === 'red' ? '🔴' : '🟡';
          return '<li>' + icon + ' ' + esc(s.summary) + '</li>';
        }).join('') + '</ul>'
      : '<p class="muted">Nessun avviso truffa recente.</p>';

    var fam = trustedContacts(2);
    var waSummary = 'Riepilogo Altravì:\n- ' + lastCheckin + '\n- ' + medsLine +
      '\n- Scadenze vicine: ' + (snap.upcomingDeadlines.length ? snap.upcomingDeadlines.map(function (d) { return d.title + ' (' + d.dateIso + ')'; }).join(', ') : 'nessuna') +
      '\n- Avvisi truffa: ' + (snap.scamAlerts.length ? snap.scamAlerts.length + ' controllati' : 'nessuno');

    var waButtons = fam.length
      ? fam.map(function (c) { return '<a class="btn btn-wa btn-block" target="_blank" rel="noopener" href="' + esc(waLink(c.phone, waSummary)) + '">💬 Manda riepilogo a ' + esc(c.name || 'un familiare') + ' su WhatsApp</a>'; }).join('')
      : '<a class="btn btn-wa btn-block" target="_blank" rel="noopener" href="' + esc(waLink('', waSummary)) + '">💬 Manda riepilogo su WhatsApp</a>';

    content.innerHTML =
      '<div class="card"><h2>Ultimo «Sto bene»</h2><p>💚 ' + esc(lastCheckin) + '</p><p>💊 ' + esc(medsLine) + '</p></div>' +
      '<div class="card"><h2>Prossime scadenze</h2>' + dueHtml + '</div>' +
      '<div class="card"><h2>Avvisi truffa recenti</h2>' + scamHtml + '</div>' +
      '<div class="card"><h2>Invia riepilogo ora (WhatsApp gratis)</h2><div class="next">' + waButtons + '</div></div>';
  }

  var famToggle = $('family-consent-toggle');
  if (famToggle) {
    famToggle.addEventListener('change', function () {
      var on = !!famToggle.checked;
      try { localStorage.setItem(FAMILY_CONSENT_KEY, on ? '1' : '0'); } catch (e) {}
      if (on) {
        syncFamilySnapshotIfConsented();
      } else {
        B.coreCall('assistente-family', { action: 'revoke' }, 15000).catch(function () {});
      }
      renderFamilyScreen();
    });
  }
  renderFamilyScreen();

  // ---------------- 8. PIANI (Gratis 0 € / Base 9,90 € / Completo 19,90 €) + WhatsApp + Condivisione 2 persone ----------------
  function renderSalesControls() {
    var live = salesLiveNow;
    var paid = planState.plan === 'base' || planState.plan === 'completo';
    var cards = document.querySelectorAll('#screen-piani .plan-grid .plan-card');
    function control(container, marker, label, action, body, disabled) {
      if (!container) return;
      var existing = Array.prototype.find.call(container.querySelectorAll('[data-live-sale]'), function (el) { return el.getAttribute('data-live-sale') === action + body; });
      var btn = existing || document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-primary btn-block';
      btn.setAttribute('data-live-sale', action + body);
      btn.textContent = label;
      btn.disabled = !!disabled;
      btn.onclick = function () {
        if (!salesLiveNow || btn.disabled) return;
        var payload = JSON.parse(body);
        payload.action = action;
        btn.disabled = true;
        B.coreCall('assistente-plan', payload, 20000).then(function (d) {
          if (d && d.checkoutUrl && /^https:\/\/checkout\.stripe\.com\//.test(d.checkoutUrl)) {
            window.location.href = d.checkoutUrl;
            return;
          }
          var msg = (d && d.message) || (d && d.pending ? 'Richiesta ricevuta. Tra poco vedrai il cambiamento.' : 'Non è stato possibile aprire il pagamento. Nessun addebito.');
          var out = $('plan-checkout-msg');
          if (out) { out.textContent = msg; out.hidden = false; }
          if (d && d.pending && container.id !== 'screen-piani') window.alert(msg);
          btn.disabled = false;
          setTimeout(refreshPlanFromServer, 2000);
        }).catch(function (err) {
          btn.disabled = false;
          window.alert((err && err.userMessage) || 'Non riesco ad aprire il pagamento adesso. Riprova tra poco.');
        });
      };
      if (marker && marker.parentNode) marker.replaceWith(btn);
      else if (!existing) container.appendChild(btn);
    }
    if (!live) return;
    for (var i = 0; i < cards.length; i++) {
      var title = cards[i].querySelector('h2');
      var name = title ? title.textContent.trim() : '';
      var plan = name === 'Base' ? 'base' : name === 'Completo' ? 'completo' : '';
      if (!plan) continue;
      var current = planState.plan === plan;
      control(cards[i], cards[i].querySelector('.plan-soon'),
        current ? 'Piano attivo' : paid ? 'Hai già un abbonamento' : (plan === 'base' ? 'Attiva Base — 7,90 € al mese' : 'Attiva Completo — 11,90 € al mese'),
        'create_checkout', JSON.stringify({ plan: plan }), paid);
    }
    var pack = $('plan-compagnia');
    var packMark = $('plan-compagnia-status');
    var hasPack = !!(planState.chat && planState.chat.addon);
    if (pack) {
      pack.querySelectorAll('[data-live-sale]').forEach(function (el) { el.remove(); });
      var packBtnMark = document.createElement('p');
      packBtnMark.className = 'plan-soon';
      // Usa un solo pulsante coerente con lo stato attuale.
      pack.appendChild(packBtnMark);
      if (planState.plan === 'base' || planState.plan === 'completo') {
        control(pack, packBtnMark, hasPack ? 'Togli il Pacchetto Compagnia' : 'Aggiungi il Pacchetto Compagnia — 4,90 € al mese',
          hasPack ? 'remove_compagnia' : 'add_compagnia', '{}', planState.isOwner === false);
        if (packMark) packMark.hidden = !hasPack;
      } else {
        packBtnMark.remove();
        if (packMark) packMark.textContent = 'Si aggiunge dopo aver attivato Base o Completo';
      }
    }
    ['btn-ricarica', 'chat-limit-topup'].forEach(function (id) {
      var b = $(id);
      if (!b) return;
      b.disabled = false;
      b.textContent = 'Ricarica 2,50 €';
      b.onclick = function () {
        if (!salesLiveNow || b.disabled) return;
        b.disabled = true;
        B.coreCall('assistente-plan', { action: 'create_topup_checkout' }, 20000).then(function (d) {
          b.disabled = false;
          if (d && d.checkoutUrl && /^https:\/\/checkout\.stripe\.com\//.test(d.checkoutUrl)) window.location.href = d.checkoutUrl;
          else window.alert((d && d.message) || 'Non riesco ad aprire il pagamento adesso. Nessun addebito.');
        }).catch(function () {
          b.disabled = false;
          window.alert('Non riesco ad aprire il pagamento adesso. Riprova tra poco.');
        });
      };
    });
    var lead = document.querySelector('#screen-piani > .lead');
    if (lead) lead.textContent = 'Scegli il piano che preferisci. Puoi continuare a usare Altravì gratis.';
    document.querySelectorAll('#screen-piani > .privacy').forEach(function (el) { el.hidden = true; });
  }

  function renderPlanScreen() {
    var statusEl = $('plan-current-box');
    if (statusEl) {
      var u = planState.usage || {};
      var reqLimit = u.requestsLimit || 5;
      var reqUsed = u.requestsUsed || 0;
      var voiceMinUsed = Math.round((u.voiceSecondsUsed || 0) / 60);
      var voiceMinLimit = Math.round((u.voiceLimitSeconds || 0) / 60);
      var waUsed = u.whatsappSent || 0;
      var waLimit = u.whatsappLimit || 0;

      statusEl.innerHTML =
        '<p class="plan-pill">Piano attivo: <strong>' + esc(planState.planLabel) + '</strong></p>' +
        '<div class="usage-row"><span>Lettere, domande e bozze questo mese</span><strong>' + reqUsed + ' / ' + reqLimit + '</strong></div>' +
        '<div class="usage-bar"><span style="width:' + Math.min(100, Math.round((reqUsed / Math.max(1, reqLimit)) * 100)) + '%"></span></div>' +
        (planState.chat
          ? '<div class="usage-row"><span>Chiacchierata oggi</span><strong>' + Number(planState.chat.used) + ' / ' + Number(planState.chat.limit) + '</strong></div>'
          : '') +
        (voiceMinLimit > 0
          ? '<div class="usage-row"><span>Voce naturale (riascolti gratis)</span><strong>' + voiceMinUsed + ' / ' + voiceMinLimit + ' min</strong></div>' +
            '<div class="usage-bar"><span style="width:' + Math.min(100, Math.round((voiceMinUsed / Math.max(1, voiceMinLimit)) * 100)) + '%"></span></div>'
          : '<p class="muted">Voce del telefono sempre gratuita. La voce naturale è inclusa nel piano Completo.</p>') +
        (waLimit > 0
          ? '<div class="usage-row"><span>Avvisi WhatsApp automatici</span><strong>' + waUsed + ' / ' + waLimit + '</strong></div>'
          : '') +
        '<p class="muted">Persone sull\'abbonamento: <strong>' + (planState.memberCount || 1) + ' su ' + (planState.maxMembers || 1) + '</strong></p>' +
        (planState.inviteCode ? '<p class="invite-code">Codice invito 2ª persona: <strong>' + esc(planState.inviteCode) + '</strong></p>' : '');
    }

    var ricaricaBalance = $('plan-ricarica-balance');
    if (ricaricaBalance) {
      var ricaricaCredits = Math.max(0, Number(planState.chat && planState.chat.credits) || 0);
      ricaricaBalance.querySelector('strong').textContent = 'Messaggi della Ricarica rimasti: ' + ricaricaCredits.toLocaleString('it-IT');
    }
    var compagniaBadge = $('plan-compagnia-status');
    if (compagniaBadge) compagniaBadge.textContent = planState.chat && planState.chat.addon ? 'Attivo' : 'Acquisto sospeso per ora';
    renderSalesControls();
    renderDraftAccess();

    var voiceChk = $('opt-natural-voice');
    if (voiceChk) {
      voiceChk.checked = naturalVoiceWanted();
      voiceChk.disabled = !isCompleto();
    }
    var waStatus = $('plan-wa-status');
    if (waStatus) {
      waStatus.textContent = planState.whatsappCloudEnabled
        ? 'Invio automatico WhatsApp attivo (fino a 40 messaggi/mese verso max 2 familiari con consenso).'
        : 'L\'invio automatico WhatsApp è spento in attesa del numero ufficiale. Puoi già mandare subito i promemoria gratis con i tasti WhatsApp qui sotto.';
    }
  }
  renderPlanScreen();

  var voiceChk = $('opt-natural-voice');
  if (voiceChk) {
    voiceChk.addEventListener('change', function () {
      try { localStorage.setItem(VOICE_PREF_KEY, voiceChk.checked ? '1' : '0'); } catch (e) {}
    });
  }

  var btnCreateInvite = $('btn-invite-create');
  if (btnCreateInvite) {
    btnCreateInvite.addEventListener('click', function () {
      var msg = $('invite-msg');
      B.coreCall('assistente-plan', { action: 'create_invite' }, 15000).then(function (data) {
        planState.inviteCode = data.inviteCode;
        saveJson(PLAN_KEY, planState);
        renderPlanScreen();
        if (msg) { msg.textContent = 'Codice pronto: ' + data.inviteCode + '. Condividilo con la seconda persona.'; msg.hidden = false; }
      }).catch(function (err) {
        if (msg) { msg.textContent = (err && err.userMessage) || 'La condivisione fino a 2 persone è inclusa nel piano Completo.'; msg.hidden = false; }
      });
    });
  }

  var btnJoinInvite = $('btn-invite-join');
  if (btnJoinInvite) {
    btnJoinInvite.addEventListener('click', function () {
      var code = ($('invite-code-input') ? $('invite-code-input').value : '').trim();
      var msg = $('invite-msg');
      if (!code) {
        if (msg) { msg.textContent = 'Inserisci il codice invito (esempio: ALTRA-123456).'; msg.hidden = false; }
        return;
      }
      B.coreCall('assistente-plan', { action: 'join_invite', inviteCode: code }, 15000).then(function () {
        if (msg) { msg.textContent = 'Abbonamento condiviso collegato!'; msg.hidden = false; }
        refreshPlanFromServer();
      }).catch(function (err) {
        if (msg) { msg.textContent = (err && err.userMessage) || 'Codice invito non valido o già completo.'; msg.hidden = false; }
      });
    });
  }

  document.addEventListener('click', function (ev) {
    var btn = ev.target.closest('[data-test-plan]');
    if (!btn) return;
    var plan = btn.getAttribute('data-test-plan');
    var msg = $('plan-checkout-msg');
    if (msg) { msg.textContent = 'Sto aprendo la prova Stripe (nessun addebito reale)…'; msg.hidden = false; }
    B.coreCall('assistente-plan', { action: 'checkout_test', plan: plan }, 15000).then(function (data) {
      if (data && data.checkoutUrl) {
        window.open(data.checkoutUrl, '_blank', 'noopener');
      }
      if (msg) {
        msg.textContent = (data && data.notice) || 'Modalità prova attiva: nessun pagamento reale viene addebitato finché non pubblichiamo i piani.';
        msg.hidden = false;
      }
    }).catch(function (err) {
      if (msg) {
        msg.textContent = (err && err.userMessage) || 'Modalità prova: i prezzi non sono ancora pubblici e non viene effettuato alcun addebito.';
        msg.hidden = false;
      }
    });
  });

  // Pulsante WhatsApp promemoria gratis (fallback sempre disponibile)
  var btnWaWeekly = $('btn-plan-wa-weekly');
  if (btnWaWeekly) {
    btnWaWeekly.addEventListener('click', function () {
      var consent = $('opt-wa-consent') && $('opt-wa-consent').checked;
      var msg = $('plan-wa-msg');
      if (!consent) {
        if (msg) { msg.textContent = 'Spunta prima il consenso qui sopra per preparare il messaggio WhatsApp ai familiari.'; msg.hidden = false; }
        return;
      }
      if (msg) msg.hidden = true;
      var snap = buildFamilyPayload();
      var text = 'Riepilogo settimanale Altravì:\n' +
        '- Ultimo «Sto bene»: ' + (snap.lastCheckinAt || 'non ancora registrato') + '\n' +
        '- Medicine oggi: ' + snap.medsTakenToday + '/' + snap.medsTotalToday + '\n' +
        '- Prossime scadenze: ' + (snap.upcomingDeadlines.length ? snap.upcomingDeadlines.map(function (d) { return d.title + ' (' + d.dateIso + ')'; }).join(', ') : 'nessuna');
      var fam = trustedContacts(2);
      var target = fam[0] ? fam[0].phone : '';
      window.open(waLink(target, text), '_blank', 'noopener');
    });
  }

  // Aggiorna schermate dinamiche quando si cambia vista
  document.addEventListener('altravi:screen', function (ev) {
    var name = ev && ev.detail && ev.detail.name;
    if (name === 'aiuto') enhanceAiutoScreen();
    if (name === 'famiglia') renderFamilyScreen();
    if (name === 'piani' || name === 'bozze') refreshPlanFromServer();
    if (name === 'home') renderBuongiorno();
  });

  // Se la pagina si apre direttamente sui piani (anche tornando dal pagamento), aggiorna lo stato.
  if ($('screen-piani') && !$('screen-piani').hidden) refreshPlanFromServer();

  // Esponi helper per test automatizzati
  window.__altraviCompleto = {
    applyEasyMode: applyEasyMode,
    buildBuongiorno: buildBuongiorno,
    localScamFallback: localScamFallback,
    refreshPlan: refreshPlanFromServer,
    draftFromResponse: draftFromResponse,
    getPlanState: function () { return planState; }
  };
})();
