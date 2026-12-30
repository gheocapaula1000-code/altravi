/* Altravì Assistente — interfaccia */
(function () {
  'use strict';
  var E = window.assistantEngine;
  var $ = function (id) { return document.getElementById(id); };
  var APP_VERSION = '1.1.9';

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
  function voiceScore(v) {
    var name = String(v.name || '');
    var id = name + ' ' + String(v.voiceURI || '');
    var lang = String(v.lang || '').replace('_', '-');
    var male = /\b(luca|cosimo|diego|giuseppe(?:multilingual)?|marco|male|maschile)\b|it-it-x-(itc|itd)\b|^google\s+italian[oa]\s+[34]\b/i.test(name) ||
      /\b(luca|cosimo|diego|giuseppe(?:multilingual)?)\b|it-it-x-(itc|itd)\b/i.test(String(v.voiceURI || ''));
    var premium = /premium/i.test(id);
    var enhanced = /enhanced|migliorat[ao]|potenziat[ao]/i.test(id);
    var natural = /natural|neural/i.test(id);
    // Voci femminili italiane gratis: preferisci quelle più giovani e simpatiche.
    var ua = String(navigator.userAgent || '');
    var isWindows = /Windows/i.test(ua);
    var isAndroid = /Android/i.test(ua);
    var female = isWindows
      ? ['isabella', 'elsa', 'alice', 'emma', 'federica', 'paola', 'chiara', 'fiamma', 'bianca', 'iris', 'female', 'femminile']
      : ['alice', 'federica', 'emma', 'paola', 'isabella', 'elsa', 'chiara', 'fiamma', 'bianca', 'iris', 'female', 'femminile'];
    var femaleIndex = -1;
    for (var i = 0; i < female.length; i++) {
      if (new RegExp('\\b' + female[i] + '\\b', 'i').test(id)) { femaleIndex = i; break; }
    }
    var googleFemale = /^google\s+italian[oa](?:\s+[12])?(?:\s|\(|$)/i.test(name) || /it-it-x-(itb|kda)\b|italiano\s+[12]\b/i.test(id);
    var quality = premium ? 0.15 : (enhanced || natural ? 0.1 : 0);
    var score = 100;
    if (NOVELTY.test(id)) score = 0;
    else if (male) score = 20;
    else if (isAndroid && googleFemale) score = 4100 + (/1/.test(name) ? 1 : 0);
    else if (femaleIndex !== -1) {
      score = 3000 + (female.length - i) * 10 + quality;
      if (isWindows && i < 2) score = 4100 + (natural ? 40 : 0) + (2 - i) * 10;
    }
    else if (googleFemale) score = 2995;
    else if (/italiano|italian|it-IT-language|google/i.test(id)) score = 1200;
    else if (premium || enhanced || natural) score = 300;
    if (/^it-IT$/i.test(lang)) score += 0.5;
    if (v.localService) {
      score += 0.2;
      if (navigator.onLine === false) score += 5000;
    }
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
  // Una sola coda: ogni frase termina prima che inizi la successiva.
  var speechQueue = [];
  var speechActive = false;
  var speechUtterance = null;
  var speechVoice = null;
  var speechVoiceLocked = false;
  var speechGeneration = 0;
  var speechTimer = null;
  var speechKeepalive = null;
  var speechUserPaused = false;
  var speechCancelledAt = 0;
  var speechVoicesTimedOut = false;
  var speechWaitingVoices = false;
  var speechRetries = 0;

  function voicesChanged() {
    if (speechActive && speechVoiceLocked) return;
    pickVoice();
    if (speechWaitingVoices && (synth.getVoices() || []).length) {
      speechWaitingVoices = false;
      clearTimeout(speechTimer);
      speechTimer = null;
      scheduleSpeech();
    }
  }
  if (synth) { pickVoice(); try { synth.addEventListener('voiceschanged', voicesChanged); } catch (e) { synth.onvoiceschanged = voicesChanged; } }

  function splitSpeech(text) {
    var raw = String(text || '').replace(/([^\s])[ \t]*\r?\n\s*(?=\S)/g, function (match, last) {
      return last + (/[.!?;:…,»”)]/.test(last) ? '\n' : '. ');
    }).replace(/\s+/g, ' ').trim();
    var sentences = [], start = 0;
    for (var i = 0; i < raw.length; i++) {
      var c = raw.charAt(i);
      if (!/[.!?…]/.test(c)) continue;
      while (i + 1 < raw.length && /[.!?…]/.test(raw.charAt(i + 1))) i++;
      while (i + 1 < raw.length && /[»”"')\]]/.test(raw.charAt(i + 1))) i++;
      if (i + 1 < raw.length && raw.charAt(i + 1) !== ' ') continue;
      var part = raw.slice(start, i + 1).trim();
      if (/^\d+[.)]$/.test(part)) continue;
      if (c === '.' && /(?:^|\s)(sig|sigg|dott|prof|avv|ing|geom|dr|es|nr|art|pag|tel)\.$/i.test(part)) continue;
      if (part) sentences.push(part);
      start = i + 1;
    }
    if (raw.slice(start).trim()) sentences.push(raw.slice(start).trim());

    var chunks = [];
    sentences.forEach(function (sentence) {
      while (sentence.length > 180) {
        var cut = -1;
        for (var j = 179; j >= 80; j--) {
          if (/[,;:]/.test(sentence.charAt(j)) && sentence.charAt(j + 1) === ' ') { cut = j + 1; break; }
        }
        if (cut === -1) {
          for (var k = 180; k > 0; k--) {
            if (sentence.charAt(k) === ' ') { cut = k; break; }
          }
        }
        if (cut === -1) cut = 180;
        chunks.push(sentence.slice(0, cut).trim());
        sentence = sentence.slice(cut).trim();
      }
      if (sentence) chunks.push(sentence);
    });
    return chunks;
  }

  function finishSpeech() {
    speechActive = false;
    speechUtterance = null;
    speechVoiceLocked = false;
    speechWaitingVoices = false;
    speechUserPaused = false;
    if (speechKeepalive) { clearInterval(speechKeepalive); speechKeepalive = null; }
  }

  function scheduleSpeech() {
    if (!speechActive || speechTimer || speechWaitingVoices || speechUtterance || speechUserPaused) return;
    var wait = speechCancelledAt ? Math.max(0, 300 - (Date.now() - speechCancelledAt)) : 0;
    if (wait > 0) {
      speechTimer = setTimeout(function () { speechTimer = null; pumpSpeech(); }, wait);
    } else pumpSpeech();
  }

  function pumpSpeech() {
    if (!synth || !speechActive || speechUtterance || speechWaitingVoices || speechUserPaused) return;
    if (!speechQueue.length) { finishSpeech(); return; }
    if (!speechVoiceLocked) {
      var available = synth.getVoices() || [];
      if (!available.length && !speechVoicesTimedOut) {
        speechWaitingVoices = true;
        speechTimer = setTimeout(function () {
          speechTimer = null;
          speechWaitingVoices = false;
          speechVoicesTimedOut = true;
          pumpSpeech();
        }, 1200);
        return;
      }
      if (available.length) pickVoice();
      speechVoice = italianVoice;
      speechVoiceLocked = true;
    }

    var generation = speechGeneration;
    var sentence = speechQueue.shift();
    var began = Date.now(), lastActivity = began, idleChecks = 0, started = false;
    try {
      var u = new SpeechSynthesisUtterance(sentence);
      u.lang = 'it-IT';
      if (speechVoice) u.voice = speechVoice;
      u.rate = 0.95;
      u.pitch = 1.1;
      speechUtterance = u;

      function complete(retry) {
        if (generation !== speechGeneration || speechUtterance !== u) return;
        clearInterval(watchdog);
        speechUtterance = null;
        if (retry && speechRetries < 1) {
          speechRetries++;
          speechQueue.unshift(sentence);
        } else speechRetries = 0;
        speechTimer = setTimeout(function () { speechTimer = null; pumpSpeech(); }, 80);
      }
      u.onstart = function () { started = true; lastActivity = Date.now(); };
      u.onboundary = function () { started = true; lastActivity = Date.now(); idleChecks = 0; };
      u.onend = function () { complete(false); };
      u.onerror = function (ev) {
        if (generation !== speechGeneration || speechUtterance !== u) return;
        var err = ev && ev.error;
        // Riprova solo se la frase non era ancora iniziata: una frase già letta non si ripete.
        complete(!started && err !== 'not-allowed' && err !== 'canceled' && err !== 'interrupted');
      };
      // Recupera se il browser dimentica di segnalare la fine della frase.
      var watchdog = setInterval(function () {
        if (generation !== speechGeneration || speechUtterance !== u) { clearInterval(watchdog); return; }
        if (speechUserPaused) { idleChecks = 0; return; }
        if (Date.now() - began < 2500) return;
        if (!synth.speaking && !synth.pending && !synth.paused && Date.now() - lastActivity > 2000) idleChecks++;
        else idleChecks = 0;
        if (idleChecks >= 3) complete(false);
      }, 1000);

      if (synth.paused && !speechUserPaused) { try { synth.resume(); } catch (e) {} }
      synth.speak(u);
    } catch (e) {
      speechQueue = [];
      finishSpeech();
    }
  }

  // Il nome del marchio si pronuncia con l'accento sull'ultima vocale: Altra-vì.
  // Solo il testo parlato cambia; domini e indirizzi restano come sono.
  function pronounceBrand(text, phoneVoice) {
    return String(text || '').replace(/(^|[^A-Za-zÀ-ÿ])(Altrav[iì])(?![A-Za-zÀ-ÿ])/gi, function (allMatch, prefix, word, offset, all) {
      var start = offset + prefix.length;
      var before = all.slice(Math.max(0, start - 12), start).toLowerCase();
      var after = all.slice(start + word.length, start + word.length + 8).toLowerCase();
      if (/https?:\/\/$/.test(before) || /[/.]$/.test(before) || /^\.(com|it|app)\b/.test(after) || /^\//.test(after)) return prefix + word;
      return prefix + (phoneVoice ? 'Altra-vì' : 'Altravì');
    });
  }

  function speak(text, automatic) {
    if (!text) return;
    if (window.altraviLingua) text = window.altraviLingua.clean(String(text), 'chat');
    var cleanForVoice = pronounceBrand(String(text).trim().replace(/^(?:ti aiuto volentieri[.!…,:;]*\s*)+/i, '').trim(), false);
    if (!cleanForVoice) return;
    if (window.__altraviNaturalVoice && window.__altraviNaturalVoice.isActive()) {
      currentSpeech = cleanForVoice;
      window.__altraviNaturalVoice.speak(cleanForVoice, function () { speakPhoneOnly(cleanForVoice, automatic); });
      return;
    }
    speakPhoneOnly(cleanForVoice, automatic);
  }
  function speakPhoneOnly(text, automatic) {
    if (!synth || !text) return;
    var value = pronounceBrand(String(text).trim(), true);
    // Mai leggere ad alta voce l'apertura generica «Ti aiuto volentieri».
    value = value.replace(/^(?:ti aiuto volentieri[.!…,:;]*\s*)+/i, '').trim();
    if (!value) return;
    if (automatic && /^(sto pensando|ti ascolto(…|\.\.\.)?[ ,]*parla pure|sto leggendo e spiegando questa email|sto aprendo il documento|leggo il documento sul telefono|mando il documento al servizio intelligente di altravì|ho sentito\. ecco la risposta)[. …]*$/i.test(value)) return;
    var chunks = splitSpeech(value);
    if (!chunks.length) return;
    if (automatic && speechActive && currentSpeech === value) return;
    currentSpeech = value;
    speechQueue.push.apply(speechQueue, chunks);
    if (!speechActive) {
      speechActive = true;
      speechUserPaused = false;
      speechRetries = 0;
      speechKeepalive = setInterval(function () {
        try {
          if (speechActive && !speechUserPaused && synth.paused) synth.resume();
        } catch (e) {}
      }, 3000);
    }
    scheduleSpeech();
  }

  function stopSpeak() {
    if (window.__altraviNaturalVoice) window.__altraviNaturalVoice.stop();
    if (!synth) return;
    var wasActive = speechActive;
    speechGeneration++;
    clearTimeout(speechTimer);
    speechTimer = null;
    speechQueue = [];
    finishSpeech();
    try {
      if (wasActive || synth.speaking || synth.pending) {
        synth.cancel();
        speechCancelledAt = Date.now();
      }
    } catch (e) {}
  }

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
      if ((a === 'play' || a === 'pause') && speechUserPaused) {
        speechUserPaused = false;
        synth.resume();
        scheduleSpeech();
      } else if (a === 'pause' && speechActive) {
        speechUserPaused = true;
        synth.pause();
      } else if (a === 'play') {
        if (!speechActive) speak(currentSpeech);
      } else if (a === 'repeat') {
        stopSpeak();
        speak(currentSpeech);
      }
    } catch (e) {}
  });

  // ---------------- navigazione ----------------
  var screens = { home: 'screen-home', parla: 'screen-parla', foto: 'screen-foto', bonus: 'screen-bonus', chiacchiera: 'screen-chiacchiera', email: 'screen-email', inps: 'screen-inps', aiuto: 'screen-aiuto', medicine: 'screen-medicine', scadenze: 'screen-scadenze', truffa: 'screen-truffa', bozze: 'screen-bozze', disdire: 'screen-disdire', piani: 'screen-piani', famiglia: 'screen-famiglia' };
  var current = 'home';
  function show(name, push) {
    if (name === 'screenshot') { name = 'foto'; screenshotMode = true; } else if (name === 'foto') { screenshotMode = false; }
    if (!screens[name]) name = 'home';
    if (current === 'parla' && typeof answerRequest !== 'undefined') {
      answerRequest++;
      parlaPending = null;
      var pendingBox = $('answer');
      if (pendingBox && pendingBox.getAttribute('data-loading') === '1') {
        pendingBox.hidden = true;
        pendingBox.innerHTML = '';
        pendingBox.removeAttribute('data-loading');
      }
      if (rec) rec.onend = null;
    }
    stopSpeak();
    stopMic();
    Object.keys(screens).forEach(function (k) { var el = $(screens[k]); if (el) el.hidden = (k !== name); });
    current = name;
    try { document.dispatchEvent(new CustomEvent('altravi:screen', { detail: { name: name } })); } catch (e) {}
    if (name === 'foto') updateFotoLead();
    if (name === 'chiacchiera') chatWelcomeSafe();
    if (name === 'email') openEmailScreenSafe();
    if (name === 'inps') renderInpsHelpersSafe();
    if (name === 'aiuto') renderAiutoSafe();
    if (name === 'medicine') renderMedicineSafe();
    if (name === 'scadenze') renderScadenzeSafe();
    if (name === 'home') renderHomeRemindersSafe();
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
    if (chatRec && chatListening) { try { chatRec.stop(); } catch (e) {} }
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
    cancelParlaPending();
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
        var detto = finalText.trim();
        finalText = '';
        if (detto) { setMicStatus('Ho sentito. Cerco la risposta…'); answer(detto); }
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
    // Solo i tasti delle domande veloci: i tasti di «Chiacchiera con me» hanno anche la classe chip,
    // ma non devono far partire la risposta generica «Ti aiuto volentieri».
    if (!c.hasAttribute('data-q') || c.classList.contains('chat-starter')) return;
    c.addEventListener('click', function () { var q = c.getAttribute('data-q'); if (!q) return; $('q').value = q; answer(q); });
  });

  var answerRequest = 0;
  var parlaPending = null;
  var parlaHistory = [];

  function stripPreamble(text) {
    return String(text || '').replace(/^(?:ti aiuto volentieri[.!…,:;]*\s*)+/i, '').trim();
  }
  function cancelParlaPending() {
    if (!parlaPending) return;
    answerRequest++;
    parlaPending = null;
    var box = $('answer');
    if (box && box.getAttribute('data-loading') === '1') {
      box.hidden = true;
      box.innerHTML = '';
      box.removeAttribute('data-loading');
    }
  }

  function answer(q) {
    q = String(q || '').trim();
    if (!q) return;
    if (parlaPending && parlaPending.q === q) return;
    stopSpeak();
    var request = ++answerRequest;
    var pending = { q: q };
    parlaPending = pending;
    var options = { familyName: famName(), today: todayIso() };
    var waiting = $('answer');
    currentSpeech = '';
    waiting.setAttribute('data-loading', '1');
    waiting.innerHTML = '<div class="rcard" role="status"><p>Sto pensando…</p></div>';
    waiting.hidden = false;

    var fallback = function (err) {
      return E.answerQuestion(q, options).then(function (local) {
        var a = Object.assign({}, local);
        if (!a.document) {
          var sos = E.localChatReply ? E.localChatReply(q, 'aiuto') : null;
          if (sos && sos.emergency) {
            a.title = 'Se è un\'emergenza';
            a.text = [sos.reply];
            a.steps = [];
            a.actions = ['aiuto', 'whatsapp'];
            a.links = [];
            a.speech = sos.speech || sos.reply;
          } else if (a.title === 'Ti aiuto volentieri') {
            a.title = 'Risposta salvata sul telefono';
            a.speech = [a.text.join(' '), a.steps.map(function (t, i) { return (i + 1) + '. ' + t; }).join(' ')].join(' ');
          }
        }
        if (err && err.status === 413) {
          a.fallbackNote = 'Il messaggio è troppo lungo. Prova a dirlo in poche parole. Qui sotto trovi una risposta salvata sul telefono.';
        } else if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          a.fallbackNote = 'Non c\'è connessione internet. Qui sotto trovi una risposta salvata sul telefono.';
        } else {
          a.fallbackNote = 'Il servizio intelligente di Altravì non è disponibile in questo momento. Qui sotto trovi una risposta salvata sul telefono.';
        }
        return a;
      });
    };

    var query;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      query = Promise.reject(new Error('offline'));
    } else {
      query = Promise.resolve().then(function () {
        return coreCall('assistente-chat', { message: q, history: parlaHistory.slice(-10), mode: 'aiuto' }, 40000);
      }).then(function (d) {
        var reply = stripPreamble(d && d.reply);
        if (!reply) throw new Error('risposta vuota');
        var local = E.answerQuestionSync ? E.answerQuestionSync(q, options) : { links: [], actions: [] };
        var actions = [];
        if (d.emergency) {
          actions.push('aiuto');
        } else {
          (local.actions || []).forEach(function (act) {
            if (act !== 'whatsapp' && actions.indexOf(act) < 0) actions.push(act);
          });
          if (d.suggestFamilyAlert) actions.push('whatsapp');
        }
        if (d.emergency && actions.indexOf('whatsapp') < 0) actions.push('whatsapp');
        if (request === answerRequest) {
          parlaHistory.push({ role: 'user', text: q });
          parlaHistory.push({ role: 'assistant', text: reply });
          if (parlaHistory.length > 20) parlaHistory = parlaHistory.slice(-20);
        }
        return {
          source: 'ai',
          title: d.emergency ? 'Se è un\'emergenza' : 'Risposta di Altravì',
          text: [reply],
          steps: [],
          links: d.emergency ? [] : (local.links || []),
          actions: actions,
          speech: stripPreamble(d.speech || reply) || reply,
          aiNotice: d.aiNotice || ''
        };
      });
    }

    query.catch(fallback).then(function (a) {
      if (request !== answerRequest) return;
      parlaPending = null;
      $('answer').removeAttribute('data-loading');
      if (/^Ho sentito/.test($('mic-status').textContent || '')) setMicStatus('Ecco la risposta:');
      var box = $('answer');
      var html = '';
      if (a.document) { box.innerHTML = (a.fallbackNote ? '<div class="rcard source-note source-local" role="status"><strong>Risposta dal telefono</strong><p>' + esc(a.fallbackNote) + '</p></div>' : '') + renderDocument(a.document, 'parla'); box.hidden = false; afterResult(box, a.document.speech); return; }
      if (a.fallbackNote) html += '<div class="rcard source-note source-local" role="status"><strong>Risposta dal telefono</strong><p>' + esc(a.fallbackNote) + '</p></div>';
      html += '<div class="rcard"><h2>' + esc(a.title) + '</h2>' + a.text.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + (a.source === 'ai' ? '<p class="source-note">✨ ' + esc(a.aiNotice || 'Risposte create con intelligenza artificiale.') + '</p>' : '') + '</div>';
      if (a.steps && a.steps.length) html += '<div class="rcard"><h2>👣 Cosa fare adesso</h2><ol class="steps">' + a.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol></div>';
      html += speakControls();
      html += '<div class="next">';
      (a.links || []).forEach(function (l) { html += '<a class="btn btn-primary btn-block" href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.label) + ' ↗</a>'; });
      (a.actions || []).forEach(function (act) {
        if (act === 'aiuto') html += '<button type="button" class="btn btn-primary btn-block" data-go="aiuto">🆘 Chiama aiuto</button>';
        if (act === 'foto') html += '<button type="button" class="btn btn-primary btn-block" data-go="foto">📷 Fotografa il documento o l\'SMS</button>';
        if (act === 'screenshot') html += '<button type="button" class="btn btn-secondary btn-block" data-go="screenshot">📸 Carica lo screenshot della schermata</button>';
        if (act === 'bonus') html += '<button type="button" class="btn btn-primary btn-block" data-go="bonus-start">🏛️ Controlla i tuoi bonus</button>';
        if (act === 'whatsapp') html += waButton(genericFamilySummary(a.title));
      });
      html += '<button type="button" class="btn btn-secondary btn-block" data-again="parla">🎙️ Fai un\'altra domanda</button>';
      html += '</div>';
      box.innerHTML = html;
      box.hidden = false;
      afterResult(box, stripPreamble(a.speech));
    });
  }

  function afterResult(box, speech) {
    currentSpeech = speech || '';
    if (settings.speak && speech) speak(speech, true);
    setTimeout(function () { box.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
  }

  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-again]');
    if (!b) return;
    var w = b.getAttribute('data-again');
    stopSpeak();
    if (w === 'parla') { answerRequest++; parlaPending = null; parlaHistory = []; $('answer').removeAttribute('data-loading'); $('answer').hidden = true; $('q').value = ''; $('heard').hidden = true; setMicStatus(SR ? 'Tocca il microfono e parla' : 'Scrivi la tua domanda qui sotto'); window.scrollTo(0, 0); }
    if (w === 'foto') { $('doc-result').hidden = true; $('progress').hidden = true; window.scrollTo(0, 0); }
    if (w === 'bonus') { resetWizard(); window.scrollTo(0, 0); }
  });


  // ---------------- SERVIZIO PRIVATO ALTRAVÌ (Central Core) ----------------
  // Qui ci sono solo gli indirizzi pubblici delle funzioni. Nessuna chiave, nessun prompt.
  var CORE_BASE = (typeof window !== 'undefined' && window.__ALTRAVI_API_BASE) || 'https://jpunnzgixcghuydstdlt.supabase.co/functions/v1/';
  var DEV_KEY = 'altravi-assistente-device-id';
  function getDeviceId() {
    try {
      var id = localStorage.getItem(DEV_KEY);
      if (!id) {
        id = 'dev-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
        localStorage.setItem(DEV_KEY, id);
      }
      return id;
    } catch (e) { return 'dev-anon'; }
  }
  function coreCall(name, body, timeoutMs) {
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, timeoutMs || 40000) : null;
    var init = { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Altravi-Device': getDeviceId() }, body: JSON.stringify(body || {}) };
    if (name === 'assistente-chat' && body && body.mode === 'compagnia') init.headers['X-Altravi-Chat'] = 'compagnia';
    if (controller) init.signal = controller.signal;
    return fetch(CORE_BASE + name, init).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (data) {
        if (!res.ok || !data || data.ok === false) {
          var err = new Error((data && data.error && data.error.message) || 'Il servizio non risponde.');
          err.status = res.status;
          err.code = (data && data.error && data.error.code) || (data && data.code) || 'errore';
          err.userMessage = data && data.error && data.error.message ? data.error.message : '';
          err.chat = data && data.chat ? data.chat : null;
          throw err;
        }
        return window.altraviLingua ? window.altraviLingua.sanitizeResponse(name, data) : data;
      });
    }).finally(function () { if (timer) clearTimeout(timer); });
  }
  function asList(v) { return Array.isArray(v) ? v.filter(Boolean).map(String) : (typeof v === 'string' && v.trim() ? [v] : []); }

  // riduce la foto (massimo 1280 px, JPEG) così parte veloce anche dal telefono
  function compressImage(src, maxSide, quality) {
    maxSide = maxSide || 1280; quality = quality || 0.82;
    return new Promise(function (resolve, reject) {
      var img = new Image();
      var url = null;
      img.onload = function () {
        try {
          var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          var scale = Math.min(1, maxSide / Math.max(w, h));
          var c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(w * scale)); c.height = Math.max(1, Math.round(h * scale));
          var ctx = c.getContext('2d');
          ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          var dataUrl = c.toDataURL('image/jpeg', quality);
          if (url) URL.revokeObjectURL(url);
          resolve({ dataUrl: dataUrl, base64: dataUrl.split(',')[1] || '', mimeType: 'image/jpeg' });
        } catch (e) { reject(e); }
      };
      img.onerror = function () { if (url) URL.revokeObjectURL(url); reject(new Error('foto non leggibile')); };
      if (typeof src === 'string') img.src = src;
      else if (src instanceof HTMLCanvasElement) img.src = src.toDataURL('image/png');
      else { url = URL.createObjectURL(src); img.src = url; }
    });
  }

  function remoteToResult(d, rawText) {
    var r = {
      ok: true,
      source: 'ai',
      type: d.documentType || d.type || 'documento',
      level: /^(red|yellow|green)$/.test(d.level) ? d.level : 'yellow',
      title: d.title || 'Ecco cosa ho letto',
      whatIs: asList(d.whatIs),
      reasons: asList(d.redFlags || d.reasons),
      steps: asList(d.steps),
      email: d.emailDraft || d.email || null,
      whatsappText: d.whatsappSummary || d.whatsappText || '',
      speech: d.speech || '',
      aiDisclaimer: d.aiDisclaimer || ''
    };
    if (!r.whatIs.length) r.whatIs = [r.title];
    if (!r.steps.length) r.steps = ['Se hai dubbi, fai vedere il documento a un familiare.'];
    if (rawText) r.rawText = rawText;
    return r;
  }

  function localNote(err) {
    if (err && err.status === 400 && err.userMessage) return err.userMessage + ' Qui sotto trovi la lettura fatta direttamente sul telefono.';
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'Non c\'è connessione internet: il servizio intelligente di Altravì non è raggiungibile. Qui sotto trovi la lettura fatta direttamente sul telefono, che può essere meno precisa.';
    return 'Il servizio intelligente di Altravì non è disponibile in questo momento. Qui sotto trovi la lettura fatta direttamente sul telefono, che può essere meno precisa.';
  }

  function showRemoteResult(d, rawText) {
    setProgress(100, 'Fatto!');
    var r = remoteToResult(d, rawText);
    setTimeout(function () {
      $('progress').hidden = true;
      var box = $('doc-result');
      box.innerHTML = renderDocument(r, 'foto');
      box.hidden = false;
      afterResult(box, r.speech);
    }, 200);
  }

  function localFallback(textPromise, err) {
    setProgress(60, 'Leggo il documento sul telefono…');
    return textPromise.then(function (text) {
      return E.analyzeDocument(text, { familyName: famName(), today: todayIso() }).then(function (r) {
        r.rawText = text;
        r.source = 'locale';
        r.fallbackNote = localNote(err);
        setProgress(100, 'Fatto!');
        setTimeout(function () {
          $('progress').hidden = true;
          var box = $('doc-result');
          box.innerHTML = renderDocument(r, 'foto');
          box.hidden = false;
          afterResult(box, r.speech);
        }, 200);
      });
    });
  }

  // input: { image: {base64, mimeType}, text, rawText, localText: Promise<string> }
  function analyzeWithService(input) {
    var payload = {};
    if (input.image) { payload.imageBase64 = input.image.base64; payload.mimeType = input.image.mimeType; }
    if (input.text) payload.text = String(input.text).slice(0, 8000);
    setProgress(45, 'Mando il documento al servizio intelligente di Altravì…');
    return coreCall('assistente-analyze-document', payload, 45000).then(function (d) {
      showRemoteResult(d, input.rawText || input.text || '');
    }).catch(function (err) {
      return localFallback(input.localText(), err).catch(function () {
        fail('Non riesco a leggere il documento adesso.', ['Il servizio intelligente di Altravì non è disponibile in questo momento.', 'Controlla la connessione internet.', 'Riprova tra poco con una foto più nitida.']);
      });
    });
  }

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
    stopSpeak();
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
    return analyzeWithService({ text: text, rawText: text, localText: function () { return Promise.resolve(text); } });
  }

  function handleFile(file) {
    if (!file) return;
    var isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
    if (isPdf) {
      startProgress(null);
      pdfText(file).then(function (res) {
        if (res.text.replace(/\s/g, '').length >= 20) return finishText(res.text);
        setProgress(40, 'Il PDF è una scansione: preparo la pagina come una foto…');
        return pdfFirstPageToImage(res.pdf).then(function (c) {
          showPreview(c.toDataURL('image/png'));
          return compressImage(c).then(function (img) {
            return analyzeWithService({ image: img, localText: function () { return ocrImage(c); } });
          });
        });
      }).catch(function () {
        fail('Non riesco a leggere questo PDF.', ['Fai uno screenshot della pagina del PDF.', 'Tocca "Scegli una foto o un PDF" e carica lo screenshot.', 'Oppure fotografa il foglio stampato.']);
      });
      return;
    }
    var url = URL.createObjectURL(file);
    startProgress(url);
    compressImage(file).then(function (img) {
      showPreview(img.dataUrl);
      return analyzeWithService({ image: img, localText: function () { return ocrImage(file); } });
    }).catch(function () {
      // se la foto non si riesce a preparare, provo comunque la lettura sul telefono
      ocrImage(file).then(function (text) { return localFallback(Promise.resolve(text), null); }).catch(function () {
        fail('Non riesco a leggere la foto adesso.', ['Riprova con una foto più nitida.', 'Oppure prova uno degli esempi.']);
      });
    });
  }

  $('file-camera').addEventListener('change', function (e) { handleFile(e.target.files[0]); e.target.value = ''; });
  $('file-pick').addEventListener('change', function (e) { handleFile(e.target.files[0]); e.target.value = ''; });
  document.querySelectorAll('.example').forEach(function (b) {
    b.addEventListener('click', function () {
      var name = b.getAttribute('data-example');
      var src = '/assistente/esempi/' + name + '.png';
      startProgress(src);
      compressImage(src).then(function (img) {
        return analyzeWithService({ image: img, localText: function () { return ocrImage(src); } });
      }).catch(function () {
        ocrImage(src).then(function (text) { return localFallback(Promise.resolve(text), null); }).catch(function () {
          fail('Non riesco a leggere l\'esempio adesso.', ['Controlla la connessione internet.', 'Riprova tra poco.']);
        });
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
    if (r.fallbackNote) html += '<div class="rcard source-note source-local" role="status"><strong>Lettura fatta sul telefono</strong><p>' + esc(r.fallbackNote) + '</p></div>';
    else if (r.source === 'ai') html += '<p class="source-note source-ai">✨ Letto dal servizio intelligente di Altravì' + (r.aiDisclaimer ? '. ' + esc(r.aiDisclaimer) : '') + '</p>';
    html += '<div class="rcard"><h2>📄 Cos\'è</h2><p><strong>' + esc(r.title) + '</strong></p>' + r.whatIs.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</div>';
    html += '<div class="rcard light ' + esc(r.level) + '"><span class="dot" aria-hidden="true"></span><div><strong>' + L.icon + ' ' + esc(r.level === 'red' ? redLabel : L.label) + '</strong>' +
      (r.reasons && r.reasons.length ? '<ul>' + r.reasons.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') + '</div></div>';
    html += '<div class="rcard"><h2>👣 Cosa fare adesso</h2><ol class="steps">' + r.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol></div>';
    var docLinks = E.extractLinks ? E.extractLinks(r.rawText || '') : [];
    if (docLinks.length) html += renderSafeLinksBox(docLinks, 'questo messaggio');
    var docCand = E.extractDeadlineCandidate ? E.extractDeadlineCandidate(r.rawText || ((r.title || '') + ' ' + (r.due || '') + ' ' + (r.amount || '')), r.title) : null;
    if (docCand) html += renderSaveDeadlineButton(docCand);
    html += speakControls();
    html += '<div class="next">';
    if (r.email && (r.email.subject || r.email.body)) html += mailButton(r.email);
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
    var txt = ta ? ta.value : '';
    stopSpeak();
    coreCall('assistente-analyze-document', { text: txt.slice(0, 8000) }, 45000).then(function (d) {
      var r = remoteToResult(d, txt);
      box.innerHTML = renderDocument(r, from);
      afterResult(box, r.speech);
    }).catch(function (err) {
      E.analyzeDocument(txt, { familyName: famName(), today: todayIso() }).then(function (r) {
        r.rawText = txt;
        r.source = 'locale';
        r.fallbackNote = localNote(err);
        box.innerHTML = renderDocument(r, from);
        afterResult(box, r.speech);
      });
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
    $('checkin-history').textContent = prev.length ? 'Ultime conferme salvate sul telefono: ' + prev.map(function (x) { return shortDate(x.date) + ' alle ' + x.time; }).join(' · ') : 'Le tue conferme «Sto bene» restano salvate sul telefono.';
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
    syncCheckin();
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

  function chatWelcomeSafe() { try { chatWelcome(); } catch (e) {} }

  // ---------------- CHIACCHIERA CON ME ----------------
  var chatHistory = [];
  var chatBusy = false;
  var chatMode = 'compagnia';
  function chatScroll() {
    var log = $('chat-log');
    var last = log.lastElementChild;
    if (last) setTimeout(function () { last.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, 40);
  }
  function addBubble(role, text, opts) {
    opts = opts || {};
    var log = $('chat-log');
    var div = document.createElement('div');
    div.className = 'bubble ' + (role === 'user' ? 'bubble-user' : 'bubble-ai') + (opts.note ? ' bubble-note' : '');
    var who = document.createElement('span');
    who.className = 'bubble-who';
    who.textContent = role === 'user' ? 'Tu' : 'Altravì';
    var p = document.createElement('p');
    p.textContent = text;
    div.appendChild(who); div.appendChild(p);
    if (role !== 'user' && !opts.note && synth) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'btn btn-secondary bubble-speak';
      b.textContent = '🔊 Ascolta';
      b.addEventListener('click', function () { stopSpeak(); speak(opts.speech || text); });
      div.appendChild(b);
    }
    if (opts.family) {
      var wa = document.createElement('div');
      wa.innerHTML = waButtonsHtml('Ciao, ti scrivo da Altravì. Ti va di fare due chiacchiere con me? Mi farebbe piacere sentirti.');
      div.appendChild(wa.firstChild);
    }
    log.appendChild(div);
    chatScroll();
    return div;
  }
  function showChatEmergency(on) {
    var box = $('chat-emergency');
    box.hidden = !on;
    if (on) {
      $('chat-emergency-wa').innerHTML = waButtonsHtml('Ciao, ti scrivo da Altravì. Ho bisogno di aiuto, puoi chiamarmi appena puoi?');
      setTimeout(function () { box.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 40);
    }
  }
  var chatSummary = '';
  var chatDaily = null;
  function chatToday() {
    try {
      var parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
      return parts;
    } catch (e) { return ''; }
  }
  function cutChat(text, n) {
    text = String(text || '').trim();
    return text.length > n ? text.slice(0, n - 1).trim() + '…' : text;
  }
  function renderChatDaily(c) {
    if (c) chatDaily = c;
    if (!chatDaily) return;
    c = chatDaily;
    if (c.day && chatToday() && c.day !== chatToday()) {
      c = chatDaily = { day: chatToday(), used: 0, limit: c.limit, remaining: c.limit, addon: c.addon, credits: c.credits || 0 };
    }
    var left = Math.max(0, Number(c.remaining) || 0);
    $('chat-counter').textContent = 'Chiacchierata: ti ' + (left === 1 ? 'resta 1 messaggio' : 'restano ' + left + ' messaggi') +
      ' oggi su ' + Number(c.limit) + '. Le lettere e le domande si contano a parte.';
    var credits = Math.max(0, Number(c.credits) || 0);
    $('chat-counter').textContent += ' Ricarica: ' + credits.toLocaleString('it-IT') + (credits === 1 ? ' messaggio rimasto.' : ' messaggi rimasti.');
    var topupBalance = $('plan-ricarica-balance');
    if (topupBalance) topupBalance.querySelector('strong').textContent = 'Messaggi della Ricarica rimasti: ' + credits.toLocaleString('it-IT');
    if (left > 0 || credits > 0) $('chat-limit').hidden = true;
    var addon = $('plan-compagnia-status');
    if (addon && c.addon) addon.textContent = 'Attivo';
  }
  function showChatLimit(msg, c) {
    if (c) renderChatDaily(c);
    $('chat-limit-text').textContent = msg || 'Per oggi abbiamo finito i messaggi della Chiacchierata. Domani possiamo ricominciare insieme. Se vuoi continuare adesso, la Ricarica Chiacchierata dà 1.000 messaggi con un solo pagamento di 2,50 €: non scadono a fine mese.';
    $('chat-limit').hidden = false;
    $('chat-limit-plans').hidden = !!(c && c.addon);
    if (c && c.credits > 0) $('chat-limit').hidden = true;
  }
  function renderChatMode() {
    $('chat-help-mode').hidden = chatMode !== 'aiuto';
  }
  function rememberChat(userText, reply) {
    chatHistory.push({ role: 'user', text: cutChat(userText, 360) });
    chatHistory.push({ role: 'assistant', text: cutChat(reply, 360) });
    while (chatHistory.length > 10) {
      var old = chatHistory.shift();
      if (old && old.role === 'user') {
        var piece = cutChat(old.text, 70);
        chatSummary = chatSummary ? chatSummary + ' | ' + piece : piece;
        if (chatSummary.length > 300) chatSummary = '…' + chatSummary.slice(-299);
      }
    }
  }
  function chatWelcome() {
    if (!$('chat-log').children.length) addBubble('ai', 'Ciao, sono Altravì. Se ti va, facciamo due chiacchiere. Scrivi qualcosa qui sotto oppure tocca uno dei tasti.', { note: true });
    if (chatDaily) renderChatDaily();
    coreCall('assistente-plan', { action: 'status' }, 15000).then(function (d) {
      if (d && d.chat) {
        renderChatDaily(d.chat);
        if (d.chat.remaining === 0 && $('chat-limit').hidden) showChatLimit('', d.chat);
      }
    }).catch(function () {});
  }
  function sendChat(text, mode) {
    text = String(text || '').trim();
    if (!text || chatBusy) return;
    stopSpeak();
    if (mode) chatMode = mode;
    renderChatMode();
    chatBusy = true;
    $('chat-send').disabled = true;
    addBubble('user', text);
    $('chat-input').value = '';
    var typing = addBubble('ai', 'Sto pensando…', { note: true });
    var body = { message: text, history: chatHistory.slice(-10), mode: chatMode };
    if (chatMode === 'compagnia' && chatSummary) body.summary = chatSummary;
    coreCall('assistente-chat', body, 40000).then(function (d) {
      typing.remove();
      var reply = String(d.reply || '').trim() || 'Non ho capito bene. Me lo dici di nuovo?';
      rememberChat(text, reply);
      addBubble('ai', reply, { speech: d.speech || reply, family: !!d.suggestFamilyAlert && !d.emergency });
      if (d.chat) {
        renderChatDaily(d.chat);
        // L'avviso del limite appare quando la persona prova a mandare un altro messaggio.
      }
      if (d.emergency) {
        showChatEmergency(true);
        speak(d.distress ? (d.speech || reply) : 'Se è un\'emergenza chiama subito il 112.');
      }
      else if (settings.speak) speak(d.speech || reply, true);
    }).catch(function (err) {
      typing.remove();
      if (err && err.code === 'chat_daily_limit_reached') {
        showChatLimit(err.userMessage, err.chat);
        $('chat-limit').scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      if (err && (err.code === 'monthly_limit_reached' || err.code === 'rate_limited')) {
        addBubble('ai', err.userMessage || 'Aspetta un momento e riprova.', { note: true });
        return;
      }
      if (E.localChatReply) {
        var loc = E.localChatReply(text, chatMode);
        rememberChat(text, loc.reply);
        addBubble('ai', loc.reply, { speech: loc.speech || loc.reply, family: !!loc.suggestFamilyAlert && !loc.emergency });
        if (loc.emergency) { showChatEmergency(true); speak('Se è un\'emergenza chiama subito il 112.'); }
        else if (settings.speak) speak(loc.speech || loc.reply, true);
      } else {
        var msg = (err && err.userMessage) || 'Adesso non riesco a rispondere. Riprova tra poco.';
        addBubble('ai', msg, { note: true });
      }
    }).then(function () {
      chatBusy = false;
      $('chat-send').disabled = false;
    });
  }
  $('chat-send').addEventListener('click', function () { sendChat($('chat-input').value); });
  $('chat-input').addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChat($('chat-input').value); } });
  document.querySelectorAll('.chat-starter').forEach(function (b) {
    b.addEventListener('click', function () { sendChat(b.getAttribute('data-chat'), b.getAttribute('data-mode') || 'compagnia'); });
  });
  $('chat-clear').addEventListener('click', function () {
    chatHistory = []; chatSummary = ''; chatMode = 'compagnia';
    $('chat-log').innerHTML = '';
    $('chat-limit').hidden = true;
    renderChatMode();
    showChatEmergency(false);
    chatWelcome();
  });
  function backToCompagnia() { chatMode = 'compagnia'; renderChatMode(); }
  $('btn-open-compagnia').addEventListener('click', backToCompagnia);
  $('btn-back-compagnia').addEventListener('click', backToCompagnia);
  // microfono per la chiacchierata (solo se il telefono lo supporta)
  var chatRec = null, chatListening = false;
  if (SR) {
    $('chat-mic').hidden = false;
    $('chat-mic').addEventListener('click', function () {
      if (chatListening) { try { chatRec.stop(); } catch (e) {} return; }
      stopSpeak();
      try {
        chatRec = new SR();
        chatRec.lang = 'it-IT'; chatRec.interimResults = true; chatRec.continuous = false; chatRec.maxAlternatives = 1;
        var finalText = '';
        chatRec.onstart = function () { chatListening = true; $('chat-mic').classList.add('listening'); $('chat-mic-status').textContent = 'Ti ascolto… parla pure'; };
        chatRec.onresult = function (ev) { var t = ''; for (var i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript; finalText = t; $('chat-mic-status').textContent = '«' + t + '»'; };
        chatRec.onerror = function (ev) {
          chatListening = false; $('chat-mic').classList.remove('listening');
          $('chat-mic-status').textContent = (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') ? 'Il microfono non è permesso. Scrivi qui sotto.' : 'Non ho sentito bene. Riprova oppure scrivi.';
        };
        chatRec.onend = function () {
          chatListening = false; $('chat-mic').classList.remove('listening');
          if (finalText.trim()) { $('chat-mic-status').textContent = ''; sendChat(finalText.trim()); }
        };
        chatRec.start();
      } catch (e) { $('chat-mic-status').textContent = 'Non riesco a usare il microfono adesso. Scrivi qui sotto.'; }
    });
  }
  chatWelcome();

  // ---------------- «Sto bene» sul servizio privato (in background) ----------------
  function deviceId() {
    try {
      var k = 'altravi-assistente-device';
      var v = localStorage.getItem(k);
      if (!v || !/^[A-Za-z0-9._-]{8,80}$/.test(v)) {
        v = 'd' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
        localStorage.setItem(k, v);
      }
      return v;
    } catch (e) { return 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  }
  function syncCheckin() {
    var body = { deviceId: deviceId(), reminderTime: reminderTime() };
    var n = famName(); if (n) body.userName = n;
    return coreCall('assistente-checkin', body, 15000).then(function () {
      try { localStorage.removeItem('altravi-assistente-checkin-pending'); } catch (e) {}
    }).catch(function () {
      try { localStorage.setItem('altravi-assistente-checkin-pending', todayIso()); } catch (e) {}
    });
  }
  function retryPendingCheckin() {
    try {
      if (localStorage.getItem('altravi-assistente-checkin-pending') === todayIso() && todayCheckin()) syncCheckin();
    } catch (e) {}
  }
  window.addEventListener('online', retryPendingCheckin);
  setTimeout(retryPendingCheckin, 3000);

  // ---------------- LE MIE EMAIL (GMAIL + PEC) + INPS ----------------
  var MAIL_STORE_KEY = 'altravi_mail_v1';
  var MAIL_DEVKEY_KEY = 'altravi_mail_k1';
  var mailProbeState = 'unknown'; // unknown | ready | unavailable
  var mailAccount = null;
  var mailMessages = [];

  var PEC_PRESET_DOMAINS = {
    'pec.it': 'Aruba PEC',
    'pec.aruba.it': 'Aruba PEC',
    'mypec.eu': 'Aruba PEC',
    'gigapec.it': 'Aruba PEC',
    'casellapec.com': 'Aruba PEC',
    'arubapec.it': 'Aruba PEC',
    'postecert.it': 'PosteCert (Poste Italiane)',
    'pec.poste.it': 'PosteCert (Poste Italiane)',
    'legalmail.it': 'Legalmail / InfoCert',
    'cert.legalmail.it': 'Legalmail / InfoCert',
    'pec.tiscali.it': 'Tiscali PEC (Legalmail)',
    'tiscalipec.it': 'Tiscali PEC (Legalmail)',
    'pec.libero.it': 'Libero PEC',
    'pec.virgilio.it': 'Virgilio PEC',
    'postacert.it.net': 'Libero / Virgilio PEC',
    'pec.net': 'Register.it PEC',
    'pec-mail.it': 'Register.it PEC',
    'registerpec.it': 'Register.it PEC',
    'dadapec.com': 'Register.it PEC',
    'sicurezzapostale.it': 'Namirial / Sicurezza Postale',
    'pec.namirial.it': 'Namirial PEC',
    'namirialpec.it': 'Namirial PEC'
  };

  function b64FromBytes(bytes) {
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function bytesFromB64(b64) {
    var bin = atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function getMailCryptoKey() {
    if (!window.crypto || !window.crypto.subtle) return Promise.resolve(null);
    try {
      var raw = localStorage.getItem(MAIL_DEVKEY_KEY);
      if (raw) {
        return crypto.subtle.importKey('raw', bytesFromB64(raw), { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']).catch(function () { return null; });
      }
      var keyBytes = new Uint8Array(32);
      crypto.getRandomValues(keyBytes);
      localStorage.setItem(MAIL_DEVKEY_KEY, b64FromBytes(keyBytes));
      return crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']).catch(function () { return null; });
    } catch (e) {
      return Promise.resolve(null);
    }
  }

  function saveMailCreds(acc) {
    var payload = JSON.stringify(acc);
    return getMailCryptoKey().then(function (key) {
      if (!key) {
        try { localStorage.setItem(MAIL_STORE_KEY, JSON.stringify({ enc: false, d: payload })); } catch (e) {}
        return;
      }
      var iv = new Uint8Array(12);
      crypto.getRandomValues(iv);
      return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, new TextEncoder().encode(payload)).then(function (ct) {
        try {
          localStorage.setItem(MAIL_STORE_KEY, JSON.stringify({
            enc: true,
            iv: b64FromBytes(iv),
            ct: b64FromBytes(new Uint8Array(ct))
          }));
        } catch (e) {}
      });
    });
  }

  function loadMailCreds() {
    var raw = null;
    try { raw = localStorage.getItem(MAIL_STORE_KEY); } catch (e) { return Promise.resolve(null); }
    if (!raw) return Promise.resolve(null);
    var obj;
    try { obj = JSON.parse(raw); } catch (e) { return Promise.resolve(null); }
    if (!obj.enc && obj.d) {
      try { return Promise.resolve(JSON.parse(obj.d)); } catch (e) { return Promise.resolve(null); }
    }
    if (obj.enc && obj.iv && obj.ct) {
      return getMailCryptoKey().then(function (key) {
        if (!key) return null;
        return crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytesFromB64(obj.iv) }, key, bytesFromB64(obj.ct)).then(function (pt) {
          return JSON.parse(new TextDecoder().decode(pt));
        }).catch(function () { return null; });
      });
    }
    return Promise.resolve(null);
  }

  function clearMailCreds() {
    mailAccount = null;
    mailMessages = [];
    try {
      localStorage.removeItem(MAIL_STORE_KEY);
      localStorage.removeItem(MAIL_DEVKEY_KEY);
    } catch (e) {}
  }

  function probeMailBackend() {
    if (mailProbeState === 'ready') return Promise.resolve(true);
    return fetch(CORE_BASE + 'assistente-mail', { method: 'GET' }).then(function (res) {
      if (res.ok) {
        mailProbeState = 'ready';
        return true;
      }
      mailProbeState = 'unavailable';
      return false;
    }).catch(function () {
      mailProbeState = 'unavailable';
      return false;
    });
  }

  function showMailSub(which) {
    ['mail-choose', 'mail-setup-gmail', 'mail-setup-pec', 'mail-inbox', 'mail-detail'].forEach(function (id) {
      var el = $(id);
      if (el) el.hidden = (id !== which);
    });
  }

  function setMsg(id, text) {
    var el = $(id);
    if (!el) return;
    if (!text) { el.hidden = true; el.textContent = ''; }
    else { el.hidden = false; el.textContent = text; }
  }

  function openEmailScreenSafe() {
    try { openEmailScreen(); } catch (e) {}
  }

  function openEmailScreen() {
    $('mail-loading').hidden = false;
    $('mail-soon').hidden = true;
    $('mail-active').hidden = true;
    $('mail-gmail-help-wa').innerHTML = waButtonsHtml(
      'Ciao, mi puoi aiutare a collegare la mia Gmail su Altravì? Serve creare una «password per le app» da 16 lettere su https://myaccount.google.com/apppasswords (con la verifica in due passaggi attiva). Grazie!'
    );

    probeMailBackend().then(function (ok) {
      $('mail-loading').hidden = true;
      if (!ok) {
        $('mail-soon').hidden = false;
        return;
      }
      $('mail-active').hidden = false;
      loadMailCreds().then(function (acc) {
        if (acc && acc.email && acc.password) {
          mailAccount = acc;
          showMailSub('mail-inbox');
          fetchMailList();
        } else {
          showMailSub('mail-choose');
        }
      });
    });
  }

  function mailApiCall(payload) {
    return coreCall('assistente-mail', payload, 35000);
  }

  function renderMailList(messages) {
    var box = $('mail-list');
    if (!messages || !messages.length) {
      box.innerHTML = '<div class="card"><p>Non ci sono email nella posta in arrivo.</p></div>';
      return;
    }
    var html = '';
    messages.forEach(function (m) {
      html += '<button type="button" class="mail-card" data-mail-uid="' + esc(m.uid) + '">' +
        '<span class="mail-card-from">' + esc(m.from || 'Mittente') + '</span>' +
        '<span class="mail-card-subj">' + esc(m.subject || '(senza oggetto)') + '</span>' +
        (m.snippet ? '<span class="mail-card-snip">' + esc(m.snippet) + '</span>' : '') +
        (m.date ? '<span class="mail-card-date">' + esc(m.date) + '</span>' : '') +
        '</button>';
    });
    box.innerHTML = html;
  }

  function fetchMailList() {
    if (!mailAccount) return;
    $('mail-account-label').textContent = (mailAccount.provider === 'gmail' ? 'Gmail collegata' : 'PEC collegata');
    $('mail-account-email').textContent = mailAccount.email;
    setMsg('mail-list-msg', '');
    $('mail-list').innerHTML = '<div class="card center"><p class="progress-label">Sto leggendo le tue ultime email…</p></div>';
    mailApiCall({
      action: 'list',
      provider: mailAccount.provider,
      email: mailAccount.email,
      password: mailAccount.password,
      imapHost: mailAccount.imapHost || '',
      limit: 10
    }).then(function (d) {
      mailMessages = d.messages || [];
      renderMailList(mailMessages);
    }).catch(function (err) {
      $('mail-list').innerHTML = '';
      setMsg('mail-list-msg', (err && err.userMessage) || 'Non riesco a leggere le email adesso. Riprova tra poco.');
    });
  }

  function openMailMessage(uid) {
    if (!mailAccount) return;
    stopSpeak();
    showMailSub('mail-detail');
    $('mail-detail-body').innerHTML = '<div class="card center"><p class="progress-label">Sto leggendo e spiegando questa email…</p></div>';
    mailApiCall({
      action: 'read',
      provider: mailAccount.provider,
      email: mailAccount.email,
      password: mailAccount.password,
      imapHost: mailAccount.imapHost || '',
      uid: uid
    }).then(function (d) {
      var m = d.message || {};
      var s = d.summary || {};
      var html = '<div class="card">';
      if (s.pericolo_truffa === 'rosso') {
        html += '<div class="mail-alert mail-alert-red" role="alert">🚨 ' + esc(s.avviso_truffa || 'Attenzione: potrebbe essere una truffa. Non cliccare link e non pagare nulla.') + '</div>';
      } else if (s.pericolo_truffa === 'giallo') {
        html += '<div class="mail-alert mail-alert-amber" role="alert">⚠️ ' + esc(s.avviso_truffa || 'Attenzione: controlla questa email insieme a un familiare prima di agire.') + '</div>';
      }
      if (!s.aiUsed && s.aiNote) {
        html += '<div class="card source-local"><p class="source-note">' + esc(s.aiNote) + '</p></div>';
      }
      html += '<h2>' + esc(m.subject || '(senza oggetto)') + '</h2>';
      html += '<div class="mail-field"><strong>Chi ti scrive</strong><p>' + esc(s.chi_ti_scrive || m.from || '') + '</p></div>';
      html += '<div class="mail-field"><strong>Cosa vuole</strong><p>' + esc(s.cosa_vuole || '') + '</p></div>';
      html += '<div class="mail-field"><strong>Cosa devi fare e entro quando</strong><p>' + esc(s.cosa_devi_fare || '') + '</p></div>';
      currentSpeech = s.speech || (s.chi_ti_scrive + '. ' + s.cosa_vuole + '. ' + s.cosa_devi_fare);
      html += speakControls();
      var mailLinks = E.extractLinks ? E.extractLinks(m.text || '') : [];
      if (mailLinks.length) {
        html += renderSafeLinksBox(mailLinks, 'questa email da ' + (m.from || 'un mittente'));
      }
      var mailCand = E.extractDeadlineCandidate ? E.extractDeadlineCandidate((m.subject || '') + '\n' + (m.text || ''), m.subject || 'Email da ' + (m.from || 'mittente')) : null;
      if (mailCand) {
        html += renderSaveDeadlineButton(mailCand);
      }
      if (m.attachments && m.attachments.length) {
        html += '<div class="mail-attach">📎 Allegati presenti (non aperti in automatico per sicurezza): <strong>' + esc(m.attachments.join(', ')) + '</strong><p class="muted" style="margin:6px 0 8px">Vuoi che ti spieghi un allegato (PDF o foto)? Salvalo sul telefono e caricalo qui:</p><button type="button" class="btn btn-secondary btn-block" data-go="foto">📸 Leggi e spiega un allegato</button></div>';
      }
      if (m.text) {
        html += '<details class="details"><summary>Leggi il testo originale pulito</summary><pre class="ocr-text">' + linkifySafeText(m.text) + '</pre></details>';
      }
      html += '<div class="next">' +
        waButtonsHtml('Ciao, ho ricevuto questa email da ' + (m.from || 'un mittente') + ' con oggetto «' + (m.subject || '') + '». Mi aiuti a controllarla?') +
        '</div></div>';
      $('mail-detail-body').innerHTML = html;
      if (settings.speak && currentSpeech) speak(currentSpeech, true);
    }).catch(function (err) {
      $('mail-detail-body').innerHTML = '<div class="card"><p class="form-msg">' + esc((err && err.userMessage) || 'Non riesco ad aprire questa email adesso.') + '</p></div>';
    });
  }

  $('btn-choose-gmail').addEventListener('click', function () { setMsg('gmail-msg', ''); showMailSub('mail-setup-gmail'); });
  $('btn-choose-pec').addEventListener('click', function () { setMsg('pec-msg', ''); showMailSub('mail-setup-pec'); });
  $('mail-back-choose-g').addEventListener('click', function () { showMailSub('mail-choose'); });
  $('mail-back-choose-p').addEventListener('click', function () { showMailSub('mail-choose'); });
  $('btn-mail-refresh').addEventListener('click', fetchMailList);
  $('btn-mail-back-list').addEventListener('click', function () { stopSpeak(); showMailSub('mail-inbox'); });
  $('btn-mail-remove').addEventListener('click', function () {
    stopSpeak();
    clearMailCreds();
    $('gmail-pass').value = '';
    $('pec-pass').value = '';
    showMailSub('mail-choose');
  });

  $('pec-addr').addEventListener('input', function () {
    var val = String($('pec-addr').value || '').trim().toLowerCase();
    var at = val.lastIndexOf('@');
    var dom = at > 0 ? val.slice(at + 1) : '';
    var label = PEC_PRESET_DOMAINS[dom] || '';
    var el = $('pec-detect');
    if (label) { el.hidden = false; el.textContent = '✓ Gestore riconosciuto: ' + label; }
    else { el.hidden = true; el.textContent = ''; }
  });

  $('form-gmail').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var email = String($('gmail-addr').value || '').trim();
    var password = String($('gmail-pass').value || '').trim();
    if (!email || email.indexOf('@') === -1) { setMsg('gmail-msg', 'Scrivi il tuo indirizzo Gmail completo.'); return; }
    if (!password) { setMsg('gmail-msg', 'Inserisci la password per le app da 16 lettere.'); return; }
    setMsg('gmail-msg', '');
    $('btn-gmail-connect').disabled = true;
    var candidate = { provider: 'gmail', email: email, password: password, imapHost: '' };
    mailApiCall({ action: 'list', provider: 'gmail', email: email, password: password, limit: 10 }).then(function (d) {
      mailAccount = candidate;
      mailMessages = d.messages || [];
      return saveMailCreds(candidate).then(function () {
        $('mail-account-label').textContent = 'Gmail collegata';
        $('mail-account-email').textContent = email;
        showMailSub('mail-inbox');
        renderMailList(mailMessages);
      });
    }).catch(function (err) {
      setMsg('gmail-msg', (err && err.userMessage) || 'Non riesco a collegare questa Gmail. Controlla email e password per le app.');
    }).then(function () { $('btn-gmail-connect').disabled = false; });
  });

  $('form-pec').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var email = String($('pec-addr').value || '').trim();
    var password = String($('pec-pass').value || '');
    var imapHost = String($('pec-host').value || '').trim();
    if (!email || email.indexOf('@') === -1) { setMsg('pec-msg', 'Scrivi il tuo indirizzo PEC completo.'); return; }
    if (!password) { setMsg('pec-msg', 'Inserisci la password della tua PEC.'); return; }
    setMsg('pec-msg', '');
    $('btn-pec-connect').disabled = true;
    var candidate = { provider: 'pec', email: email, password: password, imapHost: imapHost };
    mailApiCall({ action: 'list', provider: 'pec', email: email, password: password, imapHost: imapHost, limit: 10 }).then(function (d) {
      mailAccount = candidate;
      mailMessages = d.messages || [];
      return saveMailCreds(candidate).then(function () {
        $('mail-account-label').textContent = 'PEC collegata';
        $('mail-account-email').textContent = email;
        showMailSub('mail-inbox');
        renderMailList(mailMessages);
      });
    }).catch(function (err) {
      if (err && err.code === 'host_unknown') { $('pec-advanced').open = true; }
      setMsg('pec-msg', (err && err.userMessage) || 'Non riesco a collegare questa PEC. Controlla indirizzo e password.');
    }).then(function () { $('btn-pec-connect').disabled = false; });
  });

  $('mail-list').addEventListener('click', function (ev) {
    var btn = ev.target.closest('[data-mail-uid]');
    if (!btn) return;
    openMailMessage(btn.getAttribute('data-mail-uid'));
  });

  function renderInpsHelpersSafe() {
    try {
      var box = $('inps-family-wa');
      if (box) {
        box.innerHTML = waButtonsHtml(
          'Ciao, vorrei darti la delega ufficiale INPS così puoi aiutarmi con pensione e pratiche. Qui c\'è la pagina ufficiale INPS con i moduli (AA08 per lo sportello): https://www.inps.it/it/it/dettaglio-scheda.it.schede-servizio-strumento.schede-servizi.delega-dell-identit-digitale-per-accedere-ai-servizi-online.html'
        );
      }
    } catch (e) {}
  }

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


  // ---------------- CONTROLLO SICURO DEI LINK (email, SMS, lettere) ----------------
  function linkifySafeText(text) {
    var src = String(text || '');
    var rx = /(?:https?:\/\/[^\s<>"'()\[\]]+|\bwww\.[a-z0-9.-]+\.[a-z]{2,}(?:\/[^\s<>"'()\[\]]*)?)/gi;
    var out = '';
    var last = 0;
    var m;
    while ((m = rx.exec(src)) !== null) {
      out += esc(src.slice(last, m.index));
      var raw = m[0].replace(/[.,;:!?)'"\]]+$/, '');
      var trail = m[0].slice(raw.length);
      var href = /^www\./i.test(raw) ? ('https://' + raw) : raw;
      out += '<button type="button" class="inline-safe-link" data-safe-url="' + esc(href) + '">' + esc(raw) + '</button>' + esc(trail);
      last = m.index + m[0].length;
    }
    out += esc(src.slice(last));
    return out;
  }

  function renderSafeLinksBox(links, sourceLabel) {
    if (!links || !links.length) return '';
    var html = '<div class="mail-links-box"><strong>🔗 Link trovati (' + links.length + ') — tocca per controllarli prima di aprire</strong>';
    links.forEach(function (u) {
      var info = E.inspectLink ? E.inspectLink(u) : { domain: u, level: 'yellow', badge: 'Controlla' };
      var icon = info.level === 'red' ? '🚨' : (info.level === 'green' ? '✅' : '⚠️');
      var cls = info.level === 'red' ? 'sl-red' : (info.level === 'green' ? 'sl-green' : 'sl-yellow');
      html += '<button type="button" class="safe-link-btn ' + cls + '" data-safe-url="' + esc(info.url || u) + '" data-safe-src="' + esc(sourceLabel || '') + '">' +
        '<span>' + icon + ' ' + esc(info.domain || u) + '<br><small style="font-weight:600;opacity:.85">' + esc(info.badge) + '</small></span>' +
        '<span aria-hidden="true">Controlla →</span></button>';
    });
    html += '</div>';
    return html;
  }

  function openSafeLinkCheck(url, sourceLabel) {
    var dlg = $('link-check');
    if (!dlg || !E.inspectLink) return;
    var info = E.inspectLink(url);
    var badge = $('link-check-badge');
    badge.className = 'link-check-badge ' + (info.level === 'red' ? 'lcb-red' : (info.level === 'green' ? 'lcb-green' : 'lcb-yellow'));
    badge.textContent = (info.level === 'red' ? '🚨 ' : (info.level === 'green' ? '✅ ' : '⚠️ ')) + info.badge;
    $('link-check-title').textContent = info.title;
    $('link-check-domain').textContent = info.domain;
    $('link-check-exp').textContent = info.explanation;
    $('link-check-reasons').innerHTML = (info.reasons || []).map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('');

    var waMsg = 'Ciao, ho trovato questo link' + (sourceLabel ? ' in ' + sourceLabel : '') + ': ' + info.url + ' (sito: ' + info.domain + '). Altravì dice: «' + info.badge + '». Secondo te posso aprirlo?';
    var cs = contacts();
    var waHtml = '';
    if (cs.length) {
      waHtml = '<div class="wa-group" data-wa-msg="' + esc(waMsg) + '">' + cs.map(function (c) {
        return '<a class="btn btn-wa btn-block" href="' + esc(E.buildWhatsApp(c.phone, greet(waMsg, c.name))) + '" target="_blank" rel="noopener">💬 Chiedi a ' + esc(c.name || 'un familiare') + ' su WhatsApp</a>';
      }).join('') + '</div>';
    } else {
      waHtml = '<a class="btn btn-wa btn-block" href="' + esc(E.buildWhatsApp('', waMsg)) + '" target="_blank" rel="noopener">💬 Chiedi a un familiare su WhatsApp</a>';
    }
    $('link-check-wa').innerHTML = waHtml;

    var openBtn = $('link-check-open');
    var closeBtn = $('link-check-close');
    openBtn.href = info.url;
    if (info.level === 'red') {
      openBtn.textContent = 'Apri comunque a mio rischio';
      openBtn.className = 'btn btn-secondary btn-block';
      closeBtn.textContent = 'Chiudi senza aprire (consigliato)';
      closeBtn.className = 'btn btn-primary btn-block';
    } else if (info.level === 'green') {
      openBtn.textContent = 'Apri il sito ufficiale →';
      openBtn.className = 'btn btn-primary btn-block';
      closeBtn.textContent = 'Chiudi';
      closeBtn.className = 'btn btn-secondary btn-block';
    } else {
      openBtn.textContent = 'Apri questo sito →';
      openBtn.className = 'btn btn-secondary btn-block';
      closeBtn.textContent = 'Chiudi senza aprire';
      closeBtn.className = 'btn btn-primary btn-block';
    }

    try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); }
    dlg.scrollTop = 0;
    var lt = $('link-check-title'); if (lt) { lt.setAttribute('tabindex', '-1'); try { lt.focus({ preventScroll: true }); } catch (e) {} }
    dlg.scrollTop = 0;
    if (settings.speak && info.speech) speak(info.speech, true);
  }

  $('link-check-close').addEventListener('click', function () {
    stopSpeak();
    try { $('link-check').close(); } catch (e) { $('link-check').removeAttribute('open'); }
  });
  $('link-check').addEventListener('click', function (ev) {
    if (ev.target === $('link-check')) { stopSpeak(); try { $('link-check').close(); } catch (e) {} }
  });
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-safe-url]');
    if (!b) return;
    ev.preventDefault();
    stopSpeak();
    openSafeLinkCheck(b.getAttribute('data-safe-url'), b.getAttribute('data-safe-src') || '');
  });

  // ---------------- CHIAMA AIUTO ----------------
  function renderAiutoSafe() {
    try { renderAiuto(); } catch (e) {}
  }
  function renderAiuto() {
    var box = $('aiuto-family-box');
    if (!box) return;
    var cs = contacts();
    var presets = [
      { label: '📞 «Mi puoi chiamare appena puoi?»', msg: 'Ciao, ti scrivo da Altravì: mi puoi chiamare appena puoi? Grazie.' },
      { label: '❤️‍🩹 «Non mi sento molto bene, mi puoi aiutare?»', msg: 'Ciao, ti scrivo da Altravì: non mi sento molto bene, puoi chiamarmi o passare appena riesci?' },
      { label: '🏠 «Ho bisogno di una mano in casa»', msg: 'Ciao, ti scrivo da Altravì: ho bisogno di una piccola mano con una cosa qui a casa, quando hai un attimo chiamami.' }
    ];
    if (!cs.length) {
      box.innerHTML = presets.map(function (p) {
        return '<a class="btn btn-wa btn-block" href="' + esc(E.buildWhatsApp('', p.msg)) + '" target="_blank" rel="noopener">💬 ' + esc(p.label) + '</a>';
      }).join('') + '<button type="button" class="btn btn-secondary btn-block" id="aiuto-add-fam">➕ Salva il numero di un familiare</button>';
      var addBtn = $('aiuto-add-fam');
      if (addBtn) addBtn.addEventListener('click', function () { openSettings(); openContactForm(-1); });
      return;
    }
    var html = '';
    cs.forEach(function (c) {
      html += '<div style="margin-top:8px"><strong>' + esc(contactTitle(c)) + '</strong>';
      presets.forEach(function (p) {
        html += '<a class="btn btn-wa btn-block" href="' + esc(E.buildWhatsApp(c.phone, greet(p.msg, c.name))) + '" target="_blank" rel="noopener">' + esc(p.label) + '</a>';
      });
      html += '</div>';
    });
    box.innerHTML = html;
  }

  // ---------------- LE MIE MEDICINE ----------------
  var MEDS_KEY = 'altravi-assistente-medicine-v1';
  var medsData = { list: [], taken: {} };
  try {
    var rawMeds = JSON.parse(localStorage.getItem(MEDS_KEY) || 'null');
    if (rawMeds && Array.isArray(rawMeds.list)) medsData = { list: rawMeds.list, taken: rawMeds.taken || {} };
  } catch (e) {}
  function saveMeds() {
    // tieni solo gli ultimi 14 giorni di storico
    var keys = Object.keys(medsData.taken || {}).sort();
    while (keys.length > 14) { delete medsData.taken[keys.shift()]; }
    try { localStorage.setItem(MEDS_KEY, JSON.stringify(medsData)); } catch (e) {}
    renderHomeRemindersSafe();
  }
  function todayTakenMap() {
    var t = todayIso();
    if (!medsData.taken[t]) medsData.taken[t] = {};
    return medsData.taken[t];
  }
  var selectedMedSlot = 'Mattina';
  $('med-slots').addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-slot]');
    if (!b) return;
    selectedMedSlot = b.getAttribute('data-slot');
    $('med-slots').querySelectorAll('[data-slot]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
    var defTimes = { 'Mattina': '08:00', 'Pranzo': '12:30', 'Sera': '19:30', 'Prima di dormire': '22:00' };
    if (defTimes[selectedMedSlot]) $('med-time').value = defTimes[selectedMedSlot];
  });
  $('btn-med-add-toggle').addEventListener('click', function () {
    $('form-med').hidden = false;
    $('btn-med-add-toggle').hidden = true;
    setMsg('med-msg', '');
    $('med-name').focus();
  });
  $('btn-med-cancel').addEventListener('click', function () {
    $('form-med').hidden = true;
    $('btn-med-add-toggle').hidden = false;
    $('med-name').value = '';
    $('med-note').value = '';
  });
  $('form-med').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var name = String($('med-name').value || '').trim();
    if (!name) { setMsg('med-msg', 'Scrivi il nome della medicina.'); return; }
    medsData.list.push({
      id: 'm' + Date.now() + Math.random().toString(36).slice(2, 5),
      name: name,
      slot: selectedMedSlot || 'Mattina',
      time: $('med-time').value || '',
      note: String($('med-note').value || '').trim()
    });
    saveMeds();
    $('med-name').value = '';
    $('med-note').value = '';
    $('form-med').hidden = true;
    $('btn-med-add-toggle').hidden = false;
    renderMedicine();
  });
  function renderMedicineSafe() { try { renderMedicine(); } catch (e) {} }
  function renderMedicine() {
    var sumBox = $('meds-today-summary');
    var listBox = $('meds-list');
    var waBox = $('meds-wa-box');
    if (!sumBox || !listBox) return;
    var taken = todayTakenMap();
    var list = medsData.list || [];
    if (!list.length) {
      sumBox.innerHTML = '<h2>Nessuna medicina ancora salvata</h2><p class="muted">Tocca «➕ Aggiungi una medicina» qui sotto (o fallo insieme a un familiare). Poi basterà un tocco al giorno per segnarla come presa.</p>';
      listBox.innerHTML = '';
      waBox.innerHTML = waButtonsHtml('Ciao, sto preparando la mia lista delle medicine su Altravì. Quando hai un attimo mi aiuti ad aggiungerle?');
      return;
    }
    var doneCount = list.filter(function (m) { return !!taken[m.id]; }).length;
    sumBox.innerHTML = '<h2>Oggi: ' + doneCount + ' su ' + list.length + ' prese</h2>' +
      '<p class="muted">' + (doneCount === list.length ? 'Bravo/a! Hai preso tutte le medicine di oggi.' : 'Tocca «Segna come presa» quando prendi una medicina.') + '</p>';

    listBox.innerHTML = list.map(function (m) {
      var tAt = taken[m.id] || '';
      return '<div class="med-card' + (tAt ? ' med-done' : '') + '">' +
        '<div class="med-top"><div><p class="med-title">' + esc(m.name) + '</p>' +
        '<p class="med-meta">' + esc(m.slot) + (m.time ? ' · ore ' + esc(m.time) : '') + (m.note ? ' · ' + esc(m.note) : '') + '</p>' +
        (tAt ? '<p class="med-meta" style="color:#166534;font-weight:700">✓ Presa oggi alle ' + esc(tAt) + '</p>' : '') +
        '</div></div>' +
        '<div class="med-actions">' +
        '<button type="button" class="btn ' + (tAt ? 'btn-secondary' : 'btn-primary') + '" data-med-toggle="' + esc(m.id) + '">' + (tAt ? 'Annulla spunta' : '✓ Segna come presa') + '</button>' +
        '<button type="button" class="btn btn-secondary" data-med-del="' + esc(m.id) + '">Togli</button>' +
        '</div></div>';
    }).join('');

    var takenNames = list.filter(function (m) { return !!taken[m.id]; }).map(function (m) { return m.name + ' (' + taken[m.id] + ')'; });
    var leftNames = list.filter(function (m) { return !taken[m.id]; }).map(function (m) { return m.name + ' (' + m.slot + ')'; });
    var waText = takenNames.length
      ? 'Ciao, ti scrivo da Altravì: oggi ho preso le mie medicine: ' + takenNames.join(', ') + '.' + (leftNames.length ? ' Restano: ' + leftNames.join(', ') + '.' : ' Tutte fatte!')
      : 'Ciao, ti scrivo da Altravì: oggi devo ancora prendere le mie medicine (' + leftNames.join(', ') + ').';
    waBox.innerHTML = waButtonsHtml(waText);
  }
  $('meds-list').addEventListener('click', function (ev) {
    var tog = ev.target.closest('[data-med-toggle]');
    if (tog) {
      var id = tog.getAttribute('data-med-toggle');
      var map = todayTakenMap();
      if (map[id]) delete map[id]; else map[id] = nowHM();
      saveMeds();
      renderMedicine();
      return;
    }
    var del = ev.target.closest('[data-med-del]');
    if (del) {
      var did = del.getAttribute('data-med-del');
      medsData.list = medsData.list.filter(function (m) { return m.id !== did; });
      saveMeds();
      renderMedicine();
    }
  });

  // ---------------- SCADENZE E VISITE ----------------
  var DUE_KEY = 'altravi-assistente-scadenze-v1';
  var dueList = [];
  try {
    var rawDue = JSON.parse(localStorage.getItem(DUE_KEY) || '[]');
    if (Array.isArray(rawDue)) dueList = rawDue;
  } catch (e) {}
  function saveDueList() {
    try { localStorage.setItem(DUE_KEY, JSON.stringify(dueList)); } catch (e) {}
    renderHomeRemindersSafe();
  }
  function addDeadlineItem(item) {
    if (!item || !item.title || !item.dateIso) return false;
    var exists = dueList.some(function (x) { return x.title === item.title && x.dateIso === item.dateIso; });
    if (exists) return true;
    dueList.push({
      id: 'd' + Date.now() + Math.random().toString(36).slice(2, 5),
      title: String(item.title).slice(0, 70),
      dateIso: item.dateIso,
      kind: item.kind || 'altro',
      note: String(item.note || item.amount || '').slice(0, 80),
      done: false
    });
    saveDueList();
    return true;
  }
  function renderSaveDeadlineButton(cand) {
    if (!cand || !cand.dateIso) return '';
    return '<div class="next" style="margin:10px 0">' +
      '<button type="button" class="btn btn-secondary btn-block" data-save-due="1" ' +
      'data-due-title="' + esc(cand.title) + '" data-due-iso="' + esc(cand.dateIso) + '" ' +
      'data-due-kind="' + esc(cand.kind || 'altro') + '" data-due-note="' + esc(cand.amount || '') + '">' +
      '📅 Salva nelle mie scadenze (' + esc(cand.dateLabel || shortDate(cand.dateIso)) + (cand.amount ? ' · ' + esc(cand.amount) : '') + ')</button></div>';
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-save-due]');
    if (!b) return;
    addDeadlineItem({
      title: b.getAttribute('data-due-title'),
      dateIso: b.getAttribute('data-due-iso'),
      kind: b.getAttribute('data-due-kind'),
      note: b.getAttribute('data-due-note')
    });
    b.textContent = '✓ Salvata in «Scadenze e visite»';
    b.disabled = true;
  });

  var selectedDueKind = 'bolletta';
  $('due-kinds').addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-kind]');
    if (!b) return;
    selectedDueKind = b.getAttribute('data-kind');
    $('due-kinds').querySelectorAll('[data-kind]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
  });
  $('btn-due-add-toggle').addEventListener('click', function () {
    $('form-due').hidden = false;
    $('btn-due-add-toggle').hidden = true;
    if (!$('due-date').value) $('due-date').value = todayIso();
    setMsg('due-msg', '');
    $('due-name').focus();
  });
  $('btn-due-cancel').addEventListener('click', function () {
    $('form-due').hidden = true;
    $('btn-due-add-toggle').hidden = false;
    $('due-name').value = '';
    $('due-note').value = '';
  });
  $('form-due').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var title = String($('due-name').value || '').trim();
    var dateIso = String($('due-date').value || '').trim();
    if (!title) { setMsg('due-msg', 'Scrivi cos\'è questa scadenza o visita.'); return; }
    if (!dateIso) { setMsg('due-msg', 'Scegli una data.'); return; }
    addDeadlineItem({ title: title, dateIso: dateIso, kind: selectedDueKind, note: String($('due-note').value || '').trim() });
    $('due-name').value = '';
    $('due-note').value = '';
    $('form-due').hidden = true;
    $('btn-due-add-toggle').hidden = false;
    renderScadenze();
  });

  function daysUntil(iso) {
    var a = new Date(todayIso() + 'T00:00:00');
    var b = new Date(iso + 'T00:00:00');
    return Math.round((b - a) / 86400000);
  }
  function renderScadenzeSafe() { try { renderScadenze(); } catch (e) {} }
  function renderScadenze() {
    var box = $('due-list');
    var waBox = $('due-wa-box');
    if (!box) return;
    var sorted = dueList.slice().sort(function (a, b) {
      if (!!a.done !== !!b.done) return a.done ? 1 : -1;
      return String(a.dateIso).localeCompare(String(b.dateIso));
    });
    if (!sorted.length) {
      box.innerHTML = '<div class="card"><h2>Nessuna scadenza salvata</h2><p class="muted">Puoi aggiungerla qui sotto, oppure quando fotografi una bolletta o leggi un\'email vedrai il tasto «Salva nelle mie scadenze».</p></div>';
      waBox.innerHTML = waButtonsHtml('Ciao, sto usando «Scadenze e visite» su Altravì per tenere ordinate bollette e visite.');
      return;
    }
    var kindLabels = { bolletta: 'Bolletta / pagamento', visita: 'Visita medica', ufficio: 'INPS / ufficio', altro: 'Promemoria' };
    box.innerHTML = sorted.map(function (d) {
      var diff = daysUntil(d.dateIso);
      var badgeCls = d.done ? 'due-badge-green' : (diff < 0 ? 'due-badge-red' : (diff <= 7 ? 'due-badge-amber' : 'due-badge-green'));
      var badgeTxt = d.done ? 'Fatta' : (diff < 0 ? 'Scaduta' : (diff === 0 ? 'Oggi' : (diff === 1 ? 'Domani' : (diff <= 7 ? 'Tra ' + diff + ' giorni' : shortDate(d.dateIso)))));
      return '<div class="due-card' + (d.done ? ' due-done' : '') + '">' +
        '<div class="due-top"><div><p class="due-title">' + esc(d.title) + '</p>' +
        '<p class="due-meta">' + esc(kindLabels[d.kind] || 'Promemoria') + ' · ' + esc(shortDate(d.dateIso)) + (d.note ? ' · ' + esc(d.note) : '') + '</p></div>' +
        '<span class="due-badge ' + badgeCls + '">' + esc(badgeTxt) + '</span></div>' +
        '<div class="due-actions">' +
        '<button type="button" class="btn ' + (d.done ? 'btn-secondary' : 'btn-primary') + '" data-due-done="' + esc(d.id) + '">' + (d.done ? 'Riapri' : '✓ Fatta / Pagata') + '</button>' +
        '<button type="button" class="btn btn-secondary" data-due-del="' + esc(d.id) + '">Togli</button>' +
        '</div></div>';
    }).join('');

    var openItems = sorted.filter(function (d) { return !d.done; }).slice(0, 6);
    var waMsg = openItems.length
      ? 'Ciao, ti mando da Altravì le mie prossime scadenze e visite: ' + openItems.map(function (d) { return d.title + ' (' + shortDate(d.dateIso) + (d.note ? ', ' + d.note : '') + ')'; }).join('; ') + '.'
      : 'Ciao, ti scrivo da Altravì: tutte le mie scadenze salvate sono a posto!';
    waBox.innerHTML = waButtonsHtml(waMsg);
  }
  $('due-list').addEventListener('click', function (ev) {
    var done = ev.target.closest('[data-due-done]');
    if (done) {
      var id = done.getAttribute('data-due-done');
      dueList.forEach(function (x) { if (x.id === id) x.done = !x.done; });
      saveDueList();
      renderScadenze();
      return;
    }
    var del = ev.target.closest('[data-due-del]');
    if (del) {
      var did = del.getAttribute('data-due-del');
      dueList = dueList.filter(function (x) { return x.id !== did; });
      saveDueList();
      renderScadenze();
    }
  });

  // ---------------- PROMEMORIA GENTILI IN HOME ----------------
  function renderHomeRemindersSafe() {
    try { renderHomeReminders(); } catch (e) {}
  }
  function renderHomeReminders() {
    var box = $('home-reminders');
    var medsSub = $('home-meds-sub');
    var dueSub = $('home-due-sub');
    var items = [];
    var taken = todayTakenMap();
    var mList = medsData.list || [];
    if (medsSub) {
      if (mList.length) {
        var doneM = mList.filter(function (m) { return !!taken[m.id]; }).length;
        medsSub.textContent = 'Oggi prese ' + doneM + ' su ' + mList.length;
      } else {
        medsSub.textContent = 'Segna quelle di oggi e avvisa i familiari';
      }
    }
    var now = nowHM();
    var dueMeds = mList.filter(function (m) { return !taken[m.id] && m.time && now >= m.time; });
    if (dueMeds.length) {
      items.push({ go: 'medicine', urgent: false, text: '💊 Ricorda le medicine di oggi: ' + dueMeds.map(function (m) { return m.name; }).join(', ') });
    }
    var openDue = dueList.filter(function (d) { return !d.done; });
    if (dueSub) {
      dueSub.textContent = openDue.length ? (openDue.length + (openDue.length === 1 ? ' da ricordare' : ' da ricordare')) : 'Bollette, lettere e appuntamenti da ricordare';
    }
    var soonDue = openDue.filter(function (d) { return daysUntil(d.dateIso) <= 7; });
    if (soonDue.length) {
      var hasOver = soonDue.some(function (d) { return daysUntil(d.dateIso) < 0; });
      items.push({ go: 'scadenze', urgent: hasOver, text: '📅 ' + soonDue.length + (soonDue.length === 1 ? ' scadenza vicina: ' + soonDue[0].title : ' scadenze vicine o scadute') });
    }
    if (!box) return;
    if (!items.length) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = items.map(function (it) {
      return '<button type="button" class="home-rem-btn' + (it.urgent ? ' urgent' : '') + '" data-go="' + it.go + '"><span>' + esc(it.text) + '</span><span aria-hidden="true">Apri →</span></button>';
    }).join('');
  }
  renderHomeRemindersSafe();

  // apri la schermata indicata nell'indirizzo
  var initial = (location.hash || '').slice(1);
  try { history.replaceState({ s: 'home' }, '', location.pathname + location.search); } catch (e) {}
  if (initial && (screens[initial] || initial === 'screenshot')) show(initial);
  window.__altraviBridge = {
    show: show,
    speak: speak,
    stopSpeak: stopSpeak,
    coreCall: coreCall,
    contacts: contacts,
    settings: settings,
    saveSettings: saveSettings,
    esc: esc,
    todayIso: todayIso,
    compressImage: compressImage,
    getDeviceId: getDeviceId,
    showRemoteResult: showRemoteResult,
    addDeadlineItem: addDeadlineItem,
    refreshDeadlines: function () {
      try {
        var raw = JSON.parse(localStorage.getItem(DUE_KEY) || '[]');
        if (Array.isArray(raw)) dueList = raw;
      } catch (e) {}
      renderScadenzeSafe();
      renderHomeRemindersSafe();
    }
  };
  window.__altraviAssistente = { version: APP_VERSION };
})();
