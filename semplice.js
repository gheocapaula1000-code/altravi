/* Altravì 0.1.38 — rende la schermata semplice: una casella, il microfono, pochi suggerimenti.
   Non tocca il funzionamento: usa i pulsanti già presenti nella pagina. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var API = 'https://jpunnzgixcghuydstdlt.supabase.co/functions/v1/altravi-ia';
  var form = $('composer'), input = $('msg'), chat = $('chat');
  if (!form || !input || !chat) return;

  function token() {
    try {
      var s = JSON.parse(localStorage.getItem('altravia_session') || 'null');
      return (s && s.access_token) || '';
    } catch (_) { return ''; }
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function click(id) { var b = $(id); if (b) b.click(); }

  /* ---------- Casella: «Chiedimi qualsiasi cosa» ---------- */
  var BASE = 'Chiedimi qualsiasi cosa';
  function placeholder() {
    if (document.querySelector('.tool-btn.active[data-tool]')) return;
    if (input.placeholder !== BASE) input.placeholder = BASE;
  }
  placeholder();
  new MutationObserver(placeholder).observe(input, { attributes: true, attributeFilter: ['placeholder'] });
  if (window.matchMedia) {
    // barra.js accorcia il testo quando c'è uno strumento attivo: quando lo strumento si chiude torna il testo semplice.
    document.addEventListener('click', function () { setTimeout(placeholder, 0); });
  }

  /* ---------- Saluto breve ---------- */
  var lead = document.querySelector('#intro .lead');
  if (lead) lead.hidden = true;

  /* ---------- Suggerimenti: al massimo quattro (due cose di tutti i giorni, due Speciale Italia) ---------- */
  var chips = document.querySelectorAll('#examples .chip');
  for (var i = 4; i < chips.length; i++) chips[i].hidden = true;
  var exTitle = document.querySelector('#examples .examples-title');
  if (exTitle) exTitle.textContent = 'Prova con una di queste:';

  /* ---------- Menu del «+» ---------- */
  var piu = el('button', '', '');
  piu.type = 'button';
  piu.id = 'btn-piu';
  piu.setAttribute('aria-label', 'Altre cose: allega, foto, immagine, Speciale Italia');
  piu.setAttribute('aria-haspopup', 'true');
  piu.setAttribute('aria-expanded', 'false');
  piu.setAttribute('aria-controls', 'piu-menu');
  piu.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  form.insertBefore(piu, form.firstChild);

  var menu = el('div', '');
  menu.id = 'piu-menu';
  menu.hidden = true;
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', 'Altre cose');
  var testa = el('div', 'piu-testa');
  testa.appendChild(el('span', 'piu-testa-titolo', 'Altre cose'));
  var chiudi = el('button', 'piu-chiudi', '✕');
  chiudi.type = 'button';
  chiudi.id = 'piu-chiudi';
  chiudi.setAttribute('aria-label', 'Chiudi');
  chiudi.addEventListener('click', function (e) { e.stopPropagation(); chiudiMenu(true); });
  testa.appendChild(chiudi);
  menu.appendChild(testa);
  document.body.appendChild(menu);

  function voce(icon, nome, sotto, fn, cls) {
    var b = el('button', 'piu-voce' + (cls ? ' ' + cls : ''));
    b.type = 'button';
    b.setAttribute('role', 'menuitem');
    var ic = el('span', 'v-ico', icon);
    ic.setAttribute('aria-hidden', 'true');
    var tx = el('span', '');
    tx.appendChild(el('span', '', nome));
    if (sotto) tx.appendChild(el('small', '', sotto));
    b.appendChild(ic); b.appendChild(tx);
    b.addEventListener('click', function () { if (cls === 'italia-apri') return; chiudiMenu(false); fn(); });
    return b;
  }

  menu.appendChild(voce('📎', 'Allega una foto o un file', '', function () { click('btn-attach'); }));
  menu.appendChild(voce('📷', 'Inquadra e chiedi', 'Usa la fotocamera', function () { click('btn-camera-bar'); }));
  menu.appendChild(voce('📚', 'Studia con me', 'Ti spiego un argomento e ti faccio un quiz', function () {
    var st = document.querySelector('#tools-general .tool-btn[data-tool="studio"]');
    if (st && !st.classList.contains('active')) st.click();
    setTimeout(function () { try { input.focus({ preventScroll: true }); } catch (_) {} }, 50);
  }, 'studio-voce'));
  menu.appendChild(voce('📝', 'Riassumi', 'Link, PDF e messaggi vocali di WhatsApp', function () {
    var rs = document.querySelector('#tools-general .tool-btn[data-tool="riassumi"]');
    if (rs && !rs.classList.contains('active')) rs.click();
    setTimeout(function () { try { input.focus({ preventScroll: true }); } catch (_) {} }, 50);
  }, 'riassumi-voce'));
  menu.appendChild(voce('🌍', 'Interprete dal vivo', 'Due persone, due lingue, Altravì traduce a voce', function () { click('btn-tool-interprete'); }, 'interprete-voce'));
  menu.appendChild(voce('📰', 'Le notizie del giorno', 'Altravì ti legge le notizie di oggi a voce', function () { click('btn-tool-notizie'); }, 'notizie-voce'));
  menu.appendChild(voce('📹', 'Videochiamata', 'Parla dal vivo con Altravì e la fotocamera', function () { click('btn-tool-videochiamata'); }, 'videochiamata-voce'));
  menu.appendChild(voce('🎵', 'Crea una canzone', 'Testo su misura e stile a scelta (30 s)', function () { click('btn-tool-canzone'); }, 'canzone-voce'));
  menu.appendChild(voce('👀', 'Guarda con me', 'Fotocamera dal vivo, mentre parli', function () { click('btn-tool-live'); }));
  menu.appendChild(voce('🖼️', 'Crea un\'immagine', '', function () { click('btn-tool-image'); }));
  menu.appendChild(voce('✨', 'Ritocca una foto', 'Rendi nitida, ripara vecchie foto o cambia sfondo', function () { click('btn-tool-ritocca'); }, 'ritocca-voce'));
  var avMenu = voce('🎙️', 'Apri Altravì con la voce', 'Chiama Altravì con Siri o Google', function () {
    if (window.AltraviaAperturaVocale) window.AltraviaAperturaVocale.showGuide();
  });
  avMenu.id = 'btn-apertura-vocale';
  menu.appendChild(avMenu);
  menu.appendChild(el('div', 'piu-sep'));

  var italia = voce('🇮🇹', 'Speciale Italia', 'Lettere, bollette, tasse, reclami e altro', function () {}, 'italia-apri');
  menu.appendChild(italia);
  var sotto = el('div', 'piu-sotto');
  sotto.appendChild(el('div', 'piu-titolo', 'In più, solo con Altravì — Speciale Italia'));
  Array.prototype.forEach.call(document.querySelectorAll('#tools-section .tool-btn[data-tool]'), function (orig) {
    var nome = orig.querySelector('.t-name');
    var sub = orig.querySelector('.t-sub');
    sotto.appendChild(voce('›', nome ? nome.textContent : orig.textContent, sub ? sub.textContent : '', function () {
      orig.click();
      setTimeout(function () { try { input.focus({ preventScroll: true }); } catch (_) {} }, 50);
    }, 'italia-voce'));
  });
  sotto.appendChild(voce('📅', 'Le mie scadenze', 'Bollette, F24, bollo, visite', function () { click('btn-tool-deadlines'); }, 'italia-voce'));
  menu.appendChild(sotto);
  italia.addEventListener('click', function (e) {
    e.stopPropagation();
    var aperto = menu.classList.toggle('mostra-italia');
    italia.setAttribute('aria-expanded', aperto ? 'true' : 'false');
    if (aperto) menu.scrollTop = 0;
  });

  function apriMenu(mostraItalia) {
    menu.hidden = false;
    menu.classList.toggle('mostra-italia', !!mostraItalia);
    piu.setAttribute('aria-expanded', 'true');
    var primo = menu.querySelector('.piu-voce');
    if (primo) primo.focus({ preventScroll: true });
  }
  function chiudiMenu(torna) {
    if (menu.hidden) return;
    menu.hidden = true;
    piu.setAttribute('aria-expanded', 'false');
    if (torna) piu.focus({ preventScroll: true });
  }
  piu.addEventListener('click', function (e) {
    e.stopPropagation();
    if (menu.hidden) apriMenu(false); else chiudiMenu(true);
  });
  document.addEventListener('click', function (e) {
    if (!menu.hidden && !menu.contains(e.target) && e.target !== piu) chiudiMenu(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !menu.hidden) { e.preventDefault(); chiudiMenu(true); }
  });

  /* ---------- Pulsante in pagina per lo Speciale Italia ---------- */
  var examples = $('examples');
  if (examples) {
    var riga = el('div', 'piu-riga');
    riga.id = 'piu-italia-riga';
    var b = el('button', 'piu-btn');
    b.type = 'button';
    b.id = 'btn-speciale-italia';
    var ic = el('span', 'piu-ico', '🇮🇹');
    ic.setAttribute('aria-hidden', 'true');
    b.appendChild(ic);
    b.appendChild(el('span', '', 'Speciale Italia'));
    b.addEventListener('click', function (e) { e.stopPropagation(); apriMenu(true); });
    riga.appendChild(b);
    examples.parentNode.insertBefore(riga, examples.nextSibling);
    new MutationObserver(function () { riga.hidden = examples.hidden; }).observe(examples, { attributes: true, attributeFilter: ['hidden'] });
    riga.hidden = examples.hidden;
  }

  /* ---------- Microfono e invio: uno alla volta, come nelle altre app ---------- */
  function aggiornaTesto() {
    var pieno = input.value.trim().length > 0 || !($('attach-strip') && $('attach-strip').hidden);
    form.classList.toggle('ha-testo', pieno);
  }
  input.addEventListener('input', aggiornaTesto);
  form.addEventListener('submit', function () { setTimeout(aggiornaTesto, 0); });
  var strip = $('attach-strip');
  if (strip) new MutationObserver(aggiornaTesto).observe(strip, { attributes: true, childList: true, attributeFilter: ['hidden'] });
  new MutationObserver(aggiornaTesto).observe(input, { attributes: true, attributeFilter: ['value'] });
  setInterval(aggiornaTesto, 700);
  aggiornaTesto();

  var talk = $('btn-talk');
  if (talk) talk.title = 'Parla con Altravì';

  function pulisciNote() {
    Array.prototype.forEach.call(chat.querySelectorAll('.msg.bot .nota'), function (n) {
      if (/^\s*Sono sicura di questa risposta\.?\s*$/.test(n.textContent || '')) n.hidden = true;
    });
  }

  /* ---------- Dopo la domanda si vede la risposta, non il fondo della pagina ---------- */
  var ultimoUtente = null;
  function mostraRisposta() {
    var utenti = chat.querySelectorAll('.msg.user');
    var u = utenti[utenti.length - 1];
    if (!u) return;
    var top = u.getBoundingClientRect().top + window.scrollY - 70;
    window.scrollTo({ top: Math.max(0, top), behavior: 'auto' });
  }
  new MutationObserver(function () {
    var utenti = chat.querySelectorAll('.msg.user');
    var u = utenti[utenti.length - 1] || null;
    if (u !== ultimoUtente) {
      ultimoUtente = u;
      if (u) { mostraRisposta(); setTimeout(mostraRisposta, 350); setTimeout(mostraRisposta, 900); }
    } else if (u && chat.lastElementChild && chat.lastElementChild.classList.contains('bot') && !chat.lastElementChild.classList.contains('attesa')) {
      // Se la risposta è corta resta tutta visibile; se è lunga si parte dall'inizio.
      var fine = chat.lastElementChild.getBoundingClientRect().bottom;
      var limite = window.innerHeight - (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--composer-height')) || 80) - 8;
      var inizio = u.getBoundingClientRect().top;
      if (fine > limite && inizio >= 60) mostraRisposta();
      else if (fine > limite && inizio < 60) {
        window.scrollBy({ top: Math.min(fine - limite, 60 - inizio) > 0 ? fine - limite : 0, behavior: 'auto' });
      }
    }
    pulisciNote();
  }).observe(chat, { childList: true, subtree: true, characterData: true });

  /* ---------- Menu laterale: voce, installazione ---------- */
  var fondo = document.querySelector('.storico-fondo');
  function voceMenu(icon, testo, fn) {
    var b = el('button', 'menu-voce storico-secondario');
    b.type = 'button';
    var ic = el('span', 'v-ico', icon);
    ic.setAttribute('aria-hidden', 'true');
    b.appendChild(ic);
    b.appendChild(el('span', 'menu-testo', testo));
    b.addEventListener('click', fn);
    return b;
  }
  function chiudiLaterale() {
    var c = $('storico-close');
    if (c && !window.matchMedia('(min-width:1024px)').matches) c.click();
  }
  if (fondo) {
    var bv = $('btn-voice');
    if (bv) {
      var mv = voceMenu('🔊', '', function () { bv.click(); setTimeout(syncVoce, 0); });
      mv.id = 'menu-voce-audio';
      function syncVoce() {
        var attiva = bv.getAttribute('aria-pressed') === 'true';
        mv.querySelector('.menu-testo').textContent = attiva ? 'Risposte a voce: accese' : 'Risposte a voce: spente';
        mv.setAttribute('aria-pressed', attiva ? 'true' : 'false');
      }
      syncVoce();
      fondo.insertBefore(mv, fondo.firstChild);
    }
    var inst = $('install');
    if (inst) {
      var mi = voceMenu('📲', 'Metti Altravì sul telefono', function () {
        document.body.classList.add('mostra-install');
        chiudiLaterale();
        setTimeout(function () { inst.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 80);
      });
      mi.id = 'menu-installa';
      function syncInst() {
        var standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
        mi.hidden = standalone || (inst.hidden && $('spostamento') && $('spostamento').hidden);
      }
      syncInst();
      new MutationObserver(syncInst).observe(inst, { attributes: true, attributeFilter: ['hidden'] });
      fondo.insertBefore(mi, fondo.firstChild);
    }
    // 0.1.66: «Studia con me» nel menu laterale, sopra lo Speciale Italia.
    var stOrig = document.querySelector('#tools-general .tool-btn[data-tool="studio"]');
    if (stOrig && fondo) {
      var stb = el('button', 'menu-voce storico-secondario lato-strumento');
      stb.type = 'button';
      stb.id = 'lato-studio';
      var stic = el('span', 'v-ico', '');
      stic.setAttribute('aria-hidden', 'true');
      var stsvg = stOrig.querySelector('.t-ico');
      if (stsvg) stic.innerHTML = stsvg.innerHTML;
      stb.appendChild(stic);
      stb.appendChild(el('span', 'menu-testo', 'Studia con me'));
      stb.addEventListener('click', function () {
        chiudiLaterale();
        if (!stOrig.classList.contains('active')) stOrig.click();
        setTimeout(function () { try { input.focus({ preventScroll: true }); } catch (_) {} }, 80);
      });
      fondo.parentNode.insertBefore(stb, fondo);
    }
    // 0.1.66: «Riassumi» nel menu laterale, sotto «Studia con me».
    var rsOrig = document.querySelector('#tools-general .tool-btn[data-tool="riassumi"]');
    if (rsOrig && fondo) {
      var rsb = el('button', 'menu-voce storico-secondario lato-strumento');
      rsb.type = 'button';
      rsb.id = 'lato-riassumi';
      var rsic = el('span', 'v-ico', '');
      rsic.setAttribute('aria-hidden', 'true');
      var rssvg = rsOrig.querySelector('.t-ico');
      if (rssvg) rsic.innerHTML = rssvg.innerHTML;
      rsb.appendChild(rsic);
      rsb.appendChild(el('span', 'menu-testo', 'Riassumi'));
      rsb.addEventListener('click', function () {
        chiudiLaterale();
        if (!rsOrig.classList.contains('active')) rsOrig.click();
        setTimeout(function () { try { input.focus({ preventScroll: true }); } catch (_) {} }, 80);
      });
      var dopoStudio = document.getElementById('lato-studio');
      if (dopoStudio && dopoStudio.nextSibling) dopoStudio.parentNode.insertBefore(rsb, dopoStudio.nextSibling);
      else fondo.parentNode.insertBefore(rsb, fondo);
    }
    // 0.1.66: «Ritocca una foto» nel menu laterale, sotto «Riassumi».
    var rtOrig = document.getElementById('btn-tool-ritocca');
    if (rtOrig && fondo) {
      var rtb = el('button', 'menu-voce storico-secondario lato-strumento');
      rtb.type = 'button';
      rtb.id = 'lato-ritocca';
      var rtic = el('span', 'v-ico', '');
      rtic.setAttribute('aria-hidden', 'true');
      var rtsvg = rtOrig.querySelector('.t-ico');
      if (rtsvg) rtic.innerHTML = rtsvg.innerHTML;
      rtb.appendChild(rtic);
      rtb.appendChild(el('span', 'menu-testo', 'Ritocca una foto'));
      rtb.addEventListener('click', function () { chiudiLaterale(); click('btn-tool-ritocca'); });
      var dopoRiass = document.getElementById('lato-riassumi');
      if (dopoRiass && dopoRiass.nextSibling) dopoRiass.parentNode.insertBefore(rtb, dopoRiass.nextSibling);
      else fondo.parentNode.insertBefore(rtb, fondo);
    }
    // 0.1.66: «Interprete dal vivo» nel menu laterale, sotto «Ritocca una foto».
    var inOrig = document.getElementById('btn-tool-interprete');
    if (inOrig && fondo) {
      var inb = el('button', 'menu-voce storico-secondario lato-strumento');
      inb.type = 'button';
      inb.id = 'lato-interprete';
      var inic = el('span', 'v-ico', '');
      inic.setAttribute('aria-hidden', 'true');
      var insvg = inOrig.querySelector('.t-ico');
      if (insvg) inic.innerHTML = insvg.innerHTML;
      inb.appendChild(inic);
      inb.appendChild(el('span', 'menu-testo', 'Interprete dal vivo'));
      inb.addEventListener('click', function () { chiudiLaterale(); click('btn-tool-interprete'); });
      var dopoRit = document.getElementById('lato-ritocca');
      if (dopoRit && dopoRit.nextSibling) dopoRit.parentNode.insertBefore(inb, dopoRit.nextSibling);
      else fondo.parentNode.insertBefore(inb, fondo);
    }
    // 0.1.66: «Le notizie del giorno» nel menu laterale, sotto «Interprete dal vivo».
    var ntOrig = document.getElementById('btn-tool-notizie');
    if (ntOrig && fondo) {
      var ntb = el('button', 'menu-voce storico-secondario lato-strumento');
      ntb.type = 'button';
      ntb.id = 'lato-notizie';
      var ntic = el('span', 'v-ico', '');
      ntic.setAttribute('aria-hidden', 'true');
      var ntsvg = ntOrig.querySelector('.t-ico');
      if (ntsvg) ntic.innerHTML = ntsvg.innerHTML;
      ntb.appendChild(ntic);
      ntb.appendChild(el('span', 'menu-testo', 'Le notizie del giorno'));
      ntb.addEventListener('click', function () { chiudiLaterale(); click('btn-tool-notizie'); });
      var dopoInt = document.getElementById('lato-interprete');
      if (dopoInt && dopoInt.nextSibling) dopoInt.parentNode.insertBefore(ntb, dopoInt.nextSibling);
      else fondo.parentNode.insertBefore(ntb, fondo);
    }
    var vcOrig = document.getElementById('btn-tool-videochiamata');
    if (vcOrig && fondo) {
      var vcb = el('button', 'menu-voce storico-secondario lato-strumento');
      vcb.type = 'button';
      vcb.id = 'lato-videochiamata';
      var vcic = el('span', 'v-ico', '');
      vcic.setAttribute('aria-hidden', 'true');
      var vcsv = vcOrig.querySelector('.t-ico');
      if (vcsv) vcic.innerHTML = vcsv.innerHTML;
      vcb.appendChild(vcic);
      vcb.appendChild(el('span', 'menu-testo', 'Videochiamata'));
      vcb.addEventListener('click', function () { chiudiLaterale(); click('btn-tool-videochiamata'); });
      var dopoNt2 = document.getElementById('lato-notizie');
      if (dopoNt2 && dopoNt2.nextSibling) dopoNt2.parentNode.insertBefore(vcb, dopoNt2.nextSibling);
      else fondo.parentNode.insertBefore(vcb, fondo);
    }
    var czOrig = document.getElementById('btn-tool-canzone');
    if (czOrig && fondo) {
      var czb = el('button', 'menu-voce storico-secondario lato-strumento');
      czb.type = 'button';
      czb.id = 'lato-canzone';
      var czic = el('span', 'v-ico', '');
      czic.setAttribute('aria-hidden', 'true');
      var czsvg = czOrig.querySelector('.t-ico');
      if (czsvg) czic.innerHTML = czsvg.innerHTML;
      czb.appendChild(czic);
      czb.appendChild(el('span', 'menu-testo', 'Crea una canzone'));
      czb.addEventListener('click', function () { chiudiLaterale(); click('btn-tool-canzone'); });
      var dopoNt = document.getElementById('lato-notizie');
      if (dopoNt && dopoNt.nextSibling) dopoNt.parentNode.insertBefore(czb, dopoNt.nextSibling);
      else fondo.parentNode.insertBefore(czb, fondo);
    }
    // 0.1.48: sezione «Speciale Italia» con tutti gli strumenti, nel menu laterale.
    var sez = el('div', 'lato-sezione');
    sez.id = 'lato-italia';
    var tit = el('div', 'lato-titolo');
    tit.appendChild(el('span', 'v-ico', '🇮🇹'));
    tit.appendChild(el('span', '', 'Speciale Italia'));
    sez.appendChild(tit);
    sez.appendChild(el('p', 'lato-spiega', 'Gli strumenti pronti per le cose italiane: lettere degli uffici, tasse, bonus, bollette, reclami, contratti, truffe, ricongiungimenti, bandi e scadenze.'));
    Array.prototype.forEach.call(document.querySelectorAll('#tools-section .tool-btn[data-tool]'), function (orig) {
      var nome = orig.querySelector('.t-name');
      var ico = orig.querySelector('.t-ico');
      var b = el('button', 'menu-voce storico-secondario lato-strumento');
      b.type = 'button';
      b.setAttribute('data-lato-tool', orig.getAttribute('data-tool'));
      var ic = el('span', 'v-ico', '');
      ic.setAttribute('aria-hidden', 'true');
      if (ico) ic.innerHTML = ico.innerHTML;
      b.appendChild(ic);
      b.appendChild(el('span', 'menu-testo', nome ? nome.textContent : orig.textContent));
      b.addEventListener('click', function () {
        chiudiLaterale();
        if (!orig.classList.contains('active')) orig.click();
        setTimeout(function () { try { input.focus({ preventScroll: true }); } catch (_) {} }, 80);
      });
      sez.appendChild(b);
    });
    var scadBtn = document.getElementById('btn-tool-deadlines');
    var ms = el('button', 'menu-voce storico-secondario lato-strumento');
    ms.type = 'button';
    ms.id = 'lato-scadenze';
    var msi = el('span', 'v-ico', '');
    msi.setAttribute('aria-hidden', 'true');
    if (scadBtn && scadBtn.querySelector('.t-ico')) msi.innerHTML = scadBtn.querySelector('.t-ico').innerHTML;
    ms.appendChild(msi);
    ms.appendChild(el('span', 'menu-testo', 'Le mie scadenze'));
    ms.addEventListener('click', function () { chiudiLaterale(); click('btn-tool-deadlines'); });
    sez.appendChild(ms);

    // 0.1.48: sezione «Guide e aiuto».
    var guide = el('div', 'lato-sezione');
    guide.id = 'lato-guide';
    var gt = el('div', 'lato-titolo');
    gt.appendChild(el('span', 'v-ico', '📖'));
    gt.appendChild(el('span', '', 'Guide e aiuto'));
    guide.appendChild(gt);
    function voceGuida(icon, testo, fn, id) {
      var b = voceMenu(icon, testo, fn);
      if (id) b.id = id;
      guide.appendChild(b);
      return b;
    }
    function apriDialogo(id) {
      var d = document.getElementById(id);
      if (!d) return;
      chiudiLaterale();
      try { if (!d.open) d.showModal(); } catch (_) { d.setAttribute('open', ''); }
    }
    voceGuida('🎙️', 'Apri Altravì con la voce', function () {
      chiudiLaterale();
      if (window.AltraviaAperturaVocale) window.AltraviaAperturaVocale.showGuide();
    }, 'lato-guida-voce');
    voceGuida('✨', 'Come funziona Altravì', function () { apriDialogo('lato-dlg-funziona'); }, 'lato-guida-funziona');
    voceGuida('🇮🇹', 'Cosa fa lo Speciale Italia', function () { apriDialogo('lato-dlg-italia'); }, 'lato-guida-italia');
    var gp = voceGuida('⭐', 'Il tuo piano e il limite', function () {
      chiudiLaterale();
      var bp = document.getElementById('btn-plan');
      if (bp && !bp.hidden) { bp.click(); return; }
      var acc = document.getElementById('btn-account');
      if (acc) acc.click();
    }, 'lato-guida-piano');
    [['📷', 'Guida completa', '/guida/'], ['❓', 'Domande frequenti', '/faq/'], ['🔒', 'Privacy', '/privacy/'], ['📄', 'Termini', '/termini/']].forEach(function (x) {
      var a = el('a', 'menu-voce storico-secondario lato-link');
      a.href = x[2];
      var ic = el('span', 'v-ico', x[0]);
      ic.setAttribute('aria-hidden', 'true');
      a.appendChild(ic);
      a.appendChild(el('span', 'menu-testo', x[1]));
      guide.appendChild(a);
    });

    var lista = document.getElementById('storico-list');
    var fondo = document.querySelector('.storico-fondo');
    var contenitore = el('div', 'lato-scorri');
    contenitore.id = 'lato-scorri';
    if (lista && lista.parentNode) {
      lista.parentNode.insertBefore(contenitore, lista);
      contenitore.appendChild(lista);
    }
    contenitore.appendChild(sez);
    contenitore.appendChild(guide);

    // Spiegazioni semplici, aperte solo quando la persona le tocca dal menu.
    function dialogo(id, titolo, paragrafi) {
      var d = el('dialog', 'sheet lato-dialogo');
      d.id = id;
      var inner = el('div', 'sheet-inner');
      inner.appendChild(el('h2', '', titolo));
      paragrafi.forEach(function (t) { inner.appendChild(el('p', '', t)); });
      var c = el('button', 'btn btn-primary btn-block', 'Ho capito');
      c.type = 'button';
      c.addEventListener('click', function () { try { d.close(); } catch (_) { d.removeAttribute('open'); } });
      inner.appendChild(c);
      d.appendChild(inner);
      d.addEventListener('click', function (e) { if (e.target === d) { try { d.close(); } catch (_) {} } });
      document.body.appendChild(d);
    }
    dialogo('lato-dlg-funziona', 'Come funziona Altravì', [
      'Scrivi la tua domanda nella casella «Chiedimi qualsiasi cosa» e tocca la freccia per inviarla.',
      'Oppure tocca il microfono e detta la domanda, o tocca «Parla con Altravì» per parlare a voce e sentire le risposte ad alta voce.',
      'Con il «+» puoi allegare una foto o un file, inquadrare qualcosa con la fotocamera o creare un’immagine.',
      'Mentre parli con Altravì puoi dire «apri la fotocamera e dimmi cosa vedi»: Altravì guarda e ti risponde a voce. Per chiuderla di’ «chiudi la fotocamera».',
      'Nel menu a sinistra trovi le tue conversazioni, gli strumenti Speciale Italia e queste guide.'
    ]);
    var sub = document.querySelector('#tools-section .tools-bonus-sub');
    dialogo('lato-dlg-italia', 'Cosa fa lo Speciale Italia', [
      (sub && sub.textContent.trim()) || 'Altravì ha una parte specifica per l’Italia.',
      'Tocca uno strumento nella sezione «Speciale Italia» del menu, poi scrivi o detta la tua domanda. Se serve, allega la foto o il PDF con il «+».'
    ]);
  }

  /* ---------- Le mie cose: piano, quanto resta, scadenze ---------- */
  var mine = $('dlg-mine');
  var riepilogo = null;
  function dataItaliana(s) {
    var d = new Date(s);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
  }
  function costruisciRiepilogo() {
    if (riepilogo || !mine) return;
    riepilogo = el('div', 'mie-riepilogo');
    riepilogo.id = 'mie-riepilogo';
    var piano = el('div', 'mie-box'); piano.id = 'mie-piano';
    var scad = el('div', 'mie-box'); scad.id = 'mie-scadenze';
    riepilogo.appendChild(piano); riepilogo.appendChild(scad);
    var tabs = mine.querySelector('.tabs');
    if (tabs) tabs.parentNode.insertBefore(riepilogo, tabs);
    else mine.querySelector('.sheet-inner').appendChild(riepilogo);
  }
  async function aggiornaRiepilogo() {
    costruisciRiepilogo();
    if (!riepilogo) return;
    var t = token();
    var piano = $('mie-piano'), scad = $('mie-scadenze');
    piano.innerHTML = ''; scad.innerHTML = '';
    piano.appendChild(el('h3', '', 'Il tuo piano'));
    scad.appendChild(el('h3', '', 'Le tue scadenze'));
    if (!t) {
      piano.appendChild(el('p', '', 'Entra con la tua email per vedere il tuo piano.'));
      return;
    }
    piano.appendChild(el('p', 'muted', 'Sto guardando…'));
    scad.appendChild(el('p', 'muted', 'Sto guardando…'));
    var h = { Authorization: 'Bearer ' + t };
    try {
      var r = await fetch(API + '/plan', { headers: h });
      var d = r.ok ? await r.json() : null;
      piano.innerHTML = '';
      piano.appendChild(el('h3', '', 'Il tuo piano'));
      if (d && d.ok) {
        var pct = Math.max(0, Math.min(100, Math.round(Number(d.percent_used || 0))));
        var resetStr = (window.AltraviaPiani && window.AltraviaPiani.formatReset) ? window.AltraviaPiani.formatReset(d.resets_at) : 'lunedì alle 00:00';
        piano.appendChild(el('p', 'mie-grande', 'Piano ' + (d.planName || 'Nessun piano')));
        piano.appendChild(el('p', '', 'Utilizzo di questa settimana: ' + pct + '%'));
        var barra = el('div', 'mie-barra');
        var sp = el('span', '');
        sp.style.width = pct + '%';
        barra.appendChild(sp);
        piano.appendChild(barra);
        piano.appendChild(el('p', 'muted', 'Si azzera ' + resetStr + '.'));
      } else {
        piano.appendChild(el('p', '', 'Non riesco a leggere il tuo piano adesso. Riprova tra poco.'));
      }
    } catch (_) {
      piano.innerHTML = '';
      piano.appendChild(el('h3', '', 'Il tuo piano'));
      piano.appendChild(el('p', '', 'Non riesco a leggere il tuo piano adesso. Controlla la connessione.'));
    }
    var bp = el('button', 'mie-link', 'Vedi i piani');
    bp.type = 'button';
    bp.addEventListener('click', function () { if (window.AltraviaPiani) window.AltraviaPiani.open(); });
    piano.appendChild(bp);

    try {
      var r2 = await fetch(API + '/deadlines', { headers: h });
      var d2 = r2.ok ? await r2.json() : null;
      scad.innerHTML = '';
      scad.appendChild(el('h3', '', 'Le tue scadenze'));
      var items = (d2 && Array.isArray(d2.deadlines)) ? d2.deadlines.slice() : null;
      if (!items) {
        scad.appendChild(el('p', '', 'Non riesco a leggere le scadenze adesso.'));
      } else {
        var oggi = new Date(); oggi.setHours(0, 0, 0, 0);
        items = items.filter(function (x) { return x && !x.done && x.due_date && new Date(x.due_date) >= oggi; })
          .sort(function (a, b) { return new Date(a.due_date) - new Date(b.due_date); });
        if (!items.length) {
          scad.appendChild(el('p', '', 'Non hai scadenze in arrivo.'));
        } else {
          items.slice(0, 3).forEach(function (x) {
            scad.appendChild(el('p', '', '• ' + (x.title || 'Scadenza') + ' — ' + dataItaliana(x.due_date)));
          });
          if (items.length > 3) scad.appendChild(el('p', 'muted', 'E altre ' + (items.length - 3) + '.'));
        }
      }
    } catch (_) {
      scad.innerHTML = '';
      scad.appendChild(el('h3', '', 'Le tue scadenze'));
      scad.appendChild(el('p', '', 'Non riesco a leggere le scadenze adesso. Controlla la connessione.'));
    }
    var bs = el('button', 'mie-link', 'Apri le mie scadenze');
    bs.type = 'button';
    bs.addEventListener('click', function () { try { mine.close(); } catch (_) {} click('btn-tool-deadlines'); });
    scad.appendChild(bs);
  }
  if (mine) {
    new MutationObserver(function () { if (mine.open) aggiornaRiepilogo(); }).observe(mine, { attributes: true, attributeFilter: ['open'] });
  }
  var titoloMine = $('mine-title');
  if (titoloMine) titoloMine.textContent = 'Le mie cose';

  /* ---------- Stabilita 0.1.40 ---------- */
  var ZONE_PROTETTE = '#piu-menu, dialog, .camera-view, #talk-view, #storico, .storico, #composer, #attach-strip';
  function dentroZona(t) { return !!(t && t.closest && t.closest(ZONE_PROTETTE)); }
  document.addEventListener('touchstart', function (e) {
    if (dentroZona(e.target) || !menu.hidden || document.querySelector('dialog[open]')) e.stopPropagation();
  }, { capture: true, passive: true });

  var giuFuori = false;
  document.addEventListener('pointerdown', function (e) {
    giuFuori = !menu.hidden && !menu.contains(e.target) && !(e.target.closest && e.target.closest('#btn-piu, #btn-speciale-italia, #storico'));
  }, true);
  document.addEventListener('click', function (e) {
    if (menu.hidden) return;
    if (menu.contains(e.target) || (e.target.closest && e.target.closest('#btn-piu, #btn-speciale-italia'))) return;
    if (!giuFuori) e.stopImmediatePropagation();
  }, true);
  new MutationObserver(function () {
    document.documentElement.classList.toggle('piu-aperto', !menu.hidden);
  }).observe(menu, { attributes: true, attributeFilter: ['hidden'] });

  // 4) Voce: se Altravì resta ferma troppo a lungo mentre capisce o pensa, lo dice invece di girare all'infinito.
  (function () {
    var stato = document.getElementById('talk-state');
    var vista = document.getElementById('talk-view');
    if (!stato || !vista) return;
    var da = 0, testoPrima = '';
    setInterval(function () {
      if (vista.hidden) { da = 0; return; }
      var t = stato.textContent || '';
      var attesa = /Sto capendo|Sto pensando|Accendo il microfono/.test(t);
      if (!attesa) { da = 0; testoPrima = t; return; }
      if (t !== testoPrima || !da) { da = Date.now(); testoPrima = t; return; }
      if (Date.now() - da > 30000) {
        da = Date.now();
        stato.textContent = 'Ci sta mettendo troppo. Tocca «Torna a scrivere» e riprova, oppure scrivi la domanda.';
      }
    }, 1000);
  })();

  /* ---------- Schermata «Hai finito i punti»: pulsanti sempre visibili e data del rinnovo ---------- */
  (function () {
    var dlg = document.getElementById('dlg-plan');
    if (!dlg) return;
    var inner = dlg.querySelector('.sheet-inner');
    var WA = 'https://wa.me/393520966114?text=' + encodeURIComponent('Ciao, vorrei attivare o cambiare piano su Altravì');
    function rinnovo(periodo) {
      var now = new Date();
      var d;
      if (periodo === 'week') {
        var dow = now.getUTCDay() || 7; // lunedì = 1
        d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + (8 - dow)));
      } else {
        d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
      }
      return d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Rome' });
    }
    function periodoCorrente() {
      var t = (document.getElementById('plan-title') || {}).textContent || '';
      var intro = (document.getElementById('plan-intro') || {}).textContent || '';
      if (/settimana/.test(t + ' ' + intro)) return 'week';
      return 'month';
    }
    var barra = el('div', 'limite-azioni');
    barra.id = 'limite-azioni';
    var rin = el('p', 'limite-rinnovo');
    rin.id = 'limite-rinnovo';
    var vedi = el('button', 'btn btn-primary limite-vedi', 'Vedi i piani');
    vedi.type = 'button';
    vedi.id = 'limite-vedi';
    var chiudi = el('button', 'limite-chiudi', 'Chiudi');
    chiudi.type = 'button';
    chiudi.id = 'limite-chiudi';
    var riga = el('div', 'limite-riga');
    riga.appendChild(vedi);
    riga.appendChild(chiudi);
    barra.appendChild(rin);
    barra.appendChild(riga);
    var wa = el('p', 'limite-wa');
    var waLink = el('a', 'wa', 'Chatta con noi!');
    waLink.href = WA; waLink.target = '_blank'; waLink.rel = 'noopener';
    wa.appendChild(document.createTextNode('Per cambiare piano: '));
    wa.appendChild(waLink);
    wa.appendChild(el('small', '', ' (solo WhatsApp)'));
    barra.appendChild(wa);
    var intro = document.getElementById('plan-intro');
    intro.parentNode.insertBefore(barra, intro.nextSibling);
    vedi.addEventListener('click', function () {
      var cards = document.getElementById('plan-cards');
      if (cards) {
        cards.hidden = false;
        cards.scrollIntoView({ behavior: 'smooth', block: 'start' });
        cards.classList.add('limite-evidenza');
        setTimeout(function () { cards.classList.remove('limite-evidenza'); }, 1600);
      }
    });
    chiudi.addEventListener('click', function () { try { dlg.close(); } catch (_) { dlg.removeAttribute('open'); } });
    function aggiorna() {
      if (!dlg.open) return;
      var titolo = (document.getElementById('plan-title') || {}).textContent || '';
      var finito = /Hai finito|Hai usato tutto il limite/.test(titolo);
      rin.hidden = true;
      barra.hidden = !finito;
      if (!finito) return;
      vedi.textContent = 'Vedi i piani';
      dlg.scrollTop = 0;
      inner.scrollTop = 0;
    }
    new MutationObserver(aggiorna).observe(dlg, { attributes: true, attributeFilter: ['open'] });
    aggiorna();
  })();

  /* ---------- Barra in alto: il nome del piano non copre mai «Altravì» ---------- */
  (function () {
    var pill = document.getElementById('btn-plan');
    if (!pill) return;
    var dentro = false;
    function corto() {
      if (dentro) return;
      var t = (pill.textContent || '').trim();
      var m = t.match(/^(.+?)\s*·\s*(\d+\s*\/\s*\d+)$/);
      if (!m) return;
      dentro = true;
      pill.textContent = m[1];
      pill.setAttribute('title', t + ' — punti rimasti');
      pill.setAttribute('aria-label', 'Piano ' + m[1] + ', punti rimasti ' + m[2].replace(/\s/g, '') + '. Tocca per vedere il piano');
      dentro = false;
    }
    new MutationObserver(corto).observe(pill, { childList: true, characterData: true, subtree: true });
    corto();
  })();
})();
