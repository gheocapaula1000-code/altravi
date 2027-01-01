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
      monthly.textContent = p.priceEur ? (fmtEur(p.priceEur) + '/mese') : '0 €';
      right.appendChild(monthly);
      if (p.yearlyEur) {
        var yearly = document.createElement('div');
        yearly.className = 'plan-card-yearly';
        yearly.textContent = fmtEur(p.yearlyEur) + '/anno (2 mesi gratis)';
        right.appendChild(yearly);
      }

      card.appendChild(left);
      card.appendChild(right);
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
      '<p class="plan-reset">Si azzera ' + resetText + '.</p>';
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
      introEl.textContent = 'Un solo limite settimanale per tutto: domande, voce e immagini. Si azzera ogni lunedì.';
    }
    renderSummary(st);
    renderCards(opts.plan || (st && st.plan) || 'gratis', (lastStatus && lastStatus.plans) || DEFAULT_PLANS);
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
        resets_at: (err && err.resets_at) || (lastStatus && lastStatus.resets_at) || null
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
