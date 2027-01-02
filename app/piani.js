(function () {
  var API = 'https://jpunnzgixcghuydstdlt.supabase.co/functions/v1/altravi-ia';
  var WA = 'https://wa.me/393520966114?text=' + encodeURIComponent('Ciao, vorrei attivare o cambiare piano su Altravì');
  var DEFAULT_PLANS = [
    {
      id: 'essenziale', name: 'Essenziale', priceEur: 9.9, yearlyEur: 99,
      description: 'Domande scritte, voce Livia e Roberto, dettato, immagini, ritocco foto, riassunti, Studia con me, notizie, interprete, promemoria e memoria.'
    },
    {
      id: 'base', name: 'Base', priceEur: 19.9, yearlyEur: 199,
      description: "Tutto l'Essenziale più video, «Rendi viva una foto», canzoni, videochiamata e Invita un amico."
    },
    {
      id: 'plus', name: 'Plus', priceEur: 69.9, yearlyEur: 699,
      description: 'Tutte le funzioni e molto più spazio ogni settimana, anche a voce e video.'
    },
    {
      id: 'max', name: 'Max', priceEur: 149, yearlyEur: 1490,
      description: 'Tutte le funzioni per chi usa Altravì tutto il giorno.'
    }
  ];

  var btnPlan = document.getElementById('btn-plan');
  var dlg = document.getElementById('dlg-plan');
  var titleEl = document.getElementById('plan-title');
  var introEl = document.getElementById('plan-intro');
  var summaryEl = document.getElementById('plan-summary');
  var cardsEl = document.getElementById('plan-cards');
  var ctaEl = document.getElementById('plan-cta');
  var lastStatus = null;
  var periodo = 'month';
  var exhaustedView = false;
  var dismissedWarnLevel = 0;
  var autoOpenedPlan = false;
  var WAIVER = 'Chiedo di iniziare subito a usare Altravì e so che, così, perdo il diritto di recesso di 14 giorni e non sono previsti rimborsi.';

  function fmtEur(n) {
    if (!n) return '0 €';
    var s = Number(n).toFixed(2).replace('.', ',').replace(',00', '');
    var parts = s.split(',');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return parts.join(',') + ' €';
  }

  function formatReset(iso) {
    var d = iso ? new Date(iso) : null;
    if (!d || isNaN(d.getTime())) {
      var now = new Date();
      var dow = now.getUTCDay() || 7;
      d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + (8 - dow)));
    }
    try {
      var dayPart = d.toLocaleDateString('it-IT', {
        weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Rome'
      });
      var timePart = d.toLocaleTimeString('it-IT', {
        hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome'
      });
      return dayPart + ' alle ' + timePart;
    } catch (_) {
      return 'lunedì alle 00:00';
    }
  }

  function normalizePlanId(id) {
    var k = String(id || 'nessuno').toLowerCase().trim();
    if (k === 'curioso' || k === 'sicuro') return 'base';
    if (k === 'esperto') return 'plus';
    if (k === 'premium') return 'max';
    if (k === 'essenziale' || k === 'base' || k === 'plus' || k === 'max') return k;
    return 'nessuno';
  }

  function getToken() {
    try {
      var raw = localStorage.getItem('altravia_session');
      if (!raw) return '';
      var s = JSON.parse(raw);
      return (s && s.access_token) || '';
    } catch (_) { return ''; }
  }

  function st0Checkout() {
    if (!lastStatus) return true;
    return lastStatus.checkoutEnabled !== false;
  }

  function renderCards(currentPlan, list) {
    if (!cardsEl) return;
    var cur = normalizePlanId(currentPlan);
    var src = (Array.isArray(list) && list.length) ? list : DEFAULT_PLANS;
    var plans = src.filter(function (p) { return normalizePlanId(p.id) !== 'nessuno'; });
    if (!plans.length) plans = DEFAULT_PLANS;
    cardsEl.innerHTML = '';
    plans.forEach(function (p) {
      var pid = normalizePlanId(p.id);
      var card = document.createElement('div');
      card.className = 'plan-card' + (pid === cur ? ' active' : '') + (pid === 'base' ? ' recommended' : '');

      var top = document.createElement('div');
      top.className = 'plan-card-top';

      var left = document.createElement('div');
      var h = document.createElement('p');
      h.className = 'plan-card-title';
      h.textContent = p.name + (pid === cur ? ' (il tuo piano)' : '');
      var m = document.createElement('p');
      m.className = 'plan-card-meta';
      var defMatch = DEFAULT_PLANS.find(function (d) { return d.id === pid; });
      m.textContent = (defMatch && defMatch.description) || p.description || '';
      left.appendChild(h);
      left.appendChild(m);

      var right = document.createElement('div');
      right.className = 'plan-card-prices';
      var monthly = document.createElement('div');
      monthly.className = 'plan-card-price';
      if (p.priceEur && periodo === 'year' && p.yearlyEur) {
        monthly.textContent = fmtEur(p.yearlyEur) + '/anno';
        right.appendChild(monthly);
        var yearly = document.createElement('div');
        yearly.className = 'plan-card-yearly';
        yearly.textContent = '2 mesi in meno';
        right.appendChild(yearly);
      } else {
        monthly.textContent = fmtEur(p.priceEur) + '/mese';
        right.appendChild(monthly);
        if (p.yearlyEur) {
          var yearly2 = document.createElement('div');
          yearly2.className = 'plan-card-yearly';
          yearly2.textContent = fmtEur(p.yearlyEur) + '/anno';
          right.appendChild(yearly2);
        }
      }

      top.appendChild(left);
      top.appendChild(right);
      card.appendChild(top);

      if (pid !== cur && st0Checkout()) {
        var buy = document.createElement('button');
        buy.type = 'button';
        buy.className = 'btn btn-primary plan-buy';
        buy.setAttribute('data-buy-plan', pid);
        buy.textContent = 'Scegli ' + p.name;
        card.appendChild(buy);
      }
      cardsEl.appendChild(card);
    });
  }

  function renderSummary(st) {
    if (!summaryEl) return;
    if (!st || !st.paying) {
      summaryEl.hidden = true;
      return;
    }
    var pct = Math.max(0, Math.min(100, Math.round(Number(st.percent_used || 0))));
    var resetText = formatReset(st.resets_at);
    var extraHtml = '';
    if (st.extra_active) {
      var left = Math.max(1, Math.min(100, Math.round(Number(st.extra_percent_left || 0))));
      extraHtml =
        '<div class="plan-extra-box"><div class="plan-summary-head"><strong>Ricarica extra attiva</strong>' +
        '<span>Residuo: <strong>' + left + '%</strong></span></div>' +
        '<div class="plan-meter" role="progressbar" aria-valuenow="' + left + '" aria-valuemin="0" aria-valuemax="100">' +
        '<span class="plan-meter-fill extra" style="width:' + left + '%"></span></div>' +
        '<p class="plan-reset">Si usa quando finisce il limite della settimana. Non si azzera il lunedì.</p></div>';
    }
    summaryEl.hidden = false;
    summaryEl.innerHTML =
      '<div class="plan-summary-head"><strong>Piano ' + (st.planName || '') + '</strong>' +
      '<span>Utilizzo di questa settimana: <strong>' + pct + '%</strong></span></div>' +
      '<div class="plan-meter" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100">' +
      '<span class="plan-meter-fill' + (pct >= 85 ? ' high' : '') + '" style="width:' + pct + '%"></span></div>' +
      '<p class="plan-reset">Si azzera ' + resetText + '.</p>' + extraHtml;
  }

  // Avviso gentile all'80% e al 95% con tasto Ricarica 5 € (non blocca l'azione in corso)
  function renderWarningBanner(st) {
    var existing = document.getElementById('plan-warn-bar');
    if (!st || !st.paying) {
      if (existing) existing.remove();
      return;
    }
    var pct = Math.max(0, Math.min(100, Math.round(Number(st.percent_used || 0))));
    var level = pct >= 95 ? 95 : (pct >= 80 ? 80 : 0);
    if (!level || level <= dismissedWarnLevel || st.extra_active) {
      if (existing) existing.remove();
      return;
    }
    if (!existing) {
      existing = document.createElement('div');
      existing.id = 'plan-warn-bar';
      existing.className = 'plan-warn-bar';
      existing.setAttribute('role', 'status');
      var host = document.querySelector('main') || document.body;
      host.insertBefore(existing, host.firstChild);
    }
    existing.className = 'plan-warn-bar' + (level >= 95 ? ' urgent' : '');
    var msg = level >= 95
      ? 'Sei quasi al limite di questa settimana (' + pct + '%). L’azione in corso finisce sempre.'
      : 'Hai usato il ' + pct + '% del tuo limite di questa settimana.';
    existing.innerHTML =
      '<span class="plan-warn-text">' + msg + '</span>' +
      '<button type="button" class="plan-warn-btn" id="plan-warn-topup">Ricarica 5 €</button>' +
      '<button type="button" class="plan-warn-close" aria-label="Chiudi avviso">×</button>';
    var btnT = existing.querySelector('#plan-warn-topup');
    if (btnT) btnT.onclick = function () { openDialog({ exhausted: false, focusRicarica: true }); };
    var btnC = existing.querySelector('.plan-warn-close');
    if (btnC) btnC.onclick = function () { dismissedWarnLevel = level; existing.remove(); };
  }

  function openDialog(opts) {
    if (!dlg) return;
    opts = opts || {};
    var st = opts.status || lastStatus;
    var resetText = formatReset((opts.resets_at) || (st && st.resets_at));
    var needsPlan = !st || !st.paying;
    if (opts.upgradeMessage) {
      titleEl.textContent = 'Passa a un piano superiore';
      introEl.textContent = opts.upgradeMessage;
    } else if (opts.exhausted) {
      titleEl.textContent = 'Hai usato tutto il limite di questa settimana';
      introEl.textContent = 'Aggiungi una ricarica da 5 € per continuare subito, oppure aspetta ' + resetText + '.';
    } else if (needsPlan) {
      titleEl.textContent = 'Scegli il tuo piano Altravì';
      introEl.textContent = 'Per iniziare a usare Altravì scegli il piano adatto a te. I tuoi ricordi e le tue cose salvate restano al sicuro.';
    } else {
      titleEl.textContent = 'Il tuo piano Altravì';
      introEl.textContent = 'Un solo limite settimanale per tutto. Si azzera ogni lunedì.';
    }
    exhaustedView = !!opts.exhausted;
    renderSummary(st);
    renderShop(lastStatus || st);
    renderCards(opts.plan || (st && st.plan) || 'nessuno', (lastStatus && lastStatus.plans) || DEFAULT_PLANS);
    updateBuyState();
    placeManage(lastStatus || st);
    if (ctaEl) ctaEl.href = WA;
    try { if (!dlg.open) dlg.showModal(); } catch (_) { dlg.setAttribute('open', ''); }
    if (opts.focusRicarica) {
      var ric = document.getElementById('plan-ricarica');
      if (ric && ric.scrollIntoView) ric.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  async function refresh() {
    var tok = getToken();
    if (!tok) {
      lastStatus = null;
      if (btnPlan) {
        btnPlan.hidden = false;
        btnPlan.textContent = 'Piani';
        btnPlan.classList.remove('low');
      }
      renderWarningBanner(null);
      return null;
    }
    try {
      var res = await fetch(API + '/plan', { headers: { Authorization: 'Bearer ' + tok } });
      if (!res.ok) return null;
      var data = await res.json();
      if (!data || !data.ok) return null;
      lastStatus = data;
      var pct = Math.max(0, Math.min(100, Math.round(Number(data.percent_used || 0))));
      if (btnPlan) {
        btnPlan.hidden = false;
        if (!data.paying) {
          btnPlan.textContent = 'Scegli un piano';
          btnPlan.setAttribute('title', 'Scegli un piano Altravì per iniziare');
          btnPlan.setAttribute('aria-label', 'Scegli un piano Altravì per iniziare');
          btnPlan.classList.add('low');
        } else {
          btnPlan.textContent = data.planName || 'Piano';
          btnPlan.setAttribute('title', 'Piano ' + (data.planName || '') + ' — ' + pct + '% usato questa settimana');
          btnPlan.setAttribute('aria-label', 'Piano ' + (data.planName || '') + ', utilizzo di questa settimana ' + pct + '%. Tocca per vedere il piano');
          btnPlan.classList.toggle('low', pct >= 80);
        }
      }
      renderWarningBanner(data);
      if (!data.paying && !autoOpenedPlan) {
        autoOpenedPlan = true;
        openDialog({ status: data, exhausted: false });
      }
      return data;
    } catch (_) { return null; }
  }

  if (btnPlan) {
    btnPlan.addEventListener('click', function () {
      refresh().then(function () { openDialog({ exhausted: false }); });
    });
  }

  // ---------- Acquisto: periodo, ricarica, caselle obbligatorie, gestione abbonamento ----------
  var shopEl = null;
  function ensureShop() {
    if (shopEl || !cardsEl) return shopEl;
    shopEl = document.createElement('div');
    shopEl.id = 'plan-shop';
    shopEl.className = 'plan-shop';
    cardsEl.parentNode.insertBefore(shopEl, cardsEl);
    shopEl.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-periodo]') : null;
      if (!b) return;
      periodo = b.getAttribute('data-periodo') === 'year' ? 'year' : 'month';
      renderShop(lastStatus);
      renderCards((lastStatus && lastStatus.plan) || 'nessuno', (lastStatus && lastStatus.plans) || DEFAULT_PLANS);
      updateBuyState();
    });
    shopEl.addEventListener('change', function (e) {
      if (e.target && e.target.matches && e.target.matches('.plan-check input')) updateBuyState();
    });
    dlg.addEventListener('click', function (e) {
      var buy = e.target.closest ? e.target.closest('[data-buy-plan], [data-buy-ricarica]') : null;
      if (buy) { startCheckout(buy); return; }
      var man = e.target.closest ? e.target.closest('#plan-manage') : null;
      if (man) openPortal(man);
    });
    return shopEl;
  }

  function consentBoxes() {
    return shopEl ? Array.prototype.slice.call(shopEl.querySelectorAll('.plan-check input')) : [];
  }
  function allChecked() {
    var b = consentBoxes();
    return b.length === 3 && b.every(function (x) { return x.checked; });
  }
  function updateBuyState() {
    var ok = allChecked();
    Array.prototype.forEach.call(dlg.querySelectorAll('[data-buy-plan], [data-buy-ricarica]'), function (btn) {
      btn.disabled = !ok;
      btn.setAttribute('aria-disabled', ok ? 'false' : 'true');
    });
    var hint = document.getElementById('plan-check-hint');
    if (hint) hint.hidden = ok;
  }

  function placeManage(st) {
    var prev = document.getElementById('plan-manage-row');
    if (prev) prev.remove();
    if (!st || !st.canManage || !dlg) return;
    var row = document.createElement('p');
    row.className = 'plan-manage-row';
    row.id = 'plan-manage-row';
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'plan-manage';
    b.id = 'plan-manage';
    b.textContent = "Gestisci o disdici l'abbonamento";
    row.appendChild(b);
    var close = dlg.querySelector('[data-close="dlg-plan"]');
    if (close) close.parentNode.insertBefore(row, close); else dlg.appendChild(row);
  }

  function renderShop(st) {
    ensureShop();
    if (!shopEl) return;
    var prev = consentBoxes().map(function (x) { return x.checked; });
    var on = st0Checkout();
    var html = '';
    if (st && st.paying) {
      html += '<div class="plan-ricarica" id="plan-ricarica">' +
        '<div class="plan-ricarica-text"><p class="plan-card-title">Ricarica da 5 €</p>' +
        '<p class="plan-card-meta">Aggiungi 5 € e continui a usare Altravì</p></div>' +
        (on ? '<button type="button" class="btn btn-primary plan-buy" data-buy-ricarica="1">Ricarica 5 €</button>'
            : '<span class="plan-soon">Presto disponibile</span>') +
        '</div>';
    }
    if (on) {
      html += '<div class="plan-periodo" role="group" aria-label="Pagamento mensile o annuale">' +
        '<button type="button" data-periodo="month" aria-pressed="' + (periodo === 'month') + '">Mensile</button>' +
        '<button type="button" data-periodo="year" aria-pressed="' + (periodo === 'year') + '">Annuale (10 mesi)</button></div>';
      html += '<div class="plan-checks" id="plan-checks">' +
        '<label class="plan-check"><input type="checkbox" id="plan-check-termini"> <span>Accetto i <a href="/termini/" target="_blank" rel="noopener">Termini</a></span></label>' +
        '<label class="plan-check"><input type="checkbox" id="plan-check-privacy"> <span>Ho letto la <a href="/privacy/" target="_blank" rel="noopener">Privacy</a></span></label>' +
        '<label class="plan-check"><input type="checkbox" id="plan-check-recesso"> <span>' + WAIVER + '</span></label>' +
        '<p class="plan-check-hint" id="plan-check-hint">Per continuare, spunta le tre caselle.</p>' +
        '</div>';
    }
    html += '<p class="plan-pay-err" id="plan-pay-err" hidden></p>';
    shopEl.innerHTML = html;
    var boxes = consentBoxes();
    boxes.forEach(function (box, i) { if (prev[i]) box.checked = true; });
    updateBuyState();
  }

  function showErr(msg) {
    var e = document.getElementById('plan-pay-err');
    if (!e) return;
    e.textContent = msg || '';
    e.hidden = !msg;
  }

  async function startCheckout(btn) {
    showErr('');
    if (!allChecked()) { updateBuyState(); return; }
    var tok = getToken();
    if (!tok) {
      try { dlg.close(); } catch (_) {}
      if (window.Altravia && window.Altravia.login) window.Altravia.login();
      return;
    }
    var isRic = btn.hasAttribute('data-buy-ricarica');
    var payload = {
      consenso_termini: true,
      consenso_privacy: true,
      consenso_recesso: true,
    };
    if (isRic) {
      payload.kind = 'ricarica';
    } else {
      payload.plan = btn.getAttribute('data-buy-plan');
      payload.interval = periodo;
      try { var ic = localStorage.getItem('altravia_invite_code'); if (ic) payload.inviteCode = ic; } catch (_) {}
    }
    var orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Apro il pagamento…';
    try {
      var res = await fetch(API + '/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
        body: JSON.stringify(payload),
      });
      var data = await res.json().catch(function () { return {}; });
      if (res.ok && data && data.checkoutUrl) {
        location.href = data.checkoutUrl;
        return;
      }
      showErr((data && data.error && data.error.message) || 'Non riesco ad aprire il pagamento adesso. Riprova tra poco.');
    } catch (_) {
      showErr('Errore di connessione. Riprova tra poco.');
    } finally {
      btn.disabled = false;
      btn.textContent = orig;
      updateBuyState();
    }
  }

  async function openPortal(btn) {
    showErr('');
    var tok = getToken();
    if (!tok) return;
    var orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Apro la gestione…';
    try {
      var res = await fetch(API + '/portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
        body: '{}',
      });
      var data = await res.json().catch(function () { return {}; });
      if (res.ok && data && data.portalUrl) {
        location.href = data.portalUrl;
        return;
      }
      showErr((data && data.error && data.error.message) || 'Non riesco ad aprire la gestione adesso.');
    } catch (_) {
      showErr('Errore di connessione. Riprova tra poco.');
    } finally {
      btn.disabled = false;
      btn.textContent = orig;
    }
  }

  window.AltraviaPiani = {
    refresh: refresh,
    open: function (opts) { return openDialog(opts || { exhausted: false }); },
    openExhausted: function (info) { return openDialog(Object.assign({ exhausted: true }, info || {})); },
    openUpgrade: function (msg) { return openDialog({ exhausted: false, upgradeMessage: msg || 'Questa funzione è inclusa dai piani Base, Plus e Max.' }); },
    showLimit: function (err) {
      var code = err && err.code ? String(err.code) : '';
      if (code === 'plan_required' || (err && err.requires_plan)) {
        return openDialog({ exhausted: false, plan: 'nessuno' });
      }
      if (code === 'plan_upgrade_required' || code === 'video_plan_required' || code === 'paid_plan_required') {
        return openDialog({ exhausted: false, upgradeMessage: (err && err.message) || 'Questa funzione è inclusa dai piani Base, Plus e Max.' });
      }
      return openDialog(Object.assign({ exhausted: true }, err || {}));
    },
    status: function () { return lastStatus; },
    hasFullFeatures: function () { return !!(lastStatus && lastStatus.has_full_features); },
    requiresPlan: function () { return !lastStatus || !lastStatus.paying; },
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { refresh(); });
  } else {
    refresh();
  }
  window.addEventListener('storage', function (e) {
    if (e.key === 'altravia_session') { autoOpenedPlan = false; refresh(); }
  });
})();
