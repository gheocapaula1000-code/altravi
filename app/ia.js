/* Altravì — la nuova intelligenza artificiale (prima versione) */
(function () {
  'use strict';
  var API = (window.__ALTRAVIA_API) || 'https://jpunnzgixcghuydstdlt.supabase.co/functions/v1/altravi-ia';
  var chat = document.getElementById('chat');
  var form = document.getElementById('composer');
  var input = document.getElementById('msg');
  var send = document.getElementById('btn-send');
  var examples = document.getElementById('examples');
  var btnNew = document.getElementById('btn-new');
  var history = [];
  var privateEpoch = 0;
  var busy = false;

  function deviceId() {
    try {
      var k = 'altravia_device';
      var v = localStorage.getItem(k);
      if (!v) { v = 'd' + Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem(k, v); }
      return v;
    } catch (_) { return ''; }
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  function inline(s) {
    s = esc(s);
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
    return s;
  }

  /* Trasforma il testo della risposta in paragrafi ed elenchi semplici. */
  function renderText(text) {
    var lines = String(text || '').replace(/\r/g, '').split('\n');
    var html = '';
    var list = null;
    function closeList() { if (list) { html += '</' + list + '>'; list = null; } }
    lines.forEach(function (raw) {
      var line = raw.trim();
      if (!line) { closeList(); return; }
      var h = /^#{1,4}\s+(.*)$/.exec(line);
      if (h) { closeList(); html += '<p><strong>' + inline(h[1]) + '</strong></p>'; return; }
      var ul = /^[-*•]\s+(.*)$/.exec(line);
      var ol = /^\d+[.)]\s+(.*)$/.exec(line);
      if (ul || ol) {
        var kind = ul ? 'ul' : 'ol';
        if (list !== kind) { closeList(); html += '<' + kind + '>'; list = kind; }
        html += '<li>' + inline((ul || ol)[1]) + '</li>';
        return;
      }
      closeList();
      html += '<p>' + inline(line) + '</p>';
    });
    closeList();
    return html || '<p></p>';
  }

  function scrollDown() {
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  }

  function addUser(text, files) {
    var d = document.createElement('div');
    d.className = 'msg user';
    if (files && files.length) {
      var wrap = document.createElement('div');
      wrap.className = 'user-attachments';
      files.forEach(function (f) {
        if (f.isImage && f.previewUrl) {
          var img = document.createElement('img');
          img.className = 'user-att-img';
          img.src = f.previewUrl;
          img.alt = f.name || 'Foto allegata';
          wrap.appendChild(img);
        } else {
          var b = document.createElement('span');
          b.className = 'user-att-badge';
          var isAud = /^audio\//i.test(f.type || '') || /\.(opus|ogg|oga|m4a|mp3|wav|aac|weba)$/i.test(f.name || '');
          b.textContent = (isAud ? '🎙️ ' : '📎 ') + (f.name || 'File');
          wrap.appendChild(b);
        }
      });
      d.appendChild(wrap);
    }
    if (text) {
      var p = document.createElement('div');
      p.textContent = text;
      d.appendChild(p);
    }
    chat.appendChild(d);
    scrollDown();
  }

  function addWaiting() {
    var d = document.createElement('div');
    d.className = 'msg bot attesa';
    d.innerHTML = '<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="fase">Altravì sta scrivendo…</span>';
    chat.appendChild(d);
    var fasi = ['Altravì sta scrivendo…', 'Sto ricontrollando…', 'Sto scrivendo la risposta finale…'];
    var i = 0;
    var timer = setInterval(function () { i = Math.min(i + 1, fasi.length - 1); d.querySelector('.fase').textContent = fasi[i]; }, 4500);
    scrollDown();
    return { el: d, stop: function () { clearInterval(timer); } };
  }

  function safeUrl(u) { return /^https?:\/\//i.test(String(u || '')); }

  function addBot(data, question) {
    var d = document.createElement('div');
    d.className = 'msg bot';
    var level = ['alta', 'media', 'bassa'].indexOf(data.confidence) >= 0 ? data.confidence : 'media';
    var icon = level === 'alta' ? '🟢' : level === 'media' ? '🟡' : '🔴';
    var html = '<div class="sicura ' + level + '">' + icon + ' ' + esc(data.confidenceLabel || '') + '</div>';
    if (data.confidenceNote && level !== 'alta') html += '<p class="nota">' + esc(data.confidenceNote) + '</p>';
    html += renderText(data.reply);
    var pages = (data.pagesRead || []).filter(function (p) { return p && safeUrl(p.url); });
    if (pages.length) {
      html += '<p class="nota">📄 Ho letto adesso: ' + pages.map(function (p) { return '<a href="' + esc(p.url) + '" target="_blank" rel="noopener noreferrer">' + esc(p.title || p.url) + '</a>'; }).join(', ') + '</p>';
    }
    var src = (data.sources || []).filter(function (s) { return s && safeUrl(s.url) && !pages.some(function (p) { return p.url === s.url; }); });
    if (src.length) {
      html += '<details class="more"><summary>Fonti (' + src.length + ')</summary><ul>' + src.map(function (s) {
        return '<li><a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.title || s.url) + '</a></li>';
      }).join('') + '</ul></details>';
    }
    var extraBtns = '<button type="button" class="semplice">💡 Spiegamelo semplice</button>';
    if (data.tool === 'lettera' && data.toolMeta) extraBtns += '<button type="button" class="salva-scadenza">📅 Salva nelle mie scadenze</button>';
    if (data.tool === 'truffa') extraBtns += '<button type="button" class="condividi-famiglia">📲 Condividi con la famiglia</button>';
    html += '<div class="azioni"><button type="button" class="copia">Copia la risposta</button><button type="button" class="ascolta">🔊 Ascolta</button>' + extraBtns + '</div>';
    d.innerHTML = html;
    d.querySelector('.copia').addEventListener('click', function (e) {
      var b = e.currentTarget;
      var text = data.reply || '';
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { b.textContent = 'Copiata'; setTimeout(function () { b.textContent = 'Copia la risposta'; }, 1500); }, function () {});
      }
    });
    var listen = d.querySelector('.ascolta');
    listen.addEventListener('click', function () {
      if (!window.AltraviaVoice) return;
      Array.prototype.forEach.call(document.querySelectorAll('.ascolta'), function (b) {
        if (b !== listen) b.textContent = '🔊 Ascolta';
      });
      if (listen.textContent === '⏹ Ferma') {
        window.AltraviaVoice.stop();
        listen.textContent = '🔊 Ascolta';
      } else {
        window.AltraviaVoice.read(data.reply || '', question || '');
        listen.textContent = '⏹ Ferma';
      }
    });
    d._listen = listen;
    var btnSemp = d.querySelector('.semplice');
    if (btnSemp) {
      btnSemp.addEventListener('click', function () {
        window._altraviaOneShotTool = 'semplice';
        input.value = 'Spiegami in parole semplicissime questa risposta:\n' + (data.reply || '').slice(0, 1500);
        form.requestSubmit();
      });
    }
    var btnScad = d.querySelector('.salva-scadenza');
    if (btnScad && window.AltraviaStrumenti) {
      btnScad.addEventListener('click', function () {
        window.AltraviaStrumenti.openDeadlines(data.toolMeta || {});
      });
    }
    var btnFam = d.querySelector('.condividi-famiglia');
    if (btnFam) {
      btnFam.addEventListener('click', function () {
        var txt = 'Controllo Altravì («È una truffa?»):\n' + (data.reply || '').slice(0, 600);
        window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank', 'noopener');
      });
    }
    chat.appendChild(d);
    scrollDown();
  }

  function addError(text) {
    var d = document.createElement('div');
    d.className = 'msg bot error';
    d.textContent = text;
    chat.appendChild(d);
    scrollDown();
  }

  function autosize() {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 140) + 'px';
  }
  input.addEventListener('input', autosize);

  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(pointer:fine)').matches) {
      e.preventDefault();
      form.requestSubmit();
    }
  });

  var activeCancel = null;
  window.AltraviaCancelAnswer = function () { if (activeCancel) activeCancel(); };
  function normalizeQuestion(t) {
    return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, "'").trim();
  }
  function asksOwnName(q) {
    return /(?:^|[.!?,;\s])(?:sai come mi chiamo(?: io)?|come mi chiamo(?: io)?|ti ricordi come mi chiamo(?: io)?|ricordi come mi chiamo(?: io)?|qual e'? il mio nome|sai il mio nome)\s*\??\s*$/.test(normalizeQuestion(q));
  }
  function companionGreeting(q) {
    var n = normalizeQuestion(q);
    if (asksOwnName(q)) return false;
    return /^(?:ciao|buongiorno|buonasera|salve|ehi|come stai|facciamo due chiacchiere|altravi[,!\s]+(?:ciao|come stai))\b/.test(n) && n.split(/\s+/).length <= 8;
  }
  function introducesSelf(q) {
    return /(presentati|chi sei|come ti chiami)/.test(normalizeQuestion(q));
  }
  async function polishCompanion(reply, q, tool, lang) {
    var out = String(reply || '');
    if (lang && lang !== 'it') return out;
    if (tool !== 'compagnia' && tool !== 'medicine') {
      if (!introducesSelf(q)) return out;
      var intro = "Sono Altravì, faccio tutto quello che fanno le altre intelligenze artificiali, e in più ho una parte specifica per l'Italia: tasse, partite IVA, burocrazia, lettere dall'INPS o dall'Agenzia delle Entrate, bandi, contributi, ricongiungimenti familiari, bollette, reclami";
      var idx = out.indexOf(intro);
      if (idx < 0) return out;
      var rest = out.slice(idx + intro.length);
      if (/^\s*(?:[;:,.]|\s+e\b)\s*\S/.test(rest)) {
        rest = rest.replace(/^\s*(?:[;:,.]|e\b)\s*/, '');
        if (rest.trim()) return out.slice(0, idx) + 'Sono Altravì. ' + rest.charAt(0).toUpperCase() + rest.slice(1);
      }
      return out;
    }
    if (tool === 'compagnia' && asksOwnName(q)) {
      var saved = '';
      var memoryRead = false;
      try {
        var mr = await apiCall('/memory', 'GET');
        var md = mr && typeof mr.json === 'function' ? await mr.json() : mr;
        var items = md && (md.memories || (md.data && md.data.memories));
        if (Array.isArray(items)) {
          memoryRead = true;
          items.forEach(function (it) {
            var m = String((it && it.content) || '').match(/^(?:Si chiama|Il suo nome è)\s+([A-ZÀ-Ý][\p{L}'’-]+)/u);
            if (m) saved = m[1];
          });
        }
      } catch (_) {}
      history.forEach(function (h) {
        if (!h || h.role !== 'user' || !h.text) return;
        var m = String(h.text).match(/(?:^|[.!?,]\s*|\b)(?:mi chiamo|il mio nome è|chiamami)\s+([A-ZÀ-Ý][\p{L}'’-]+)/u);
        if (m && !/^(Altravì|Altravi)$/.test(m[1])) saved = m[1];
      });
      if (saved) return 'Ti chiami ' + saved + '.';
      if (memoryRead) return 'Non mi hai ancora detto come ti chiami.';
    }
    if (tool === 'compagnia' && companionGreeting(q)) return out;
    var parts = out.match(/[\s\S]+?(?:[.!?]+(?:\s+|$)|$)/g) || [];
    var removed = false;
    while (parts.length > 1 && /\?\s*$/.test(parts[parts.length - 1])) {
      parts.pop();
      removed = true;
    }
    if (removed) {
      var trimmed = parts.join('').trim();
      if (trimmed) out = trimmed;
    }
    return out;
  }

  async function ask(text, spoken) {
    if (busy) return;
    var attApi = window.AltraviaAttachments;
    var pendingFiles = attApi ? attApi.getPending() : [];
    text = String(text || '').trim();
    if (!text && !pendingFiles.length) { input.focus(); return; }
    if (attApi && pendingFiles.length) attApi.clear();
    var displayText = text || (pendingFiles.some(function (f) { return f.isImage; }) ? 'Cosa vedi in questa foto?' : 'Leggi e riassumi questi file.');
    if (window.AltraviaStorico) window.AltraviaStorico.accountChanged();
    var requestEpoch = privateEpoch;
    var selectedAtSend = window._altraviaOneShotTool || (window.AltraviaStrumenti && window.AltraviaStrumenti.getTool()) || null;
    if (window.AltraviaMic) window.AltraviaMic.cancel();
    busy = true;
    var V = window.AltraviaVoice;
    var vs = V ? V.begin(displayText, spoken === true) : null;
    send.disabled = true;
    examples.hidden = true;
    btnNew.hidden = false;
    addUser(text, pendingFiles);
    input.value = '';
    autosize();
    var P = window.AltraviaPromemoria;
    var parsedRem = (!pendingFiles.length && P) ? P.parse(text) : null;
    if (parsedRem) {
      try {
        if (window.AltraviaSession) await window.AltraviaSession.ensure();
        var logged = !!(session && session.access_token);
        var savedRem = parsedRem;
        if (logged) {
          var rRem = await apiCall('/notes', 'POST', {
            content: parsedRem.content,
            remindOn: parsedRem.remindOn,
            remindAt: parsedRem.remindAt,
            isAlarm: parsedRem.isAlarm
          });
          if (rRem.ok && rRem.data && rRem.data.note) savedRem = rRem.data.note;
        } else {
          savedRem = P.addLocal(parsedRem);
        }
        var dRem = document.createElement('div');
        dRem.className = 'msg bot';
        var nodeRem = P.createConfirmationNode(savedRem, {
          loggedIn: logged,
          apiCall: apiCall,
          onOpenMine: function () {
            if (!session || !session.access_token) { openDlg(dlgLogin); return; }
            openMine();
            var tabBtn = document.querySelector('#dlg-mine .tab[data-tab="notes"]');
            if (tabBtn) tabBtn.click();
          }
        });
        dRem.appendChild(nodeRem);
        chat.appendChild(dRem);
        scrollDown();
        var spokenConfirm = (parsedRem.isAlarm ? 'Perfetto, sveglia impostata ' : 'Perfetto, ti ricorderò ') +
          P.formatWhen(parsedRem.remindAt) + (parsedRem.isAlarm ? '.' : ': ' + parsedRem.content + '.');
        if (V && vs && spoken === true && V.speak) {
          try { V.speak(spokenConfirm, vs); } catch (_) {}
        }
      } catch (_) {
        addError('Non riesco a salvare il promemoria adesso. Riprova tra poco.');
      } finally {
        busy = false;
        send.disabled = false;
        input.focus();
      }
      return;
    }
    var w = addWaiting();
    var ctrl = new AbortController();
    var interrupted = false;
    var partialAnswer = '';
    var cancelAsk = function () { interrupted = true; ctrl.abort(); };
    var keptInterrupted = false;
    function keepInterrupted() {
      if (keptInterrupted) return;
      keptInterrupted = true;
      if (!partialAnswer.trim()) return;
      addBot({ reply: partialAnswer.trim() }, text);
      history.push({ role: 'user', text: text });
      history.push({ role: 'assistant', text: partialAnswer.trim() });
    }
    activeCancel = cancelAsk;
    var timer = setTimeout(function () { ctrl.abort(); }, 75000);
    try {
      if (window.AltraviaSession) await window.AltraviaSession.ensure();
      if (requestEpoch !== privateEpoch) return;
      var curTool = selectedAtSend || window._altraviaOneShotTool || (window.AltraviaStrumenti && window.AltraviaStrumenti.getTool()) || null;
      window._altraviaOneShotTool = null;
      var payload = { message: text, history: history.slice(-6), deviceId: deviceId(), conversationId: conversationId, documentId: activeDoc ? activeDoc.id : undefined, stream: true };
      if (curTool) payload.tool = curTool;
      var isSpoken = spoken === true || !!(window.AltraviaTalk && window.AltraviaTalk.isOpen && window.AltraviaTalk.isOpen());
      if (isSpoken) payload.spoken = true;
      payload.lang = window.AltraviaRequestLang ? window.AltraviaRequestLang() : 'it';
      if (pendingFiles.length) payload.attachments = pendingFiles.map(function (f) { return { name: f.name, type: f.type, data: f.data }; });
      var requestBody = JSON.stringify(payload);
      var usedToken = session && session.access_token;
      var sendQuestion = function () {
        usedToken = session && session.access_token;
        return fetch(API, {
          method: 'POST',
          headers: Object.assign({ 'Content-Type': 'application/json' }, usedToken ? { Authorization: 'Bearer ' + usedToken } : {}),
          body: requestBody,
          signal: ctrl.signal
        });
      };
      var res = await sendQuestion();
      if (res.status === 401 && usedToken && window.AltraviaSession && await window.AltraviaSession.refresh(usedToken)) res = await sendQuestion();
      var data = null;
      var shown = '';
      var mayReplace = false;
      var streaming = res.ok && /text\/event-stream/i.test(res.headers.get('content-type') || '') && res.body && res.body.getReader;
      if (streaming) {
        var liveEl = null;
        var showLive = function () {
          if (!liveEl) {
            w.stop(); w.el.remove();
            liveEl = document.createElement('div');
            liveEl.className = 'msg bot';
            chat.appendChild(liveEl);
          }
          liveEl.innerHTML = renderText(shown);
        };
        var handleEvent = function (block) {
          if (requestEpoch !== privateEpoch || interrupted) return;
          var event = 'message', lines = [];
          block.split(/\r?\n/).forEach(function (line) {
            if (line.indexOf('event:') === 0) event = line.slice(6).trim();
            else if (line.indexOf('data:') === 0) lines.push(line.slice(5).replace(/^ /, ''));
          });
          if (!lines.length) return;
          var d;
          try { d = JSON.parse(lines.join('\n')); } catch (_) { return; }
          if (event === 'start' && d && typeof d.mayReplace === 'boolean') {
            mayReplace = d.mayReplace;
            if (V && V.setLanguage && d.language) V.setLanguage(vs, d.language);
          } else if (event === 'delta' && d.text) {
            shown += d.text; partialAnswer = shown; showLive();
            if (V && !mayReplace && curTool !== 'compagnia' && curTool !== 'medicine' && !introducesSelf(text)) V.append(vs, d.text);
          } else if (event === 'replace' && typeof d.text === 'string') {
            shown = d.text; partialAnswer = shown; showLive();
            if (V && !mayReplace && curTool !== 'compagnia' && curTool !== 'medicine' && !introducesSelf(text)) V.correct(vs, d.text);
          } else if (event === 'done' || event === 'error') {
            data = d;
          }
        };
        var reader = res.body.getReader();
        var decoder = new TextDecoder();
        var buffer = '';
        try {
          while (true) {
            var chunk = await reader.read();
            if (chunk.done) break;
            buffer += decoder.decode(chunk.value, { stream: true });
            var sep;
            while ((sep = /\r?\n\r?\n/.exec(buffer)) !== null) {
              var block = buffer.slice(0, sep.index);
              buffer = buffer.slice(sep.index + sep[0].length);
              handleEvent(block);
            }
          }
          buffer += decoder.decode();
          if (buffer.trim()) handleEvent(buffer);
        } finally {
          if (liveEl) liveEl.remove();
        }
      } else {
        try { data = await res.json(); } catch (_) { data = null; }
      }
      w.stop();
      w.el.remove();
      if (requestEpoch !== privateEpoch) return;
      if (interrupted) { keepInterrupted(); return; }
      if (res.ok && data && data.ok && data.reply) {
        data.reply = await polishCompanion(data.reply, text, curTool, payload.lang);
        if (requestEpoch !== privateEpoch) return;
        if (V) V.finish(vs, data.reply);
        addBot(data, text);
        history.push({ role: 'user', text: text });
        history.push({ role: 'assistant', text: data.reply });
        if (data.conversationId) conversationId = data.conversationId;
        if (window.AltraviaPiani) window.AltraviaPiani.refresh();
      } else if (res.status === 401 && data && data.error && data.error.code === 'login_required') {
        addError((data.error.message) || 'Accedi con la tua email per usare Altravì.');
        openDlg(dlgLogin);
      } else if (res.status === 402 || (data && data.error && /^plan_/.test(String(data.error.code || '')))) {
        if (V) V.fail(vs);
        if (window.AltraviaPiani) window.AltraviaPiani.showLimit(data && data.error);
        addError((data && data.error && data.error.message) || 'Hai usato tutto il limite di questa settimana.');
      } else if (res.status === 404) {
        if (V) V.fail(vs);
        addError('Altravì non è ancora attiva. Riprova più tardi.');
      } else {
        if (V) V.fail(vs);
        addError((data && data.error && data.error.message) || 'Altravì non riesce a rispondere in questo momento. Riprova tra qualche minuto.');
      }
    } catch (err) {
      if (interrupted && requestEpoch === privateEpoch) {
        w.stop();
        w.el.remove();
        keepInterrupted();
        return;
      }
      if (V) V.fail(vs);
      w.stop();
      w.el.remove();
      addError(err && err.name === 'AbortError' ? 'Altravì ci sta mettendo troppo tempo. Riprova tra poco.' : (navigator.onLine === false ? 'Non riesco a collegarmi ad Altravì. Controlla la connessione e riprova.' : 'Altravì non è disponibile in questo momento. Riprova più tardi.'));
    } finally {
      clearTimeout(timer);
      if (activeCancel === cancelAsk) activeCancel = null;
      if (requestEpoch !== privateEpoch) {
        if (typeof w !== 'undefined') { w.stop(); w.el.remove(); }
        if (V) V.reset();
        chat.innerHTML = '';
        history = [];
        conversationId = null;
        examples.hidden = false;
        btnNew.hidden = true;
      }
      busy = false;
      send.disabled = false;
      if (window.AltraviaStorico) window.AltraviaStorico.answered();
    }
  }


  /* ---------- Accesso e spazio privato ---------- */
  var BASE = API.replace(/\/(ask)?$/, '');
  var session = null;
  try { session = JSON.parse(localStorage.getItem('altravia_session') || 'null'); } catch (_) { session = null; }
  var activeDoc = null;
  var conversationId = null;
  var btnAccount = document.getElementById('btn-account');
  var dlgLogin = document.getElementById('dlg-login');
  var dlgMine = document.getElementById('dlg-mine');
  var dlgPrivacy = document.getElementById('dlg-privacy');
  var docBanner = document.getElementById('doc-banner');

  var refreshPromise = null;
  function sameSession(a, b) {
    if (!a || !b) return a === b;
    return a.access_token === b.access_token && a.refresh_token === b.refresh_token;
  }
  function syncSession() {
    try {
      var raw = localStorage.getItem('altravia_session');
      var stored = raw ? JSON.parse(raw) : null;
      session = stored;
      updateAccountButton();
    } catch (_) {}
  }
  function saveSession(s) {
    session = s;
    try { if (s) localStorage.setItem('altravia_session', JSON.stringify(s)); else localStorage.removeItem('altravia_session'); } catch (_) {}
    updateAccountButton();
  }
  function updateAccountButton() {
    btnAccount.textContent = session && session.access_token ? 'Le mie cose' : 'Accedi';
    if (window.AltraviaStorico) window.AltraviaStorico.accountChanged();
  }
  updateAccountButton();

  // Solo l'account amministratore resta collegato finché non esce volontariamente.
  function keepsSessionForever(s) {
    if (!s) return false;
    var email = s.email || '';
    try {
      var part = String(s.access_token || '').split('.')[1];
      if (part) {
        part = part.replace(/-/g, '+').replace(/_/g, '/');
        while (part.length % 4) part += '=';
        var payload = JSON.parse(atob(part));
        if (payload && payload.email) email = payload.email;
      }
    } catch (_) {}
    return String(email).trim().toLowerCase() === 'gheocapaula1000@gmail.com';
  }
  function persistOwnerSession(s) {
    if (!keepsSessionForever(s)) return;
    try {
      if (navigator.storage && navigator.storage.persist) {
        var p = navigator.storage.persist();
        if (p && p.catch) p.catch(function () {});
      }
    } catch (_) {}
  }

  function expiresSoon(s) {
    try {
      var part = s.access_token.split('.')[1];
      if (!part) return true;
      part = part.replace(/-/g, '+').replace(/_/g, '/');
      while (part.length % 4) part += '=';
      var payload = JSON.parse(atob(part));
      return !payload.exp || payload.exp * 1000 - Date.now() < 5 * 60 * 1000;
    } catch (_) { return true; }
  }

  function refreshAccess(force, usedToken) {
    if (refreshPromise) return refreshPromise;
    var run = async function () {
      syncSessionSafely();
      var before = session;
      if (!before || !before.refresh_token) return false;
      if (usedToken && before.access_token !== usedToken) return true;
      if (!force && !expiresSoon(before)) return true;
      var controller = new AbortController();
      var timeout = setTimeout(function () { controller.abort(); }, 12000);
      try {
        var rr = await fetch(BASE + '/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: before.refresh_token }),
          signal: controller.signal
        });
        var rd = null;
        try { rd = await rr.json(); } catch (_) {}
        syncSessionSafely();
        // Un'altra scheda può avere già rinnovato l'accesso, oppure la persona è uscita.
        if (!sameSession(session, before)) return !!(session && session.access_token);
        if (rr.ok && rd && rd.access_token) {
          saveSession({
            access_token: rd.access_token,
            refresh_token: rd.refresh_token || before.refresh_token,
            email: before.email
          });
          return true;
        }
        var code = rd && rd.error && rd.error.code;
        var invalid = (rr.status === 400 || rr.status === 401 || rr.status === 403) &&
          ['expired', 'invalid_refresh_token', 'refresh_token_not_found', 'refresh_token_already_used', 'session_not_found', 'session_expired'].indexOf(code) >= 0;
        // Errori temporanei o rinnovi sovrapposti non devono scollegare l'amministratore.
        // Il controllo successivo riproverà con la sessione salvata.
        if (invalid && !keepsSessionForever(before)) saveSession(null);
      } catch (_) {
        // Senza connessione l'accesso rimane salvato.
      } finally {
        clearTimeout(timeout);
      }
      return false;
    };
    var locked = function () {
      if (navigator.locks && navigator.locks.request) return navigator.locks.request('altravia-session-refresh', run);
      return run();
    };
    refreshPromise = Promise.resolve().then(function () {
      try {
        // Nessuna richiesta di rinnovo se la persona non ha mai fatto accesso e non c'è niente di salvato.
        syncSessionSafely();
        if (!session || !session.refresh_token) return false;
        if (!force && !expiresSoon(session)) return true;
        return locked();
      } catch (_) { return false; }
    }).catch(function () { return false; }).finally(function () { refreshPromise = null; });
    return refreshPromise;
  }
  function syncSessionSafely() { syncSession(); }

  async function apiCall(path, method, body, retry) {
    if (path !== '/login' && path !== '/verify') await refreshAccess(false);
    var headers = { 'Content-Type': 'application/json' };
    var used = session && session.access_token;
    if (used) headers.Authorization = 'Bearer ' + used;
    var res = await fetch(BASE + path, { method: method || 'GET', headers: headers, body: body ? JSON.stringify(body) : undefined });
    if (res.status === 401 && session && session.refresh_token && !retry && path !== '/login' && path !== '/verify') {
      if (await refreshAccess(true, used)) return apiCall(path, method, body, true);
    }
    var data = null; try { data = await res.json(); } catch (_) {}
    return { ok: res.ok, status: res.status, data: data || {} };
  }

  window.AltraviaSession = {
    ensure: function () { return refreshAccess(false); },
    refresh: function (used) { return refreshAccess(true, used); },
    get: function () { return session; }
  };
  function checkSession() {
    if (document.visibilityState !== 'hidden') refreshAccess(false);
  }
  document.addEventListener('visibilitychange', checkSession);
  window.addEventListener('pageshow', checkSession);
  window.addEventListener('online', checkSession);
  window.addEventListener('storage', function (e) {
    if (e.key === 'altravia_session' || e.key === null) syncSession();
  });
  setInterval(checkSession, 60 * 1000);
  persistOwnerSession(session);
  checkSession();

  function openDlg(d) { if (d.showModal) d.showModal(); else d.setAttribute('open', ''); }
  function closeDlg(d) { if (d.close) d.close(); else d.removeAttribute('open'); }
  Array.prototype.forEach.call(document.querySelectorAll('[data-close]'), function (b) { b.addEventListener('click', function () { closeDlg(document.getElementById(b.getAttribute('data-close'))); }); });
  document.getElementById('btn-privacy').addEventListener('click', function () { openDlg(dlgPrivacy); });

  btnAccount.addEventListener('click', function () {
    if (session && session.access_token) { openMine(); } else { document.getElementById('login-msg').textContent = ''; openDlg(dlgLogin); }
  });

  var loginEmail = document.getElementById('login-email');
  var loginCode = document.getElementById('login-code');
  var loginMsg = document.getElementById('login-msg');
  async function sendCode() {
    var email = loginEmail.value.trim();
    if (!email) { loginMsg.textContent = 'Scrivi la tua email.'; return; }
    loginMsg.textContent = 'Sto mandando il codice…';
    var r = await apiCall('/login', 'POST', { email: email, source: 'ia' });
    if (r.ok) { document.getElementById('login-step-email').hidden = true; document.getElementById('login-step-code').hidden = false; loginMsg.textContent = 'Ti abbiamo mandato un’email con un codice. Scrivilo qui sotto.'; loginCode.focus(); }
    else loginMsg.textContent = (r.data.error && r.data.error.message) || (r.status === 404 ? 'L\'accesso non è ancora attivo.' : 'Non riesco a mandare il codice adesso.');
  }
  document.getElementById('btn-send-code').addEventListener('click', sendCode);
  document.getElementById('btn-resend').addEventListener('click', sendCode);
  document.getElementById('btn-verify').addEventListener('click', async function () {
    loginMsg.textContent = 'Controllo il codice…';
    var r = await apiCall('/verify', 'POST', { email: loginEmail.value.trim(), code: String(loginCode.value || '').replace(/[^0-9]/g, '') });
    if (r.ok && r.data.access_token) {
      saveSession({ access_token: r.data.access_token, refresh_token: r.data.refresh_token, email: r.data.email });
      persistOwnerSession(session);
      loginCode.value = '';
      document.getElementById('login-step-email').hidden = false; document.getElementById('login-step-code').hidden = true;
      closeDlg(dlgLogin); openMine();
    } else loginMsg.textContent = (r.data.error && r.data.error.message) || 'Il codice non è giusto o è scaduto.';
  });

  function fmtDate(s) { try { return new Date(s).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (_) { return ''; } }

  async function openMine() {
    document.getElementById('mine-email').textContent = session && session.email ? 'Accesso effettuato come ' + session.email : '';
    document.getElementById('mine-msg').textContent = '';
    openDlg(dlgMine);
    loadHistory(); loadDocs(); loadNotes();
  }

  Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (t) {
    t.addEventListener('click', function () {
      Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (x) { x.setAttribute('aria-selected', x === t ? 'true' : 'false'); });
      ['history', 'docs', 'notes'].forEach(function (n) { document.getElementById('tab-' + n).hidden = n !== t.getAttribute('data-tab'); });
    });
  });

  async function loadHistory() {
    var box = document.getElementById('history-list');
    box.innerHTML = '<p class="muted">Carico…</p>';
    var r = await apiCall('/history');
    if (!r.ok) { box.innerHTML = '<p class="muted">Non riesco a leggere le conversazioni adesso.</p>'; return; }
    var msgs = r.data.messages || [];
    if (!msgs.length) { box.innerHTML = '<p class="muted">Non hai ancora conversazioni salvate.</p>'; return; }
    box.innerHTML = '';
    msgs.forEach(function (m) {
      var d = document.createElement('div'); d.className = 'item';
      var who = m.role === 'user' ? 'Tu' : 'Altravì';
      d.innerHTML = '<div class="meta">' + who + ' · ' + esc(fmtDate(m.created_at)) + '</div><div class="txt"></div>';
      d.querySelector('.txt').textContent = m.content;
      box.appendChild(d);
    });
  }
  document.getElementById('btn-clear-history').addEventListener('click', async function () {
    if (!confirm('Vuoi cancellare tutte le tue conversazioni salvate?')) return;
    var r = await apiCall('/history', 'DELETE');
    document.getElementById('mine-msg').textContent = r.ok ? 'Conversazioni cancellate.' : 'Non riesco a cancellare adesso.';
    if (r.ok && window.AltraviaStorico) window.AltraviaStorico.cleared();
    loadHistory();
  });

  var docsCache = [];
  async function loadDocs() {
    var box = document.getElementById('docs-list');
    box.innerHTML = '<p class="muted">Carico…</p>';
    var r = await apiCall('/documents');
    if (!r.ok) { box.innerHTML = '<p class="muted">Non riesco a leggere i documenti adesso.</p>'; return; }
    docsCache = r.data.documents || [];
    if (!docsCache.length) { box.innerHTML = '<p class="muted">Non hai ancora documenti salvati.</p>'; return; }
    box.innerHTML = '';
    docsCache.forEach(function (doc) {
      var d = document.createElement('div'); d.className = 'item';
      d.innerHTML = '<strong></strong><div class="meta">' + esc(fmtDate(doc.created_at)) + '</div><div class="row"><button type="button" class="usa">Fai una domanda su questo</button><button type="button" class="del">Cancella</button></div>';
      d.querySelector('strong').textContent = doc.title;
      d.querySelector('.usa').addEventListener('click', function () { setActiveDoc(doc); closeDlg(dlgMine); input.focus(); });
      d.querySelector('.del').addEventListener('click', async function () { if (!confirm('Vuoi cancellare questo documento?')) return; await apiCall('/documents?id=' + encodeURIComponent(doc.id), 'DELETE'); if (activeDoc && activeDoc.id === doc.id) setActiveDoc(null); loadDocs(); });
      box.appendChild(d);
    });
  }
  document.getElementById('doc-file').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0]; if (!f) return;
    if (f.size > 200000) { document.getElementById('mine-msg').textContent = 'Il file è troppo grande. Massimo 200 KB.'; return; }
    var rd = new FileReader();
    rd.onload = function () { document.getElementById('doc-content').value = String(rd.result || '').slice(0, 20000); if (!document.getElementById('doc-title').value) document.getElementById('doc-title').value = f.name.replace(/\.txt$/i, ''); };
    rd.readAsText(f);
    var nm = document.getElementById('doc-file-name'); if (nm) nm.textContent = 'File scelto: ' + f.name;
  });
  document.getElementById('btn-add-doc').addEventListener('click', async function () {
    var content = document.getElementById('doc-content').value.trim();
    if (!content) { document.getElementById('mine-msg').textContent = 'Incolla il testo o carica un file.'; return; }
    var r = await apiCall('/documents', 'POST', { title: document.getElementById('doc-title').value.trim(), content: content });
    document.getElementById('mine-msg').textContent = r.ok ? 'Documento salvato.' : ((r.data.error && r.data.error.message) || 'Non riesco a salvare adesso.');
    if (r.ok) { document.getElementById('doc-content').value = ''; document.getElementById('doc-title').value = ''; loadDocs(); }
  });

  function setActiveDoc(doc) {
    activeDoc = doc;
    docBanner.hidden = !doc;
    if (doc) document.getElementById('doc-banner-text').textContent = '📄 Domande sul documento: ' + doc.title;
  }
  document.getElementById('doc-banner-clear').addEventListener('click', function () { setActiveDoc(null); });

  async function loadNotes() {
    var box = document.getElementById('notes-list');
    box.innerHTML = '<p class="muted">Carico…</p>';
    var r = await apiCall('/notes');
    if (!r.ok) { box.innerHTML = '<p class="muted">Non riesco a leggere le note adesso.</p>'; return; }
    var notes = r.data.notes || [];
    if (!notes.length) { box.innerHTML = '<p class="muted">Non hai ancora note o promemoria.</p>'; return; }
    var P = window.AltraviaPromemoria;
    box.innerHTML = '';
    notes.forEach(function (n) {
      var d = document.createElement('div'); d.className = 'item' + (n.done ? ' done' : '');
      var whenTxt = P ? P.formatWhen(n.remind_at, n.remind_on) : (n.remind_on || '');
      var prefix = n.remind_at || n.remind_on ? (n.is_alarm ? '⏰ Sveglia: ' : '🔔 Promemoria: ') : '';
      d.innerHTML = '<div class="txt"></div>' +
        (whenTxt ? '<div class="meta">' + esc(prefix + whenTxt) + '</div>' : '') +
        '<div class="row">' +
        '<button type="button" class="edit">Modifica</button>' +
        (n.remind_at || n.remind_on ? '<button type="button" class="ics">📅 Calendario</button>' : '') +
        '<button type="button" class="fatto">' + (n.done ? 'Da fare' : 'Fatto') + '</button>' +
        '<button type="button" class="del">Cancella</button>' +
        '</div>';
      d.querySelector('.txt').textContent = n.content;
      var bIcs = d.querySelector('.ics');
      if (bIcs && P) bIcs.addEventListener('click', function () { P.downloadIcs(n); });
      d.querySelector('.edit').addEventListener('click', function () {
        if (d.querySelector('.note-edit-form')) return;
        var f = document.createElement('div');
        f.className = 'note-edit-form';
        f.innerHTML = '<input type="text" class="ne-txt" maxlength="2000" />' +
          '<input type="datetime-local" class="ne-dt" />' +
          '<div class="row"><button type="button" class="ne-save">Salva</button><button type="button" class="ne-cancel">Annulla</button></div>';
        f.querySelector('.ne-txt').value = n.content || '';
        f.querySelector('.ne-dt').value = P ? P.toLocalInput(n.remind_at || (n.remind_on ? n.remind_on + 'T09:00:00' : '')) : '';
        f.querySelector('.ne-cancel').addEventListener('click', function () { f.remove(); });
        f.querySelector('.ne-save').addEventListener('click', async function () {
          var txt = f.querySelector('.ne-txt').value.trim();
          var dtVal = f.querySelector('.ne-dt').value;
          if (!txt) return;
          var iso = dtVal ? new Date(dtVal).toISOString() : null;
          await apiCall('/notes', 'PATCH', { id: n.id, content: txt, remindAt: iso });
          loadNotes();
        });
        d.appendChild(f);
      });
      d.querySelector('.fatto').addEventListener('click', async function () { await apiCall('/notes', 'PATCH', { id: n.id, done: !n.done }); loadNotes(); });
      d.querySelector('.del').addEventListener('click', async function () { await apiCall('/notes?id=' + encodeURIComponent(n.id), 'DELETE'); loadNotes(); });
      box.appendChild(d);
    });
  }
  document.getElementById('btn-add-note').addEventListener('click', async function () {
    var content = document.getElementById('note-content').value.trim();
    if (!content) { document.getElementById('mine-msg').textContent = 'Scrivi la nota prima di salvarla.'; return; }
    var dtEl = document.getElementById('note-datetime');
    var dtVal = dtEl ? dtEl.value : '';
    var remindAt = dtVal ? new Date(dtVal).toISOString() : null;
    var remindOn = dtVal ? dtVal.slice(0, 10) : null;
    var r = await apiCall('/notes', 'POST', { content: content, remindOn: remindOn, remindAt: remindAt });
    document.getElementById('mine-msg').textContent = r.ok ? (remindAt ? 'Promemoria salvato.' : 'Nota salvata.') : ((r.data.error && r.data.error.message) || 'Non riesco a salvare adesso.');
    if (r.ok) { document.getElementById('note-content').value = ''; if (dtEl) dtEl.value = ''; loadNotes(); }
  });
  if (window.AltraviaPromemoria) {
    window.AltraviaPromemoria.startWatcher(function () { return session; }, apiCall, loadNotes);
  }

  document.getElementById('btn-delete-all').addEventListener('click', async function () {
    if (!confirm('Vuoi cancellare per sempre le tue conversazioni, i documenti, le note e il tuo accesso?')) return;
    var r = await apiCall('/delete-my-data', 'POST', { confirm: 'CANCELLA' });
    if (r.ok) { saveSession(null); setActiveDoc(null); closeDlg(dlgMine); addError(r.data.message || 'Ho cancellato tutti i tuoi dati.'); }
    else document.getElementById('mine-msg').textContent = (r.data.error && r.data.error.message) || 'Non riesco a cancellare adesso.';
  });
  document.getElementById('btn-logout').addEventListener('click', function () { saveSession(null); setActiveDoc(null); closeDlg(dlgMine); location.replace('/'); });

  window.AltraviaAsk = ask;
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var spoken = !!(window.AltraviaMic && window.AltraviaMic.active());
    ask(input.value, spoken);
  });
  if (window.AltraviaMic) window.AltraviaMic.onSubmit(function (text) { ask(text, true); });

  Array.prototype.forEach.call(document.querySelectorAll('.chip'), function (c) {
    c.addEventListener('click', function () { ask(c.textContent); });
  });

  btnNew.addEventListener('click', function () {
    if (window.AltraviaMic) window.AltraviaMic.cancel();
    if (window.AltraviaVoice) window.AltraviaVoice.reset();
    chat.innerHTML = '';
    history = [];
    conversationId = null;
    examples.hidden = false;
    btnNew.hidden = true;
    input.focus();
  });

  /* Collegamento con la colonna delle conversazioni. */
  function personId() {
    if (!session || !session.access_token) return '';
    try {
      var part = session.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      while (part.length % 4) part += '=';
      var payload = JSON.parse(atob(part));
      if (payload.sub) return 'u:' + payload.sub;
    } catch (_) {}
    return session.email ? 'e:' + session.email : 't:' + session.access_token;
  }
  function clearConversation() {
    if (window.AltraviaMic) window.AltraviaMic.cancel();
    if (window.AltraviaVoice) window.AltraviaVoice.reset();
    chat.innerHTML = '';
    history = [];
    conversationId = null;
    input.value = '';
    autosize();
  }
  window.AltraviaConversazioni = {
    owner: personId,
    session: function () { return session; },
    current: function () { return conversationId; },
    busy: function () { return busy; },
    api: function (path) {
      // Le conversazioni si leggono soltanto con l'accesso della persona.
      var who = personId();
      return (async function () {
        await refreshAccess(false);
        if (!who || personId() !== who) return { ok: false, status: 401, data: {} };
        var r = await apiCall(path);
        if (personId() !== who) return { ok: false, status: 401, data: {} };
        return r;
      })();
    },
    login: function () {
      document.getElementById('login-msg').textContent = '';
      openDlg(dlgLogin);
    },
    focus: function () { input.focus(); },
    clearPrivate: function () {
      privateEpoch++;
      clearConversation();
      setActiveDoc(null);
      activeConversationCleared();
      ['history-list','docs-list','notes-list'].forEach(function (id) { document.getElementById(id).innerHTML = ''; });
      docsCache = [];
    },
    open: function (c) {
      clearConversation();
      setActiveDoc(null);
      conversationId = c.id;
      var question = '';
      var labels = { alta: 'Sicura', media: 'Abbastanza sicura', bassa: 'Da verificare' };
      c.messages.forEach(function (m) {
        if (m.role === 'user') {
          question = m.content;
          addUser(m.content);
        } else {
          var data = { reply: m.content, confidence: m.confidence, confidenceLabel: labels[m.confidence] || '', sources: m.sources };
          addBot(data, question);
          if (!m.confidence) {
            var badge = chat.lastElementChild.querySelector('.sicura');
            if (badge) badge.remove();
          }
        }
        history.push({ role: m.role, text: m.content.slice(0, 1500) });
      });
      examples.hidden = true;
      btnNew.hidden = false;
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };
  function activeConversationCleared() {
    examples.hidden = false;
    btnNew.hidden = true;
    document.getElementById('mine-email').textContent = session && session.email ? 'Accesso effettuato come ' + session.email : '';
    if (!session) closeDlg(dlgMine);
  }

  // Arrivo dal pulsante dell'email: il dato di accesso resta nel frammento,
  // viene tolto subito dall'indirizzo e non viene salvato nella cache.
  async function handleEmailLogin() {
    var hash = String(location.hash || '').replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    var linkToken = params.get('altravi_token');
    var access = params.get('access_token');
    var error = params.get('error') || params.get('error_code');
    if (!linkToken && !access && !(error && (params.has('error_description') || params.has('error_code')))) return;
    try { window.history.replaceState(null, '', location.pathname + location.search); } catch (_) {}

    function failed(message) {
      // Un vecchio link email non interrompe un accesso amministratore già attivo.
      syncSessionSafely();
      if (session && session.access_token && keepsSessionForever(session)) return;
      document.getElementById('login-step-email').hidden = false;
      document.getElementById('login-step-code').hidden = true;
      loginMsg.textContent = message || 'Questo link è già stato usato o è scaduto. Chiedi un nuovo codice.';
      if (!dlgLogin.open) openDlg(dlgLogin);
    }
    try {
      if (error) { failed(''); return; }
      if (linkToken) {
        var r = await apiCall('/verify', 'POST', { token_hash: linkToken, type: params.get('type') || 'magiclink' });
        if (!r.ok || !r.data.access_token) {
          failed(r.data.error && r.data.error.message);
          return;
        }
        saveSession({ access_token: r.data.access_token, refresh_token: r.data.refresh_token || '', email: r.data.email || '' });
        persistOwnerSession(session);
      } else {
        var me = await fetch(BASE + '/me', { headers: { Authorization: 'Bearer ' + access } });
        var d = await me.json().catch(function () { return {}; });
        if (!me.ok || !d.ok) { failed(''); return; }
        saveSession({ access_token: access, refresh_token: params.get('refresh_token') || '', email: d.email || '' });
        persistOwnerSession(session);
      }
      closeDlg(dlgLogin);
      openMine();
    } catch (_) {
      failed('Non riesco a completare l’accesso adesso. Controlla la connessione e chiedi un nuovo codice.');
    }
  }
  window.addEventListener('hashchange', handleEmailLogin);
  handleEmailLogin();

})();
