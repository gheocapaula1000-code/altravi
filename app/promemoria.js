(function () {
  'use strict';

  var LOCAL_KEY = 'altravia_local_reminders';
  var ASKED_KEY = 'altravia_push_asked_once';

  var MONTHS = {
    gennaio: 0, febbraio: 1, marzo: 2, aprile: 3, maggio: 4, giugno: 5,
    luglio: 6, agosto: 7, settembre: 8, ottobre: 9, novembre: 10, dicembre: 11
  };
  var WEEKDAYS = {
    domenica: 0, 'lunedì': 1, lunedi: 1, 'martedì': 2, martedi: 2,
    'mercoledì': 3, mercoledi: 3, 'giovedì': 4, giovedi: 4,
    'venerdì': 5, venerdi: 5, sabato: 6
  };
  var NUM_WORDS = {
    un: 1, uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5,
    sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, undici: 11, dodici: 12,
    quindici: 15, venti: 20, trenta: 30, quarantacinque: 45
  };

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function urlB64ToUint8(b64) {
    var pad = '='.repeat((4 - (b64.length % 4)) % 4);
    var raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  function isIos() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent || '');
  }
  function isStandalone() {
    return !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || !!navigator.standalone;
  }

  function numVal(tok) {
    if (!tok) return null;
    var t = String(tok).toLowerCase().trim();
    if (/^\d+$/.test(t)) return parseInt(t, 10);
    return NUM_WORDS[t] || null;
  }

  /**
   * Analizza frasi vocali o scritte in italiano come:
   * - «Ricordami domani alle 9 di chiamare il dottore»
   * - «Svegliami tra 20 minuti»
   * - «Metti una sveglia alle 7:30»
   * - «Ricordami fra un'ora di spegnere il forno»
   */
  function parse(rawText, nowInput) {
    var text = String(rawText || '').trim();
    if (!text || text.length > 350) return null;
    var now = nowInput ? new Date(nowInput.getTime()) : new Date();

    var isAlarm = false;
    var rest = '';
    var m;

    if ((m = text.match(/^(?:svegliami|imposta(?:mi)?\s+(?:una\s+)?sveglia|metti(?:mi)?\s+(?:una\s+)?sveglia|sveglia(?:mi)?)(?:\s+|$)(.*)$/i))) {
      isAlarm = true;
      rest = (m[1] || '').trim();
    } else if ((m = text.match(/^(?:ricordami|avvisami|imposta(?:mi)?\s+(?:un\s+)?promemoria|metti(?:mi)?\s+(?:un\s+)?promemoria|crea(?:mi)?\s+(?:un\s+)?promemoria)(?:\s+|$)(.*)$/i))) {
      isAlarm = false;
      rest = (m[1] || '').trim();
    } else {
      return null;
    }

    var target = null;
    var cleaned = rest;

    // 1. Tempo relativo: «tra/fra 20 minuti», «tra un'ora», «tra mezz'ora», «tra un quarto d'ora»
    var rel;
    if ((rel = cleaned.match(/\b(?:tra|fra)\s+mezz['’]?ora\b/i))) {
      target = new Date(now.getTime() + 30 * 60000);
      cleaned = cleaned.replace(rel[0], ' ');
    } else if ((rel = cleaned.match(/\b(?:tra|fra)\s+un\s+quarto\s+d['’]ora\b/i))) {
      target = new Date(now.getTime() + 15 * 60000);
      cleaned = cleaned.replace(rel[0], ' ');
    } else if ((rel = cleaned.match(/\b(?:tra|fra)\s+un['’]ora\b/i))) {
      target = new Date(now.getTime() + 60 * 60000);
      cleaned = cleaned.replace(rel[0], ' ');
    } else if ((rel = cleaned.match(/\b(?:tra|fra)\s+(\d+|un|uno|una|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|undici|dodici|quindici|venti|trenta|quarantacinque)\s+(second[oi]|minut[oi]|or[ae]|giorn[oi])\b/i))) {
      var qty = numVal(rel[1]);
      var unit = rel[2].toLowerCase();
      if (qty && qty > 0) {
        var mult = unit.indexOf('sec') === 0 ? 1000 : (unit.indexOf('min') === 0 ? 60000 : (unit.indexOf('or') === 0 ? 3600000 : 86400000));
        target = new Date(now.getTime() + qty * mult);
        cleaned = cleaned.replace(rel[0], ' ');
      }
    }

    // 2. Data e/o ora assoluta
    if (!target) {
      var d = new Date(now.getTime());
      d.setSeconds(0, 0);
      var hasDay = false;
      var hasTime = false;
      var period = '';

      if (/\bdopodomani\b/i.test(cleaned)) {
        d.setDate(d.getDate() + 2);
        cleaned = cleaned.replace(/\bdopodomani\b/i, ' ');
        hasDay = true;
      } else if (/\bdomani\b/i.test(cleaned)) {
        d.setDate(d.getDate() + 1);
        cleaned = cleaned.replace(/\bdomani\b/i, ' ');
        hasDay = true;
      } else if (/\b(?:oggi|stasera|stamattina|stanotte)\b/i.test(cleaned)) {
        var dm = cleaned.match(/\b(oggi|stasera|stamattina|stanotte)\b/i);
        if (dm) {
          if (/stasera/i.test(dm[1])) period = 'sera';
          if (/stamattina/i.test(dm[1])) period = 'mattina';
          cleaned = cleaned.replace(dm[0], ' ');
          hasDay = true;
        }
      } else {
        var wdM = cleaned.match(/\b(?:di\s+)?(domenica|luned[ìi]|marted[ìi]|mercoled[ìi]|gioved[ìi]|venerd[ìi]|sabato)\b/i);
        if (wdM) {
          var want = WEEKDAYS[wdM[1].toLowerCase()];
          var diff = (want - d.getDay() + 7) % 7;
          if (diff === 0) diff = 7;
          d.setDate(d.getDate() + diff);
          cleaned = cleaned.replace(wdM[0], ' ');
          hasDay = true;
        } else {
          var calM = cleaned.match(/\b(?:il\s+)?(\d{1,2})\s+(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)(?:\s+(\d{4}))?\b/i);
          if (calM) {
            var dayNum = parseInt(calM[1], 10);
            var monIdx = MONTHS[calM[2].toLowerCase()];
            var yr = calM[3] ? parseInt(calM[3], 10) : d.getFullYear();
            d.setFullYear(yr, monIdx, dayNum);
            if (!calM[3] && d.getTime() < now.getTime() - 86400000) d.setFullYear(yr + 1);
            cleaned = cleaned.replace(calM[0], ' ');
            hasDay = true;
          } else {
            var slM = cleaned.match(/\b(?:il\s+)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
            if (slM) {
              var dn = parseInt(slM[1], 10);
              var mn = parseInt(slM[2], 10) - 1;
              var y2 = slM[3] ? (slM[3].length === 2 ? 2000 + parseInt(slM[3], 10) : parseInt(slM[3], 10)) : d.getFullYear();
              d.setFullYear(y2, mn, dn);
              if (!slM[3] && d.getTime() < now.getTime() - 86400000) d.setFullYear(y2 + 1);
              cleaned = cleaned.replace(slM[0], ' ');
              hasDay = true;
            }
          }
        }
      }

      var perM = cleaned.match(/\b(?:di|del|della)?\s*(mattina|pomeriggio|sera|notte)\b/i);
      if (perM) {
        period = perM[1].toLowerCase();
        cleaned = cleaned.replace(perM[0], ' ');
      }

      var tm;
      if ((tm = cleaned.match(/\b(?:alle|per\s+le|a)\s+(\d{1,2})(?:[:.](\d{2})|\s+e\s+(mezza|un\s+quarto|\d{1,2}))?\b/i))) {
        var hh = parseInt(tm[1], 10);
        var mm = 0;
        if (tm[2]) mm = parseInt(tm[2], 10);
        else if (tm[3]) {
          if (/mezza/i.test(tm[3])) mm = 30;
          else if (/quarto/i.test(tm[3])) mm = 15;
          else mm = parseInt(tm[3], 10) || 0;
        }
        if ((period === 'pomeriggio' || period === 'sera') && hh >= 1 && hh <= 11) hh += 12;
        if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
          d.setHours(hh, mm, 0, 0);
          cleaned = cleaned.replace(tm[0], ' ');
          hasTime = true;
        }
      } else if ((tm = cleaned.match(/\b(?:a\s+)?mezzogiorno\b/i))) {
        d.setHours(12, 0, 0, 0);
        cleaned = cleaned.replace(tm[0], ' ');
        hasTime = true;
      }

      if (!hasDay && !hasTime) return null;
      if (hasDay && !hasTime) {
        if (period === 'sera') d.setHours(20, 0, 0, 0);
        else if (period === 'pomeriggio') d.setHours(15, 0, 0, 0);
        else d.setHours(9, 0, 0, 0);
      }
      if (!hasDay && hasTime && d.getTime() <= now.getTime()) {
        d.setDate(d.getDate() + 1);
      }
      target = d;
    }

    if (!target || isNaN(target.getTime())) return null;

    var content = cleaned
      .replace(/^\s*(?:per|il|la|di|che|a|alle|,|:|-)+\s+/i, '')
      .replace(/\s+/g, ' ')
      .replace(/[.,;:]+$/, '')
      .trim();
    if (content) content = content.charAt(0).toUpperCase() + content.slice(1);
    else content = isAlarm ? 'Sveglia' : 'Promemoria';

    return {
      content: content,
      remindAt: target.toISOString(),
      remindOn: target.getFullYear() + '-' + pad2(target.getMonth() + 1) + '-' + pad2(target.getDate()),
      isAlarm: isAlarm
    };
  }

  function formatWhen(iso, dateOnly) {
    if (!iso && !dateOnly) return '';
    if (!iso && dateOnly) {
      var d0 = new Date(dateOnly + 'T00:00:00');
      if (isNaN(d0.getTime())) return dateOnly;
      return d0.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
    }
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var now = new Date();
    var todayStr = now.toDateString();
    var tom = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toDateString();
    var hhmm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    if (d.toDateString() === todayStr) return 'oggi alle ' + hhmm;
    if (d.toDateString() === tom) return 'domani alle ' + hhmm;
    return d.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'long' }) + ' alle ' + hhmm;
  }

  function toLocalInput(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + 'T' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function downloadIcs(rem) {
    var start = rem.remind_at || rem.remindAt ? new Date(rem.remind_at || rem.remindAt) : new Date((rem.remind_on || '') + 'T09:00:00');
    if (isNaN(start.getTime())) start = new Date(Date.now() + 3600000);
    var end = new Date(start.getTime() + 15 * 60000);
    function fmtUtc(dt) {
      return dt.getUTCFullYear() + pad2(dt.getUTCMonth() + 1) + pad2(dt.getUTCDate()) + 'T' +
        pad2(dt.getUTCHours()) + pad2(dt.getUTCMinutes()) + pad2(dt.getUTCSeconds()) + 'Z';
    }
    function escIcs(s) {
      return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
    }
    var title = (rem.is_alarm || rem.isAlarm ? '⏰ ' : '🔔 ') + (rem.content || 'Promemoria Altravì');
    var ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Altravi//Promemoria//IT',
      'BEGIN:VEVENT',
      'UID:' + (rem.id || ('rem-' + Date.now())) + '@altravi.com',
      'DTSTAMP:' + fmtUtc(new Date()),
      'DTSTART:' + fmtUtc(start),
      'DTEND:' + fmtUtc(end),
      'SUMMARY:' + escIcs(title),
      'DESCRIPTION:' + escIcs('Promemoria creato con Altravì'),
      'BEGIN:VALARM',
      'TRIGGER:PT0M',
      'ACTION:DISPLAY',
      'DESCRIPTION:' + escIcs(title),
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');
    var blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'promemoria-altravi.ics';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
  }

  async function subscribePush(apiCall) {
    if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      return { ok: false, reason: 'unsupported' };
    }
    var perm = Notification.permission;
    if (perm === 'default') {
      perm = await Notification.requestPermission();
    }
    if (perm !== 'granted') return { ok: false, reason: 'denied' };
    var keyRes = await apiCall('/push/key', 'GET');
    if (!keyRes.ok || !keyRes.data || !keyRes.data.publicKey) return { ok: false, reason: 'key' };
    var reg = await navigator.serviceWorker.ready;
    var sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlB64ToUint8(keyRes.data.publicKey)
      });
    }
    var json = sub.toJSON ? sub.toJSON() : sub;
    var saved = await apiCall('/push/subscribe', 'POST', {
      endpoint: json.endpoint,
      keys: json.keys
    });
    return { ok: !!saved.ok, reason: saved.ok ? 'ok' : 'save' };
  }

  function readLocal() {
    try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]') || []; } catch (_) { return []; }
  }
  function saveLocal(arr) {
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(arr.slice(0, 30))); } catch (_) {}
  }
  function addLocal(rem) {
    var list = readLocal();
    var item = Object.assign({ id: 'local-' + Date.now(), done: false, alert_seen_at: null }, rem);
    list.unshift(item);
    saveLocal(list);
    return item;
  }

  function playGentleChime() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      var ctx = new AC();
      [587.33, 880].forEach(function (freq, idx) {
        var o = ctx.createOscillator();
        var g = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = freq;
        g.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.16);
        g.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + idx * 0.16 + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.16 + 0.45);
        o.connect(g);
        g.connect(ctx.destination);
        o.start(ctx.currentTime + idx * 0.16);
        o.stop(ctx.currentTime + idx * 0.16 + 0.46);
      });
    } catch (_) {}
  }

  function createConfirmationNode(rem, opts) {
    opts = opts || {};
    var wrap = document.createElement('div');
    wrap.className = 'rem-card';

    var when = formatWhen(rem.remind_at || rem.remindAt, rem.remind_on || rem.remindOn);
    var head = document.createElement('div');
    head.className = 'rem-head';
    head.textContent = (rem.is_alarm || rem.isAlarm ? '⏰ Sveglia impostata' : '🔔 Promemoria salvato') + (when ? ' · ' + when : '');
    wrap.appendChild(head);

    var body = document.createElement('div');
    body.className = 'rem-body';
    body.textContent = rem.content || '';
    wrap.appendChild(body);

    var row = document.createElement('div');
    row.className = 'rem-actions';

    var bIcs = document.createElement('button');
    bIcs.type = 'button';
    bIcs.className = 'rem-btn rem-ics';
    bIcs.textContent = '📅 Aggiungi al calendario';
    bIcs.addEventListener('click', function () { downloadIcs(rem); });
    row.appendChild(bIcs);

    if (opts.onOpenMine) {
      var bMine = document.createElement('button');
      bMine.type = 'button';
      bMine.className = 'rem-btn';
      bMine.textContent = 'Le mie cose';
      bMine.addEventListener('click', opts.onOpenMine);
      row.appendChild(bMine);
    }
    wrap.appendChild(row);

    var canPush = ('Notification' in window) && ('serviceWorker' in navigator) && ('PushManager' in window);
    var alreadyAsked = false;
    try { alreadyAsked = localStorage.getItem(ASKED_KEY) === '1'; } catch (_) {}

    if (opts.loggedIn && canPush && Notification.permission === 'default' && !alreadyAsked) {
      var askBox = document.createElement('div');
      askBox.className = 'rem-push-ask';
      var p = document.createElement('p');
      p.textContent = 'Vuoi che ti avvisi anche quando l\u2019app è chiusa? Attiva le notifiche: è gratis e puoi spegnerle quando vuoi.';
      askBox.appendChild(p);
      var aRow = document.createElement('div');
      aRow.className = 'rem-actions';
      var bYes = document.createElement('button');
      bYes.type = 'button';
      bYes.className = 'rem-btn rem-btn-primary';
      bYes.textContent = '🔔 Sì, avvisami';
      var bNo = document.createElement('button');
      bNo.type = 'button';
      bNo.className = 'rem-btn';
      bNo.textContent = 'Non ora';
      var st = document.createElement('div');
      st.className = 'rem-push-status';
      bYes.addEventListener('click', async function () {
        try { localStorage.setItem(ASKED_KEY, '1'); } catch (_) {}
        bYes.disabled = true;
        bYes.textContent = 'Attivo…';
        var r = await subscribePush(opts.apiCall);
        if (r.ok) {
          askBox.innerHTML = '<p class="rem-push-ok">✓ Notifiche attivate: ti avviserò anche ad app chiusa.</p>';
        } else {
          st.textContent = r.reason === 'denied'
            ? 'Notifiche bloccate dal browser: ti avviserò qui appena apri Altravì, oppure usa «Aggiungi al calendario».'
            : 'Non riesco ad attivare le notifiche qui: usa «Aggiungi al calendario» o l\u2019avviso quando apri l\u2019app.';
          bYes.disabled = false;
          bYes.textContent = '🔔 Sì, avvisami';
        }
      });
      bNo.addEventListener('click', function () {
        try { localStorage.setItem(ASKED_KEY, '1'); } catch (_) {}
        askBox.remove();
      });
      aRow.appendChild(bYes);
      aRow.appendChild(bNo);
      askBox.appendChild(aRow);
      askBox.appendChild(st);
      wrap.appendChild(askBox);
    } else if (opts.loggedIn && canPush && Notification.permission === 'granted') {
      // Assicura che la sottoscrizione sia salvata sul server anche in silenzio.
      subscribePush(opts.apiCall).catch(function () {});
    } else if (isIos() && !isStandalone()) {
      var tip = document.createElement('p');
      tip.className = 'rem-tip';
      tip.textContent = 'Su iPhone, per gli avvisi a schermo spento aggiungi Altravì alla schermata Home oppure tocca «Aggiungi al calendario».';
      wrap.appendChild(tip);
    } else if (!opts.loggedIn) {
      var tipLogin = document.createElement('p');
      tipLogin.className = 'rem-tip';
      tipLogin.textContent = 'Salvato su questo dispositivo. Entra gratis con la tua email per ricevere l\u2019avviso anche ad app chiusa.';
      wrap.appendChild(tipLogin);
    }

    return wrap;
  }

  // Avviso in-app di riserva (all'apertura dell'app o mentre è aperta)
  var shownIds = {};
  var alertHost = null;

  function showInAppAlert(rem, onDismiss, onSnooze) {
    if (!rem || shownIds[rem.id]) return;
    shownIds[rem.id] = true;
    playGentleChime();

    if (!alertHost) {
      alertHost = document.createElement('div');
      alertHost.id = 'rem-alert-host';
      alertHost.className = 'rem-alert-host';
      alertHost.setAttribute('role', 'alert');
      document.body.appendChild(alertHost);
    }
    var card = document.createElement('div');
    card.className = 'rem-alert-card';
    card.innerHTML =
      '<div class="rem-alert-title"></div>' +
      '<div class="rem-alert-body"></div>' +
      '<div class="rem-alert-row">' +
      '<button type="button" class="rem-btn rem-btn-primary rem-ok">✓ Ho visto</button>' +
      '<button type="button" class="rem-btn rem-snooze">⏰ +10 min</button>' +
      '</div>';
    card.querySelector('.rem-alert-title').textContent = (rem.is_alarm || rem.isAlarm ? '⏰ Sveglia Altravì' : '🔔 Promemoria Altravì') + ' · ' + formatWhen(rem.remind_at || rem.remindAt);
    card.querySelector('.rem-alert-body').textContent = rem.content || '';
    card.querySelector('.rem-ok').addEventListener('click', async function () {
      card.remove();
      if (onDismiss) await onDismiss(rem);
    });
    card.querySelector('.rem-snooze').addEventListener('click', async function () {
      card.remove();
      delete shownIds[rem.id];
      if (onSnooze) await onSnooze(rem);
    });
    alertHost.appendChild(card);
  }

  function startWatcher(getSession, apiCall, onChanged) {
    var checking = false;
    async function checkDue() {
      if (checking) return;
      checking = true;
      try {
        var now = Date.now();
        // 1. Promemoria locali (utente non loggato)
        var locals = readLocal();
        locals.forEach(function (rem) {
          if (rem.done || rem.alert_seen_at || !rem.remindAt) return;
          var ts = new Date(rem.remindAt).getTime();
          if (!isNaN(ts) && ts <= now) {
            showInAppAlert(rem, function () {
              var arr = readLocal().map(function (x) { return x.id === rem.id ? Object.assign({}, x, { done: true, alert_seen_at: new Date().toISOString() }) : x; });
              saveLocal(arr);
            }, function () {
              var next = new Date(Date.now() + 10 * 60000).toISOString();
              var arr = readLocal().map(function (x) { return x.id === rem.id ? Object.assign({}, x, { remindAt: next, alert_seen_at: null }) : x; });
              saveLocal(arr);
            });
          }
        });

        // 2. Promemoria sul server (utente loggato)
        var sess = getSession && getSession();
        if (!sess || !sess.access_token) return;
        var r = await apiCall('/notes', 'GET');
        if (!r.ok || !r.data || !Array.isArray(r.data.notes)) return;
        r.data.notes.forEach(function (n) {
          if (n.done || n.alert_seen_at || !n.remind_at) return;
          var ts = new Date(n.remind_at).getTime();
          if (!isNaN(ts) && ts <= now) {
            showInAppAlert(n, async function () {
              await apiCall('/notes', 'PATCH', { id: n.id, done: true, alertSeen: true });
              if (onChanged) onChanged();
            }, async function () {
              var next = new Date(Date.now() + 10 * 60000).toISOString();
              await apiCall('/notes', 'PATCH', { id: n.id, remindAt: next });
              if (onChanged) onChanged();
            });
          }
        });
      } catch (_) {}
      finally { checking = false; }
    }

    setTimeout(checkDue, 2500);
    setInterval(checkDue, 15000);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') checkDue();
    });
    return { checkDue: checkDue };
  }

  window.AltraviaPromemoria = {
    parse: parse,
    formatWhen: formatWhen,
    toLocalInput: toLocalInput,
    downloadIcs: downloadIcs,
    subscribePush: subscribePush,
    addLocal: addLocal,
    createConfirmationNode: createConfirmationNode,
    startWatcher: startWatcher
  };
})();
