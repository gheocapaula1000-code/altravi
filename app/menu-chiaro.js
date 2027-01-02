/* Altravì 0.1.82 — menu laterale più facile: le cose più usate in alto, gruppi chiari, conversazioni in fondo. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var side = $('storico');
  if (!side) return;

  var SVG = {
    parla: '<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    immagine: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-8 8"/>',
    guarda: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    italia: '<path d="M5 21V4"/><path d="M5 4h13l-2.5 4L18 12H5"/>',
    strumenti: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    storia: '<path d="M21 12a8 8 0 0 1-8 8H5l-2 2V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8z"/><path d="M8 10h8M8 14h5"/>',
    piano: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    impostazioni: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    aiuto: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 4.9.7c0 1.7-2.4 2.1-2.4 3.6"/><path d="M12 17h.01"/>',
    allega: '<path d="m21 12-8.5 8.5a5 5 0 0 1-7-7L14 5a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 8"/>',
    camera: '<path d="M4 7h3l2-3h6l2 3h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z"/><circle cx="12" cy="13" r="4"/>',
    whatsapp: '<path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4.1A8 8 0 1 1 20 11.5z"/><path d="M9 9.5c.3 2 2.5 4.2 4.5 4.5l1-1.2 2 .9c-.2 1.2-1.2 1.8-2.3 1.6-3-.5-5.8-3.3-6.3-6.3C7.7 8 8.3 7 9.5 6.8l.9 2z"/>',
    freccia: '<path d="m9 6 6 6-6 6"/>'
  };
  function svg(name) {
    return '<svg class="ico-svg" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + SVG[name] + '</svg>';
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function click(id) { var b = $(id); if (b) b.click(); }
  function chiudiSuTelefono() {
    var c = $('storico-close');
    if (c && !window.matchMedia('(min-width:1024px)').matches) c.click();
  }
  function iconaDa(orig) {
    var ic = el('span', 'v-ico');
    ic.setAttribute('aria-hidden', 'true');
    var s = orig && orig.querySelector('.t-ico');
    if (s) ic.innerHTML = s.innerHTML;
    return ic;
  }

  function voce(opts) {
    var b = el(opts.href ? 'a' : 'button', 'menu-voce storico-secondario mc-voce' + (opts.cls ? ' ' + opts.cls : ''));
    if (opts.href) { b.href = opts.href; if (opts.esterno) { b.target = '_blank'; b.rel = 'noopener'; } }
    else b.type = 'button';
    if (opts.id) b.id = opts.id;
    var ic = opts.orig ? iconaDa(opts.orig) : el('span', 'v-ico');
    if (!opts.orig) { ic.setAttribute('aria-hidden', 'true'); ic.innerHTML = svg(opts.icon || 'strumenti'); }
    b.appendChild(ic);
    var tx = el('span', 'menu-testo');
    tx.appendChild(el('span', 'mc-nome', opts.testo));
    if (opts.sotto) tx.appendChild(el('small', 'mc-sotto', opts.sotto));
    b.appendChild(tx);
    if (opts.fn) b.addEventListener('click', function () { opts.fn(b); });
    if (opts.href) b.addEventListener('click', chiudiSuTelefono);
    return b;
  }

  function gruppo(id, icona, titolo, aperto) {
    var g = el('div', 'mc-gruppo');
    g.id = id;
    var h = el('button', 'mc-gruppo-titolo');
    h.type = 'button';
    h.id = id + '-titolo';
    h.setAttribute('aria-expanded', aperto ? 'true' : 'false');
    h.setAttribute('aria-controls', id + '-corpo');
    var ic = el('span', 'v-ico');
    ic.setAttribute('aria-hidden', 'true');
    ic.innerHTML = svg(icona);
    h.appendChild(ic);
    h.appendChild(el('span', 'mc-gruppo-nome', titolo));
    var fr = el('span', 'mc-freccia');
    fr.setAttribute('aria-hidden', 'true');
    fr.innerHTML = svg('freccia');
    h.appendChild(fr);
    var corpo = el('div', 'mc-gruppo-corpo');
    corpo.id = id + '-corpo';
    corpo.hidden = !aperto;
    h.addEventListener('click', function () {
      var apri = corpo.hidden;
      corpo.hidden = !apri;
      h.setAttribute('aria-expanded', apri ? 'true' : 'false');
      if (apri) setTimeout(function () { h.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, 30);
    });
    g.appendChild(h);
    g.appendChild(corpo);
    return { box: g, corpo: corpo, titolo: h };
  }

  function strumento(orig, testo, sotto) {
    return voce({ orig: orig, testo: testo, sotto: sotto, fn: function () {
      chiudiSuTelefono();
      if (orig && !orig.classList.contains('active')) orig.click();
      setTimeout(function () { var m = $('msg'); try { if (m) m.focus({ preventScroll: true }); } catch (_) {} }, 80);
    } });
  }
  function apriStrumento(id, testo, sotto) {
    var orig = $(id);
    var b = voce({ orig: orig, testo: testo, sotto: sotto, fn: function () { chiudiSuTelefono(); click(id); } });
    if (orig) b.setAttribute('data-mc-orig', id);
    return b;
  }

  var fatto = false;
  function costruisci() {
    if (fatto) return true;
    var scorri = $('lato-scorri'), fondo = side.querySelector('.storico-fondo');
    var italia = $('lato-italia'), guide = $('lato-guide'), voceSez = $('lato-voce');
    if (!scorri || !fondo || !italia || !guide || !voceSez) return false;
    fatto = true;

    var nuovo = $('storico-new');
    var etichetta = side.querySelector('.storico-etichetta');
    var avviso = $('storico-avviso');
    var lista = $('storico-list');

    var menu = el('div', 'mc-menu');
    menu.id = 'mc-menu';

    /* --- In alto: le cose più usate --- */
    var cima = el('nav', 'mc-cima');
    cima.setAttribute('aria-label', 'Cose più usate');
    cima.appendChild(voce({ icon: 'parla', testo: 'Parla con Altravì', sotto: 'Parla a voce e ascolta le risposte', cls: 'mc-grande', fn: function () { chiudiSuTelefono(); click('btn-talk'); } }));
    cima.appendChild(apriStrumentoGrande('btn-tool-image', 'immagine', 'Crea un\'immagine', 'Descrivi cosa vuoi e Altravì la disegna'));
    cima.appendChild(apriStrumentoGrande('btn-tool-live', 'guarda', 'Guarda con me', 'La fotocamera guarda mentre parli'));
    menu.appendChild(cima);

    /* --- Speciale Italia --- */
    var gItalia = gruppo('mc-italia', 'italia', 'Speciale Italia', false);
    italia.classList.add('mc-dentro');
    var spiega = italia.querySelector('.lato-spiega');
    if (spiega) spiega.textContent = 'Lettere degli uffici, tasse, bonus, bollette, reclami, contratti, truffe e scadenze.';
    gItalia.corpo.appendChild(italia);
    menu.appendChild(gItalia.box);

    /* --- Tutti gli strumenti --- */
    var gStr = gruppo('mc-strumenti', 'strumenti', 'Tutti gli strumenti', false);
    function titoloPiccolo(t) { gStr.corpo.appendChild(el('div', 'mc-sottotitolo', t)); }
    titoloPiccolo('Foto e file');
    gStr.corpo.appendChild(voce({ icon: 'allega', testo: 'Allega una foto o un file', fn: function () { chiudiSuTelefono(); click('btn-attach'); } }));
    gStr.corpo.appendChild(voce({ icon: 'camera', testo: 'Inquadra e chiedi', sotto: 'Scatta una foto e fai una domanda', fn: function () { chiudiSuTelefono(); click('btn-camera-bar'); } }));
    ['lato-ritocca'].forEach(function (id) { var b = $(id); if (b) gStr.corpo.appendChild(b); });
    gStr.corpo.appendChild(apriStrumento('btn-tool-video', 'Crea un video', 'Descrivi una scena e diventa un breve video'));
    gStr.corpo.appendChild(apriStrumento('btn-tool-foto-viva', 'Rendi viva una foto', 'La foto diventa un breve video'));

    titoloPiccolo('Studiare, riassumere, scrivere');
    ['lato-studio', 'lato-riassumi'].forEach(function (id) { var b = $(id); if (b) gStr.corpo.appendChild(b); });
    gStr.corpo.appendChild(apriStrumento('btn-tool-lettera-legale', 'Scrivi una lettera', 'Reclami, rimborsi, disdette'));

    titoloPiccolo('Parlare e ascoltare');
    ['lato-interprete', 'lato-notizie', 'lato-videochiamata', 'lato-canzone'].forEach(function (id) { var b = $(id); if (b) gStr.corpo.appendChild(b); });

    titoloPiccolo('Le tue cose di ogni giorno');
    gStr.corpo.appendChild(apriStrumento('btn-tool-uscire', 'Prima di uscire', 'Cose da non dimenticare e lista della spesa'));
    gStr.corpo.appendChild(apriStrumento('btn-tool-archivio', 'Archivio documenti', 'Foto, file e link ordinati da soli'));
    gStr.corpo.appendChild(apriStrumento('btn-tool-diario', 'Diario vocale', 'Parla e Altravì salva i tuoi pensieri'));
    menu.appendChild(gStr.box);

    /* --- Piano e ricarica --- */
    menu.appendChild(voce({ icon: 'piano', testo: 'Piano e ricarica', sotto: 'Il tuo piano e quanto ti resta', id: 'mc-piano', cls: 'mc-grande', fn: function () {
      chiudiSuTelefono();
      var bp = $('btn-plan');
      if (bp && !bp.hidden) { bp.click(); return; }
      var acc = $('btn-account');
      if (acc) acc.click();
    } }));

    /* --- Impostazioni --- */
    var gImp = gruppo('mc-impostazioni', 'impostazioni', 'Impostazioni', false);
    voceSez.classList.add('mc-dentro');
    gImp.corpo.appendChild(voceSez);
    ['menu-voce-audio', 'storico-memoria', 'menu-installa', 'btn-tema'].forEach(function (id) { var b = $(id); if (b) gImp.corpo.appendChild(b); });
    var acc = $('storico-account');
    if (acc) { gImp.corpo.appendChild(acc); }
    var email = $('storico-email');
    menu.appendChild(gImp.box);

    /* --- Aiuto --- */
    var gAiuto = gruppo('mc-aiuto', 'aiuto', 'Aiuto', false);
    guide.classList.add('mc-dentro');
    var gt = guide.querySelector('.lato-titolo');
    if (gt) gt.hidden = true;
    gAiuto.corpo.appendChild(guide);
    var cond = $('lato-condividi');
    function condividiInAiuto() {
      var c = $('lato-condividi'), a = $('mc-aiuto-corpo');
      if (!c || !a || c.parentNode === a) return;
      var inv = $('storico-invita');
      if (inv && inv.parentNode === a) a.insertBefore(c, inv); else a.appendChild(c);
    }
    ['lato-condividi', 'storico-invita'].forEach(function (id) { var b = $(id); if (b) gAiuto.corpo.appendChild(b); });
    var arch = fondo.querySelector('.storico-archivio');
    if (arch) gAiuto.corpo.appendChild(arch);
    gAiuto.corpo.appendChild(voce({ icon: 'whatsapp', testo: 'Chatta con noi!', sotto: 'Scrivici su WhatsApp', href: 'https://wa.me/393520966114?text=Ciao%2C%20ti%20scrivo%20da%20Altrav%C3%AC', esterno: true, id: 'mc-whatsapp', cls: 'mc-whatsapp' }));
    menu.appendChild(gAiuto.box);

    /* --- Le tue conversazioni, in fondo --- */
    var gStoria = gruppo('mc-storia', 'storia', 'Le tue conversazioni', true);
    if (avviso) gStoria.corpo.appendChild(avviso);
    if (lista) gStoria.corpo.appendChild(lista);
    var altre = el('button', 'mc-altre', 'Mostra tutte le conversazioni');
    altre.type = 'button';
    altre.id = 'mc-altre';
    altre.hidden = true;
    gStoria.corpo.appendChild(altre);
    menu.appendChild(gStoria.box);
    if (etichetta) etichetta.hidden = true;

    var mostraTutte = false;
    function limita() {
      if (!lista) return;
      var items = lista.querySelectorAll('li');
      var troppe = items.length > 6;
      Array.prototype.forEach.call(items, function (li, i) { li.hidden = !mostraTutte && troppe && i >= 6; });
      Array.prototype.forEach.call(lista.querySelectorAll('ul.storico-gruppo'), function (ul) {
        var visibili = ul.querySelectorAll('li:not([hidden])').length;
        ul.hidden = visibili === 0;
        var h = ul.previousElementSibling;
        if (h && h.classList.contains('storico-giorno')) h.hidden = visibili === 0;
      });
      altre.hidden = !troppe;
      altre.textContent = mostraTutte ? 'Mostra solo le più recenti' : 'Mostra tutte le conversazioni (' + items.length + ')';
    }
    altre.addEventListener('click', function () { mostraTutte = !mostraTutte; limita(); });
    if (lista) new MutationObserver(limita).observe(lista, { childList: true });
    limita();

    side.insertBefore(menu, nuovo.nextSibling);
    condividiInAiuto();
    new MutationObserver(condividiInAiuto).observe(voceSez, { childList: true });
    setTimeout(condividiInAiuto, 1500);
    if (email) fondo.appendChild(email);
    scorri.remove();
    if (!fondo.children.length || Array.prototype.every.call(fondo.children, function (c) { return c.hidden || c.id === 'storico-email'; }) === false) {
      /* il fondo resta solo per l'email */
    }
    fondo.classList.add('mc-fondo');

    /* Pulsante in alto: si capisce che apre il menu */
    var bm = $('btn-menu');
    if (bm) {
      bm.setAttribute('aria-label', 'Apri il menu');
      bm.title = 'Apri il menu';
      if (!bm.querySelector('.mc-menu-parola')) {
        var p = el('span', 'mc-menu-parola', 'Menu');
        p.setAttribute('aria-hidden', 'true');
        bm.appendChild(p);
      }
      new MutationObserver(function () {
        var aperto = bm.getAttribute('aria-expanded') === 'true';
        var t = aperto ? 'Chiudi il menu' : 'Apri il menu';
        if (bm.getAttribute('aria-label') !== t) { bm.setAttribute('aria-label', t); bm.title = t; }
      }).observe(bm, { attributes: true, attributeFilter: ['aria-expanded'] });
    }
    var sc = $('storico-close');
    if (sc) { sc.setAttribute('aria-label', 'Chiudi il menu'); sc.title = 'Chiudi il menu'; }
    side.setAttribute('aria-label', 'Menu di Altravì');

    evidenzia();
    new MutationObserver(evidenzia).observe(document.body, { attributes: true, subtree: true, attributeFilter: ['class', 'hidden'] });
    return true;
  }

  function apriStrumentoGrande(id, icon, testo, sotto) {
    var b = voce({ icon: icon, testo: testo, sotto: sotto, cls: 'mc-grande', fn: function () { chiudiSuTelefono(); click(id); } });
    b.setAttribute('data-mc-orig', id);
    return b;
  }

  function evidenzia() {
    var attivo = document.querySelector('#tools-general .tool-btn.active, #tools-section .tool-btn.active');
    Array.prototype.forEach.call(side.querySelectorAll('.mc-voce[data-mc-orig], .lato-strumento'), function (b) {
      var on = false;
      if (attivo) {
        var oid = b.getAttribute('data-mc-orig');
        if (oid && attivo.id === oid) on = true;
        var tool = b.getAttribute('data-lato-tool');
        if (tool && attivo.getAttribute('data-tool') === tool) on = true;
        if (b.id === 'lato-studio' && attivo.getAttribute('data-tool') === 'studio') on = true;
        if (b.id === 'lato-riassumi' && attivo.getAttribute('data-tool') === 'riassumi') on = true;
      }
      b.classList.toggle('mc-attivo', on);
      if (on) b.setAttribute('aria-current', 'page'); else if (b.getAttribute('aria-current') === 'page') b.removeAttribute('aria-current');
    });
  }

  if (!costruisci()) {
    var attesa = new MutationObserver(function () { if (costruisci()) attesa.disconnect(); });
    attesa.observe(document.documentElement, { childList: true, subtree: true });
    document.addEventListener('DOMContentLoaded', function () { if (costruisci()) attesa.disconnect(); });
    window.addEventListener('load', function () { if (costruisci()) attesa.disconnect(); });
  }
})();
