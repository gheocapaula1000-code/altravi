/* Altravì — colonna delle conversazioni e personaggio. */
  // 0.1.63: negli strumenti guidati il testo salvato inizia con le istruzioni interne: mostra solo la domanda della persona.
  function senzaIstruzioni(role, content) {
    var t = String(content || '');
    if (role !== 'user') return t;
    var taglio = t.indexOf('Richiesta della persona:\n');
    if (/^MODALIT\u00c0 (GUIDATA|STUDIO|RIASSUNTO)/.test(t) && taglio >= 0) return t.slice(taglio + 'Richiesta della persona:\n'.length);
    return t;
  }
(function () {
  'use strict';
  var A = window.AltraviaConversazioni;
  if (!A) return;
  var $ = function (id) { return document.getElementById(id); };
  var side = $('storico'), toggle = $('btn-menu'), shade = $('storico-ombra');
  var list = $('storico-list');
  var wide = window.matchMedia('(min-width:1024px)');
  var desktopOpen = true, mobileOpen = false;
  try { desktopOpen = localStorage.getItem('altravia_storico_chiuso') !== '1'; } catch (_) {}
  var owner = A.owner(), epoch = 0, request = 0, conversations = [], loaded = false;
  var background = Array.prototype.slice.call(document.querySelectorAll('header.top, .all-apps, main, #composer, footer.foot, #upd, .voice-blocked, #mic-status, #doc-banner'));

  function isOpen() { return wide.matches ? desktopOpen : mobileOpen; }
  function apply(moveFocus) {
    var open = isOpen(), modal = !wide.matches && mobileOpen;
    document.body.classList.toggle('storico-aperto', open);
    document.body.classList.toggle('storico-modale', modal);
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    toggle.setAttribute('aria-label', open ? 'Nascondi le conversazioni' : 'Mostra le conversazioni');
    toggle.title = toggle.getAttribute('aria-label');
    side.setAttribute('aria-hidden', open ? 'false' : 'true');
    side.inert = !open;
    shade.hidden = !modal;
    background.forEach(function (el) { el.inert = modal; });
    if (moveFocus) {
      if (modal) $('storico-new').focus();
      else toggle.focus();
    }
  }
  function setOpen(open, moveFocus) {
    if (wide.matches) {
      desktopOpen = open;
      try { localStorage.setItem('altravia_storico_chiuso', open ? '0' : '1'); } catch (_) {}
    } else mobileOpen = open;
    apply(moveFocus);
    if (open) refresh();
  }
  function closeOverlay(focus) {
    if (!wide.matches && mobileOpen) { mobileOpen = false; apply(focus); }
  }
  toggle.addEventListener('click', function () { setOpen(!isOpen(), true); });
  $('storico-close').addEventListener('click', function () { setOpen(false, true); });
  shade.addEventListener('click', function () { closeOverlay(true); });
  document.addEventListener('keydown', function (e) {
    if (wide.matches || !mobileOpen || document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape') { e.preventDefault(); closeOverlay(true); return; }
    if (e.key === 'Tab') {
      var f = Array.prototype.filter.call(side.querySelectorAll('button:not([disabled]),a[href],input'), function (el) { return el.getClientRects().length > 0; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || !side.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !side.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    }
  });
  function changedWidth() { mobileOpen = false; apply(false); if (isOpen() && !loaded) refresh(); }
  if (wide.addEventListener) wide.addEventListener('change', changedWidth); else wide.addListener(changedWidth);

  var touch = null;
  function startTouch(e) {
    if (wide.matches || !mobileOpen || e.touches.length !== 1) { touch = null; return; }
    touch = { x: e.touches[0].clientX, y: e.touches[0].clientY, horizontal: false };
  }
  [side, shade].forEach(function (el) {
    el.addEventListener('touchstart', startTouch, { passive: true });
    el.addEventListener('touchmove', function (e) {
      if (!touch || e.touches.length !== 1) return;
      var dx = e.touches[0].clientX - touch.x, dy = e.touches[0].clientY - touch.y;
      if (!touch.horizontal && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.3) touch.horizontal = true;
      if (touch.horizontal) {
        if (e.cancelable) e.preventDefault();
        side.classList.add('trascina');
        side.style.transform = 'translateX(' + Math.min(0, dx) + 'px)';
      }
    }, { passive: false });
    var finish = function (e) {
      if (!touch) return;
      var t = e.changedTouches && e.changedTouches[0];
      var dx = t ? t.clientX - touch.x : 0;
      var close = e.type !== 'touchcancel' && touch.horizontal && dx < -55;
      touch = null;
      side.classList.remove('trascina');
      side.style.transform = '';
      if (close) closeOverlay(true);
    };
    el.addEventListener('touchend', finish, { passive: true });
    el.addEventListener('touchcancel', finish, { passive: true });
  });

  function node(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function notice(text) {
    var n = $('storico-avviso');
    n.textContent = text || '';
    n.hidden = !text;
  }
  function dayLabel(value) {
    var d = new Date(value);
    if (isNaN(d.getTime())) return 'Precedenti';
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    var diff = Math.round((today - day) / 86400000);
    if (diff <= 0) return 'Oggi';
    if (diff === 1) return 'Ieri';
    if (diff < 7) return 'Ultimi 7 giorni';
    if (diff < 30) return 'Ultimi 30 giorni';
    return 'Precedenti';
  }
  function group(messages) {
    var map = new Map();
    messages.forEach(function (m, i) {
      if (!m || !m.conversation_id || (m.role !== 'user' && m.role !== 'assistant')) return;
      var id = String(m.conversation_id);
      if (!map.has(id)) map.set(id, { id: id, messages: [], updated: '' });
      var c = map.get(id);
      c.messages.push({ id: m.id, role: m.role, content: senzaIstruzioni(m.role, m.content), confidence: m.confidence, sources: Array.isArray(m.sources) ? m.sources : [], created_at: m.created_at, order: i });
      if (!c.updated || new Date(m.created_at) >= new Date(c.updated)) c.updated = m.created_at;
    });
    var out = Array.from(map.values());
    out.forEach(function (c) {
      // La domanda e la risposta vengono salvate nello stesso istante.
      c.messages.sort(function (a, b) {
        var dt = new Date(a.created_at) - new Date(b.created_at);
        if (dt) return dt;
        if (a.role !== b.role) return a.role === 'user' ? -1 : 1;
        return a.order - b.order;
      });
      var first = c.messages.filter(function (m) { return m.role === 'user'; })[0] || c.messages[0];
      var grezzo = String(first.content || '');
      var pulito = grezzo.replace(/\s+/g, ' ').trim();
      if (pulito === 'Riassumi il contenuto dei file allegati e dimmi le cose più importanti.') pulito = 'Riassunto di un file allegato';
      else if (pulito === 'Descrivi cosa vedi in questa foto e dimmi le cose più utili.') pulito = 'Foto allegata';
      c.title = pulito || 'Conversazione';
    });
    out.sort(function (a, b) { return new Date(b.updated) - new Date(a.updated); });
    return out;
  }

  function empty(title, text, action, fn) {
    list.innerHTML = '';
    var box = node('div', 'storico-vuoto');
    var art = avatar();
    if (art) { art.classList.add('vuoto-avatar'); box.appendChild(art); }
    box.appendChild(node('h3', '', title));
    box.appendChild(node('p', '', text));
    if (action) {
      var b = node('button', 'storico-azione', action);
      b.type = 'button'; b.addEventListener('click', fn); box.appendChild(b);
    }
    list.appendChild(box);
  }
  function login() {
    closeOverlay(false);
    A.login();
  }
  var limited = false;
  function renderList() {
    list.setAttribute('aria-busy', 'false');
    $('storico-account').textContent = owner ? 'Le mie cose' : 'Accedi con la tua email';
    $('storico-email').textContent = owner && A.session() ? (A.session().email || '') : '';
    $('storico-account').hidden = !owner;
    if (!owner) {
      empty('Le tue conversazioni qui', 'Accedi con la tua email per conservare le tue conversazioni e ritrovarle anche da un altro dispositivo.', 'Accedi con la tua email', login);
      return;
    }
    if (!conversations.length) {
      empty('Ancora nessuna conversazione', 'Fai la tua prima domanda: la ritroverai qui, pronta da riprendere quando vuoi.', 'Fai una domanda', function () { closeOverlay(false); A.focus(); });
      return;
    }
    list.innerHTML = '';
    var selected = A.current(), lastGroup = '', ul = null;
    conversations.forEach(function (c) {
      var label = dayLabel(c.updated);
      if (label !== lastGroup) {
        list.appendChild(node('h3', 'storico-giorno', label));
        ul = node('ul', 'storico-gruppo');
        list.appendChild(ul);
        lastGroup = label;
      }
      var li = node('li');
      var b = node('button', 'storico-item');
      b.type = 'button';
      b.setAttribute('data-conversazione', c.id);
      if (selected === c.id) b.setAttribute('aria-current', 'true');
      var icon = node('span', 'storico-icona');
      icon.setAttribute('aria-hidden', 'true');
      icon.innerHTML = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11.5a7.5 7.5 0 0 1-8 7.5 8.6 8.6 0 0 1-3.5-.8L4 20l1.5-4.3A7.1 7.1 0 0 1 4 11.5 7.5 7.5 0 0 1 12 4a7.5 7.5 0 0 1 8 7.5z"/><path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01"/></svg>';
      var texts = node('span', 'storico-testi');
      var title = node('span', 'storico-titolo', c.title);
      var d = new Date(c.updated), time = '';
      if (!isNaN(d.getTime())) {
        time = (label === 'Oggi' || label === 'Ieri') ? d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
      }
      texts.appendChild(title);
      texts.appendChild(node('span', 'storico-ora', time));
      b.appendChild(icon); b.appendChild(texts);
      b.title = c.title;
      b.addEventListener('click', function () { openConversation(c.id); });
      li.appendChild(b); ul.appendChild(li);
    });
    if (limited) list.appendChild(node('p', 'storico-limite', 'Qui trovi i tuoi scambi più recenti.'));
  }
  function busyCurrent() { return A.busy(); }

  async function fetchConversations() {
    var myEpoch = epoch, myOwner = owner;
    if (!myOwner) return null;
    var r;
    try { r = await A.api('/history'); } catch (_) { r = { ok: false }; }
    if (myEpoch !== epoch || myOwner !== A.owner()) return null;
    return r;
  }
  async function refresh() {
    checkOwner();
    if (!owner) { conversations = []; loaded = true; renderList(); return; }
    var n = ++request;
    if (!loaded) {
      list.innerHTML = '';
      list.setAttribute('aria-busy', 'true');
      list.appendChild(node('p', 'storico-carico', 'Carico le tue conversazioni…'));
      for (var i = 0; i < 3; i++) { var sk = node('div', 'storico-scheletro'); sk.setAttribute('aria-hidden', 'true'); list.appendChild(sk); }
    }
    var r = await fetchConversations();
    checkOwner();
    if (!r || n !== request) return;
    loaded = true;
    if (!r.ok || !Array.isArray(r.data.messages)) {
      if (conversations.length) {
        renderList();
        notice('Non riesco ad aggiornare le conversazioni. Chiudi e riapri questa colonna per riprovare.');
      } else {
        empty('Non riesco a leggere le conversazioni', 'Controlla la connessione e riprova.', 'Riprova', function () { notice(''); refresh(); });
      }
      list.setAttribute('aria-busy', 'false');
      return;
    }
    limited = r.data.messages.length >= 100;
    conversations = group(r.data.messages);
    renderList();
  }

  function canChange() {
    checkOwner();
    if (A.busy() || opening) {
      notice('Aspetta un momento: Altravì sta ancora preparando o aprendo una conversazione.');
      return false;
    }
    notice('');
    return true;
  }
  var opening = false;
  async function openConversation(id) {
    if (!canChange()) return;
    opening = true;
    notice('');
    var myEpoch = epoch;
    try {
      var r = await fetchConversations();
      checkOwner();
      if (!r || myEpoch !== epoch) return;
      if (!r.ok || !Array.isArray(r.data.messages)) {
        notice('Non riesco ad aprire questa conversazione. Riprova tra poco.');
        return;
      }
      conversations = group(r.data.messages);
      limited = r.data.messages.length >= 100;
      var c = conversations.filter(function (x) { return x.id === id; })[0];
      if (!c) { renderList(); notice('Questa conversazione non è più disponibile.'); return; }
      if (A.busy()) { notice('Aspetta che Altravì finisca di rispondere.'); return; }
      A.open(c);
      closeOverlay(false);
      renderList();
      var main = $('contenuto'); main.setAttribute('tabindex', '-1'); main.focus({ preventScroll: true });
    } finally { opening = false; }
  }
  $('storico-new').addEventListener('click', function () {
    checkOwner();
    if (!canChange()) return;
    notice('');
    $('btn-new').click();
    closeOverlay(false);
    if (owner && loaded) renderList();
  });
  // Il pulsante esistente conserva il suo funzionamento; durante una risposta aspetta.
  $('btn-new').addEventListener('click', function (e) {
    checkOwner();
    if (A.busy() || opening) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (!isOpen()) setOpen(true, false);
      notice('Aspetta che Altravì finisca di rispondere prima di iniziare un’altra conversazione.');
      return;
    }
    setTimeout(function () {
      if (owner && loaded) renderList();
      window.scrollTo({ top: 0, behavior: 'auto' });
    }, 0);
  }, true);

  $('storico-account').addEventListener('click', function () {
    checkOwner();
    closeOverlay(false);
    if (owner) $('btn-account').click(); else A.login();
  });

  function checkOwner() {
    var next = A.owner();
    if (next === owner) return false;
    var previous = owner;
    owner = next; epoch++; request++;
    conversations = []; loaded = false; limited = false;
    list.innerHTML = ''; notice('');
    if (previous) A.clearPrivate();
    
    renderList();
    if (owner && (isOpen() || wide.matches)) refresh();
    return true;
  }

  function avatar() {
    var t = $('avatar-modello');
    if (!t || !t.content.firstElementChild) return null;
    return t.content.firstElementChild.cloneNode(true);
  }
  // Gli identificativi dei colori SVG devono essere diversi per ogni copia.
  var serial = 0;
  function uniqueAvatar(svg) {
    serial++;
    var ids = {};
    Array.prototype.forEach.call(svg.querySelectorAll('[id]'), function (el) {
      ids[el.id] = el.id + '-' + serial; el.id = ids[el.id];
    });
    Array.prototype.forEach.call(svg.querySelectorAll('*'), function (el) {
      ['fill','stroke'].forEach(function (attr) {
        var v = el.getAttribute(attr);
        if (v && v.indexOf('url(#') === 0) {
          var k = v.slice(5, -1);
          if (ids[k]) el.setAttribute(attr, 'url(#' + ids[k] + ')');
        }
      });
    });
    return svg;
  }
  var baseAvatar = avatar;
  avatar = function () { var s = baseAvatar(); return s ? uniqueAvatar(s) : null; };
  function decorate() {
    Array.prototype.forEach.call(document.querySelectorAll('#chat .msg.bot'), function (m) {
      if (!m.querySelector(':scope > .msg-avatar')) {
        var s = avatar();
        if (s) { s.classList.add('msg-avatar'); m.insertBefore(s, m.firstChild); }
      }
    });
    var hasChat = !!$('chat').children.length;
    document.body.classList.toggle('in-conversazione', hasChat);
  }
  new MutationObserver(decorate).observe($('chat'), { childList: true, subtree: true });

  var answerTarget = null;
  function animateState() {
    var thinking = A.busy();
    var speaking = !!(window.AltraviaVoice && window.AltraviaVoice.isSpeaking && window.AltraviaVoice.isSpeaking());
    document.body.classList.toggle('sta-pensando', thinking);
    document.body.classList.toggle('sta-parlando', speaking);
    var chat = $('chat'), target = null;
    if (thinking || speaking) {
      var manual = Array.prototype.filter.call(chat.querySelectorAll('.ascolta'), function (b) { return b.textContent.indexOf('Ferma') >= 0; })[0];
      if (manual) target = manual.closest('.msg');
      else {
        var bots = chat.querySelectorAll('.msg.bot');
        target = bots[bots.length - 1] || null;
      }
    }
    if (answerTarget && answerTarget !== target) answerTarget.classList.remove('avatar-attivo');
    if (target) target.classList.add('avatar-attivo');
    answerTarget = target;
    document.body.classList.toggle('richiesta-in-corso', thinking);
  }
  var pendingAnimation = false;
  function scheduleState() {
    if (pendingAnimation) return;
    pendingAnimation = true;
    requestAnimationFrame(function () { pendingAnimation = false; animateState(); });
  }
  new MutationObserver(scheduleState).observe($('btn-send'), { attributes: true, attributeFilter: ['disabled'] });
  setInterval(function () {
    if (document.visibilityState !== 'hidden') animateState();
  }, 250);

  // Aspetto chiaro o scuro, secondo il dispositivo se non è stata fatta una scelta.
  var dark = window.matchMedia('(prefers-color-scheme: dark)');
  function theme() { return document.documentElement.getAttribute('data-tema') || (dark.matches ? 'scuro' : 'chiaro'); }
  function updateTheme() {
    var isDark = theme() === 'scuro';
    var b = $('btn-tema');
    b.querySelector('span:last-child').textContent = isDark ? 'Passa ai colori chiari' : 'Passa ai colori scuri';
    b.querySelector('.tema-icona').textContent = isDark ? '☀' : '☾';
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', isDark ? '#21152e' : '#fff8ef');
  }
  $('btn-tema').addEventListener('click', function () {
    var next = theme() === 'scuro' ? 'chiaro' : 'scuro';
    document.documentElement.setAttribute('data-tema', next);
    try { localStorage.setItem('altravia_tema', next); } catch (_) {}
    updateTheme();
  });
  if (dark.addEventListener) dark.addEventListener('change', updateTheme);

  window.AltraviaStorico = {
    accountChanged: function () {
      if (!checkOwner()) {
        if (owner) $('storico-email').textContent = (A.session() && A.session().email) || '';
      }
    },
    answered: function () { checkOwner(); if (owner) refresh(); animateState(); },
    cleared: function () {
      epoch++; request++; conversations = []; limited = false; loaded = !!owner;
      A.clearPrivate();
      renderList();
    }
  };
  apply(false);
  updateTheme();
  renderList();
  decorate();
  if (owner) refresh();
  window.addEventListener('online', function () { if (owner && isOpen()) refresh(); });
  window.addEventListener('pageshow', function (e) { checkOwner(); if (e.persisted && owner) refresh(); });
})();
