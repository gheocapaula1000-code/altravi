/* App unita per anziani e famiglie: pagina iniziale ordinata, QR di emergenza,
   Cura famiglia, recupero dei dati salvati su Lostey, sezione per i familiari. */
(function () {
  'use strict';
  var D = window.UnioneDati;
  var NOME = (window.NOME_APP && window.NOME_APP.nome) || 'Assistente famiglia';
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function load(key, fb) { try { var v = JSON.parse(localStorage.getItem(key) || 'null'); return v == null ? fb : v; } catch (e) { return fb; } }
  function save(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) {} }
  function uid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }
  function todayIso() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function dataBreve(iso) { if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return iso || ''; var p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function scarica(nome, testo) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([testo], { type: 'application/json' }));
    a.download = nome;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }

  // ---------------- navigazione delle nuove schermate ----------------
  var EXTRA = { qr: 'screen-qr', cura: 'screen-cura', recupero: 'screen-recupero' };
  var extraNow = null;
  function bridge() { return window.__altraviBridge; }
  function mostraExtra(name, push) {
    var all = document.querySelectorAll('main .screen');
    for (var i = 0; i < all.length; i++) all[i].hidden = true;
    var el = $(EXTRA[name]);
    if (el) el.hidden = false;
    extraNow = name;
    if (name === 'qr') renderQr();
    if (name === 'cura') renderCura();
    if (name === 'recupero') renderRecupero();
    if (push !== false) { try { history.pushState({ s: name }, '', '#' + name); } catch (e) {} }
    window.scrollTo(0, 0);
    var h = el && el.querySelector('h1');
    if (h) { h.setAttribute('tabindex', '-1'); try { h.focus({ preventScroll: true }); } catch (e) {} }
  }
  function vai(name) {
    if (EXTRA[name]) { mostraExtra(name, true); return; }
    if (bridge() && bridge().show) bridge().show(name);
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('[data-vai]');
    if (!b) return;
    ev.preventDefault();
    vai(b.getAttribute('data-vai'));
  });
  document.addEventListener('altravi:screen', function () { extraNow = null; Object.keys(EXTRA).forEach(function (k) { var el = $(EXTRA[k]); if (el) el.hidden = true; }); });
  window.addEventListener('popstate', function (e) {
    var s = (e.state && e.state.s) || '';
    if (EXTRA[s]) { mostraExtra(s, false); return; }
    if (extraNow) { extraNow = null; Object.keys(EXTRA).forEach(function (k) { var el = $(EXTRA[k]); if (el) el.hidden = true; }); if (bridge() && bridge().show) bridge().show(s || 'home', false); }
  });

  // ---------------- pagina iniziale ----------------
  function ordinaHome() {
    var box = $('home-normal-content');
    if (!box || $('home-gruppo-altro')) return;
    var q = function (sel) { return box.querySelector(sel); };
    var ordine = [
      q('.big-sos'),
      q('#checkin'),
      q('.big-1'),      // parla
      q('.big-2'),      // lettere
      q('.big-meds'),
      q('#home-btn-qr'),
      q('#home-btn-cura'),
      q('.big-family'),
      q('#home-reminders')
    ];
    var box0 = $('home-normal-content');
    var anchor = null;
    ordine.forEach(function (el) {
      if (!el) return;
      if (!anchor) box0.insertBefore(el, box0.firstChild);
      else anchor.insertAdjacentElement('afterend', el);
      anchor = el;
    });
    var bg = q('#buongiorno-card');
    var dopo = q('#checkin') || q('.big-sos');
    if (bg && dopo) dopo.insertAdjacentElement('afterend', bg);

    var altro = document.createElement('section');
    altro.id = 'home-gruppo-altro';
    altro.className = 'home-altro';
    altro.innerHTML = '<h2 class="home-altro-titolo">Altre cose utili</h2>';
    [q('.big-chat'), q('.big-scam'), q('.big-due'), q('.big-inps'), q('.big-mail'), q('.big-3'), q('.big-disdire'), q('.big-draft'), q('.big-plans'), q('#home-btn-recupero')].forEach(function (el) { if (el) altro.appendChild(el); });
    anchor.insertAdjacentElement('afterend', altro);
    var help = q('.big-help');
    if (help) help.hidden = true;

    var fam = q('.big-family .big-txt');
    if (fam) fam.innerHTML = '<strong>Per i familiari</strong><small>Quello che vedono i figli, solo se dai tu il consenso</small>';
    var parla = q('.big-1 .big-txt strong');
    if (parla) parla.textContent = 'Parla con me';
    var foto = q('.big-2 .big-txt strong');
    if (foto) foto.textContent = 'Leggi una lettera';
    var fotoSub = q('.big-2 .big-txt small');
    if (fotoSub) fotoSub.textContent = 'Fotografa una lettera, una bolletta o un SMS: ti dico cos\'è e cosa fare';
    var piani = q('.big-plans .big-txt');
    if (piani) piani.innerHTML = '<strong>Piani e prezzi</strong><small>Gratis, Base e Completo, tutto compreso</small>';

    var nota = q('.checkin-lostey');
    if (nota) nota.textContent = 'Tocca «Sto bene» una volta al giorno. Resta salvato sul telefono e prepara il messaggio WhatsApp per i tuoi familiari, che lo mandi tu con un tocco.';
  }

  // saluto con la data
  function saluto() {
    var el = $('home-data');
    if (!el) return;
    try {
      var t = new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
      el.textContent = t.charAt(0).toUpperCase() + t.slice(1);
    } catch (e) { el.textContent = ''; }
  }

  // ---------------- QR di emergenza ----------------
  var QR_KEY = 'unione-qr-profilo';
  var QR_MODE_KEY = 'unione-qr-modo';
  function qrProfilo() {
    return Object.assign({ name: '', birthYear: '', allergie: '', farmaci: '', patologie: '', altroMedico: '', emergencyPhone: '', iceName: '', iceRelation: '', backupPhone: '' }, load(QR_KEY, {}));
  }
  function leggiModuloQr() {
    var p = {};
    ['name', 'birthYear', 'emergencyPhone', 'iceName', 'iceRelation', 'backupPhone', 'allergie', 'farmaci', 'patologie', 'altroMedico'].forEach(function (k) {
      var el = $('qr-' + k); p[k] = el ? el.value.trim() : '';
    });
    return p;
  }
  function riempiModuloQr(p) {
    ['name', 'birthYear', 'emergencyPhone', 'iceName', 'iceRelation', 'backupPhone', 'allergie', 'farmaci', 'patologie', 'altroMedico'].forEach(function (k) {
      var el = $('qr-' + k); if (el) el.value = p[k] || '';
    });
  }
  var qrUltimo = '';
  function renderQr() {
    var p = qrProfilo();
    riempiModuloQr(p);
    var mode = load(QR_MODE_KEY, 'FULL_VCARD');
    document.querySelectorAll('input[name="qr-modo"]').forEach(function (r) { r.checked = r.value === mode; });
    disegnaQr();
  }
  function modoScelto() {
    var r = document.querySelector('input[name="qr-modo"]:checked');
    return r ? r.value : 'FULL_VCARD';
  }
  function disegnaQr() {
    var p = leggiModuloQr();
    var msg = $('qr-msg');
    var box = $('qr-risultato');
    if (!p.name || !D.phoneOk(p.emergencyPhone)) {
      box.hidden = true;
      msg.textContent = !p.name && !p.emergencyPhone ? 'Scrivi il nome e il numero da chiamare: il QR compare qui sotto.' : (!p.name ? 'Manca il nome.' : 'Manca il numero di telefono da chiamare.');
      msg.hidden = false;
      return;
    }
    msg.hidden = true;
    save(QR_KEY, p);
    var mode = modoScelto();
    save(QR_MODE_KEY, mode);
    var data = D.qrData(p, mode);
    qrUltimo = data;
    var canvas = $('qr-canvas');
    if (!window.QRCodeLib) { msg.textContent = 'Il QR non si può disegnare adesso. Riprova tra poco.'; msg.hidden = false; return; }
    window.QRCodeLib.toCanvas(canvas, data, { errorCorrectionLevel: 'H', margin: 2, width: 300, color: { dark: '#0b2f28', light: '#ffffff' } }, function (err) {
      if (err) { msg.textContent = 'Ci sono troppe informazioni per un QR piccolo. Togli qualche nota oppure scegli «Solo il numero da chiamare».'; msg.hidden = false; box.hidden = true; return; }
      box.hidden = false;
      var spiega = {
        FULL_VCARD: 'Chi lo legge vede il nome, il numero da chiamare e le note che hai scritto.',
        CALL_ONLY: 'Chi lo legge vede solo il numero da chiamare. È la scelta più riservata.',
        EMERGENCY_TEXT: 'Chi lo legge vede scritto il nome e il numero da chiamare.',
        SMS_PRESET: 'Chi lo legge può mandare subito un SMS già scritto al familiare.'
      };
      $('qr-spiega').textContent = spiega[mode] || '';
    });
  }
  function collegaQr() {
    var form = $('qr-form');
    if (!form) return;
    form.addEventListener('input', disegnaQr);
    form.addEventListener('change', disegnaQr);
    $('qr-scarica').addEventListener('click', function () {
      var c = $('qr-canvas');
      var a = document.createElement('a');
      a.href = c.toDataURL('image/png');
      a.download = 'qr-emergenza.png';
      document.body.appendChild(a); a.click(); a.remove();
    });
    $('qr-stampa').addEventListener('click', function () {
      var c = $('qr-canvas');
      var p = leggiModuloQr();
      var w = window.open('', '_blank');
      if (!w) return;
      var img = c.toDataURL('image/png');
      var celle = '';
      for (var i = 0; i < 12; i++) celle += '<div class="e"><img src="' + img + '" alt=""><p>' + esc(p.name) + '</p></div>';
      w.document.write('<!doctype html><html lang="it"><head><meta charset="utf-8"><title>QR di emergenza</title><style>body{font-family:sans-serif;margin:10mm}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:6mm}.e{border:1px dashed #999;border-radius:4mm;padding:4mm;text-align:center;break-inside:avoid}.e img{width:32mm;height:32mm}.e p{margin:2mm 0 0;font-size:11pt;font-weight:700}h1{font-size:16pt}</style></head><body><h1>QR di emergenza</h1><p>Stampa, ritaglia e attacca sul retro del telefono. Prima prova a leggerlo con un altro telefono.</p><div class="g">' + celle + '</div></body></html>');
      w.document.close();
      setTimeout(function () { try { w.print(); } catch (e) {} }, 400);
    });
  }

  // ---------------- Cura famiglia ----------------
  var CURA_KEY = 'unione-cura-famiglia';
  var curaTab = 'oggi';
  function curaVuota() {
    return { v: 1, parentName: '', parent: { birth: '', blood: '', allergies: '', conditions: '', doctor: '', doctorPhone: '', address: '', notes: '' }, members: [], events: [], shifts: [], meds: [], tasks: [], diary: [], expenses: [], docs: [], careLang: 'it' };
  }
  function cura() { var s = load(CURA_KEY, null); return s && typeof s === 'object' ? Object.assign(curaVuota(), s) : curaVuota(); }
  function curaSalva(s) { save(CURA_KEY, s); }
  var FASCE = { giorno: 'Giorno', mattina: 'Mattina', pomeriggio: 'Pomeriggio', sera: 'Sera', notte: 'Notte' };
  function nomeMembro(s, id) { var m = s.members.filter(function (x) { return x.id === id; })[0]; return m ? m.name : (id || ''); }

  function renderCura() {
    var s = cura();
    var start = $('cura-inizio');
    var app = $('cura-app');
    if (!s.parentName) { start.hidden = false; app.hidden = true; return; }
    start.hidden = true; app.hidden = false;
    $('cura-titolo-genitore').textContent = 'Cura di ' + s.parentName;
    document.querySelectorAll('[data-cura-tab]').forEach(function (b) {
      var on = b.getAttribute('data-cura-tab') === curaTab;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.classList.toggle('on', on);
    });
    var out = $('cura-contenuto');
    var oggi = todayIso();
    var html = '';
    var persone = s.members.map(function (m) { return '<option value="' + esc(m.id) + '">' + esc(m.name) + (m.isCaregiver ? ' (badante)' : '') + '</option>'; }).join('');

    if (curaTab === 'oggi') {
      var turniOggi = (s.shifts || []).filter(function (x) { return x.date === oggi; });
      var eventiOggi = (s.events || []).filter(function (x) { return x.date === oggi; });
      var dosi = [];
      (s.meds || []).forEach(function (m) { (m.times || []).forEach(function (t) { dosi.push({ m: m, t: t, st: m.log && m.log[oggi] ? m.log[oggi][t] : '' }); }); });
      dosi.sort(function (a, b) { return a.t.localeCompare(b.t); });
      html += '<div class="card"><h2>Oggi, ' + esc(dataBreve(oggi)) + '</h2>';
      html += '<h3>Chi va da ' + esc(s.parentName) + '</h3>' + (turniOggi.length ? '<ul class="lista">' + turniOggi.map(function (x) { return '<li><strong>' + esc(FASCE[x.slot] || x.slot) + '</strong> · ' + esc(nomeMembro(s, x.who) || x.who) + (x.note ? ' · ' + esc(x.note) : '') + '</li>'; }).join('') + '</ul>' : '<p class="muted">Nessun turno segnato per oggi.</p>');
      html += '<h3>Appuntamenti di oggi</h3>' + (eventiOggi.length ? '<ul class="lista">' + eventiOggi.map(function (e) { return '<li><strong>' + esc(e.time || '') + '</strong> ' + esc(e.title || '') + (e.who ? ' · ' + esc(nomeMembro(s, e.who) || e.who) : '') + '</li>'; }).join('') + '</ul>' : '<p class="muted">Nessun appuntamento oggi.</p>');
      html += '<h3>Medicine di oggi</h3>' + (dosi.length ? '<ul class="lista dosi">' + dosi.map(function (d) {
        return '<li><span><strong>' + esc(d.t) + '</strong> ' + esc(d.m.name) + (d.m.dose ? ' · ' + esc(d.m.dose) : '') + '</span><span class="dose-azioni">' +
          '<button type="button" class="btn btn-sm ' + (d.st === 'taken' ? 'btn-primary' : 'btn-secondary') + '" data-dose="' + esc(d.m.id) + '|' + esc(d.t) + '|taken">Presa</button>' +
          '<button type="button" class="btn btn-sm ' + (d.st === 'skipped' ? 'btn-danger-soft' : 'btn-secondary') + '" data-dose="' + esc(d.m.id) + '|' + esc(d.t) + '|skipped">Saltata</button></span></li>';
      }).join('') + '</ul>' : '<p class="muted">Nessuna medicina inserita.</p>');
      html += '</div>';
      html += '<div class="card"><h2>Persone che aiutano</h2><ul class="lista">' + (s.members.length ? s.members.map(function (m) { return '<li>' + esc(m.name) + (m.isCaregiver ? ' <span class="pill">badante</span>' : '') + ' <button type="button" class="link-btn" data-togli-membro="' + esc(m.id) + '">Togli</button></li>'; }).join('') : '<li class="muted">Nessuno ancora.</li>') + '</ul>' +
        '<form class="riga-form" data-cura-form="membro"><input class="campo" name="nome" placeholder="Nome di un fratello o della badante" aria-label="Nome"><label class="check"><input type="checkbox" name="badante"> È la badante</label><button class="btn btn-secondary" type="submit">Aggiungi</button></form></div>';
      var pc = s.parent || {};
      html += '<div class="card"><h2>Scheda di ' + esc(s.parentName) + '</h2><form data-cura-form="scheda" class="griglia-form">' +
        campo('nascita', 'Data di nascita', pc.birth) + campo('sangue', 'Gruppo sanguigno', pc.blood) + campo('allergie', 'Allergie', pc.allergies) + campo('malattie', 'Malattie', pc.conditions) +
        campo('medico', 'Medico', pc.doctor) + campo('telmedico', 'Telefono del medico', pc.doctorPhone, 'tel') + campo('indirizzo', 'Indirizzo', pc.address) + campo('note', 'Note', pc.notes) +
        '<button class="btn btn-primary" type="submit">Salva la scheda</button></form></div>';
    }

    if (curaTab === 'turni') {
      var prossimi = (s.shifts || []).filter(function (x) { return x.date >= oggi; }).sort(function (a, b) { return a.date.localeCompare(b.date); });
      html += '<div class="card"><h2>Turni tra parenti</h2><p class="muted">Chi va da ' + esc(s.parentName) + ', giorno per giorno.</p>' +
        (prossimi.length ? '<ul class="lista">' + prossimi.map(function (x) { return '<li><span><strong>' + esc(dataBreve(x.date)) + '</strong> · ' + esc(FASCE[x.slot] || x.slot) + ' · ' + esc(nomeMembro(s, x.who) || x.who) + (x.note ? '<br><small>' + esc(x.note) + '</small>' : '') + '</span><button type="button" class="link-btn" data-togli="shifts|' + esc(x.id) + '">Togli</button></li>'; }).join('') + '</ul>' : '<p class="muted">Nessun turno in programma.</p>') + '</div>';
      html += '<div class="card"><h2>Aggiungi un turno</h2><form data-cura-form="turno" class="griglia-form"><label class="label">Giorno<input class="campo" type="date" name="data" value="' + oggi + '" required></label><label class="label">Quando<select class="campo" name="fascia">' + Object.keys(FASCE).map(function (k) { return '<option value="' + k + '">' + FASCE[k] + '</option>'; }).join('') + '</select></label><label class="label">Chi<select class="campo" name="chi">' + persone + '</select></label><label class="label">Nota<input class="campo" name="nota"></label><button class="btn btn-primary" type="submit">Aggiungi il turno</button></form></div>';
      html += '<div class="card"><h2>Dividi a turno</h2><p class="muted">Dal giorno scelto, ogni giorno tocca alla persona successiva: Luca, Anna, Luca, Anna…</p><form data-cura-form="rotazione" class="griglia-form"><label class="label">Primo giorno<input class="campo" type="date" name="data" value="' + oggi + '" required></label><label class="label">Per quanti giorni<input class="campo" type="number" name="giorni" min="1" max="60" value="7"></label><label class="label">Quando<select class="campo" name="fascia">' + Object.keys(FASCE).map(function (k) { return '<option value="' + k + '">' + FASCE[k] + '</option>'; }).join('') + '</select></label><button class="btn btn-primary" type="submit">Dividi i turni</button></form></div>';
    }

    if (curaTab === 'agenda') {
      var ev = (s.events || []).filter(function (e) { return (e.date || '') >= oggi; }).sort(function (a, b) { return (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')); });
      html += '<div class="card"><h2>Agenda</h2>' + (ev.length ? '<ul class="lista">' + ev.map(function (e) { return '<li><span><strong>' + esc(dataBreve(e.date)) + ' ' + esc(e.time || '') + '</strong> · ' + esc(e.title || '') + (e.who ? ' · ' + esc(nomeMembro(s, e.who) || e.who) : '') + (e.notes ? '<br><small>' + esc(e.notes) + '</small>' : '') + '</span><button type="button" class="link-btn" data-togli="events|' + esc(e.id) + '">Togli</button></li>'; }).join('') + '</ul>' : '<p class="muted">Nessun appuntamento in programma.</p>') + '</div>';
      html += '<div class="card"><h2>Aggiungi un appuntamento</h2><form data-cura-form="evento" class="griglia-form"><label class="label">Cosa<input class="campo" name="titolo" placeholder="Visita dal medico" required></label><label class="label">Giorno<input class="campo" type="date" name="data" value="' + oggi + '" required></label><label class="label">Ora<input class="campo" type="time" name="ora"></label><label class="label">Chi accompagna<select class="campo" name="chi"><option value="">—</option>' + persone + '</select></label><label class="label">Note<input class="campo" name="note"></label><button class="btn btn-primary" type="submit">Aggiungi</button></form></div>';
    }

    if (curaTab === 'medicine') {
      html += '<div class="card"><h2>Medicine</h2>' + ((s.meds || []).length ? '<ul class="lista">' + s.meds.map(function (m) { return '<li><span><strong>' + esc(m.name) + '</strong>' + (m.dose ? ' · ' + esc(m.dose) : '') + '<br><small>Orari: ' + esc((m.times || []).join(', ') || 'nessuno') + '</small></span><button type="button" class="link-btn" data-togli="meds|' + esc(m.id) + '">Togli</button></li>'; }).join('') + '</ul>' : '<p class="muted">Nessuna medicina inserita.</p>') + '<p class="privacy">Seguite sempre la ricetta del medico.</p></div>';
      html += '<div class="card"><h2>Aggiungi una medicina</h2><form data-cura-form="medicina" class="griglia-form"><label class="label">Nome<input class="campo" name="nome" required></label><label class="label">Dose<input class="campo" name="dose" placeholder="1 compressa"></label><label class="label">Orari<input class="campo" name="orari" placeholder="8:00, 20:00"></label><button class="btn btn-primary" type="submit">Aggiungi</button></form></div>';
    }

    if (curaTab === 'spese') {
      var spese = (s.expenses || []).slice().sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); });
      var tot = spese.reduce(function (a, e) { return a + (Number(e.amount) || 0); }, 0);
      var pagato = {};
      spese.forEach(function (e) { var chi = nomeMembro(s, e.payer) || e.payer || 'Altro'; pagato[chi] = (pagato[chi] || 0) + (Number(e.amount) || 0); });
      var fratelli = s.members.filter(function (m) { return !m.isCaregiver; });
      var quota = fratelli.length ? tot / fratelli.length : 0;
      html += '<div class="card"><h2>Spese divise tra fratelli</h2><p class="spesa-tot">Totale: <strong>' + euro(tot) + '</strong>' + (fratelli.length ? ' · a testa: <strong>' + euro(quota) + '</strong>' : '') + '</p>' +
        (fratelli.length ? '<ul class="lista">' + fratelli.map(function (m) { var p = pagato[m.name] || 0; var diff = p - quota; return '<li><span><strong>' + esc(m.name) + '</strong> ha pagato ' + euro(p) + '</span><span class="' + (diff >= 0 ? 'ok' : 'deve') + '">' + (diff >= 0 ? 'deve ricevere ' + euro(diff) : 'deve dare ' + euro(-diff)) + '</span></li>'; }).join('') + '</ul>' : '') +
        (spese.length ? '<h3>Elenco</h3><ul class="lista">' + spese.map(function (e) { return '<li><span>' + esc(dataBreve(e.date)) + ' · ' + esc(e.desc || '') + ' · <strong>' + euro(e.amount) + '</strong> · ' + esc(nomeMembro(s, e.payer) || e.payer || '') + '</span><button type="button" class="link-btn" data-togli="expenses|' + esc(e.id) + '">Togli</button></li>'; }).join('') + '</ul>' : '<p class="muted">Nessuna spesa segnata.</p>') + '</div>';
      html += '<div class="card"><h2>Aggiungi una spesa</h2><form data-cura-form="spesa" class="griglia-form"><label class="label">Cosa<input class="campo" name="cosa" required></label><label class="label">Quanto (€)<input class="campo" name="quanto" inputmode="decimal" required></label><label class="label">Giorno<input class="campo" type="date" name="data" value="' + oggi + '"></label><label class="label">Chi ha pagato<select class="campo" name="chi">' + persone + '</select></label><button class="btn btn-primary" type="submit">Aggiungi</button></form></div>';
    }

    if (curaTab === 'diario') {
      var compiti = s.tasks || [];
      html += '<div class="card"><h2>Cose da fare</h2>' + (compiti.length ? '<ul class="lista">' + compiti.map(function (t) { return '<li><label class="check"><input type="checkbox" data-fatto="' + esc(t.id) + '"' + (t.done ? ' checked' : '') + '> <span' + (t.done ? ' class="fatto"' : '') + '>' + esc(t.title) + (t.who ? ' · ' + esc(nomeMembro(s, t.who) || t.who) : '') + '</span></label><button type="button" class="link-btn" data-togli="tasks|' + esc(t.id) + '">Togli</button></li>'; }).join('') + '</ul>' : '<p class="muted">Niente da fare per ora.</p>') +
        '<form class="riga-form" data-cura-form="compito"><input class="campo" name="cosa" placeholder="Per esempio: ritirare le ricette" aria-label="Cosa fare"><button class="btn btn-secondary" type="submit">Aggiungi</button></form></div>';
      var diario = (s.diary || []).slice().sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); });
      html += '<div class="card"><h2>Diario per il medico</h2>' + (diario.length ? '<ul class="lista">' + diario.map(function (d) { return '<li><span><strong>' + esc(dataBreve(d.date)) + '</strong>' + (d.author ? ' · ' + esc(d.author) : '') + '<br>' + esc(d.text || '') + '</span><button type="button" class="link-btn" data-togli="diary|' + esc(d.id) + '">Togli</button></li>'; }).join('') + '</ul>' : '<p class="muted">Il diario è vuoto.</p>') +
        '<form data-cura-form="diario" class="griglia-form"><label class="label">Come sta oggi<textarea class="campo" name="testo" rows="3" required></textarea></label><label class="label">Chi scrive<input class="campo" name="chi"></label><button class="btn btn-primary" type="submit">Aggiungi al diario</button></form></div>';
    }

    if (curaTab === 'copie') {
      html += '<div class="card"><h2>Copia e condividi</h2><p>I dati restano solo su questo telefono. Per aggiornare fratelli e badante, manda un riepilogo su WhatsApp oppure il file di copia.</p>' +
        '<a class="btn btn-wa btn-block" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(riepilogoCura(s)) + '">💬 Manda il riepilogo su WhatsApp</a>' +
        '<button type="button" class="btn btn-secondary btn-block" id="cura-scarica">Salva il file di copia</button>' +
        '<label class="label" for="cura-file">Apri un file di copia ricevuto (anche da Lostey o da Sibkeep)</label><input class="campo" type="file" id="cura-file" accept="application/json,.json">' +
        '<p class="form-msg" id="cura-file-msg" role="status" hidden></p></div>';
      html += '<div class="card"><h2>Ricomincia</h2><button type="button" class="btn btn-secondary" id="cura-cambia-nome">Cambia il nome del genitore</button></div>';
    }
    out.innerHTML = html;
    collegaCuraFile();
  }
  function campo(nome, label, val, tipo) { return '<label class="label">' + esc(label) + '<input class="campo" name="' + nome + '" type="' + (tipo || 'text') + '" value="' + esc(val || '') + '"></label>'; }
  function euro(n) { return (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €'; }
  function riepilogoCura(s) {
    var oggi = todayIso();
    var righe = ['Cura di ' + s.parentName + ' — ' + dataBreve(oggi)];
    (s.shifts || []).filter(function (x) { return x.date === oggi; }).forEach(function (x) { righe.push('- Oggi: ' + (FASCE[x.slot] || x.slot) + ' ' + (nomeMembro(s, x.who) || x.who)); });
    (s.events || []).filter(function (e) { return e.date >= oggi; }).sort(function (a, b) { return a.date.localeCompare(b.date); }).slice(0, 5).forEach(function (e) { righe.push('- ' + dataBreve(e.date) + ' ' + (e.time || '') + ' ' + (e.title || '')); });
    (s.tasks || []).filter(function (t) { return !t.done; }).slice(0, 5).forEach(function (t) { righe.push('- Da fare: ' + t.title); });
    return righe.join('\n');
  }
  function orari(txt) {
    return String(txt || '').split(/[,;\s]+/).map(function (x) { return x.trim(); }).filter(function (x) { return /^\d{1,2}[:.]\d{2}$/.test(x); })
      .map(function (x) { return x.replace('.', ':').padStart(5, '0'); }).filter(function (x, i, a) { return Number(x.slice(0, 2)) < 24 && a.indexOf(x) === i; }).sort();
  }
  function collegaCura() {
    var inizio = $('cura-inizio-form');
    if (!inizio) return;
    inizio.addEventListener('submit', function (e) {
      e.preventDefault();
      var nome = $('cura-genitore').value.trim();
      if (!nome) return;
      var s = cura();
      s.parentName = nome;
      $('cura-persone').value.split(/[,\n]+/).map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (n) {
        if (!s.members.some(function (m) { return m.name.toLowerCase() === n.toLowerCase(); })) s.members.push({ id: uid(), name: n });
      });
      curaSalva(s); curaTab = 'oggi'; renderCura();
    });
    $('cura-inizio-file').addEventListener('change', function (e) { importaFile(e.target.files[0], $('cura-inizio-msg'), true); });
    document.querySelectorAll('[data-cura-tab]').forEach(function (b) { b.addEventListener('click', function () { curaTab = b.getAttribute('data-cura-tab'); renderCura(); }); });
    var cont = $('cura-contenuto');
    cont.addEventListener('submit', function (e) {
      var f = e.target.closest('form[data-cura-form]');
      if (!f) return;
      e.preventDefault();
      var s = cura();
      var tipo = f.getAttribute('data-cura-form');
      var v = function (n) { var el = f.elements[n]; return el ? String(el.value || '').trim() : ''; };
      if (tipo === 'membro' && v('nome')) s.members.push({ id: uid(), name: v('nome'), isCaregiver: !!(f.elements.badante && f.elements.badante.checked) });
      if (tipo === 'scheda') s.parent = { birth: v('nascita'), blood: v('sangue'), allergies: v('allergie'), conditions: v('malattie'), doctor: v('medico'), doctorPhone: v('telmedico'), address: v('indirizzo'), notes: v('note') };
      if (tipo === 'turno' && v('data')) { s.shifts = s.shifts || []; s.shifts.push({ id: uid(), date: v('data'), slot: v('fascia') || 'giorno', who: v('chi'), note: v('nota') }); }
      if (tipo === 'rotazione' && v('data')) {
        var persone = s.members.map(function (m) { return m.id; });
        var giorni = Math.max(1, Math.min(60, parseInt(v('giorni'), 10) || 1));
        var fascia = v('fascia') || 'giorno';
        s.shifts = s.shifts || [];
        var d0 = new Date(v('data') + 'T12:00');
        var k = 0;
        for (var i = 0; i < giorni && persone.length; i++) {
          var d = new Date(d0.getTime() + i * 86400000);
          var iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
          if (s.shifts.some(function (x) { return x.date === iso && x.slot === fascia; })) continue;
          s.shifts.push({ id: uid(), date: iso, slot: fascia, who: persone[k % persone.length], note: '' });
          k++;
        }
      }
      if (tipo === 'evento' && v('titolo')) { s.events = s.events || []; s.events.push({ id: uid(), date: v('data'), time: v('ora'), title: v('titolo'), who: v('chi'), notes: v('note') }); }
      if (tipo === 'medicina' && v('nome')) { s.meds = s.meds || []; s.meds.push({ id: uid(), name: v('nome'), dose: v('dose'), times: orari(v('orari')), notes: '', log: {} }); }
      if (tipo === 'spesa' && v('cosa')) {
        var q = parseFloat(v('quanto').replace(',', '.'));
        if (isFinite(q)) { s.expenses = s.expenses || []; s.expenses.push({ id: uid(), date: v('data') || todayIso(), desc: v('cosa'), amount: q, payer: v('chi'), splitAmong: s.members.filter(function (m) { return !m.isCaregiver; }).map(function (m) { return m.id; }) }); }
      }
      if (tipo === 'compito' && v('cosa')) { s.tasks = s.tasks || []; s.tasks.push({ id: uid(), title: v('cosa'), who: '', due: '', done: false }); }
      if (tipo === 'diario' && v('testo')) { s.diary = s.diary || []; s.diary.push({ id: uid(), date: todayIso(), mood: 0, text: v('testo'), author: v('chi') }); }
      curaSalva(s); renderCura();
    });
    cont.addEventListener('click', function (e) {
      var t = e.target.closest('[data-togli],[data-dose],[data-togli-membro],#cura-scarica,#cura-cambia-nome');
      if (!t) return;
      var s = cura();
      if (t.hasAttribute('data-togli')) {
        var p = t.getAttribute('data-togli').split('|');
        s[p[0]] = (s[p[0]] || []).filter(function (x) { return x.id !== p[1]; });
      } else if (t.hasAttribute('data-togli-membro')) {
        var id = t.getAttribute('data-togli-membro');
        s.members = s.members.filter(function (m) { return m.id !== id; });
      } else if (t.hasAttribute('data-dose')) {
        var d = t.getAttribute('data-dose').split('|');
        var m = (s.meds || []).filter(function (x) { return x.id === d[0]; })[0];
        if (m) { m.log = m.log || {}; var g = todayIso(); m.log[g] = m.log[g] || {}; if (m.log[g][d[1]] === d[2]) delete m.log[g][d[1]]; else m.log[g][d[1]] = d[2]; }
      } else if (t.id === 'cura-scarica') {
        scarica('cura-famiglia-copia-' + todayIso() + '.json', JSON.stringify({ app: 'lostey-cura-famiglia', exportedAt: new Date().toISOString(), state: s }, null, 2));
        return;
      } else if (t.id === 'cura-cambia-nome') {
        var n = window.prompt('Nome del genitore', s.parentName);
        if (n && n.trim()) s.parentName = n.trim();
      }
      curaSalva(s); renderCura();
    });
    cont.addEventListener('change', function (e) {
      var c = e.target.closest('[data-fatto]');
      if (!c) return;
      var s = cura();
      (s.tasks || []).forEach(function (t) { if (t.id === c.getAttribute('data-fatto')) t.done = c.checked; });
      curaSalva(s); renderCura();
    });
  }
  function collegaCuraFile() {
    var f = $('cura-file');
    if (f && !f.__ok) { f.__ok = true; f.addEventListener('change', function (e) { importaFile(e.target.files[0], $('cura-file-msg'), true); }); }
  }
  function unisciCura(nuova) {
    var s = cura();
    if (!s.parentName) { curaSalva(Object.assign(curaVuota(), nuova)); return 'Cura famiglia recuperata.'; }
    // unisce senza perdere niente: aggiunge solo quello che manca
    var out = Object.assign(curaVuota(), s);
    ['members', 'events', 'shifts', 'meds', 'tasks', 'diary', 'expenses', 'docs'].forEach(function (k) {
      var visti = {};
      (out[k] || []).forEach(function (x) { if (x && x.id) visti[x.id] = true; });
      (nuova[k] || []).forEach(function (x) { if (x && x.id && !visti[x.id]) { out[k] = (out[k] || []).concat([x]); visti[x.id] = true; } });
    });
    if (nuova.parent) { out.parent = out.parent || {}; for (var p in nuova.parent) if (!out.parent[p] && nuova.parent[p]) out.parent[p] = nuova.parent[p]; }
    curaSalva(out);
    return 'Cura famiglia aggiornata con i dati della copia.';
  }
  function importaFile(file, msg, vaiACura) {
    if (!file) return;
    var r = new FileReader();
    r.onload = function () {
      var res = applicaCopia(String(r.result || ''));
      if (msg) { msg.textContent = res.testo; msg.hidden = false; }
      if (res.ok && vaiACura) { curaTab = 'oggi'; renderCura(); if (msg && $(msg.id)) { /* messaggio riscritto */ } mostraMessaggioCura(res.testo); }
      else if (res.ok) renderRecupero(res.testo);
    };
    r.readAsText(file);
  }
  function mostraMessaggioCura(t) { var m = $('cura-file-msg'); if (m) { m.textContent = t; m.hidden = false; } }
  function applicaCopia(testo) {
    var c = D.leggiCopia(testo);
    if (!c) return { ok: false, testo: 'Questo file non è una copia di Lostey, di Cura famiglia o di Sibkeep.' };
    var fatti = [];
    var profilo = c.tipo === 'recupero' ? c.profilo : (c.tipo === 'profilo' ? c.profilo : null);
    if (profilo && (profilo.name || profilo.emergencyPhone)) {
      var p = qrProfilo();
      ['name', 'birthYear', 'allergie', 'farmaci', 'patologie', 'altroMedico', 'emergencyPhone', 'iceName', 'iceRelation', 'backupPhone'].forEach(function (k) { if (profilo[k]) p[k] = String(profilo[k]); });
      save(QR_KEY, p);
      if (c.impostazioni && c.impostazioni.qrMode) save(QR_MODE_KEY, c.impostazioni.qrMode);
      fatti.push('QR di emergenza');
    }
    var curaNuova = c.tipo === 'recupero' ? c.cura : (c.tipo === 'cura' ? c.cura : null);
    if (curaNuova) { unisciCura(curaNuova); fatti.push('Cura famiglia'); }
    if (!fatti.length) return { ok: false, testo: 'Nella copia non ci sono dati da recuperare.' };
    return { ok: true, testo: 'Fatto: ho recuperato ' + fatti.join(' e ') + '.' };
  }

  // ---------------- recupero ----------------
  function renderRecupero(testo) {
    var p = qrProfilo();
    var s = cura();
    var stato = $('recupero-stato');
    if (stato) stato.innerHTML = '<li>QR di emergenza: <strong>' + (p.name ? 'salvato per ' + esc(p.name) : 'non ancora salvato') + '</strong></li><li>Cura famiglia: <strong>' + (s.parentName ? 'salvata per ' + esc(s.parentName) : 'non ancora salvata') + '</strong></li>';
    var m = $('recupero-msg');
    if (m && testo) { m.textContent = testo; m.hidden = false; }
  }
  function collegaRecupero() {
    var f = $('recupero-file');
    if (f) f.addEventListener('change', function (e) { importaFile(e.target.files[0], $('recupero-msg'), false); });
  }

  // ---------------- piani ----------------
  function sistemaPiani() {
    var t = $('piani-title');
    if (t) t.textContent = 'Piani e prezzi';
    var base = document.querySelectorAll('#screen-piani .plan-card');
    base.forEach(function (card) {
      var h = card.querySelector('h2');
      if (!h) return;
      var nome = h.textContent.trim();
      var ul = card.querySelector('ul');
      if (!ul) return;
      if ((nome === 'Base' || nome === 'Completo') && !ul.querySelector('[data-incluso]')) {
        var li = document.createElement('li');
        li.setAttribute('data-incluso', '1');
        li.innerHTML = '<strong>Tutto compreso</strong>: QR di emergenza, «Sto bene» e Cura famiglia';
        ul.appendChild(li);
      }
      if (nome === 'Gratis' && !ul.querySelector('[data-incluso]')) {
        var g = document.createElement('li');
        g.setAttribute('data-incluso', '1');
        g.textContent = 'QR di emergenza e Cura famiglia, senza account';
        ul.appendChild(g);
      }
    });
    if (!$('plan-solo-qr')) {
      var ric = $('plan-ricarica');
      var art = document.createElement('article');
      art.className = 'card plan-card';
      art.id = 'plan-solo-qr';
      art.innerHTML = '<span class="plan-tag">Solo se ti serve questo</span><h2>Solo QR e avvisi</h2><p class="plan-price">0,99 € <span>/ mese</span></p><ul class="steps"><li>QR di emergenza da stampare</li><li>Avviso via email ai familiari se un giorno manca il tuo «Sto bene»</li><li>Senza le spiegazioni e la voce dell\'assistente</li></ul><p class="plan-soon">Acquisto sospeso per ora</p>';
      if (ric && ric.parentNode) ric.parentNode.insertBefore(art, ric);
    }
  }

  // ---------------- familiari: Cura famiglia dentro la sezione, sempre raggiungibile; riepilogo solo con consenso ----------------
  function sistemaFamiglia() {
    var scr = $('screen-famiglia');
    if (!scr || $('famiglia-cura')) return;
    var h = $('famiglia-title');
    if (h) h.textContent = 'Per i familiari';
    var box = document.createElement('div');
    box.className = 'card';
    box.id = 'famiglia-cura';
    box.innerHTML = '<h2>Cura famiglia</h2><p>Per figli e fratelli: turni, agenda, medicine, spese e diario di chi assistete. È l\'organizzazione della famiglia.</p><button type="button" class="btn btn-primary btn-block" data-vai="cura">Apri Cura famiglia</button>';
    scr.appendChild(box);
  }


  function nomeProdotto() {
    return (window.NOME_APP && window.NOME_APP.nomeParlato) || 'Assistente famiglia';
  }
  function sostituisciNome(testo) {
    var n = nomeProdotto();
    return String(testo)
      .replace(/ti scrivo da Altravì/g, 'ti scrivo da ' + n)
      .replace(/ti mando da Altravì/g, 'ti mando da ' + n)
      .replace(/riassunto di Altravì/g, 'riassunto di ' + n)
      .replace(/su Altravì/g, 'su ' + n)
      .replace(/usare Altravì gratis/g, 'usare ' + n + ' gratis');
  }
  function sistemaNomiProdotto() {
    document.querySelectorAll('a[href*="wa.me"], a[href*="whatsapp"], a[href^="sms:"]').forEach(function (a) {
      var h = a.getAttribute('href') || '';
      try {
        var dec = decodeURIComponent(h);
        var rep = sostituisciNome(dec);
        if (rep !== dec) a.setAttribute('href', encodeURI(rep).replace(/#/g, '%23'));
      } catch (e) {}
    });
    document.querySelectorAll('p, small, li, span, strong').forEach(function (el) {
      if (el.children.length) return;
      var t = el.textContent;
      if (t && /usare Altravì gratis|su Altravì/.test(t)) el.textContent = sostituisciNome(t);
    });
  }
  function fileInItaliano() {
    ['cura-inizio-file', 'cura-file', 'recupero-file'].forEach(function (id) {
      var inp = $(id);
      if (!inp || inp.__it) return;
      inp.__it = true;
      var lab = document.createElement('label');
      lab.className = 'btn btn-secondary btn-block file-btn';
      lab.setAttribute('for', id);
      lab.textContent = 'Scegli il file';
      var stato = document.createElement('p');
      stato.className = 'file-stato';
      stato.textContent = 'Nessun file scelto';
      inp.classList.add('file-nascosto');
      inp.insertAdjacentElement('afterend', lab);
      lab.insertAdjacentElement('afterend', stato);
      inp.addEventListener('change', function () {
        stato.textContent = inp.files && inp.files[0] ? 'File scelto: ' + inp.files[0].name : 'Nessun file scelto';
      });
    });
  }

  // ---------------- avvio ----------------
  function avvio() {
    ordinaHome();
    saluto();
    collegaQr();
    collegaCura();
    collegaRecupero();
    sistemaPiani();
    sistemaFamiglia();
    fileInItaliano();
    sistemaNomiProdotto();
    setTimeout(sistemaNomiProdotto, 1500);
    document.addEventListener('click', function () { setTimeout(sistemaNomiProdotto, 80); }, true);
    var pianiBox = document.getElementById('screen-piani');
    if (pianiBox && window.MutationObserver) {
      new MutationObserver(function () { sistemaNomiProdotto(); }).observe(pianiBox, { childList: true, subtree: true, characterData: true });
    }
    setTimeout(sistemaNomiProdotto, 4000);
    var vaiParam = '';
    try { vaiParam = new URLSearchParams(location.search).get('vai') || ''; } catch (e) {}
    if (vaiParam === 'stobene') { var c = $('checkin'); if (c) c.scrollIntoView({ block: 'center' }); }
    else if (EXTRA[vaiParam]) mostraExtra(vaiParam, false);
    // il nome può comparire nei piani dopo che il servizio risponde
    setTimeout(sistemaPiani, 2500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(avvio, 0); });
  else setTimeout(avvio, 0);
})();
