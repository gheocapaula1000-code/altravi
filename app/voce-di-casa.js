/* Altravì – Mai più soli: «La voce di casa» (voce clonata del figlio con consenso e cancellazione). */
(function () {
  'use strict';
  var BASE = 'https://jpunnzgixcghuydstdlt.supabase.co/functions/v1/altravi-ia';
  var SESSION_KEY = 'altravia_session';
  var state = { loaded: false, hasVoice: false, voice: null, messages: [] };
  var currentAudio = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function getToken() {
    try { var s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); return s && s.access_token ? s.access_token : ''; }
    catch (_) { return ''; }
  }
  async function api(path, method, body) {
    var tok = getToken();
    var headers = { 'Content-Type': 'application/json' };
    if (tok) headers.Authorization = 'Bearer ' + tok;
    var r = await fetch(BASE + path, {
      method: method || 'GET',
      headers: headers,
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store'
    });
    var data = await r.json().catch(function () { return {}; });
    return { ok: r.ok, status: r.status, data: data || {} };
  }

  function playBase64Audio(b64, mime) {
    if (currentAudio) { try { currentAudio.pause(); } catch (_) {} currentAudio = null; }
    var audio = new Audio('data:' + (mime || 'audio/mpeg') + ';base64,' + b64);
    currentAudio = audio;
    return audio.play();
  }

  async function refresh() {
    if (!getToken()) return state;
    var r = await api('/family/voice', 'GET');
    if (r.ok && r.data) {
      state.loaded = true;
      state.hasVoice = !!r.data.hasVoice;
      state.voice = r.data.voice || null;
      state.messages = Array.isArray(r.data.messages) ? r.data.messages : [];
      renderSeniorCard();
    }
    return state;
  }

  async function speak(text, category, messageId, statusEl) {
    if (!text) return false;
    if (statusEl) statusEl.textContent = 'Preparo la voce di casa…';
    var tok = getToken();
    var res;
    try {
      res = await fetch(BASE + '/family/voice/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
        body: JSON.stringify({ text: text, category: category || 'preview', messageId: messageId || undefined, stream: true }),
        cache: 'no-store'
      });
    } catch (_) {
      if (statusEl) statusEl.textContent = 'Non riesco a riprodurre la voce adesso.';
      return false;
    }
    var ct = res.headers.get('Content-Type') || '';
    if (!res.ok || ct.indexOf('audio/') !== 0) {
      var err = await res.json().catch(function () { return {}; });
      if (statusEl) statusEl.textContent = (err && err.error && err.error.message) || 'Non riesco a riprodurre la voce adesso.';
      return false;
    }
    var blob = await res.blob();
    if (currentAudio) { try { currentAudio.pause(); } catch (_) {} currentAudio = null; }
    var url = URL.createObjectURL(blob);
    var audio = new Audio(url);
    audio.controls = false;
    audio.setAttribute('controlsList', 'nodownload noplaybackrate');
    audio.setAttribute('disableRemotePlayback', '');
    currentAudio = audio;
    audio.onended = function () { try { URL.revokeObjectURL(url); } catch (_) {} };
    if (statusEl) statusEl.textContent = 'In ascolto con la voce di casa…';
    try {
      await audio.play();
      return true;
    } catch (_) {
      if (statusEl) statusEl.textContent = 'Tocca di nuovo il pulsante per avviare l’audio.';
      return false;
    }
  }

  function renderSeniorCard() {
    var existing = document.getElementById('altravi-voce-casa-card');
    if (!state.hasVoice || !state.voice || !state.voice.enabled) {
      if (existing) existing.remove();
      return;
    }
    var anchor = document.getElementById('mps-home') || document.getElementById('intro') || document.getElementById('contenuto');
    if (!anchor) return;
    var v = state.voice;
    var msg = state.messages && state.messages[0] ? state.messages[0] : null;
    if (!existing) {
      existing = document.createElement('section');
      existing.id = 'altravi-voce-casa-card';
      existing.className = 'mps-box';
      existing.style.cssText = 'margin:12px auto;max-width:640px;padding:16px;border-radius:18px;border:1.5px solid rgba(167,139,250,.45);background:linear-gradient(145deg,rgba(34,26,74,.92),rgba(14,22,48,.92))';
      anchor.parentNode.insertBefore(existing, anchor.nextSibling);
    }
    var h = '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px">'
      + '<strong style="font-size:1.05rem;color:#e9d5ff">🎙️ La voce di casa · ' + esc(v.childName) + '</strong>'
      + '<span style="font-size:.78rem;color:#86efac;background:rgba(34,197,94,.16);padding:3px 9px;border-radius:999px">Attiva</span>'
      + '</div>';
    if (msg) {
      h += '<div style="background:rgba(255,255,255,.06);border-radius:14px;padding:12px;margin-bottom:10px">'
        + '<div style="font-size:.9rem;color:#c4b5fd;margin-bottom:4px">💌 Messaggio da ' + esc(msg.child_name || v.childName) + '</div>'
        + '<div style="font-size:1.02rem;color:#f8fafc;margin-bottom:8px">«' + esc(msg.text) + '»</div>'
        + '<button type="button" class="mps-btn mps-btn-primary" id="vdc-play-msg">🔊 Ascolta il messaggio di ' + esc(msg.child_name || v.childName) + '</button>'
        + '</div>';
    }
    h += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">';
    if (v.useForCheckin) {
      h += '<button type="button" class="mps-btn mps-btn-soft" id="vdc-play-morning">☀️ Buongiorno da ' + esc(v.childName) + '</button>';
    }
    if (v.useForMedicines) {
      h += '<button type="button" class="mps-btn mps-btn-soft" id="vdc-play-med">💊 Promemoria medicine</button>';
    }
    h += '</div><p id="vdc-senior-status" style="margin:8px 0 0;font-size:.9rem;color:#cbd5e1;min-height:18px"></p>';
    existing.innerHTML = h;

    var st = existing.querySelector('#vdc-senior-status');
    var bMsg = existing.querySelector('#vdc-play-msg');
    if (bMsg && msg) bMsg.onclick = function () { speak(msg.text, 'message', msg.id, st); };
    var bMorn = existing.querySelector('#vdc-play-morning');
    if (bMorn) bMorn.onclick = function () {
      var t = 'Buongiorno ' + (v.parentLabel || 'Mamma') + ', sono ' + (v.childName || 'tuo figlio') + '. Ricordati di premere Sto bene oggi, così so subito che va tutto bene. Ti voglio bene!';
      speak(t, 'checkin', null, st);
    };
    var bMed = existing.querySelector('#vdc-play-med');
    if (bMed) bMed.onclick = function () {
      var medLine = (v.parentLabel || 'Mamma') + ', hai preso la pastiglia delle 9? Se l’hai già presa, segnala pure nelle tue medicine.';
      try {
        var meds = JSON.parse(localStorage.getItem('altravia_mps_meds') || '[]');
        if (Array.isArray(meds) && meds[0] && meds[0].name) {
          medLine = (v.parentLabel || 'Mamma') + ', hai preso ' + meds[0].name + (meds[0].time ? ' delle ' + meds[0].time : '') + '?';
        }
      } catch (_) {}
      speak(medLine, 'medicines', null, st);
    };
  }

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onloadend = function () { resolve(String(reader.result || '')); };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  async function renderChildrenPanel(root) {
    if (!root) return;
    root.innerHTML = '<p style="color:#cbd5e1">Carico «La voce di casa»…</p>';
    await refresh();
    var v = state.voice;
    var html = [];
    html.push('<div class="mps-box">');
    html.push('<h3>🎙️ La voce di casa</h3>');
    html.push('<p style="color:#cbd5e1;font-size:.95rem;margin-top:0">Registra circa 1 minuto della tua voce: il tuo genitore sentirà il buongiorno, i promemoria delle medicine, le notizie e i tuoi messaggi personali <strong>con la tua voce</strong>.</p>');
    html.push('</div>');

    if (state.hasVoice && v) {
      html.push('<div class="mps-box" style="border-color:rgba(34,197,94,.45)">');
      html.push('<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px"><strong>Voce di ' + esc(v.childName) + ' per ' + esc(v.parentLabel) + '</strong><label style="display:flex;align-items:center;gap:6px;font-weight:700"><input type="checkbox" id="vdc-toggle-on"' + (v.enabled ? ' checked' : '') + ' /> Attiva</label></div>');
      html.push('<div style="display:grid;gap:8px;margin-bottom:12px">');
      html.push('<label style="display:flex;align-items:center;gap:8px"><input type="checkbox" id="vdc-use-med"' + (v.useForMedicines ? ' checked' : '') + ' /> Promemoria medicine («' + esc(v.parentLabel) + ', hai preso la pastiglia delle 9?»)</label>');
      html.push('<label style="display:flex;align-items:center;gap:8px"><input type="checkbox" id="vdc-use-chk"' + (v.useForCheckin ? ' checked' : '') + ' /> Buongiorno e promemoria «Sto bene»</label>');
      html.push('<label style="display:flex;align-items:center;gap:8px"><input type="checkbox" id="vdc-use-news"' + (v.useForNews ? ' checked' : '') + ' /> Lettura delle notizie</label>');
      html.push('<label style="display:flex;align-items:center;gap:8px"><input type="checkbox" id="vdc-use-comp"' + (v.useForCompanionship ? ' checked' : '') + ' /> Brevi frasi di compagnia (facoltativo)</label>');
      html.push('</div>');
      html.push('<div class="mps-btn-row" style="margin-bottom:10px">');
      html.push('<button type="button" class="mps-btn mps-btn-primary" id="vdc-test-play">🔊 Prova un promemoria</button>');
      html.push('<button type="button" class="mps-btn mps-btn-soft" id="vdc-delete-btn" style="color:#fca5a5">🗑️ Elimina la voce</button>');
      html.push('</div>');
      html.push('<p id="vdc-manage-status" class="mps-status" role="status"></p>');
      html.push('</div>');

      html.push('<div class="mps-box">');
      html.push('<h3>💌 Scrivi un messaggio personale</h3>');
      html.push('<p style="color:#cbd5e1;font-size:.92rem;margin-top:0">Scrivi un pensiero: apparirà sulla schermata di ' + esc(v.parentLabel) + ' e potrà ascoltarlo subito con la tua voce.</p>');
      html.push('<textarea id="vdc-msg-text" rows="3" maxlength="400" placeholder="Es. Ciao Mamma, passo da te domani alle 16 con le paste. Riposati!" style="width:100%;border-radius:12px;padding:10px;background:#0f172a;color:#f8fafc;border:1px solid rgba(148,163,184,.35);font:inherit"></textarea>');
      html.push('<button type="button" class="mps-btn mps-btn-green" id="vdc-msg-send" style="margin-top:8px">Invia e fai ascoltare con la mia voce</button>');
      html.push('<p id="vdc-msg-status" class="mps-status" role="status"></p>');
      html.push('</div>');
    }

    html.push('<div class="mps-box">');
    html.push('<h3>' + (state.hasVoice ? '🔄 Registra di nuovo la tua voce' : '1. Leggi ad alta voce il testo e la frase di controllo (circa 1 minuto)') + '</h3>');
    html.push('<div style="background:rgba(255,255,255,.06);border-radius:14px;padding:14px;font-size:1rem;line-height:1.55;color:#f1f5f9;margin-bottom:12px">');
    html.push('«Buongiorno! Spero che tu abbia dormito bene. Ricordati di premere Sto bene oggi, così so subito che va tutto bene e sto tranquillo. Hai preso la pastiglia della mattina con un bel bicchiere d’acqua? Non avere fretta, fai tutto con calma. Oggi è una bella giornata per fare due passi o ascoltare un po’ di musica. Se arriva un messaggio strano o una lettera complicata, non ti preoccupare: guardiamola insieme e non cliccare niente di fretta. Ti mando un abbraccio grande, ci sentiamo prestissimo!»');
    html.push('</div>');
    html.push('<div id="vdc-phrase-box" style="background:rgba(124,58,237,.18);border:1.5px solid rgba(196,181,253,.5);border-radius:14px;padding:12px 14px;margin-bottom:12px"><strong>Frase di controllo, da leggere alla fine:</strong><p id="vdc-phrase" style="margin:6px 0 0;font-size:1.08rem;color:#fff">Sto preparando la frase…</p><p style="margin:6px 0 0;font-size:.86rem;color:#cbd5e1">Per sicurezza la voce si registra solo dal vivo con il microfono, senza caricare file.</p></div>');
    html.push('<div class="mps-field"><label for="vdc-child-name">Il tuo nome</label><input type="text" id="vdc-child-name" value="' + esc((v && v.childName) || '') + '" placeholder="Es. Marco o Giulia" /></div>');
    html.push('<div class="mps-field"><label for="vdc-parent-label">Come chiami il tuo genitore?</label><input type="text" id="vdc-parent-label" value="' + esc((v && v.parentLabel) || 'Mamma') + '" placeholder="Es. Mamma, Papà, Nonna" /></div>');

    html.push('<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:10px 0">');
    html.push('<button type="button" class="mps-btn mps-btn-primary" id="vdc-rec-start">🎙️ Inizia registrazione (1 min)</button>');
    html.push('<button type="button" class="mps-btn mps-btn-soft" id="vdc-rec-stop" hidden>⏹️ Ferma</button>');
    html.push('<span id="vdc-rec-timer" style="font-weight:700;color:#fde68a">00:00 / 01:00</span>');
    html.push('</div>');
    html.push('<div style="height:8px;border-radius:999px;background:rgba(255,255,255,.1);overflow:hidden;margin-bottom:8px"><div id="vdc-meter" style="height:100%;width:0%;background:#22c55e;transition:width .1s"></div></div>');
    html.push('<p id="vdc-quality-msg" style="font-size:.9rem;color:#cbd5e1;margin:0 0 10px">Consiglio: registra in una stanza silenziosa, parlando vicino al telefono con tono caldo e naturale.</p>');
    html.push('<audio id="vdc-preview-audio" controls controlslist="nodownload" hidden style="width:100%;margin-bottom:10px"></audio>');

    html.push('<div style="background:rgba(15,23,42,.7);border:1px solid rgba(196,181,253,.3);border-radius:12px;padding:12px;margin-bottom:12px;font-size:.9rem;display:grid;gap:8px">');
    html.push('<label style="display:flex;align-items:flex-start;gap:8px"><input type="checkbox" id="vdc-c1" /> <span>Dichiaro che questa è la <strong>mia voce</strong> e autorizzo Altravì a crearne una copia vocale per il mio familiare.</span></label>');
    html.push('<label style="display:flex;align-items:flex-start;gap:8px"><input type="checkbox" id="vdc-c2" /> <span>Confermo che verrà usata <strong>solo per la mia famiglia</strong> e mai per chiamare o fingermi qualcun altro verso terzi. So che la voce non può parlare di soldi, pagamenti o codici. Posso eliminarla in qualsiasi momento (verrà rimossa anche dal servizio tecnico di sintesi vocale).</span></label>');
    html.push('</div>');
    html.push('<button type="button" class="mps-btn mps-btn-green" id="vdc-create-btn" disabled>✨ Crea «La voce di casa»</button>');
    html.push('<p id="vdc-create-status" class="mps-status" role="status"></p>');
    html.push('</div>');

    root.innerHTML = html.join('');

    // Wire manage controls
    if (state.hasVoice && v) {
      var stMan = root.querySelector('#vdc-manage-status');
      var savePrefs = async function () {
        var r = await api('/family/voice', 'PATCH', {
          enabled: !!root.querySelector('#vdc-toggle-on').checked,
          useForMedicines: !!root.querySelector('#vdc-use-med').checked,
          useForCheckin: !!root.querySelector('#vdc-use-chk').checked,
          useForNews: !!root.querySelector('#vdc-use-news').checked,
          useForCompanionship: !!root.querySelector('#vdc-use-comp').checked,
        });
        if (r.ok && r.data.voice) {
          state.voice = r.data.voice;
          renderSeniorCard();
          stMan.textContent = state.voice.enabled ? 'Impostazioni salvate. La voce di casa è attiva.' : 'La voce di casa è stata messa in pausa.';
        }
      };
      ['#vdc-toggle-on','#vdc-use-med','#vdc-use-chk','#vdc-use-news','#vdc-use-comp'].forEach(function (id) {
        var el = root.querySelector(id);
        if (el) el.addEventListener('change', savePrefs);
      });
      var btnTest = root.querySelector('#vdc-test-play');
      if (btnTest) btnTest.onclick = function () {
        speak((v.parentLabel || 'Mamma') + ', hai preso la pastiglia delle 9? Ti mando un bacio!', 'preview', null, stMan);
      };
      var btnDel = root.querySelector('#vdc-delete-btn');
      if (btnDel) btnDel.onclick = async function () {
        if (!window.confirm('Vuoi eliminare definitivamente «La voce di casa»? Verrà cancellata subito sia da Altravì sia dal servizio tecnico di sintesi vocale.')) return;
        stMan.textContent = 'Elimino la voce di casa…';
        var r = await api('/family/voice', 'DELETE');
        if (r.ok) {
          state.hasVoice = false; state.voice = null;
          renderSeniorCard();
          renderChildrenPanel(root);
        } else {
          stMan.textContent = 'Non riesco a eliminare la voce adesso. Riprova.';
        }
      };
      var btnSendMsg = root.querySelector('#vdc-msg-send');
      var stMsg = root.querySelector('#vdc-msg-status');
      if (btnSendMsg) btnSendMsg.onclick = async function () {
        var txt = String((root.querySelector('#vdc-msg-text') || {}).value || '').trim();
        if (!txt) { stMsg.textContent = 'Scrivi prima il messaggio.'; return; }
        btnSendMsg.disabled = true;
        stMsg.textContent = 'Invio il messaggio…';
        var r = await api('/family/voice/message', 'POST', { text: txt, childName: v.childName });
        btnSendMsg.disabled = false;
        if (r.ok) {
          root.querySelector('#vdc-msg-text').value = '';
          stMsg.textContent = 'Messaggio inviato! Ora ' + esc(v.parentLabel) + ' può ascoltarlo dalla sua schermata.';
          await refresh();
          speak(txt, 'message', r.data.message && r.data.message.id, stMsg);
        } else {
          stMsg.textContent = (r.data && r.data.error && r.data.error.message) || 'Errore durante l’invio.';
        }
      };
    }

    // Wire recorder + file upload + quality check
    var phraseToken = '';
    var recordedLive = false;
    async function loadPhrase() {
      var el = root.querySelector('#vdc-phrase');
      if (!el) return;
      var pr = await api('/family/voice/phrase', 'GET');
      if (pr.ok && pr.data && pr.data.phrase) { phraseToken = pr.data.phraseToken || ''; el.textContent = '«' + pr.data.phrase + '»'; }
      else el.textContent = 'Non riesco a mostrare la frase adesso. Ricarica la pagina.';
    }
    loadPhrase();
    var recordedBlob = null;

    var recordedSec = 0;
    var mediaRec = null;
    var stream = null;
    var timerId = null;
    var rafId = null;
    var rmsSum = 0;
    var rmsCount = 0;
    var btnStart = root.querySelector('#vdc-rec-start');
    var btnStop = root.querySelector('#vdc-rec-stop');
    var timerEl = root.querySelector('#vdc-rec-timer');
    var meterEl = root.querySelector('#vdc-meter');
    var qualEl = root.querySelector('#vdc-quality-msg');
    var prevAudio = root.querySelector('#vdc-preview-audio');
    var btnCreate = root.querySelector('#vdc-create-btn');
    var stCreate = root.querySelector('#vdc-create-status');
    var c1 = root.querySelector('#vdc-c1');
    var c2 = root.querySelector('#vdc-c2');

    function updateReady() {
      btnCreate.disabled = !(recordedBlob && c1.checked && c2.checked);
    }
    c1.onchange = updateReady;
    c2.onchange = updateReady;


    function stopRecording() {
      if (timerId) { clearInterval(timerId); timerId = null; }
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      if (mediaRec && mediaRec.state !== 'inactive') mediaRec.stop();
      if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
      btnStart.hidden = false;
      btnStop.hidden = true;
      meterEl.style.width = '0%';
    }

    btnStart.onclick = async function () {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        qualEl.textContent = 'Questo browser non permette la registrazione dal microfono. Apri Altravì da Chrome o Safari aggiornati.';
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      } catch (_) {
        qualEl.textContent = 'Permesso microfono negato. Consentilo dalle impostazioni del browser e riprova.';
        return;
      }
      var chunks = [];
      recordedBlob = null;
      recordedSec = 0;
      rmsSum = 0; rmsCount = 0;
      var mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : (MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : '');
      mediaRec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      mediaRec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      mediaRec.onstop = function () {
        recordedBlob = new Blob(chunks, { type: mediaRec.mimeType || 'audio/webm' });
        recordedLive = true;
        prevAudio.src = URL.createObjectURL(recordedBlob);
        prevAudio.hidden = false;
        var avgRms = rmsCount ? (rmsSum / rmsCount) : 0.05;
        if (recordedSec < 25) {
          qualEl.textContent = '⚠️ Registrazione breve (' + recordedSec + ' s). Per una voce fedele conviene registrare almeno 30–60 secondi: puoi riregistrare oppure provare comunque.';
        } else if (avgRms < 0.012) {
          qualEl.textContent = '⚠️ Volume molto basso: avvicinati al microfono e riregistra per una qualità migliore.';
        } else {
          qualEl.textContent = '✅ Ottimo audio pulito (' + recordedSec + ' s). Ascolta l’anteprima e poi tocca «Crea La voce di casa».';
        }
        updateReady();
      };
      mediaRec.start();
      btnStart.hidden = true;
      btnStop.hidden = false;
      qualEl.textContent = 'Registrazione in corso… leggi il testo con calma e naturalezza.';
      var startedAt = Date.now();
      timerId = setInterval(function () {
        recordedSec = Math.floor((Date.now() - startedAt) / 1000);
        var mm = String(Math.floor(recordedSec / 60)).padStart(2, '0');
        var ss = String(recordedSec % 60).padStart(2, '0');
        timerEl.textContent = mm + ':' + ss + ' / 01:00';
        if (recordedSec >= 75) stopRecording();
      }, 250);
      try {
        var ac = new (window.AudioContext || window.webkitAudioContext)();
        var src = ac.createMediaStreamSource(stream);
        var an = ac.createAnalyser();
        an.fftSize = 512;
        src.connect(an);
        var buf = new Uint8Array(an.fftSize);
        var tick = function () {
          an.getByteTimeDomainData(buf);
          var sum = 0;
          for (var i = 0; i < buf.length; i++) { var d = (buf[i] - 128) / 128; sum += d * d; }
          var rms = Math.sqrt(sum / buf.length);
          rmsSum += rms; rmsCount++;
          meterEl.style.width = Math.min(100, Math.round(rms * 360)) + '%';
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      } catch (_) {}
    };
    btnStop.onclick = stopRecording;

    btnCreate.onclick = async function () {
      if (!recordedBlob || !c1.checked || !c2.checked) return;
      btnCreate.disabled = true;
      stCreate.textContent = 'Sto creando «La voce di casa»… ci vogliono circa 10–15 secondi.';
      try {
        var b64 = await blobToBase64(recordedBlob);
        var r = await api('/family/voice/clone', 'POST', {
          audioBase64: b64,
          mimeType: recordedBlob.type || 'audio/webm',
          childName: String((root.querySelector('#vdc-child-name') || {}).value || 'Familiare').trim(),
          parentLabel: String((root.querySelector('#vdc-parent-label') || {}).value || 'Mamma').trim(),
          consentVoice: true,
          consentFamilyOnly: true,
          consentNoImpersonation: true,
          recordedLive: recordedLive === true,
          phraseToken: phraseToken,
        });
        if (r.ok && r.data && r.data.voice) {
          state.hasVoice = true;
          state.voice = r.data.voice;
          renderSeniorCard();
          stCreate.textContent = '✅ «La voce di casa» è pronta!';
          renderChildrenPanel(root);
        } else {
          stCreate.textContent = (r.data && r.data.error && r.data.error.message) || 'Non riesco a creare la voce. Riprova con un audio più pulito.';
          btnCreate.disabled = false;
        }
      } catch (_) {
        stCreate.textContent = 'Errore di rete durante la creazione. Riprova.';
        btnCreate.disabled = false;
      }
    };
  }

  window.AltraviVoceCasa = {
    refresh: refresh,
    speak: speak,
    renderChildrenPanel: renderChildrenPanel,
    renderSeniorCard: renderSeniorCard,
    getState: function () { return state; }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(refresh, 1200); });
  } else {
    setTimeout(refresh, 1200);
  }
})();
