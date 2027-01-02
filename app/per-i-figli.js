/* Altravì – Area «Per i figli» e Benessere — v0.1.85
   Area dedicata ai figli adulti (35–60 anni) che usano Altravì per sé e per i propri genitori.
   Ogni servizio permette di scegliere «Per me» oppure «Per mamma / papà» (selezionando il profilo del genitore).
   Include:
   - Collegamento famiglia e avvisi
   - Guida SPID e CIE
   - Autocertificazioni e deleghe (PDF pronto per la stampa)
   - Le mie pratiche con promemoria
   - Scadenze di casa e tasse (IMU, TARI, 730, Bollo, ISEE)
   - Bonus invalidità e Legge 104
   - Confronto offerte luce, gas e internet
   - Guide pratiche di vita (Lutto, Trasloco, Pensione, Rinnovo documenti)
   - Diario salute (pressione, glicemia, peso) e Diario dell'umore
   - Condivisione rapida dal telefono
   Esclusi: Ricongiungimenti e Sqoober.
*/
(function () {
  'use strict';

  var K = {
    WHO: 'altravia_figli_who',
    PARENTS: 'altravia_figli_parents',
    PRATICHE: 'altravia_figli_pratiche',
    SCADENZE: 'altravia_figli_scadenze',
    SALUTE: 'altravia_figli_salute',
    UMORE: 'altravia_figli_umore',
    GUIDE_DONE: 'altravia_figli_guide_done'
  };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function load(k, def) {
    try { var r = localStorage.getItem(k); return r ? JSON.parse(r) : def; } catch (_) { return def; }
  }
  function save(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {}
  }
  function todayIso() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function getParents() {
    var p = load(K.PARENTS, [
      { id: 'mamma', label: 'Mamma', fullName: '', cf: '', birth: '', address: '' },
      { id: 'papa', label: 'Papà', fullName: '', cf: '', birth: '', address: '' }
    ]);
    return Array.isArray(p) && p.length ? p : [{ id: 'mamma', label: 'Mamma', fullName: '', cf: '', birth: '', address: '' }];
  }
  function getWho() {
    return localStorage.getItem(K.WHO) || 'mamma';
  }
  function setWho(v) {
    try { localStorage.setItem(K.WHO, v); } catch (_) {}
  }
  function whoLabel(who) {
    if (who === 'me') return 'Per me';
    var p = getParents().find(function (x) { return x.id === who; });
    return p ? ('Per ' + p.label + (p.fullName ? (' (' + p.fullName + ')') : '')) : 'Per mamma / papà';
  }
  function activeParentObj() {
    var w = getWho();
    if (w === 'me') return null;
    return getParents().find(function (x) { return x.id === w; }) || getParents()[0];
  }

  var checkingFamily = false;
  function openDlg() {
    var d = $('dlg-figli');
    if (!d) return;
    if (!checkingFamily) {
      var piani = window.AltraviaPiani;
      if (!piani) return;
      checkingFamily = true;
      piani.refresh().then(function (st) {
        checkingFamily = false;
        st = st || piani.status();
        if (st && st.has_family_features) {
          checkingFamily = true;
          try { showFigli(); } finally { checkingFamily = false; }
        } else {
          piani.openUpgrade('Tutta l’area «Per i figli» e la bacheca famiglia sono incluse nel piano Famiglia: 24,90 € al mese oppure 249 € all’anno, fino a due figli.');
        }
      }).catch(function () {
        checkingFamily = false;
        piani.openUpgrade('Tutta l’area «Per i figli» è inclusa nel piano Famiglia.');
      });
      return;
    }
    showFigli();
  }
  function showFigli() {
    var d = $('dlg-figli');
    if (!d) return;
    if (window.AltraviMps) window.AltraviMps.closeSidebarOnMobile();
    renderWhoBar();
    renderActiveSection();
    try { if (typeof d.showModal === 'function') { if (!d.open) d.showModal(); } else d.setAttribute('open', 'open'); } catch (_) { d.setAttribute('open', 'open'); }
  }
  function closeDlg() {
    var d = $('dlg-figli');
    if (!d) return;
    try { if (typeof d.close === 'function') d.close(); else d.removeAttribute('open'); } catch (_) {}
  }

  var activeSection = 'panoramica';

  var LIFE_GUIDES = {
    lutto: {
      title: 'In caso di lutto (cosa fare passo dopo passo)',
      steps: [
        'Richiedi il certificato di morte al medico o in ospedale (entro 24 ore).',
        'Contatta un’agenzia funebre o il Comune per la dichiarazione di morte.',
        'Richiedi più copie dell’estratto di morte in Comune (servono per banche, INPS e bollette).',
        'Comunica il decesso a INPS (pensione e reversibilità) e alle banche.',
        'Avvia la dichiarazione di successione entro 12 mesi (tramite CAF o notaio) e voltura le utenze.'
      ]
    },
    trasloco: {
      title: 'Trasloco e cambio residenza',
      steps: [
        'Comunica il cambio di residenza al nuovo Comune entro 20 giorni (anche online con SPID/CIE).',
        'Fai la voltura o chiusura di luce, gas, acqua e internet.',
        'Dichiara l’inizio o la cessazione della TARI (rifiuti) al Comune.',
        'Aggiorna l’indirizzo con medico di base, banca, assicurazione e abbonamenti.',
        'Scegli il nuovo medico di base tramite il Fascicolo Sanitario o l’ASL.'
      ]
    },
    pensione: {
      title: 'Pensione e reversibilità',
      steps: [
        'Controlla l’estratto conto contributivo sul sito INPS con SPID o CIE.',
        'Verifica se hai diritto a maggiorazioni, quattordicesima o pensione di reversibilità.',
        'Prepara documento d’identità, codice fiscale e IBAN del conto.',
        'Presenta la domanda sul sito INPS oppure gratuitamente tramite un patronato.',
        'Salva la ricevuta e controlla l’esito nelle «Mie pratiche» dopo 30 giorni.'
      ]
    },
    documenti: {
      title: 'Rinnovo documenti (Carta d’identità, Tessera sanitaria, Patente)',
      steps: [
        'Carta d’identità (CIE): prenota l’appuntamento al Comune portando una fototessera recente e la vecchia carta.',
        'Tessera sanitaria: di solito arriva a casa prima della scadenza; se manca, si chiede all’Agenzia delle Entrate o all’ASL.',
        'Patente: serve la visita medica (ASL, autoscuola o ACI) con fototessera e marca da bollo.',
        'Passaporto: si prenota online sul portale della Polizia di Stato con SPID o CIE.',
        'Segna le nuove scadenze nella scheda «Scadenze» così non le dimentichi.'
      ]
    }
  };

  function buildDialog() {
    if ($('dlg-figli')) return;
    var dlg = document.createElement('dialog');
    dlg.id = 'dlg-figli';
    dlg.className = 'sheet mps-sheet';
    dlg.setAttribute('aria-labelledby', 'figli-title');
    dlg.innerHTML = [
      '<div class="mps-head"><h2 id="figli-title">Per i figli · Pratiche e benessere</h2><button type="button" class="mps-x" id="figli-close" aria-label="Chiudi">✕</button></div>',
      '<p class="mps-lead">Tutto in un posto solo per aiutare mamma e papà, e per gestire anche le tue pratiche.</p>',
      '<div class="mps-box" style="padding:10px 12px">',
      '  <div style="font-size:0.86rem;font-weight:800;margin-bottom:6px">Stai operando per:</div>',
      '  <div id="figli-who-bar" style="display:flex;gap:6px;flex-wrap:wrap"></div>',
      '  <div id="figli-parent-edit" style="margin-top:8px" hidden></div>',
      '</div>',
      '<div id="figli-nav" style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin-bottom:12px">',
      '  <button type="button" class="mps-mode-btn active" data-fsec="panoramica">👨‍👩‍👧 Famiglia e avvisi</button>',
      '  <button type="button" class="mps-mode-btn" data-fsec="voce">🎙️ La voce di casa</button>',
      '  <button type="button" class="mps-mode-btn" data-fsec="spid">🪪 Guida SPID e CIE</button>',
      '  <button type="button" class="mps-mode-btn" data-fsec="pdf">📄 Deleghe e PDF</button>',
      '  <button type="button" class="mps-mode-btn" data-fsec="pratiche">📁 Le mie pratiche</button>',
      '  <button type="button" class="mps-mode-btn" data-fsec="scadenze">📅 Casa e tasse</button>',
      '  <button type="button" class="mps-mode-btn" data-fsec="bonus">♿ Invalidità e 104</button>',
      '  <button type="button" class="mps-mode-btn" data-fsec="bollette">💡 Luce, gas, internet</button>',
      '  <button type="button" class="mps-mode-btn" data-fsec="guide">🧭 Guide pratiche</button>',
      '  <button type="button" class="mps-mode-btn" data-fsec="salute">🩺 Pressione e salute</button>',
      '  <button type="button" class="mps-mode-btn" data-fsec="umore">🌤️ Diario umore</button>',
      '</div>',
      '<div id="figli-body"></div>'
    ].join('\n');

    document.body.appendChild(dlg);
    $('figli-close').addEventListener('click', closeDlg);
    dlg.querySelectorAll('[data-fsec]').forEach(function (b) {
      b.addEventListener('click', function () {
        activeSection = b.getAttribute('data-fsec') || 'panoramica';
        dlg.querySelectorAll('[data-fsec]').forEach(function (x) { x.classList.toggle('active', x === b); });
        renderActiveSection();
      });
    });
  }

  function renderWhoBar() {
    var bar = $('figli-who-bar');
    var editBox = $('figli-parent-edit');
    if (!bar) return;
    var who = getWho();
    var parents = getParents();
    var btns = [
      { id: 'me', label: 'Per me' }
    ].concat(parents.map(function (p) {
      return { id: p.id, label: 'Per ' + p.label + (p.fullName ? (' (' + p.fullName + ')') : '') };
    }));

    bar.innerHTML = btns.map(function (b) {
      var act = b.id === who;
      return '<button type="button" class="mps-mini-btn' + (act ? ' ok' : '') + '" data-who-pick="' + esc(b.id) + '">' + esc(b.label) + '</button>';
    }).join('') + '<button type="button" class="mps-mini-btn" id="figli-edit-parent-btn">✏️ Dati genitore</button>';

    bar.querySelectorAll('[data-who-pick]').forEach(function (b) {
      b.addEventListener('click', function () {
        setWho(b.getAttribute('data-who-pick'));
        renderWhoBar();
        renderActiveSection();
      });
    });

    var eb = $('figli-edit-parent-btn');
    if (eb && editBox) {
      eb.addEventListener('click', function () {
        editBox.hidden = !editBox.hidden;
        if (!editBox.hidden) renderParentEditor();
      });
    }
  }

  function renderParentEditor() {
    var editBox = $('figli-parent-edit');
    if (!editBox) return;
    var p = activeParentObj() || getParents()[0];
    editBox.innerHTML = [
      '<div class="mps-two">',
      '  <div class="mps-field"><label>Nome e cognome (' + esc(p.label) + ')</label><input type="text" id="fp-name" value="' + esc(p.fullName || '') + '" placeholder="Es. Maria Rossi" /></div>',
      '  <div class="mps-field"><label>Codice fiscale</label><input type="text" id="fp-cf" value="' + esc(p.cf || '') + '" placeholder="Facoltativo" /></div>',
      '</div>',
      '<div class="mps-field"><label>Indirizzo</label><input type="text" id="fp-addr" value="' + esc(p.address || '') + '" placeholder="Via, numero, città" /></div>',
      '<button type="button" class="mps-btn mps-btn-primary" id="fp-save">Salva dati di ' + esc(p.label) + '</button>'
    ].join('');
    $('fp-save').addEventListener('click', function () {
      var list = getParents();
      var idx = list.findIndex(function (x) { return x.id === p.id; });
      if (idx >= 0) {
        list[idx].fullName = ($('fp-name').value || '').trim();
        list[idx].cf = ($('fp-cf').value || '').trim().toUpperCase();
        list[idx].address = ($('fp-addr').value || '').trim();
        save(K.PARENTS, list);
      }
      editBox.hidden = true;
      renderWhoBar();
      renderActiveSection();
    });
  }

  function renderActiveSection() {
    var body = $('figli-body');
    if (!body) return;
    var who = getWho();
    var whoTxt = whoLabel(who);

    if (activeSection === 'voce') {
      if (window.AltraviVoceCasa && window.AltraviVoceCasa.renderChildrenPanel) {
        window.AltraviVoceCasa.renderChildrenPanel(body);
      } else {
        body.innerHTML = '<div class="mps-box"><p>Caricamento «La voce di casa»…</p></div>';
      }
      return;
    }
    if (activeSection === 'panoramica') {
      var checkins = load('altravia_mps_checkins', {});
      var sb = checkins[todayIso()];
      var meds = load('altravia_mps_meds', []);
      var taken = (load('altravia_mps_meds_taken', {})[todayIso()]) || {};
      var done = meds.filter(function (m) { return !!taken[m.id]; }).length;
      body.innerHTML = [
        '<div class="mps-box">',
        '  <h3>Collegamento famiglia e avvisi (' + esc(whoTxt) + ')</h3>',
        '  <p class="mps-lead" style="margin-bottom:8px">• <strong>Sto bene oggi:</strong> ' + (sb ? ('Confermato alle ' + esc(sb.time)) : 'Non ancora confermato oggi') + '<br>• <strong>Medicine:</strong> ' + (meds.length ? (done + ' su ' + meds.length + ' prese oggi') : 'Nessuna medicina inserita') + '</p>',
        '  <div class="mps-btn-row">',
        '    <button type="button" class="mps-btn mps-btn-primary" id="f-open-cura">Gestisci contatti e scheda</button>',
        '    <button type="button" class="mps-btn mps-btn-green" id="f-wa-ping">Chiedi come sta su WhatsApp</button>',
        '  </div>',
        '</div>',
        '<div class="mps-box">',
        '  <h3>Condividi subito un messaggio o una lettera dal telefono</h3>',
        '  <p class="mps-lead" style="margin-bottom:8px">Hai ricevuto un SMS sospetto o la foto di una lettera di mamma o papà? Scegli cosa vuoi controllare:</p>',
        '  <div class="mps-btn-row">',
        '    <button type="button" class="mps-btn mps-btn-soft" id="f-go-truffa">🛡️ Controlla truffa</button>',
        '    <button type="button" class="mps-btn mps-btn-soft" id="f-go-lettera">📄 Spiega lettera</button>',
        '  </div>',
        '</div>'
      ].join('');
      $('f-open-cura').addEventListener('click', function () { closeDlg(); if (window.AltraviMps) window.AltraviMps.openDlg('dlg-famiglia'); });
      $('f-wa-ping').addEventListener('click', function () {
        var c = window.AltraviMps ? window.AltraviMps.getContacts()[0] : null;
        var url = window.AltraviMps ? window.AltraviMps.waHref(c ? c.phone : '', 'Ciao! Come stai oggi? Quando puoi mandami un «Sto bene» su Altravì.') : 'https://wa.me/';
        window.open(url, '_blank', 'noopener');
      });
      $('f-go-truffa').addEventListener('click', function () { closeDlg(); if (window.AltraviMps) window.AltraviMps.openTool('truffa', 'Incolla il messaggio sospetto (' + whoTxt + ')…'); });
      $('f-go-lettera').addEventListener('click', function () { closeDlg(); if (window.AltraviMps) window.AltraviMps.openTool('lettera', 'Fotografa o incolla la lettera (' + whoTxt + ')…'); });
      return;
    }

    if (activeSection === 'spid') {
      body.innerHTML = [
        '<div class="mps-box">',
        '  <h3>Guida semplice SPID e CIE (' + esc(whoTxt) + ')</h3>',
        '  <p class="mps-lead"><strong>SPID</strong> e <strong>CIE (Carta d’Identità Elettronica)</strong> servono per accedere a INPS, Fascicolo Sanitario, Agenzia delle Entrate e Comune senza fare file.</p>',
        '  <p class="mps-lead"><strong>1. Cosa serve per attivare SPID:</strong> documento d’identità valido, tessera sanitaria, un’email e un numero di cellulare.</p>',
        '  <p class="mps-lead"><strong>2. Come farlo facilmente per un genitore:</strong> alle Poste Italiane (anche allo sportello) oppure con la Carta d’Identità Elettronica (CIE) appoggiandola sul telefono con l’app CieID.</p>',
        '  <p class="mps-lead" style="margin-bottom:10px"><strong>3. Delega SPID/INPS per i figli:</strong> sul sito INPS un genitore può delegare un figlio ad accedere ai servizi INPS al suo posto con il proprio SPID.</p>',
        '  <button type="button" class="mps-btn mps-btn-primary" id="f-spid-ai">Chiedi ad Altravì aiuto passo passo su SPID/CIE</button>',
        '</div>'
      ].join('');
      $('f-spid-ai').addEventListener('click', function () {
        closeDlg();
        if (window.AltraviMps) window.AltraviMps.openTool('semplice', 'Es. Come faccio la delega INPS ' + whoTxt.toLowerCase() + '?');
      });
      return;
    }

    if (activeSection === 'pdf') {
      var p = activeParentObj();
      var defName = p ? (p.fullName || '') : '';
      var defCf = p ? (p.cf || '') : '';
      var defAddr = p ? (p.address || '') : '';
      body.innerHTML = [
        '<div class="mps-box">',
        '  <h3>Autocertificazioni e deleghe in PDF (' + esc(whoTxt) + ')</h3>',
        '  <div class="mps-field"><label for="pdf-tipo">Scegli il documento</label>',
        '    <select id="pdf-tipo">',
        '      <option value="delega-sanita">Delega ritiro referti / documenti sanitari</option>',
        '      <option value="delega-uffici">Delega generica per uffici / posta / Comune</option>',
        '      <option value="autocert-residenza">Autocertificazione di residenza</option>',
        '      <option value="autocert-famiglia">Autocertificazione stato di famiglia</option>',
        '    </select></div>',
        '  <div class="mps-two">',
        '    <div class="mps-field"><label for="pdf-chi">Nome e cognome di chi firma</label><input type="text" id="pdf-chi" value="' + esc(defName) + '" placeholder="Es. Maria Rossi" /></div>',
        '    <div class="mps-field"><label for="pdf-cf">Codice fiscale</label><input type="text" id="pdf-cf" value="' + esc(defCf) + '" placeholder="Facoltativo" /></div>',
        '  </div>',
        '  <div class="mps-field"><label for="pdf-addr">Indirizzo di residenza</label><input type="text" id="pdf-addr" value="' + esc(defAddr) + '" placeholder="Via, numero, città" /></div>',
        '  <div class="mps-field"><label for="pdf-del">Persona delegata (se è una delega)</label><input type="text" id="pdf-del" placeholder="Es. Luca Rossi (figlio)" /></div>',
        '  <div class="mps-field"><label for="pdf-note">Dettaglio / oggetto</label><input type="text" id="pdf-note" placeholder="Es. Ritiro esami del sangue presso ASL" /></div>',
        '  <button type="button" class="mps-btn mps-btn-primary" id="pdf-make">Genera e stampa / salva PDF</button>',
        '  <p class="mps-status" id="pdf-st"></p>',
        '</div>'
      ].join('');
      $('pdf-make').addEventListener('click', function () {
        var tipo = $('pdf-tipo').value;
        var chi = ($('pdf-chi').value || '').trim();
        var cf = ($('pdf-cf').value || '').trim();
        var addr = ($('pdf-addr').value || '').trim();
        var del = ($('pdf-del').value || '').trim();
        var note = ($('pdf-note').value || '').trim();
        if (!chi) { $('pdf-st').textContent = 'Inserisci nome e cognome di chi firma.'; return; }
        var titles = {
          'delega-sanita': 'DELEGA PER RITIRO REFERTI E DOCUMENTI SANITARI',
          'delega-uffici': 'DELEGA PER PRATICHE PRESSO UFFICI E POSTA',
          'autocert-residenza': 'DICHIARAZIONE SOSTITUTIVA DI CERTIFICAZIONE DI RESIDENZA (art. 46 D.P.R. 445/2000)',
          'autocert-famiglia': 'DICHIARAZIONE SOSTITUTIVA DI STATO DI FAMIGLIA (art. 46 D.P.R. 445/2000)'
        };
        var bodyTxt = tipo.indexOf('delega') === 0
          ? ('Il/La sottoscritto/a <strong>' + esc(chi) + '</strong>' + (cf ? (' (C.F. ' + esc(cf) + ')') : '') + (addr ? (', residente in ' + esc(addr)) : '') + ',<br><br><strong>DELEGA</strong><br><br>il/la Sig./Sig.ra <strong>' + esc(del || '____________________') + '</strong> a provvedere per proprio conto a: ' + esc(note || 'ritiro documenti / espletamento pratica') + '.<br><br>Si allega copia del documento di identità del delegante.')
          : ('Il/La sottoscritto/a <strong>' + esc(chi) + '</strong>' + (cf ? (' (C.F. ' + esc(cf) + ')') : '') + ', consapevole delle sanzioni penali previste dall’art. 76 del D.P.R. 445/2000, dichiara sotto la propria responsabilità:<br><br>' + (tipo === 'autocert-residenza' ? ('di essere residente in <strong>' + esc(addr || '____________________') + '</strong>.') : ('che il proprio stato di famiglia comprende: ' + esc(note || '____________________') + '.')));
        var w = window.open('', '_blank', 'width=720,height=900');
        if (!w) { $('pdf-st').textContent = 'Consenti l’apertura della finestra di stampa per salvare il PDF.'; return; }
        w.document.write('<!doctype html><html lang="it"><head><meta charset="utf-8"><title>' + esc(titles[tipo]) + '</title><style>body{font-family:Georgia,serif;max-width:680px;margin:40px auto;padding:0 24px;color:#111;line-height:1.65;font-size:15px} h1{font-size:17px;text-align:center;margin-bottom:28px;border-bottom:1px solid #333;padding-bottom:10px} .sign{margin-top:54px;display:flex;justify-content:space-between}</style></head><body><h1>' + esc(titles[tipo]) + '</h1><p>' + bodyTxt + '</p><div class="sign"><span>Data: ' + todayIso() + '</span><span>Firma: ___________________________</span></div><script>window.onload=function(){window.print();};<\/script></body></html>');
        w.document.close();
        $('pdf-st').textContent = 'Documento pronto! Nella finestra scegli «Salva come PDF» o stampa.';
      });
      return;
    }

    if (activeSection === 'pratiche') {
      var list = load(K.PRATICHE, []).filter(function (x) { return x.who === who; });
      body.innerHTML = [
        '<div class="mps-box">',
        '  <h3>Le mie pratiche (' + esc(whoTxt) + ')</h3>',
        list.length ? list.map(function (it) {
          return '<div class="mps-item' + (it.done ? ' taken' : '') + '"><div class="mps-item-main"><div class="mps-item-title">' + esc(it.title) + '</div><div class="mps-item-meta">' + esc(it.ente || 'Pratica') + (it.remind ? (' · Sollecita il ' + esc(it.remind)) : '') + '</div></div>' +
            '<div class="mps-item-acts"><button type="button" class="mps-mini-btn' + (it.done ? ' ok' : '') + '" data-pr-done="' + esc(it.id) + '">' + (it.done ? '✓ Chiusa' : 'Chiudi') + '</button><button type="button" class="mps-mini-btn del" data-pr-del="' + esc(it.id) + '">🗑</button></div></div>';
        }).join('') : '<p class="mps-lead" style="margin:0">Nessuna pratica attiva per questo profilo.</p>',
        '</div>',
        '<div class="mps-box">',
        '  <h3>Nuova pratica da seguire</h3>',
        '  <div class="mps-field"><label for="pr-title">Cos’è la pratica</label><input type="text" id="pr-title" placeholder="Es. Rimborso bolletta / Domanda 104" /></div>',
        '  <div class="mps-two">',
        '    <div class="mps-field"><label for="pr-ente">Ente o azienda</label><input type="text" id="pr-ente" placeholder="Es. INPS, Enel, ASL" /></div>',
        '    <div class="mps-field"><label for="pr-date">Promemoria sollecito</label><input type="date" id="pr-date" /></div>',
        '  </div>',
        '  <button type="button" class="mps-btn mps-btn-primary" id="pr-add">+ Salva pratica</button>',
        '</div>'
      ].join('');
      $('pr-add').addEventListener('click', function () {
        var title = ($('pr-title').value || '').trim();
        if (!title) return;
        var all = load(K.PRATICHE, []);
        all.unshift({ id: 'p-' + Date.now().toString(36), who: who, title: title, ente: ($('pr-ente').value || '').trim(), remind: $('pr-date').value || '', done: false });
        save(K.PRATICHE, all);
        renderActiveSection();
      });
      body.querySelectorAll('[data-pr-done]').forEach(function (b) {
        b.addEventListener('click', function () {
          var id = b.getAttribute('data-pr-done');
          var all = load(K.PRATICHE, []);
          var it = all.find(function (x) { return x.id === id; });
          if (it) it.done = !it.done;
          save(K.PRATICHE, all);
          renderActiveSection();
        });
      });
      body.querySelectorAll('[data-pr-del]').forEach(function (b) {
        b.addEventListener('click', function () {
          var id = b.getAttribute('data-pr-del');
          save(K.PRATICHE, load(K.PRATICHE, []).filter(function (x) { return x.id !== id; }));
          renderActiveSection();
        });
      });
      return;
    }

    if (activeSection === 'scadenze') {
      var list = load(K.SCADENZE, []).filter(function (x) { return x.who === who; }).sort(function (a, b) { return String(a.date || '').localeCompare(String(b.date || '')); });
      body.innerHTML = [
        '<div class="mps-box">',
        '  <h3>Scadenze casa e tasse (' + esc(whoTxt) + ')</h3>',
        '  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">',
        '    <button type="button" class="mps-mini-btn" data-sc-pre="ISEE 2027|2027-01-31">+ ISEE</button>',
        '    <button type="button" class="mps-mini-btn" data-sc-pre="Acconto IMU|2027-06-16">+ IMU</button>',
        '    <button type="button" class="mps-mini-btn" data-sc-pre="TARI (rifiuti)|2027-06-30">+ TARI</button>',
        '    <button type="button" class="mps-mini-btn" data-sc-pre="Modello 730|2027-09-30">+ 730</button>',
        '    <button type="button" class="mps-mini-btn" data-sc-pre="Bollo auto|2027-05-31">+ Bollo</button>',
        '  </div>',
        list.length ? list.map(function (it) {
          return '<div class="mps-item' + (it.done ? ' taken' : '') + '"><div class="mps-item-main"><div class="mps-item-title">' + esc(it.title) + '</div><div class="mps-item-meta">Entro il ' + esc(it.date || '—') + '</div></div>' +
            '<div class="mps-item-acts"><button type="button" class="mps-mini-btn' + (it.done ? ' ok' : '') + '" data-sc-done="' + esc(it.id) + '">' + (it.done ? '✓ Pagata' : 'Segna fatta') + '</button><button type="button" class="mps-mini-btn del" data-sc-del="' + esc(it.id) + '">🗑</button></div></div>';
        }).join('') : '<p class="mps-lead" style="margin:0">Tocca un pulsante rapido qui sopra oppure aggiungi una scadenza.</p>',
        '</div>',
        '<div class="mps-box">',
        '  <div class="mps-two">',
        '    <div class="mps-field"><label for="sc-title">Scadenza</label><input type="text" id="sc-title" placeholder="Es. Assicurazione auto" /></div>',
        '    <div class="mps-field"><label for="sc-date">Data</label><input type="date" id="sc-date" /></div>',
        '  </div>',
        '  <button type="button" class="mps-btn mps-btn-primary" id="sc-add">+ Aggiungi scadenza</button>',
        '</div>'
      ].join('');
      body.querySelectorAll('[data-sc-pre]').forEach(function (b) {
        b.addEventListener('click', function () {
          var parts = b.getAttribute('data-sc-pre').split('|');
          var all = load(K.SCADENZE, []);
          all.push({ id: 's-' + Date.now().toString(36), who: who, title: parts[0], date: parts[1], done: false });
          save(K.SCADENZE, all);
          renderActiveSection();
        });
      });
      $('sc-add').addEventListener('click', function () {
        var title = ($('sc-title').value || '').trim();
        if (!title) return;
        var all = load(K.SCADENZE, []);
        all.push({ id: 's-' + Date.now().toString(36), who: who, title: title, date: $('sc-date').value || '', done: false });
        save(K.SCADENZE, all);
        renderActiveSection();
      });
      body.querySelectorAll('[data-sc-done]').forEach(function (b) {
        b.addEventListener('click', function () {
          var all = load(K.SCADENZE, []);
          var it = all.find(function (x) { return x.id === b.getAttribute('data-sc-done'); });
          if (it) it.done = !it.done;
          save(K.SCADENZE, all);
          renderActiveSection();
        });
      });
      body.querySelectorAll('[data-sc-del]').forEach(function (b) {
        b.addEventListener('click', function () {
          save(K.SCADENZE, load(K.SCADENZE, []).filter(function (x) { return x.id !== b.getAttribute('data-sc-del'); }));
          renderActiveSection();
        });
      });
      return;
    }

    if (activeSection === 'bonus') {
      body.innerHTML = [
        '<div class="mps-box">',
        '  <h3>Bonus invalidità e Legge 104 (' + esc(whoTxt) + ')</h3>',
        '  <p class="mps-lead">• <strong>Invalidità civile (74%–100%):</strong> assegno mensile o pensione di inabilità e possibile esenzione ticket sanitario.<br>• <strong>Indennità di accompagnamento:</strong> per chi non riesce a camminare o compiere gli atti quotidiani da solo (senza limiti di reddito).<br>• <strong>Legge 104 (art. 3 comma 3):</strong> 3 giorni di permesso retribuito al mese per il figlio che assiste, IVA al 4% per ausili e auto, detrazioni spese mediche.<br>• <strong>Assegno di inclusione / Bonus bollette:</strong> legati all’ISEE familiare.</p>',
        '  <button type="button" class="mps-btn mps-btn-primary" id="f-bonus-ai">Chiedi ad Altravì quali bonus spettano (' + esc(whoTxt) + ')</button>',
        '</div>'
      ].join('');
      $('f-bonus-ai').addEventListener('click', function () {
        closeDlg();
        if (window.AltraviMps) window.AltraviMps.openTool('diritti', 'Es. Quali agevolazioni Legge 104 o invalidità spettano ' + whoTxt.toLowerCase() + '?');
      });
      return;
    }

    if (activeSection === 'bollette') {
      body.innerHTML = [
        '<div class="mps-box">',
        '  <h3>Confronto luce, gas e internet (' + esc(whoTxt) + ')</h3>',
        '  <div class="mps-two">',
        '    <div class="mps-field"><label for="b-serv">Servizio</label><select id="b-serv"><option value="Luce">Luce</option><option value="Gas">Gas</option><option value="Internet casa">Internet casa</option></select></div>',
        '    <div class="mps-field"><label for="b-spesa">Quanto paghi al mese (€)</label><input type="number" id="b-spesa" placeholder="Es. 85" /></div>',
        '  </div>',
        '  <div class="mps-field"><label for="b-forn">Fornitore attuale</label><input type="text" id="b-forn" placeholder="Es. Enel, Eni, TIM" /></div>',
        '  <div class="mps-btn-row">',
        '    <button type="button" class="mps-btn mps-btn-primary" id="b-calc">Valuta spesa</button>',
        '    <button type="button" class="mps-btn mps-btn-soft" id="b-ai">Chiedi ad Altravì (o allega bolletta)</button>',
        '  </div>',
        '  <p class="mps-status" id="b-out"></p>',
        '</div>'
      ].join('');
      $('b-calc').addEventListener('click', function () {
        var s = $('b-serv').value;
        var euro = parseFloat($('b-spesa').value || '0');
        var out = $('b-out');
        if (!euro || euro <= 0) { out.textContent = 'Inserisci la spesa mensile in euro.'; return; }
        var ref = s === 'Internet casa' ? 28 : (s === 'Luce' ? 55 : 65);
        out.textContent = euro > ref * 1.25
          ? ('Stai spendendo circa ' + Math.round(euro * 12) + ' €/anno per ' + s + ': sembra sopra la media (' + ref + ' €/mese). Ti conviene far controllare la bolletta ad Altravì!')
          : ('Spesa annuale stimata: circa ' + Math.round(euro * 12) + ' €/anno per ' + s + '. Sembra in linea con la media di mercato.');
      });
      $('b-ai').addEventListener('click', function () {
        closeDlg();
        if (window.AltraviMps) window.AltraviMps.openTool('bolletta', 'Allega la foto della bolletta o scrivi fornitore e spesa mensile…');
      });
      return;
    }

    if (activeSection === 'guide') {
      var doneMap = load(K.GUIDE_DONE, {});
      body.innerHTML = Object.keys(LIFE_GUIDES).map(function (key) {
        var g = LIFE_GUIDES[key];
        return '<details class="mps-box"><summary style="cursor:pointer;font-weight:800">' + esc(g.title) + '</summary><div style="margin-top:10px">' +
          g.steps.map(function (st, idx) {
            var k = who + ':' + key + ':' + idx;
            var ck = !!doneMap[k];
            return '<label style="display:flex;align-items:flex-start;gap:8px;margin-bottom:8px;cursor:pointer;font-size:0.94rem"><input type="checkbox" data-gd="' + esc(k) + '" ' + (ck ? 'checked' : '') + ' /><span>' + esc(st) + '</span></label>';
          }).join('') + '</div></details>';
      }).join('');
      body.querySelectorAll('[data-gd]').forEach(function (cb) {
        cb.addEventListener('change', function () {
          var dm = load(K.GUIDE_DONE, {});
          dm[cb.getAttribute('data-gd')] = cb.checked;
          save(K.GUIDE_DONE, dm);
        });
      });
      return;
    }

    if (activeSection === 'salute') {
      var logs = load(K.SALUTE, []).filter(function (x) { return x.who === who; }).slice(0, 12);
      body.innerHTML = [
        '<div class="mps-box">',
        '  <h3>Diario salute: pressione, glicemia e peso (' + esc(whoTxt) + ')</h3>',
        '  <div class="mps-two">',
        '    <div class="mps-field"><label for="sal-pr">Pressione (es. 125/80)</label><input type="text" id="sal-pr" placeholder="125/80" /></div>',
        '    <div class="mps-field"><label for="sal-gl">Glicemia (mg/dL)</label><input type="number" id="sal-gl" placeholder="Es. 98" /></div>',
        '  </div>',
        '  <div class="mps-field"><label for="sal-pe">Peso (kg)</label><input type="number" step="0.1" id="sal-pe" placeholder="Es. 68.5" /></div>',
        '  <button type="button" class="mps-btn mps-btn-primary" id="sal-add">+ Salva misurazione di oggi</button>',
        '</div>',
        '<div class="mps-box"><h3>Ultime misurazioni</h3>' +
        (logs.length ? logs.map(function (it) {
          var parts = [it.pr ? ('Pressione ' + it.pr) : '', it.gl ? ('Glicemia ' + it.gl) : '', it.pe ? ('Peso ' + it.pe + ' kg') : ''].filter(Boolean).join(' · ');
          return '<div class="mps-item"><div class="mps-item-main"><div class="mps-item-title">' + esc(parts) + '</div><div class="mps-item-meta">' + esc(it.date) + '</div></div></div>';
        }).join('') : '<p class="mps-lead" style="margin:0">Nessuna misurazione salvata ancora.</p>') +
        '</div>'
      ].join('');
      $('sal-add').addEventListener('click', function () {
        var pr = ($('sal-pr').value || '').trim();
        var gl = ($('sal-gl').value || '').trim();
        var pe = ($('sal-pe').value || '').trim();
        if (!pr && !gl && !pe) return;
        var all = load(K.SALUTE, []);
        all.unshift({ id: 'h-' + Date.now().toString(36), who: who, date: todayIso(), pr: pr, gl: gl, pe: pe });
        save(K.SALUTE, all);
        renderActiveSection();
      });
      return;
    }

    if (activeSection === 'umore') {
      var ulogs = load(K.UMORE, []).filter(function (x) { return x.who === who; }).slice(0, 10);
      var moods = [
        { k: 'sereno', ico: '😊', lbl: 'Sereno' },
        { k: 'bene', ico: '🙂', lbl: 'Abbastanza bene' },
        { k: 'stanco', ico: '😔', lbl: 'Stanco / giù' },
        { k: 'preoccupato', ico: '😟', lbl: 'Preoccupato' }
      ];
      body.innerHTML = [
        '<div class="mps-box">',
        '  <h3>Diario dell’umore (' + esc(whoTxt) + ')</h3>',
        '  <p class="mps-lead">Come va oggi? Un tocco per tenere traccia delle giornate.</p>',
        '  <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-bottom:10px">',
        moods.map(function (m) {
          return '<button type="button" class="mps-mini-btn" data-mood="' + m.ico + ' ' + m.lbl + '">' + m.ico + ' ' + m.lbl + '</button>';
        }).join(''),
        '  </div>',
        '  <div class="mps-field"><label for="um-note">Nota breve (facoltativa)</label><input type="text" id="um-note" placeholder="Es. Bella passeggiata con i nipoti" /></div>',
        '</div>',
        '<div class="mps-box"><h3>Ultime giornate</h3>' +
        (ulogs.length ? ulogs.map(function (it) {
          return '<div class="mps-item"><div class="mps-item-main"><div class="mps-item-title">' + esc(it.mood) + '</div><div class="mps-item-meta">' + esc(it.date) + (it.note ? (' · ' + esc(it.note)) : '') + '</div></div></div>';
        }).join('') : '<p class="mps-lead" style="margin:0">Nessuna giornata salvata ancora.</p>') +
        '</div>'
      ].join('');
      body.querySelectorAll('[data-mood]').forEach(function (b) {
        b.addEventListener('click', function () {
          var all = load(K.UMORE, []);
          all.unshift({ id: 'u-' + Date.now().toString(36), who: who, date: todayIso(), mood: b.getAttribute('data-mood'), note: ($('um-note').value || '').trim() });
          save(K.UMORE, all);
          renderActiveSection();
        });
      });
    }
  }

  function injectEntryPoints() {
    // 1. Voce pulita unica nella sidebar (subito sotto il gruppo Mai più soli)
    var sideGrp = $('mps-side-group');
    if (sideGrp && !$('mps-side-figli')) {
      var b = document.createElement('button');
      b.type = 'button';
      b.id = 'mps-side-figli';
      b.className = 'mps-side-btn';
      b.innerHTML = '<span class="mps-side-ico" aria-hidden="true">👨‍👩‍👧‍👦</span><span class="mps-side-txt"><strong>Per i figli · Pratiche e benessere</strong><small>SPID, deleghe PDF, tasse, 104, bollette, salute</small></span>';
      b.addEventListener('click', openDlg);
      sideGrp.appendChild(b);
    }

    // 2. Link discreto e pulito in fondo alla Home (nascosto in Modalità facile così il lato anziano resta semplicissimo)
    var waRow = document.querySelector('#mps-home .mps-wa-row');
    if (waRow && !$('mps-home-figli-btn')) {
      var fb = document.createElement('button');
      fb.type = 'button';
      fb.id = 'mps-home-figli-btn';
      fb.className = 'mps-mini-btn';
      fb.style.marginRight = '8px';
      fb.textContent = '👨‍👩‍👧‍👦 Area «Per i figli»';
      fb.addEventListener('click', openDlg);
      waRow.insertBefore(fb, waRow.firstChild);
    }
  }

  function start() {
    buildDialog();
    injectEntryPoints();
    var tries = 0;
    var iv = setInterval(function () {
      injectEntryPoints();
      if (($('mps-side-figli') && $('mps-home-figli-btn')) || ++tries > 30) clearInterval(iv);
    }, 250);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
