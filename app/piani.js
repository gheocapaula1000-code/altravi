(function () {
  var API = 'https://jpunnzgixcghuydstdlt.supabase.co/functions/v1/altravi-ia';
  var WA = 'https://wa.me/393520966114?text=' + encodeURIComponent('Ciao, vorrei attivare o cambiare piano su Altravì');
  var DEFAULT_PLANS = [
    { id: 'gratis', name: 'Gratis', priceEur: 0, yearlyEur: 0, description: 'Per provare Altravì gratis ogni settimana' },
    { id: 'base', name: 'Base', priceEur: 19.9, yearlyEur: 199, description: "Per l'uso di tutti i giorni" },
    { id: 'plus', name: 'Plus', priceEur: 69.9, yearlyEur: 699, description: 'Per chi lo usa tanto, anche a voce' },
    { id: 'max', name: 'Max', priceEur: 149, yearlyEur: 1490, description: 'Per chi lo usa tutto il giorno' }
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
  var CONSENT_VERSION = '2027-01-01';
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
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        timeZone: 'Europe/Rome'
      });
      var timePart = d.toLocaleTimeString('it-IT', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Europe/Rome'
      });
      return dayPart + ' alle ' + timePart;
    } catch (_) {
      return 'lunedì alle 00:00';
    }
  }

  function normalizePlanId(id) {
    var k = String(id || 'gratis').toLowerCase().trim();
    if (k === 'curioso' || k === 'sicuro') return 'base';
    if (k === 'esperto') return 'plus';
    if (k === 'premium') return 'max';
    if (k === 'gratis' || k === 'base' || k === 'plus' || k === 'max') return k;
    return 'gratis';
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
    return !!(lastStatus && lastStatus.checkoutEnabled);
  }

  function renderCards(currentPlan, list) {
    if (!cardsEl) return;
    var cur = normalizePlanId(currentPlan);
    var plans = (Array.isArray(list) && list.length) ? list : DEFAULT_PLANS;
    cardsEl.innerHTML = '';
    plans.forEach(function (p) {
      var pid = normalizePlanId(p.id);
      var card = document.createElement('div');
      card.className = 'plan-card' + (pid === cur ? ' active' : '');

      var left = document.createElement('div');
      var h = document.createElement('p');
      h.className = 'plan-card-title';
      h.textContent = p.name + (pid === cur ? ' (il tuo piano)' : '');
      var m = document.createElement('p');
      m.className = 'plan-card-meta';
      m.textContent = p.description || '';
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
        yearly.textContent = '2 mesi gratis';
        right.appendChild(yearly);
      } else {
        monthly.textContent = p.priceEur ? (fmtEur(p.priceEur) + '/mese') : '0 €';
        right.appendChild(monthly);
        if (p.yearlyEur) {
          var yearly2 = document.createElement('div');
          yearly2.className = 'plan-card-yearly';
          yearly2.textContent = fmtEur(p.yearlyEur) + '/anno (2 mesi gratis)';
          right.appendChild(yearly2);
        }
      }

      card.appendChild(left);
      card.appendChild(right);
      if (pid !== 'gratis' && pid !== cur && st0Checkout()) {
        var buy = document.createElement('button');
        buy.type = 'button';
        buy.className = 'btn btn-primary plan-buy';
        buy.setAttribute('data-buy-plan', pid);
        buy.textContent = 'Scegli ' + p.name;
        card.appendChild(buy);
      } else if (pid !== 'gratis' && pid !== cur) {
        var soon = document.createElement('span');
        soon.className = 'plan-soon';
        soon.textContent = 'Presto disponibile';
        card.appendChild(soon);
      }
      cardsEl.appendChild(card);
    });
  }

  function renderSummary(st) {
    if (!summaryEl) return;
    if (!st) {
      summaryEl.hidden = true;
      return;
    }
    var pct = Math.max(0, Math.min(100, Math.round(Number(st.percent_used || 0))));
    var resetText = formatReset(st.resets_at);
    summaryEl.hidden = false;
    summaryEl.innerHTML =
      '<div class="plan-summary-head"><strong>Piano ' + (st.planName || 'Gratis') + '</strong>' +
      '<span>Utilizzo di questa settimana: <strong>' + pct + '%</strong></span></div>' +
      '<div class="plan-meter" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100">' +
      '<span class="plan-meter-fill' + (pct >= 85 ? ' high' : '') + '" style="width:' + pct + '%"></span></div>' +
      '<p class="plan-reset">Si azzera ' + resetText + '.</p>' +
      extraHtml(st);
  }

  function extraHtml(st) {
    if (st && !st.extra_active && lastStatus && lastStatus.extra_active && st.extra_percent_left == null) st = lastStatus;
    if (!st || !st.extra_active) return '';
    var left = Math.max(0, Math.min(100, Math.round(Number(st.extra_percent_left || 0))));
    return '<div class="plan-extra">' +
      '<div class="plan-summary-head"><span>Ricarica extra: <strong>' + left + '%</strong></span></div>' +
      '<div class="plan-meter plan-meter-extra" role="progressbar" aria-label="Ricarica extra rimasta" aria-valuenow="' + left + '" aria-valuemin="0" aria-valuemax="100">' +
      '<span class="plan-meter-fill extra" style="width:' + left + '%"></span></div>' +
      '<p class="plan-reset">Si usa quando finisce il limite della settimana. Non si azzera il lunedì.</p></div>';
  }

  function openDialog(opts) {
    if (!dlg) return;
    opts = opts || {};
    var st = opts.status || lastStatus;
    var resetText = formatReset((opts.resets_at) || (st && st.resets_at));
    if (opts.exhausted) {
      titleEl.textContent = 'Hai usato tutto il limite di questa settimana';
      introEl.textContent = 'Hai usato tutto il limite di questa settimana. Si azzera ' + resetText + '.';
    } else {
      titleEl.textContent = 'Il tuo piano Altravì';
      introEl.textContent = 'Un solo limite settimanale per tutto: domande, voce, immagini e video. Si azzera ogni lunedì.';
    }
    exhaustedView = !!opts.exhausted;
    renderSummary(st);
    renderShop(lastStatus || st);
    renderCards(opts.plan || (st && st.plan) || 'gratis', (lastStatus && lastStatus.plans) || DEFAULT_PLANS);
    updateBuyState();
    if (ctaEl) ctaEl.href = WA;
    try { if (!dlg.open) dlg.showModal(); } catch (_) { dlg.setAttribute('open', ''); }
  }

  async function refresh() {
    var tok = getToken();
    if (!tok) {
      lastStatus = null;
      if (btnPlan) btnPlan.hidden = true;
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
        btnPlan.textContent = data.planName || 'Gratis';
        btnPlan.setAttribute('title', 'Piano ' + (data.planName || 'Gratis') + ' — ' + pct + '% usato questa settimana');
        btnPlan.setAttribute('aria-label', 'Piano ' + (data.planName || 'Gratis') + ', utilizzo di questa settimana ' + pct + '%. Tocca per vedere il piano');
        btnPlan.classList.toggle('low', pct >= 85);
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
      renderCards((lastStatus && lastStatus.plan) || 'gratis', (lastStatus && lastStatus.plans) || DEFAULT_PLANS);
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
    b.textContent = 'Gestisci o disdici l\'abbonamento';
    row.appendChild(b);
    var close = dlg.querySelector('[data-close="dlg-plan"]');
    if (close) close.parentNode.insertBefore(row, close); else dlg.appendChild(row);
  }

  function renderShop(st) {
    ensureShop();
    if (!shopEl) return;
    var prev = consentBoxes().map(function (x) { return x.checked; });
    var on = !!(st && st.checkoutEnabled);
    var html = '';
    html += '<div class="plan-ricarica" id="plan-ricarica">' +
      '<div class="plan-ricarica-text"><p class="plan-card-title">Ricarica da 5 €</p>' +
      '<p class="plan-card-meta">Aggiungi 5 € e continui a usare Altravì</p></div>' +
      (on ? '<button type="button" class="btn btn-primary plan-buy" data-buy-ricarica="1">Aggiungi una ricarica da 5 €</button>'
          : '<span class="plan-soon">Presto disponibile</span>') +
      '</div>';
    if (on) {
      html += '<div class="plan-periodo" role="group" aria-label="Pagamento mensile o annuale">' +
        '<button type="button" data-periodo="month" aria-pressed="' + (periodo === 'month') + '">Mensile</button>' +
        '<button type="button" data-periodo="year" aria-pressed="' + (periodo === 'year') + '">Annuale (2 mesi gratis)</button></div>';
      html += '<div class="plan-checks" id="plan-checks">' +
        '<label class="plan-check"><input type="checkbox" id="plan-check-termini"> <span>Accetto i <a href="/termini/" target="_blank" rel="noopener">Termini</a></span></label>' +
        '<label class="plan-check"><input type="checkbox" id="plan-check-privacy"> <span>Ho letto la <a href="/privacy/" target="_blank" rel="noopener">Privacy</a></span></label>' +
        '<label class="plan-check"><input type="checkbox" id="plan-check-recesso"> <span>' + WAIVER + '</span></label>' +
        '<p class="plan-check-hint" id="plan-check-hint">Per comprare, spunta le tre caselle.</p>' +
        '</div>';
    }
    html += '<p class="plan-buy-msg" id="plan-buy-msg" role="status" hidden></p>';
    shopEl.innerHTML = html;
    placeManage(st);
    consentBoxes().forEach(function (x, i) { x.checked = !!prev[i]; });
    updateBuyState();
  }

  function showMsg(text) {
    var m = document.getElementById('plan-buy-msg');
    if (!m) return;
    m.textContent = text || '';
    m.hidden = !text;
  }

  async function apiPost(path, body) {
    var tok = getToken();
    if (!tok) return { status: 401, data: null };
    var res = await fetch(API + path, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    });
    var data = null;
    try { data = await res.json(); } catch (_) {}
    return { status: res.status, data: data };
  }

  async function startCheckout(btn) {
    if (!allChecked()) { updateBuyState(); return; }
    var body = { consenso_termini: true, consenso_privacy: true, consenso_recesso: true, consenso_versione: CONSENT_VERSION };
    if (btn.hasAttribute('data-buy-ricarica')) body.kind = 'ricarica';
    else { body.plan = btn.getAttribute('data-buy-plan'); body.interval = periodo; }
    var label = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Apro il pagamento…';
    showMsg('');
    try {
      var r = await apiPost('/checkout', body);
      if (r.status === 200 && r.data && r.data.checkoutUrl) {
        window.location.href = r.data.checkoutUrl;
        return;
      }
      showMsg((r.data && r.data.error && r.data.error.message) || 'Non riesco ad aprire il pagamento adesso. Riprova tra poco.');
    } catch (_) {
      showMsg('Non riesco ad aprire il pagamento adesso. Riprova tra poco.');
    }
    btn.textContent = label;
    updateBuyState();
  }

  async function openPortal(btn) {
    btn.disabled = true;
    try {
      var r = await apiPost('/portal', {});
      if (r.status === 200 && r.data && r.data.portalUrl) { window.location.href = r.data.portalUrl; return; }
      showMsg((r.data && r.data.error && r.data.error.message) || 'Non riesco ad aprire la pagina adesso. Riprova tra poco.');
    } catch (_) {
      showMsg('Non riesco ad aprire la pagina adesso. Riprova tra poco.');
    }
    btn.disabled = false;
  }

  // Ritorno da Stripe: aggiorna il piano e dice com\'è andata.
  (function afterPayment() {
    var q = '';
    try { q = window.location.search || ''; } catch (_) {}
    if (!/[?&](pagamento|ricarica)=/.test(q)) return;
    var ok = /[?&]pagamento=ok/.test(q);
    var ric = /[?&]ricarica=ok/.test(q);
    var tries = 0;
    (function wait() {
      tries++;
      if (!getToken() && tries < 10) { setTimeout(wait, 500); return; }
      refresh().then(function () {
        if (ok || ric) {
          openDialog({ exhausted: false });
          showMsg(ric ? 'Grazie! La tua ricarica è stata aggiunta.' : 'Grazie! Il tuo piano è aggiornato.');
        }
      });
    })();
    try { history.replaceState(null, '', window.location.pathname); } catch (_) {}
  })();

  window.AltraviaPiani = {
    refresh: refresh,
    formatReset: formatReset,
    getStatus: function () { return lastStatus; },
    open: function () {
      refresh().then(function () { openDialog({ exhausted: false }); });
    },
    showLimit: function (err) {
      var st = {
        plan: normalizePlanId((err && err.plan) || (lastStatus && lastStatus.plan) || 'gratis'),
        planName: (err && err.planName) || (lastStatus && lastStatus.planName) || 'Gratis',
        percent_used: (err && err.percent_used != null) ? err.percent_used : 100,
        resets_at: (err && err.resets_at) || (lastStatus && lastStatus.resets_at) || null,
        extra_active: !!(lastStatus && lastStatus.extra_active),
        extra_percent_left: (lastStatus && lastStatus.extra_percent_left) || 0
      };
      openDialog({
        exhausted: true,
        plan: st.plan,
        resets_at: st.resets_at,
        status: st
      });
    }
  };

  setTimeout(refresh, 400);
})();
