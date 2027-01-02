/* Altravì – Mai più soli (Fase 1) — v0.1.85
   Unisce dentro Altravì le funzioni di sicurezza quotidiana e compagnia:
   - Sto bene oggi (conferma giornaliera, storico 7 giorni, promemoria, invio WhatsApp/SMS)
   - SOS Aiuto (112, 116 117, avviso familiari WhatsApp/SMS + avviso chiaro «non sostituisce il 112»)
   - Le mie medicine (lista, dosi, scorte/avviso finendo, spunta giornaliera, promemoria locali)
   - È una truffa? (controllo rapido + collegamento allo strumento IA)
   - Lettere spiegate (spiegazione semplice di lettere e bollette)
   - QR di emergenza (Gratis per tutti, anche senza abbonamento e senza internet, 4 formati, scarica/stampa)
   - Modalità facile (testi grandi, alto contrasto, schermata calma)
   - Cura famiglia (familiari fidati, scheda salute, note cura, riepilogo WhatsApp, copia/ripristino compatibile Lostey)
   - Modalità Compagnia (saluto caldo, memoria reale senza nomi inventati, chiacchiere e notizie)
*/
(function () {
  'use strict';

  var CHECKIN_API = 'https://jpunnzgixcghuydstdlt.supabase.co/functions/v1/assistente-checkin';
  var WA_SUPPORT = 'https://wa.me/393520966114?text=' + encodeURIComponent('Ciao, ti scrivo da Altravì');

  var K = {
    FACILE: 'altravia_modalita_facile',
    CHECKINS: 'altravia_mps_checkins',
    REMINDER: 'altravia_mps_checkin_time',
    MEDS: 'altravia_mps_meds',
    MEDS_TAKEN: 'altravia_mps_meds_taken',
    CONTACTS: 'altravia_mps_contacts',
    CARE: 'altravia_mps_care',
    QR: 'altravia_mps_qr',
    DEVICE: 'altravia_mps_device_id'
  };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function load(key, def) {
    try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : def; } catch (_) { return def; }
  }
  function save(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
  }
  function todayIso() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function nowHM() {
    var d = new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function cleanPhone(p) {
    var s = String(p || '').replace(/[^\d+]/g, '');
    if (s.indexOf('00') === 0) s = '+' + s.slice(2);
    if (s && s.charAt(0) !== '+') s = '+39' + s;
    return s;
  }
  function waHref(phone, text) {
    var num = cleanPhone(phone).replace(/^\+/, '');
    if (!num) return 'https://wa.me/?text=' + encodeURIComponent(text);
    return 'https://wa.me/' + num + '?text=' + encodeURIComponent(text);
  }
  function smsHref(phone, text) {
    var num = cleanPhone(phone);
    var sep = /iphone|ipad|ipod/i.test(navigator.userAgent || '') ? '&' : '?';
    return 'sms:' + encodeURIComponent(num) + sep + 'body=' + encodeURIComponent(text);
  }
  function getDeviceId() {
    var id = localStorage.getItem(K.DEVICE);
    if (!id) {
      id = 'mps-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      try { localStorage.setItem(K.DEVICE, id); } catch (_) {}
    }
    return id;
  }

  /* ---------- Modalità facile ---------- */
  function isFacile() { return localStorage.getItem(K.FACILE) === '1'; }
  function applyFacile(on) {
    if (on) {
      document.documentElement.setAttribute('data-facile', '1');
      try { localStorage.setItem(K.FACILE, '1'); } catch (_) {}
    } else {
      document.documentElement.removeAttribute('data-facile');
      try { localStorage.setItem(K.FACILE, '0'); } catch (_) {}
    }
    var btn = $('mps-facile-btn');
    if (btn) {
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      var lbl = btn.querySelector('.mps-facile-label');
      if (lbl) lbl.textContent = on ? 'Modalità facile: ATTIVA (testi grandi)' : 'Modalità facile: testi grandi';
    }
    var sbtn = $('mps-side-facile');
    if (sbtn) {
      var sm = sbtn.querySelector('small');
      if (sm) sm.textContent = on ? 'Attiva · tocca per tornare normale' : 'Testi grandi e schermata semplice';
    }
  }
  if (isFacile()) document.documentElement.setAttribute('data-facile', '1');

  /* ---------- Dati condivisi ---------- */
  function getContacts() { var list = load(K.CONTACTS, []); return Array.isArray(list) ? list : []; }
  function setContacts(list) { save(K.CONTACTS, list); }
  function getCare() {
    var def = { personName: '', doctor: '', doctorPhone: '', blood: '', allergies: '', conditions: '', address: '', notes: '', diary: [] };
    var d = load(K.CARE, def);
    if (!d || typeof d !== 'object') return def;
    if (!Array.isArray(d.diary)) d.diary = [];
    return Object.assign(def, d);
  }
  function setCare(d) { save(K.CARE, d); }
  function getCheckins() { var d = load(K.CHECKINS, {}); return (d && typeof d === 'object') ? d : {}; }
  function todayCheckin() { return getCheckins()[todayIso()] || null; }
  function getMeds() { var list = load(K.MEDS, []); return Array.isArray(list) ? list : []; }
  function getTakenToday() { var all = load(K.MEDS_TAKEN, {}); return (all && all[todayIso()]) ? all[todayIso()] : {}; }
  function setTakenToday(map) { var all = load(K.MEDS_TAKEN, {}); all[todayIso()] = map; save(K.MEDS_TAKEN, all); }

  function greetingText() {
    var h = new Date().getHours();
    var base = h < 12 ? 'Buongiorno' : (h < 18 ? 'Buon pomeriggio' : 'Buonasera');
    var name = (getCare().personName || '').trim();
    return name ? (base + ', ' + name) : (base + ', sono Altravì');
  }

  function openAltraviTool(toolId, focusPlaceholder) {
    var currentPlan = window.AltraviaPiani && window.AltraviaPiani.status();
    if (toolId === 'compagnia' && currentPlan && currentPlan.paying && !currentPlan.has_full_features) {
      return window.AltraviaPiani.openUpgrade('La compagnia a voce ogni giorno con Livia e Andrea è inclusa nei piani Anziano e Famiglia.');
    }
    if (window.AltraviTools && typeof window.AltraviTools.activate === 'function') {
      window.AltraviTools.activate(toolId);
    } else {
      var orig = document.querySelector('.tool-btn[data-tool="' + toolId + '"]');
      if (orig && !orig.classList.contains('active')) orig.click();
    }
    var msg = $('msg');
    if (msg) {
      if (focusPlaceholder) msg.placeholder = focusPlaceholder;
      setTimeout(function () {
        try { msg.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) {}
        try { msg.focus(); } catch (_) {}
      }, 90);
    }
  }

  function closeSidebarOnMobile() {
    var side = $('storico');
    var bm = $('btn-menu');
    if (side && side.classList.contains('open')) {
      side.classList.remove('open');
      if (bm) bm.setAttribute('aria-expanded', 'false');
    }
  }
  function openDlg(id) {
    var d = $(id);
    if (!d) return;
    closeSidebarOnMobile();
    try { if (typeof d.showModal === 'function') { if (!d.open) d.showModal(); } else d.setAttribute('open', 'open'); } catch (_) { d.setAttribute('open', 'open'); }
  }
  function closeDlg(id) {
    var d = $(id);
    if (!d) return;
    try { if (typeof d.close === 'function') d.close(); else d.removeAttribute('open'); } catch (_) {}
  }

  function buildDialogs() {
    if ($('dlg-sto-bene')) return;
    var wrap = document.createElement('div');
    wrap.id = 'mps-dialogs-root';
    wrap.innerHTML = [
      '<dialog id="dlg-sto-bene" class="sheet mps-sheet" aria-labelledby="mps-sb-title">',
      '  <div class="mps-head"><h2 id="mps-sb-title">Sto bene oggi</h2><button type="button" class="mps-x" data-mps-close="dlg-sto-bene" aria-label="Chiudi">✕</button></div>',
      '  <p class="mps-lead">Un tocco al giorno per confermare che stai bene e rassicurare subito i tuoi familiari.</p>',
      '  <div class="mps-box">',
      '    <button type="button" class="mps-btn mps-btn-green" id="mps-sb-confirm">✓ Sto bene oggi</button>',
      '    <p class="mps-status" id="mps-sb-status" role="status"></p>',
      '    <div class="mps-days" id="mps-sb-days" aria-label="Ultimi 7 giorni"></div>',
      '  </div>',
      '  <div class="mps-box"><h3>Avvisa subito i familiari</h3><div id="mps-sb-contacts"></div></div>',
      '  <div class="mps-box">',
      '    <h3>Orario promemoria quotidiano</h3>',
      '    <div class="mps-field"><label for="mps-sb-time">Ricordami di confermare alle:</label><input type="time" id="mps-sb-time" value="09:00" /></div>',
      '    <button type="button" class="mps-btn mps-btn-soft" id="mps-sb-save-time">Salva orario promemoria</button>',
      '  </div>',
      '</dialog>',

      '<dialog id="dlg-sos" class="sheet mps-sheet" aria-labelledby="mps-sos-title">',
      '  <div class="mps-head"><h2 id="mps-sos-title">SOS Aiuto</h2><button type="button" class="mps-x" data-mps-close="dlg-sos" aria-label="Chiudi">✕</button></div>',
      '  <div class="mps-sos-disclaimer" role="alert">Attenzione: Altravì non sostituisce il 112. In caso di pericolo o emergenza medica, chiama subito il 112.</div>',
      '  <div class="mps-box"><h3>Numeri di emergenza</h3><div class="mps-btn-row"><a class="mps-btn mps-btn-red" href="tel:112">📞 Chiama 112 (Emergenze)</a><a class="mps-btn mps-btn-amber" href="tel:116117">🩺 Chiama 116 117 (Guardia medica)</a></div></div>',
      '  <div class="mps-box"><h3>Avvisa i tuoi familiari</h3><label style="display:flex;align-items:center;gap:8px;margin-bottom:10px;font-size:0.94rem"><input type="checkbox" id="mps-sos-gps" /> Aggiungi la mia posizione al messaggio (se disponibile)</label><div id="mps-sos-contacts"></div><p class="mps-status" id="mps-sos-status" role="status"></p></div>',
      '  <div class="mps-box"><button type="button" class="mps-btn mps-btn-primary" id="mps-sos-open-qr">Mostra il mio QR di emergenza ai soccorritori</button></div>',
      '</dialog>',

      '<dialog id="dlg-medicine" class="sheet mps-sheet" aria-labelledby="mps-med-title">',
      '  <div class="mps-head"><h2 id="mps-med-title">Le mie medicine</h2><button type="button" class="mps-x" data-mps-close="dlg-medicine" aria-label="Chiudi">✕</button></div>',
      '  <p class="mps-lead">Segna gli orari delle tue medicine e spunta quelle prese oggi. Puoi anche tenere d’occhio quante compresse restano.</p>',
      '  <div class="mps-box"><h3 id="mps-med-summary">Medicine di oggi</h3><div id="mps-med-list"></div></div>',
      '  <div class="mps-box">',
      '    <h3>Aggiungi una medicina</h3>',
      '    <div class="mps-field"><label for="mps-med-name">Nome della medicina</label><input type="text" id="mps-med-name" placeholder="Es. Cardioaspirina" /></div>',
      '    <div class="mps-two">',
      '      <div class="mps-field"><label for="mps-med-time">Orario</label><input type="time" id="mps-med-time" value="08:00" /></div>',
      '      <div class="mps-field"><label for="mps-med-stock">Scorta rimasta (facoltativa)</label><input type="number" id="mps-med-stock" min="0" max="999" placeholder="Es. 20" /></div>',
      '    </div>',
      '    <div class="mps-field"><label for="mps-med-note">Dose o nota</label><input type="text" id="mps-med-note" placeholder="Es. 1 compressa dopo colazione" /></div>',
      '    <button type="button" class="mps-btn mps-btn-primary" id="mps-med-add">+ Aggiungi medicina</button>',
      '    <p class="mps-status" id="mps-med-status" role="status"></p>',
      '  </div>',
      '  <div class="mps-btn-row"><button type="button" class="mps-btn mps-btn-soft" id="mps-med-ask-ai">Chiedi ad Altravì su una medicina</button><button type="button" class="mps-btn mps-btn-green" id="mps-med-share">Invia elenco su WhatsApp</button></div>',
      '</dialog>',

      '<dialog id="dlg-qr" class="sheet mps-sheet" aria-labelledby="mps-qr-title">',
      '  <div class="mps-head"><h2 id="mps-qr-title">QR di emergenza <span class="mps-badge mps-badge-free" style="vertical-align:middle;margin-left:6px">Gratis</span></h2><button type="button" class="mps-x" data-mps-close="dlg-qr" aria-label="Chiudi">✕</button></div>',
      '  <p class="mps-lead">Gratis per tutti, anche senza abbonamento. I dati restano nel tuo telefono e il QR si legge anche senza internet.</p>',
      '  <div class="mps-qr-wrap" id="mps-qr-preview" hidden>',
      '    <strong id="mps-qr-label" style="font-size:1.05rem"></strong>',
      '    <canvas id="mps-qr-canvas" width="220" height="220" aria-label="Codice QR di emergenza"></canvas>',
      '    <small id="mps-qr-sub" style="color:#334155"></small>',
      '  </div>',
      '  <div class="mps-btn-row" id="mps-qr-actions" hidden style="margin-bottom:12px">',
      '    <button type="button" class="mps-btn mps-btn-green" id="mps-qr-download">Scarica immagine</button>',
      '    <button type="button" class="mps-btn mps-btn-soft" id="mps-qr-print">Stampa tessera</button>',
      '  </div>',
      '  <div class="mps-box">',
      '    <div class="mps-two">',
      '      <div class="mps-field"><label for="mps-qr-name">Nome e cognome *</label><input type="text" id="mps-qr-name" placeholder="Es. Maria Rossi" /></div>',
      '      <div class="mps-field"><label for="mps-qr-year">Anno di nascita</label><input type="text" id="mps-qr-year" inputmode="numeric" maxlength="4" placeholder="Es. 1952" /></div>',
      '    </div>',
      '    <div class="mps-two">',
      '      <div class="mps-field"><label for="mps-qr-phone">Telefono di emergenza *</label><input type="tel" id="mps-qr-phone" placeholder="Es. 333 1234567" /></div>',
      '      <div class="mps-field"><label for="mps-qr-phone2">Secondo telefono</label><input type="tel" id="mps-qr-phone2" placeholder="Facoltativo" /></div>',
      '    </div>',
      '    <div class="mps-two">',
      '      <div class="mps-field"><label for="mps-qr-ice">Nome familiare (ICE)</label><input type="text" id="mps-qr-ice" placeholder="Es. Luca Rossi" /></div>',
      '      <div class="mps-field"><label for="mps-qr-rel">Parentela</label><input type="text" id="mps-qr-rel" placeholder="Es. Figlio" /></div>',
      '    </div>',
      '    <div class="mps-field"><label for="mps-qr-all">Allergie (facoltativo)</label><input type="text" id="mps-qr-all" placeholder="Es. Penicillina" /></div>',
      '    <div class="mps-field"><label for="mps-qr-med">Farmaci importanti (facoltativo)</label><input type="text" id="mps-qr-med" placeholder="Es. Cardioaspirina" /></div>',
      '    <div class="mps-field"><label for="mps-qr-pat">Patologie o note mediche</label><input type="text" id="mps-qr-pat" placeholder="Es. Diabete, pacemaker" /></div>',
      '    <div class="mps-qr-modes" role="radiogroup" aria-label="Formato del QR">',
      '      <button type="button" class="mps-mode-btn active" data-qr-mode="VCARD">Scheda completa</button>',
      '      <button type="button" class="mps-mode-btn" data-qr-mode="CALL_ONLY">Chiama subito</button>',
      '      <button type="button" class="mps-mode-btn" data-qr-mode="EMERGENCY_TEXT">Testo emergenza</button>',
      '      <button type="button" class="mps-mode-btn" data-qr-mode="SMS_PRESET">SMS pronto</button>',
      '    </div>',
      '    <button type="button" class="mps-btn mps-btn-primary" id="mps-qr-gen">Genera il mio QR di emergenza</button>',
      '    <p class="mps-status" id="mps-qr-status" role="status"></p>',
      '  </div>',
      '  <details class="mps-box"><summary style="cursor:pointer;font-weight:800">Dove mettere il QR (consigli di stampa)</summary><p class="mps-lead" style="margin-top:8px;margin-bottom:0">• Nel portafoglio vicino ai documenti.<br>• Sul frigorifero di casa.<br>• Come schermata di blocco del telefono.<br>• Su un portachiavi plastificato.</p></details>',
      '</dialog>',

      '<dialog id="dlg-famiglia" class="sheet mps-sheet" aria-labelledby="mps-fam-title">',
      '  <div class="mps-head"><h2 id="mps-fam-title">Cura famiglia</h2><button type="button" class="mps-x" data-mps-close="dlg-famiglia" aria-label="Chiudi">✕</button></div>',
      '  <p class="mps-lead">Tieni vicini i tuoi familiari fidati, la scheda salute e gli appunti importanti.</p>',
      '  <div class="mps-tabs" role="tablist">',
      '    <button type="button" class="mps-tab active" data-fam-tab="contatti">Familiari</button>',
      '    <button type="button" class="mps-tab" data-fam-tab="scheda">Scheda salute</button>',
      '    <button type="button" class="mps-tab" data-fam-tab="diario">Appunti e invio</button>',
      '  </div>',
      '  <div id="mps-fam-pane-contatti">',
      '    <div class="mps-box"><h3>Familiari fidati</h3><div id="mps-fam-list"></div></div>',
      '    <div class="mps-box">',
      '      <h3>Aggiungi un familiare</h3>',
      '      <div class="mps-two"><div class="mps-field"><label for="mps-c-name">Nome</label><input type="text" id="mps-c-name" placeholder="Es. Anna" /></div><div class="mps-field"><label for="mps-c-rel">Parentela</label><input type="text" id="mps-c-rel" placeholder="Es. Figlia" /></div></div>',
      '      <div class="mps-field"><label for="mps-c-phone">Numero di telefono</label><input type="tel" id="mps-c-phone" placeholder="Es. 333 1234567" /></div>',
      '      <button type="button" class="mps-btn mps-btn-primary" id="mps-c-add">+ Salva familiare</button>',
      '      <p class="mps-status" id="mps-c-status" role="status"></p>',
      '    </div>',
      '  </div>',
      '  <div id="mps-fam-pane-scheda" hidden>',
      '    <div class="mps-box">',
      '      <div class="mps-field"><label for="mps-f-person">Come vuoi che ti chiami Altravì (facoltativo)</label><input type="text" id="mps-f-person" placeholder="Es. Maria" /></div>',
      '      <div class="mps-two"><div class="mps-field"><label for="mps-f-doc">Medico di base</label><input type="text" id="mps-f-doc" /></div><div class="mps-field"><label for="mps-f-docp">Telefono medico</label><input type="tel" id="mps-f-docp" /></div></div>',
      '      <div class="mps-two"><div class="mps-field"><label for="mps-f-blood">Gruppo sanguigno</label><input type="text" id="mps-f-blood" /></div><div class="mps-field"><label for="mps-f-all">Allergie</label><input type="text" id="mps-f-all" /></div></div>',
      '      <div class="mps-field"><label for="mps-f-cond">Patologie o cure in corso</label><input type="text" id="mps-f-cond" /></div>',
      '      <div class="mps-field"><label for="mps-f-addr">Indirizzo di casa</label><input type="text" id="mps-f-addr" /></div>',
      '      <div class="mps-field"><label for="mps-f-notes">Altre note utili</label><textarea id="mps-f-notes" rows="2"></textarea></div>',
      '      <button type="button" class="mps-btn mps-btn-primary" id="mps-f-save">Salva scheda</button>',
      '      <p class="mps-status" id="mps-f-status" role="status"></p>',
      '    </div>',
      '  </div>',
      '  <div id="mps-fam-pane-diario" hidden>',
      '    <div class="mps-box"><h3>Appunti di cura</h3><div class="mps-field"><label for="mps-d-text">Nuovo appunto</label><input type="text" id="mps-d-text" placeholder="Es. Visita oculista martedì alle 10" /></div><button type="button" class="mps-btn mps-btn-primary" id="mps-d-add">+ Aggiungi appunto</button><div id="mps-d-list" style="margin-top:10px"></div></div>',
      '    <div class="mps-box"><h3>Condividi con la famiglia</h3><div class="mps-btn-row"><button type="button" class="mps-btn mps-btn-green" id="mps-f-wa-summary">Manda riepilogo su WhatsApp</button><button type="button" class="mps-btn mps-btn-soft" id="mps-f-wa-invite">Invita un familiare</button></div><div class="mps-btn-row" style="margin-top:8px"><button type="button" class="mps-btn mps-btn-soft" id="mps-f-export">Salva copia di sicurezza</button><label class="mps-btn mps-btn-soft" style="cursor:pointer">Ripristina copia<input type="file" id="mps-f-import" accept=".json,application/json" hidden /></label></div><p class="mps-status" id="mps-d-status" role="status"></p></div>',
      '  </div>',
      '</dialog>'
    ].join('\n');

    document.body.appendChild(wrap);
    wrap.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-mps-close]');
      if (btn) closeDlg(btn.getAttribute('data-mps-close'));
    });

    wireStoBene();
    wireSos();
    wireMedicine();
    wireQr();
    wireFamiglia();
  }

  function renderStoBene() {
    var checks = getCheckins();
    var rec = checks[todayIso()];
    var status = $('mps-sb-status');
    var btn = $('mps-sb-confirm');
    if (rec) {
      if (btn) btn.textContent = '✓ Confermato oggi alle ' + rec.time;
      if (status) status.textContent = 'Hai già confermato che stai bene oggi alle ' + rec.time + '.';
    } else {
      if (btn) btn.textContent = '✓ Sto bene oggi';
      if (status) status.textContent = 'Non hai ancora confermato oggi.';
    }
    var daysEl = $('mps-sb-days');
    if (daysEl) {
      var names = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];
      var html = '';
      for (var i = 6; i >= 0; i--) {
        var d = new Date(Date.now() - i * 86400000);
        var iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        var ok = !!checks[iso];
        var isToday = iso === todayIso();
        var mark = ok ? '✓' : '—';
        var label = names[d.getDay()] + ' ' + d.getDate() + (isToday ? ', oggi' : '') + (ok ? ', confermato' : ', non confermato');
        html += '<div class="mps-day' + (ok ? ' ok' : '') + (isToday ? ' today' : '') + '" aria-label="' + label + '"><span class="mps-day-name">' + names[d.getDay()] + '</span><span class="mps-day-num">' + d.getDate() + '</span><span class="mps-day-mark' + (ok ? ' yes' : '') + '" aria-hidden="true">' + mark + '</span></div>';
      }
      daysEl.innerHTML = html;
    }
    if ($('mps-sb-time')) $('mps-sb-time').value = localStorage.getItem(K.REMINDER) || '09:00';
    var box = $('mps-sb-contacts');
    if (box) {
      var list = getContacts();
      var who = getCare().personName ? (' (' + getCare().personName + ')') : '';
      var msg = 'Ciao, tutto bene oggi!' + who + ' — mandato da Altravì';
      if (!list.length) {
        box.innerHTML = '<p class="mps-lead" style="margin-bottom:8px">Non hai ancora collegato un figlio o un familiare. Apri «Collega i figli» e crea un codice invito. Quando sono collegati, ricevono gli avvisi automatici.</p><div class="mps-btn-row"><a class="mps-btn mps-btn-green" target="_blank" rel="noopener" href="' + waHref('', msg) + '">Manda «Sto bene» su WhatsApp</a><button type="button" class="mps-btn mps-btn-soft" id="mps-sb-add-fam">Aggiungi un familiare</button></div>';
        var addB = $('mps-sb-add-fam');
        if (addB) addB.addEventListener('click', function () {
          closeDlg('dlg-sto-bene');
          if (window.AltraviFamiglia && window.AltraviFamiglia.openSeniorLinkDialog) window.AltraviFamiglia.openSeniorLinkDialog();
          else openDlg('dlg-family-link');
        });
      } else {
        box.innerHTML = list.map(function (c) {
          return '<div class="mps-item"><div class="mps-item-main"><div class="mps-item-title">' + esc(c.name) + '</div><div class="mps-item-meta">' + esc(c.rel || 'Familiare') + ' · ' + esc(c.phone) + '</div></div><div class="mps-item-acts"><a class="mps-mini-btn ok" target="_blank" rel="noopener" href="' + waHref(c.phone, msg) + '">WhatsApp</a><a class="mps-mini-btn" href="' + smsHref(c.phone, msg) + '">SMS</a></div></div>';
        }).join('');
      }
    }
    refreshHomeBadges();
  }

  function wireStoBene() {
    var confirmBtn = $('mps-sb-confirm');
    if (confirmBtn) {
      confirmBtn.addEventListener('click', function () {
        var checks = getCheckins();
        checks[todayIso()] = { time: nowHM(), at: new Date().toISOString() };
        save(K.CHECKINS, checks);
        renderStoBene();
        // La conferma «Sto bene» viene salvata dal collegamento famiglia protetto.
      });
    }
    var saveTime = $('mps-sb-save-time');
    if (saveTime) {
      saveTime.addEventListener('click', function () {
        var v = ($('mps-sb-time') && $('mps-sb-time').value) || '09:00';
        try { localStorage.setItem(K.REMINDER, v); } catch (_) {}
        if ($('mps-sb-status')) $('mps-sb-status').textContent = 'Promemoria salvato per le ' + v + '.';
      });
    }
  }

  function renderSos() {
    var box = $('mps-sos-contacts');
    if (!box) return;
    var list = getContacts();
    var gpsCb = $('mps-sos-gps');
    var baseMsg = 'HO BISOGNO DI AIUTO ADESSO, chiamami per favore. — Altravì';
    function sendTo(channel, phone) {
      var st = $('mps-sos-status');
      function go(extra) {
        var full = extra ? (baseMsg + ' ' + extra) : baseMsg;
        window.open(channel === 'wa' ? waHref(phone, full) : smsHref(phone, full), channel === 'wa' ? '_blank' : '_self', 'noopener');
      }
      if (gpsCb && gpsCb.checked && navigator.geolocation) {
        if (st) st.textContent = 'Cerco la posizione…';
        navigator.geolocation.getCurrentPosition(
          function (pos) { if (st) st.textContent = ''; go('La mia posizione: https://maps.google.com/?q=' + pos.coords.latitude.toFixed(5) + ',' + pos.coords.longitude.toFixed(5)); },
          function () { if (st) st.textContent = ''; go(''); },
          { timeout: 3500 }
        );
      } else { go(''); }
    }
    if (!list.length) {
      box.innerHTML = '<p class="mps-lead" style="margin-bottom:8px">Non hai ancora collegato un figlio o un familiare. Apri «Collega i figli» e crea un codice invito. Quando sono collegati, ricevono gli avvisi automatici. Puoi anche mandare subito un messaggio su WhatsApp.</p><div class="mps-btn-row"><button type="button" class="mps-btn mps-btn-green" id="mps-sos-wa-any">Avvisa su WhatsApp</button><button type="button" class="mps-btn mps-btn-soft" id="mps-sos-add-fam">Aggiungi un familiare</button></div>';
      $('mps-sos-wa-any').addEventListener('click', function () { sendTo('wa', ''); });
      $('mps-sos-add-fam').addEventListener('click', function () {
        closeDlg('dlg-sos');
        if (window.AltraviFamiglia && window.AltraviFamiglia.openSeniorLinkDialog) window.AltraviFamiglia.openSeniorLinkDialog();
        else openDlg('dlg-family-link');
      });
      return;
    }
    box.innerHTML = list.map(function (c, idx) {
      return '<div class="mps-item"><div class="mps-item-main"><div class="mps-item-title">' + esc(c.name) + '</div><div class="mps-item-meta">' + esc(c.rel || 'Familiare') + ' · ' + esc(c.phone) + '</div></div><div class="mps-item-acts"><a class="mps-mini-btn" href="tel:' + esc(cleanPhone(c.phone)) + '">Chiama</a><button type="button" class="mps-mini-btn ok" data-sos-wa="' + idx + '">WhatsApp</button><button type="button" class="mps-mini-btn" data-sos-sms="' + idx + '">SMS</button></div></div>';
    }).join('');
    box.querySelectorAll('[data-sos-wa]').forEach(function (b) { b.addEventListener('click', function () { var c = list[Number(b.getAttribute('data-sos-wa'))]; if (c) sendTo('wa', c.phone); }); });
    box.querySelectorAll('[data-sos-sms]').forEach(function (b) { b.addEventListener('click', function () { var c = list[Number(b.getAttribute('data-sos-sms'))]; if (c) sendTo('sms', c.phone); }); });
  }
  function wireSos() {
    var openQr = $('mps-sos-open-qr');
    if (openQr) openQr.addEventListener('click', function () { closeDlg('dlg-sos'); renderQr(); openDlg('dlg-qr'); });
  }

  function renderMedicine() {
    var meds = getMeds().slice().sort(function (a, b) { return String(a.time || '').localeCompare(String(b.time || '')); });
    var taken = getTakenToday();
    var listEl = $('mps-med-list');
    var sumEl = $('mps-med-summary');
    var doneCount = meds.filter(function (m) { return !!taken[m.id]; }).length;
    if (sumEl) sumEl.textContent = meds.length ? ('Medicine di oggi: ' + doneCount + ' su ' + meds.length + ' prese') : 'Medicine di oggi';
    if (!listEl) return;
    if (!meds.length) {
      listEl.innerHTML = '<p class="mps-lead" style="margin:0">Nessuna medicina salvata. Aggiungi qui sotto nome e orario.</p>';
      refreshHomeBadges();
      return;
    }
    listEl.innerHTML = meds.map(function (m) {
      var isTaken = !!taken[m.id];
      var stockTxt = '';
      if (m.stock !== '' && m.stock != null && !isNaN(Number(m.stock))) {
        var n = Number(m.stock);
        stockTxt = n <= 5 ? (' · ⚠️ Scorta bassa: ' + n + ' rimaste') : (' · Scorta: ' + n);
      }
      return '<div class="mps-item' + (isTaken ? ' taken' : '') + '"><div class="mps-item-main"><div class="mps-item-title">' + esc(m.time || '--:--') + ' · ' + esc(m.name) + '</div><div class="mps-item-meta">' + esc(m.note || 'Nessuna nota') + (isTaken ? (' · Presa alle ' + esc(taken[m.id])) : '') + esc(stockTxt) + '</div></div><div class="mps-item-acts"><button type="button" class="mps-mini-btn' + (isTaken ? ' ok' : '') + '" data-med-toggle="' + esc(m.id) + '">' + (isTaken ? '✓ Presa' : 'Segna presa') + '</button><button type="button" class="mps-mini-btn del" data-med-del="' + esc(m.id) + '" aria-label="Elimina">🗑</button></div></div>';
    }).join('');
    listEl.querySelectorAll('[data-med-toggle]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-med-toggle');
        var tk = getTakenToday();
        var allMeds = getMeds();
        var med = allMeds.find(function (x) { return x.id === id; });
        if (tk[id]) {
          delete tk[id];
          if (med && med.stock !== '' && med.stock != null && !isNaN(Number(med.stock))) { med.stock = Number(med.stock) + 1; save(K.MEDS, allMeds); }
        } else {
          tk[id] = nowHM();
          if (med && med.stock !== '' && med.stock != null && !isNaN(Number(med.stock)) && Number(med.stock) > 0) { med.stock = Number(med.stock) - 1; save(K.MEDS, allMeds); }
        }
        setTakenToday(tk);
        renderMedicine();
      });
    });
    listEl.querySelectorAll('[data-med-del]').forEach(function (b) {
      b.addEventListener('click', function () { save(K.MEDS, getMeds().filter(function (x) { return x.id !== b.getAttribute('data-med-del'); })); renderMedicine(); });
    });
    refreshHomeBadges();
  }

  function wireMedicine() {
    var addBtn = $('mps-med-add');
    if (addBtn) {
      addBtn.addEventListener('click', function () {
        var name = ($('mps-med-name').value || '').trim();
        var time = ($('mps-med-time').value || '08:00').trim();
        var note = ($('mps-med-note').value || '').trim();
        var stockRaw = ($('mps-med-stock').value || '').trim();
        if (!name) { $('mps-med-status').textContent = 'Scrivi il nome della medicina.'; return; }
        var list = getMeds();
        list.push({ id: 'm-' + Date.now().toString(36), name: name, time: time, note: note, stock: stockRaw === '' ? '' : Math.max(0, parseInt(stockRaw, 10) || 0) });
        save(K.MEDS, list);
        $('mps-med-name').value = ''; $('mps-med-note').value = ''; $('mps-med-stock').value = '';
        $('mps-med-status').textContent = 'Medicina aggiunta.';
        renderMedicine();
      });
    }
    var askAi = $('mps-med-ask-ai');
    if (askAi) askAi.addEventListener('click', function () { closeDlg('dlg-medicine'); openAltraviTool('medicine', 'Scrivi il nome della medicina o fotografa il foglietto…'); });
    var share = $('mps-med-share');
    if (share) {
      share.addEventListener('click', function () {
        var meds = getMeds(), tk = getTakenToday();
        var lines = ['Elenco medicine di oggi (' + todayIso() + ') — Altravì:'];
        meds.forEach(function (m) { lines.push('• ' + m.time + ' ' + m.name + (m.note ? ' (' + m.note + ')' : '') + (tk[m.id] ? ' [Presa]' : ' [Da prendere]')); });
        var first = getContacts()[0];
        window.open(waHref(first ? first.phone : '', lines.join('\n')), '_blank', 'noopener');
      });
    }
  }

  var currentQrMode = 'VCARD';
  function getQrProfile() {
    var saved = load(K.QR, null);
    if (saved) return saved;
    var care = getCare(), first = getContacts()[0] || {};
    return { name: care.personName || '', birthYear: '', emergencyPhone: first.phone || '', backupPhone: '', iceName: first.name || '', iceRelation: first.rel || '', allergie: care.allergies || '', farmaci: '', patologie: care.conditions || '', altroMedico: care.notes || '' };
  }
  function fillQrForm() {
    var p = getQrProfile();
    $('mps-qr-name').value = p.name || '';
    $('mps-qr-year').value = p.birthYear || '';
    $('mps-qr-phone').value = p.emergencyPhone || '';
    $('mps-qr-phone2').value = p.backupPhone || '';
    $('mps-qr-ice').value = p.iceName || '';
    $('mps-qr-rel').value = p.iceRelation || '';
    $('mps-qr-all').value = p.allergie || '';
    $('mps-qr-med').value = p.farmaci || '';
    $('mps-qr-pat').value = p.patologie || '';
  }
  function readQrForm() {
    return {
      name: ($('mps-qr-name').value || '').trim(),
      birthYear: ($('mps-qr-year').value || '').trim(),
      emergencyPhone: ($('mps-qr-phone').value || '').trim(),
      backupPhone: ($('mps-qr-phone2').value || '').trim(),
      iceName: ($('mps-qr-ice').value || '').trim(),
      iceRelation: ($('mps-qr-rel').value || '').trim(),
      allergie: ($('mps-qr-all').value || '').trim(),
      farmaci: ($('mps-qr-med').value || '').trim(),
      patologie: ($('mps-qr-pat').value || '').trim(),
      altroMedico: ''
    };
  }
  function drawQr(profile) {
    var st = $('mps-qr-status'), prev = $('mps-qr-preview'), acts = $('mps-qr-actions'), canvas = $('mps-qr-canvas');
    if (!window.UnioneDati || !window.QRCodeLib || typeof window.QRCodeLib.toCanvas !== 'function') {
      if (st) st.textContent = 'Generatore QR non caricato. Ricarica la pagina.';
      return false;
    }
    if (!profile.name || !window.UnioneDati.phoneOk(profile.emergencyPhone)) {
      if (st) st.textContent = 'Inserisci almeno nome e telefono di emergenza.';
      return false;
    }
    save(K.QR, profile);
    var payload = window.UnioneDati.qrData(profile, currentQrMode);
    try {
      window.QRCodeLib.toCanvas(canvas, payload, { width: 220, margin: 2, errorCorrectionLevel: 'M' }, function (err) {
        if (err) { if (st) st.textContent = 'Testo troppo lungo per il QR: accorcia le note mediche e riprova.'; return; }
        $('mps-qr-label').textContent = 'EMERGENZA — ' + profile.name.toUpperCase();
        $('mps-qr-sub').textContent = 'Chiama: ' + window.UnioneDati.formatPhoneNumber(profile.emergencyPhone) + (profile.iceName ? (' (' + profile.iceName + ')') : '');
        prev.hidden = false;
        acts.hidden = false;
        if (st) st.textContent = 'QR pronto! Funziona anche senza internet.';
      });
      return true;
    } catch (_) {
      if (st) st.textContent = 'Testo troppo lungo per il QR: accorcia le note mediche e riprova.';
      return false;
    }
  }
  function renderQr() {
    fillQrForm();
    var p = getQrProfile();
    if (p.name && window.UnioneDati && window.UnioneDati.phoneOk(p.emergencyPhone)) drawQr(p);
  }
  function wireQr() {
    var dlg = $('dlg-qr');
    dlg.querySelectorAll('[data-qr-mode]').forEach(function (b) {
      b.addEventListener('click', function () {
        dlg.querySelectorAll('[data-qr-mode]').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
        currentQrMode = b.getAttribute('data-qr-mode') || 'VCARD';
        var p = readQrForm();
        if (p.name && p.emergencyPhone) drawQr(p);
      });
    });
    $('mps-qr-gen').addEventListener('click', function () { drawQr(readQrForm()); });
    $('mps-qr-download').addEventListener('click', function () {
      var a = document.createElement('a');
      a.href = $('mps-qr-canvas').toDataURL('image/png');
      a.download = 'qr-emergenza-altravi.png';
      a.click();
    });
    $('mps-qr-print').addEventListener('click', function () {
      var p = readQrForm();
      var w = window.open('', '_blank', 'width=480,height=640');
      if (!w) { window.print(); return; }
      w.document.write('<!doctype html><html lang="it"><head><meta charset="utf-8"><title>Tessera QR di emergenza</title><style>body{font-family:Arial,sans-serif;text-align:center;padding:24px;color:#0f172a}.card{display:inline-block;border:2px solid #0f172a;border-radius:14px;padding:18px 22px;max-width:340px}img{width:200px;height:200px;display:block;margin:12px auto}h1{font-size:18px;margin:0 0 6px;color:#b91c1c}</style></head><body><div class="card"><h1>EMERGENZA — INQUADRA IL QR</h1><p><strong>' + esc(p.name) + '</strong></p><img src="' + $('mps-qr-canvas').toDataURL('image/png') + '" alt="QR di emergenza" /><p>Chiama: <strong>' + esc(p.emergencyPhone) + '</strong></p><p style="font-size:12px;color:#475569">Creato con Altravì · Funziona anche senza internet</p></div><script>window.onload=function(){window.print();};<\/script></body></html>');
      w.document.close();
    });
  }

  function renderFamiglia() {
    var list = getContacts();
    var famList = $('mps-fam-list');
    famList.innerHTML = list.length ? list.map(function (c, i) {
      return '<div class="mps-item"><div class="mps-item-main"><div class="mps-item-title">' + esc(c.name) + '</div><div class="mps-item-meta">' + esc(c.rel || 'Familiare') + ' · ' + esc(c.phone) + '</div></div><div class="mps-item-acts"><button type="button" class="mps-mini-btn del" data-c-del="' + i + '">Elimina</button></div></div>';
    }).join('') : '<p class="mps-lead" style="margin:0">Nessun familiare salvato.</p>';
    famList.querySelectorAll('[data-c-del]').forEach(function (b) {
      b.addEventListener('click', function () { var next = getContacts(); next.splice(Number(b.getAttribute('data-c-del')), 1); setContacts(next); renderFamiglia(); });
    });
    var care = getCare();
    $('mps-f-person').value = care.personName || '';
    $('mps-f-doc').value = care.doctor || '';
    $('mps-f-docp').value = care.doctorPhone || '';
    $('mps-f-blood').value = care.blood || '';
    $('mps-f-all').value = care.allergies || '';
    $('mps-f-cond').value = care.conditions || '';
    $('mps-f-addr').value = care.address || '';
    $('mps-f-notes').value = care.notes || '';
    var dList = $('mps-d-list');
    dList.innerHTML = care.diary.length ? care.diary.map(function (it, idx) {
      return '<div class="mps-item"><div class="mps-item-main"><div class="mps-item-title">' + esc(it.text) + '</div><div class="mps-item-meta">' + esc(it.date) + '</div></div><div class="mps-item-acts"><button type="button" class="mps-mini-btn del" data-d-del="' + idx + '">🗑</button></div></div>';
    }).join('') : '<p class="mps-lead" style="margin:0">Nessun appunto ancora.</p>';
    dList.querySelectorAll('[data-d-del]').forEach(function (b) {
      b.addEventListener('click', function () { var c = getCare(); c.diary.splice(Number(b.getAttribute('data-d-del')), 1); setCare(c); renderFamiglia(); });
    });
  }

  function wireFamiglia() {
    var dlg = $('dlg-famiglia');
    dlg.querySelectorAll('[data-fam-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var tab = btn.getAttribute('data-fam-tab');
        dlg.querySelectorAll('[data-fam-tab]').forEach(function (x) { x.classList.toggle('active', x === btn); });
        ['contatti', 'scheda', 'diario'].forEach(function (p) { var el = $('mps-fam-pane-' + p); if (el) el.hidden = p !== tab; });
      });
    });
    $('mps-c-add').addEventListener('click', function () {
      var name = ($('mps-c-name').value || '').trim(), rel = ($('mps-c-rel').value || '').trim(), phone = ($('mps-c-phone').value || '').trim();
      if (!name || !phone) { $('mps-c-status').textContent = 'Inserisci nome e numero di telefono.'; return; }
      var list = getContacts(); list.push({ name: name, rel: rel, phone: phone }); setContacts(list);
      $('mps-c-name').value = ''; $('mps-c-rel').value = ''; $('mps-c-phone').value = '';
      $('mps-c-status').textContent = 'Familiare salvato.';
      renderFamiglia();
    });
    $('mps-f-save').addEventListener('click', function () {
      var care = getCare();
      care.personName = ($('mps-f-person').value || '').trim();
      care.doctor = ($('mps-f-doc').value || '').trim();
      care.doctorPhone = ($('mps-f-docp').value || '').trim();
      care.blood = ($('mps-f-blood').value || '').trim();
      care.allergies = ($('mps-f-all').value || '').trim();
      care.conditions = ($('mps-f-cond').value || '').trim();
      care.address = ($('mps-f-addr').value || '').trim();
      care.notes = ($('mps-f-notes').value || '').trim();
      setCare(care);
      $('mps-f-status').textContent = 'Scheda salvata.';
      var h1 = document.querySelector('#intro h1'); if (h1) h1.textContent = greetingText();
    });
    $('mps-d-add').addEventListener('click', function () {
      var txt = ($('mps-d-text').value || '').trim(); if (!txt) return;
      var care = getCare(); care.diary.unshift({ text: txt, date: todayIso() + ' ' + nowHM() }); setCare(care);
      $('mps-d-text').value = ''; renderFamiglia();
    });
    $('mps-f-wa-summary').addEventListener('click', function () {
      var care = getCare(), sb = todayCheckin(), meds = getMeds(), tk = getTakenToday();
      var lines = ['Riepilogo giornaliero — Altravì'];
      if (care.personName) lines.push('Persona: ' + care.personName);
      lines.push('Sto bene oggi: ' + (sb ? ('Sì, confermato alle ' + sb.time) : 'Non ancora confermato'));
      if (meds.length) lines.push('Medicine: ' + meds.filter(function (m) { return !!tk[m.id]; }).length + ' su ' + meds.length + ' prese oggi');
      var first = getContacts()[0];
      window.open(waHref(first ? first.phone : '', lines.join('\n')), '_blank', 'noopener');
    });
    $('mps-f-wa-invite').addEventListener('click', function () {
      var first = getContacts()[0];
      window.open(waHref(first ? first.phone : '', 'Ciao! Sto usando Altravì – Mai più soli per avere compagnia, confermare «Sto bene», ricordare le medicine e avere un QR di emergenza: https://altravi.com'), '_blank', 'noopener');
    });
    $('mps-f-export').addEventListener('click', function () {
      var payload = { app: 'lostey-recupero', v: 1, exportedAt: new Date().toISOString(), profilo: getQrProfile(), cura: { v: 1, parentName: getCare().personName || '', parent: getCare(), members: getContacts(), meds: getMeds() } };
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
      a.download = 'copia-altravi-famiglia-' + todayIso() + '.json';
      a.click();
      $('mps-d-status').textContent = 'Copia di sicurezza scaricata.';
    });
    $('mps-f-import').addEventListener('change', function () {
      var file = this.files && this.files[0]; if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        var parsed = window.UnioneDati ? window.UnioneDati.leggiCopia(String(reader.result || '')) : null;
        if (!parsed) { $('mps-d-status').textContent = 'File non riconosciuto.'; return; }
        if (parsed.profilo) save(K.QR, parsed.profilo);
        if (parsed.cura) {
          if (Array.isArray(parsed.cura.members)) setContacts(parsed.cura.members);
          if (parsed.cura.parent) setCare(Object.assign(getCare(), parsed.cura.parent));
          if (Array.isArray(parsed.cura.meds)) save(K.MEDS, parsed.cura.meds);
        }
        $('mps-d-status').textContent = 'Dati ripristinati!';
        renderFamiglia(); refreshHomeBadges();
      };
      reader.readAsText(file);
    });
  }

  function buildHome() {
    var intro = $('intro');
    if (!intro || $('mps-home')) return;
    var h1 = intro.querySelector('h1'); if (h1) h1.textContent = greetingText();
    var slogan = intro.querySelector('.slogan span'); if (slogan) slogan.textContent = 'Sempre con te: ti ascolto, ti faccio compagnia e ti aiuto ogni giorno.';
    var bar = document.createElement('div');
    bar.className = 'mps-facile-bar';
    bar.innerHTML = '<button type="button" class="mps-facile-toggle" id="mps-facile-btn" aria-pressed="' + (isFacile() ? 'true' : 'false') + '"><span class="mps-facile-dot" aria-hidden="true"></span><span class="mps-facile-label">' + (isFacile() ? 'Modalità facile: ATTIVA (testi grandi)' : 'Modalità facile: testi grandi') + '</span></button>';
    var home = document.createElement('section');
    home.id = 'mps-home';
    home.className = 'mps-home';
    home.setAttribute('aria-label', 'Azioni di ogni giorno');
    home.innerHTML = [
      '<div id="mps-live-alert" class="mps-banner-alert" hidden></div>',
      '<div class="mps-grid">',
      '  <button type="button" class="mps-card mps-card-stobene" id="mps-card-stobene"><div class="mps-card-top"><span class="mps-card-ico" aria-hidden="true">💚</span><span class="mps-badge" id="mps-badge-sb">Oggi</span></div><div class="mps-card-title">Sto bene oggi</div><div class="mps-card-sub" id="mps-sub-sb">Un tocco per confermare e rassicurare chi ti vuole bene</div></button>',
      '  <button type="button" class="mps-card mps-card-sos" id="mps-card-sos"><div class="mps-card-top"><span class="mps-card-ico" aria-hidden="true">🆘</span><span class="mps-badge">112</span></div><div class="mps-card-title">SOS Aiuto</div><div class="mps-card-sub">Chiama 112 o avvisa i familiari · non sostituisce il 112</div></button>',
      '  <button type="button" class="mps-card mps-card-compagnia" id="mps-card-compagnia"><div class="mps-card-top"><span class="mps-card-ico" aria-hidden="true">💬</span><span class="mps-badge">Voce</span></div><div class="mps-card-title">Fai due chiacchiere</div><div class="mps-card-sub">Parla con Altravì: ti ascolta, ti risponde a voce e si ricorda di te</div></button>',
      '  <button type="button" class="mps-card" id="mps-card-medicine"><div class="mps-card-top"><span class="mps-card-ico" aria-hidden="true">💊</span><span class="mps-badge" id="mps-badge-med">Orari</span></div><div class="mps-card-title">Le mie medicine</div><div class="mps-card-sub" id="mps-sub-med">Orari, promemoria e scorte rimaste</div></button>',
      '  <button type="button" class="mps-card" id="mps-card-truffa"><div class="mps-card-top"><span class="mps-card-ico" aria-hidden="true">🛡️</span><span class="mps-badge">Sicurezza</span></div><div class="mps-card-title">È una truffa?</div><div class="mps-card-sub">Controlla subito un SMS, una chiamata o un link sospetto</div></button>',
      '  <button type="button" class="mps-card" id="mps-card-lettere"><div class="mps-card-top"><span class="mps-card-ico" aria-hidden="true">📄</span><span class="mps-badge">Chiaro</span></div><div class="mps-card-title">Lettere spiegate</div><div class="mps-card-sub">Fotografa o incolla una lettera o bolletta: te la spiego facile</div></button>',
      '  <button type="button" class="mps-card" id="mps-card-qr"><div class="mps-card-top"><span class="mps-card-ico" aria-hidden="true">🪪</span><span class="mps-badge mps-badge-free">Gratis</span></div><div class="mps-card-title">QR di emergenza</div><div class="mps-card-sub">Gratis per tutti, anche senza internet</div></button>',
      '  <button type="button" class="mps-card" id="mps-card-famiglia"><div class="mps-card-top"><span class="mps-card-ico" aria-hidden="true">👨‍👩‍👧</span><span class="mps-badge">Famiglia</span></div><div class="mps-card-title">Cura famiglia</div><div class="mps-card-sub">Contatti fidati, scheda salute e riepilogo su WhatsApp</div></button>',
      '  <button type="button" class="mps-card" id="mps-card-notizie"><div class="mps-card-top"><span class="mps-card-ico" aria-hidden="true">📰</span><span class="mps-badge">A voce</span></div><div class="mps-card-title">Notizie di oggi</div><div class="mps-card-sub">Ascolta le notizie principali spiegate in modo semplice</div></button>',
      '</div>',
      '<div class="mps-wa-row"><a class="mps-wa-btn" href="' + WA_SUPPORT + '" target="_blank" rel="noopener">💬 Chatta con noi! (WhatsApp)</a></div>'
    ].join('\n');
    var quick = $('quick-actions');
    if (quick) { intro.insertBefore(bar, quick); intro.insertBefore(home, quick); }
    else { intro.appendChild(bar); intro.appendChild(home); }

    $('mps-facile-btn').addEventListener('click', function () { applyFacile(!isFacile()); });
    $('mps-card-stobene').addEventListener('click', function () { renderStoBene(); openDlg('dlg-sto-bene'); });
    $('mps-card-sos').addEventListener('click', function () { renderSos(); openDlg('dlg-sos'); });
    $('mps-card-medicine').addEventListener('click', function () { renderMedicine(); openDlg('dlg-medicine'); });
    $('mps-card-qr').addEventListener('click', function () { renderQr(); openDlg('dlg-qr'); });
    $('mps-card-famiglia').addEventListener('click', function () { renderFamiglia(); openDlg('dlg-famiglia'); });
    $('mps-card-truffa').addEventListener('click', function () { openAltraviTool('truffa', 'Incolla qui il messaggio o il link sospetto, oppure allega una foto…'); });
    $('mps-card-lettere').addEventListener('click', function () { openAltraviTool('lettera', 'Fotografa la lettera o la bolletta, oppure incolla il testo qui…'); });
    $('mps-card-compagnia').addEventListener('click', function () { openAltraviTool('compagnia', 'Parla o scrivi ad Altravì: come va oggi?'); });
    $('mps-card-notizie').addEventListener('click', function () {
      var currentPlan = window.AltraviaPiani && window.AltraviaPiani.status();
      if (currentPlan && currentPlan.paying && !currentPlan.has_full_features) {
        window.AltraviaPiani.openUpgrade('Le notizie a voce sono incluse nei piani Anziano e Famiglia.');
        return;
      }
      var nb = $('btn-tool-notizie') || $('lato-notizie'); if (nb) nb.click(); else openDlg('dlg-notizie'); });
    refreshHomeBadges();
  }

  function refreshHomeBadges() {
    var sb = todayCheckin();
    if ($('mps-card-stobene')) $('mps-card-stobene').classList.toggle('is-done', !!sb);
    if ($('mps-badge-sb')) { $('mps-badge-sb').textContent = sb ? ('✓ ' + sb.time) : 'Da fare'; $('mps-badge-sb').className = 'mps-badge ' + (sb ? 'mps-badge-ok' : 'mps-badge-warn'); }
    if ($('mps-sub-sb')) $('mps-sub-sb').textContent = sb ? ('Confermato oggi alle ' + sb.time + '. Tocca per avvisare i familiari.') : 'Un tocco per confermare e rassicurare chi ti vuole bene';
    var meds = getMeds(), tk = getTakenToday(), left = meds.filter(function (m) { return !tk[m.id]; }).length;
    if ($('mps-badge-med')) {
      if (!meds.length) { $('mps-badge-med').textContent = 'Orari'; $('mps-badge-med').className = 'mps-badge'; }
      else if (left === 0) { $('mps-badge-med').textContent = '✓ Tutte prese'; $('mps-badge-med').className = 'mps-badge mps-badge-ok'; }
      else { $('mps-badge-med').textContent = left + ' da prendere'; $('mps-badge-med').className = 'mps-badge mps-badge-warn'; }
    }
    if ($('mps-sub-med') && meds.length) $('mps-sub-med').textContent = left === 0 ? 'Hai preso tutte le medicine di oggi!' : ('Mancano ' + left + ' medicine oggi.');
    checkLiveReminders();
  }

  function checkLiveReminders() {
    var banner = $('mps-live-alert'); if (!banner) return;
    var hm = nowHM(), meds = getMeds(), tk = getTakenToday();
    var dueMed = meds.find(function (m) { return !tk[m.id] && m.time && m.time <= hm; });
    if (dueMed) {
      banner.hidden = false;
      banner.innerHTML = '<span>💊 È l’ora della medicina: <strong>' + esc(dueMed.name) + '</strong> (' + esc(dueMed.time) + ')</span><button type="button" id="mps-alert-go-med">Apri medicine</button>';
      $('mps-alert-go-med').addEventListener('click', function () { renderMedicine(); openDlg('dlg-medicine'); });
      return;
    }
    var sbTime = localStorage.getItem(K.REMINDER) || '09:00';
    if (!todayCheckin() && hm >= sbTime) {
      banner.hidden = false;
      banner.innerHTML = '<span>💚 Ricordati di confermare «Sto bene oggi»</span><button type="button" id="mps-alert-go-sb">Conferma ora</button>';
      $('mps-alert-go-sb').addEventListener('click', function () { renderStoBene(); openDlg('dlg-sto-bene'); });
      return;
    }
    banner.hidden = true;
  }

  function enhanceSidebar() {
    var menu = $('mc-menu');
    if (!menu || $('mps-side-group')) return false;
    menu.querySelectorAll('button, a').forEach(function (el) { if (/ricongiungiment/i.test(el.textContent || '')) el.hidden = true; });
    var grp = document.createElement('div');
    grp.id = 'mps-side-group';
    grp.className = 'mps-side-group';
    grp.innerHTML = '<div class="mps-side-title">Ogni giorno · Mai più soli</div>';
    var items = [
      { id: 'mps-side-sb', ico: '💚', t: 'Sto bene oggi', s: 'Conferma giornaliera e familiari', fn: function () { renderStoBene(); openDlg('dlg-sto-bene'); } },
      { id: 'mps-side-sos', ico: '🆘', t: 'SOS Aiuto', s: '112 e familiari · non sostituisce il 112', cls: 'is-sos', fn: function () { renderSos(); openDlg('dlg-sos'); } },
      { id: 'mps-side-med', ico: '💊', t: 'Le mie medicine', s: 'Orari, promemoria e scorte', fn: function () { renderMedicine(); openDlg('dlg-medicine'); } },
      { id: 'mps-side-comp', ico: '💬', t: 'Fai due chiacchiere', s: 'Compagnia calda e notizie', fn: function () { closeSidebarOnMobile(); openAltraviTool('compagnia', 'Parla o scrivi ad Altravì: come va oggi?'); } },
      { id: 'mps-side-truffa', ico: '🛡️', t: 'È una truffa?', s: 'Controlla SMS, email o link', fn: function () { closeSidebarOnMobile(); openAltraviTool('truffa', 'Incolla il messaggio o il link sospetto…'); } },
      { id: 'mps-side-lettere', ico: '📄', t: 'Lettere spiegate', s: 'Bollette e lettere in parole facili', fn: function () { closeSidebarOnMobile(); openAltraviTool('lettera', 'Fotografa o incolla la lettera…'); } },
      { id: 'mps-side-qr', ico: '🪪', t: 'QR di emergenza (Gratis)', s: 'Funziona anche senza internet', fn: function () { renderQr(); openDlg('dlg-qr'); } },
      { id: 'mps-side-fam', ico: '👨‍👩‍👧', t: 'Cura famiglia', s: 'Familiari, scheda salute, riepilogo', fn: function () { renderFamiglia(); openDlg('dlg-famiglia'); } },
      { id: 'mps-side-facile', ico: '🔎', t: 'Modalità facile', s: isFacile() ? 'Attiva · tocca per tornare normale' : 'Testi grandi e schermata semplice', fn: function () { applyFacile(!isFacile()); } }
    ];
    items.forEach(function (it) {
      var b = document.createElement('button');
      b.type = 'button'; b.id = it.id; b.className = 'mps-side-btn' + (it.cls ? (' ' + it.cls) : '');
      b.innerHTML = '<span class="mps-side-ico" aria-hidden="true">' + it.ico + '</span><span class="mps-side-txt"><strong>' + esc(it.t) + '</strong><small>' + esc(it.s) + '</small></span>';
      b.addEventListener('click', it.fn);
      grp.appendChild(b);
    });
    menu.insertBefore(grp, menu.firstChild);
    return true;
  }

  window.AltraviMps = { openDlg: openDlg, closeDlg: closeDlg, closeSidebarOnMobile: closeSidebarOnMobile, openTool: openAltraviTool, getContacts: getContacts, waHref: waHref, todayIso: todayIso, nowHM: nowHM, esc: esc };

  function start() {
    buildDialogs();
    buildHome();
    if (!enhanceSidebar()) {
      var tries = 0;
      var iv = setInterval(function () { if (enhanceSidebar() || ++tries > 30) clearInterval(iv); }, 200);
    }
    setInterval(checkLiveReminders, 60000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
