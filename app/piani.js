(function () {
  var API = 'https://jpunnzgixcghuydstdlt.supabase.co/functions/v1/altravi-ia';
  var WA = 'https://wa.me/393520966114?text=' + encodeURIComponent('Ciao, vorrei attivare o cambiare piano su Altravì');
  var DEFAULT_PLANS = [
    { id: 'gratis', name: 'Gratis', priceEur: 0, periodLabel: 'mese', points: 12, voiceMinutes: 5, images: 2 },
    { id: 'curioso', name: 'Curioso', priceEur: 7.9, periodLabel: 'settimana', points: 35, voiceMinutes: 8, images: 3 },
    { id: 'sicuro', name: 'Sicuro', priceEur: 19.9, periodLabel: 'settimana', points: 110, voiceMinutes: 20, images: 8 },
    { id: 'esperto', name: 'Esperto', priceEur: 49.9, periodLabel: 'settimana', points: 300, voiceMinutes: 50, images: 20 },
    { id: 'premium', name: 'Premium', priceEur: 149, periodLabel: 'settimana', points: 900, voiceMinutes: 120, images: 50 }
  ];

  var btnPlan = document.getElementById('btn-plan');
  var dlg = document.getElementById('dlg-plan');
  var titleEl = document.getElementById('plan-title');
  var introEl = document.getElementById('plan-intro');
  var summaryEl = document.getElementById('plan-summary');
  var cardsEl = document.getElementById('plan-cards');
  var ctaEl = document.getElementById('plan-cta');
  var lastStatus = null;

  function fmtPrice(p) {
    if (!p) return '0 €';
    return String(p.toFixed(2)).replace('.', ',').replace(',00', '') + ' €/mese';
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
    var plans = (Array.isArray(list) && list.length) ? list : DEFAULT_PLANS;
    cardsEl.innerHTML = '';
    plans.forEach(function (p) {
      if (p.id === 'gratis' && currentPlan !== 'gratis') return;
      var card = document.createElement('div');
      card.className = 'plan-card' + (p.id === currentPlan ? ' active' : '');
      var left = document.createElement('div');
      var h = document.createElement('p');
      h.className = 'plan-card-title';
      h.textContent = p.name + (p.id === currentPlan ? ' (il tuo piano)' : '');
      var m = document.createElement('p');
      m.className = 'plan-card-meta';
      m.textContent = p.points + ' punti · ' + p.voiceMinutes + ' min di voce · ' + p.images + ' immagini ' + (/^(al|a|per) /.test(p.periodLabel) ? p.periodLabel : (p.periodLabel === 'mese' ? 'al mese' : 'a ' + p.periodLabel));
      left.appendChild(h);
      left.appendChild(m);
      var right = document.createElement('div');
      right.className = 'plan-card-price';
      right.textContent = fmtPrice(p.priceEur);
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
    summaryEl.hidden = false;
    var pLabel = st.period === 'month' ? 'questo mese' : 'questa settimana';
    summaryEl.innerHTML =
      '<strong>Piano ' + st.planName + '</strong> — consumo di ' + pLabel +
      '<div class="plan-bars">' +
      '<div class="plan-bar-row"><span>Punti usati</span><strong>' + st.pointsUsed + ' / ' + st.pointsMax + '</strong></div>' +
      '<div class="plan-bar-row"><span>Voce usata</span><strong>' + st.voiceMinutesUsed + ' / ' + st.voiceMinutesMax + ' min</strong></div>' +
      '<div class="plan-bar-row"><span>Immagini usate</span><strong>' + st.imagesUsed + ' / ' + st.imagesMax + '</strong></div>' +
      '</div>';
  }

  function openDialog(opts) {
    if (!dlg) return;
    opts = opts || {};
    var periodWord = opts.period === 'month' ? 'del mese' : 'della settimana';
    if (opts.exhausted) {
      if (opts.code === 'plan_voice_exhausted') {
        titleEl.textContent = 'Hai finito i minuti di voce ' + periodWord;
      } else if (opts.code === 'plan_images_exhausted') {
        titleEl.textContent = 'Hai finito le immagini ' + periodWord;
      } else {
        titleEl.textContent = 'Hai finito i punti ' + periodWord;
      }
      introEl.textContent = opts.message || ('Hai usato tutti i punti ' + periodWord + ' del tuo piano. Passa a un piano più grande per continuare subito, oppure aspetta il rinnovo automatico.');
    } else {
      titleEl.textContent = 'Il tuo piano Altravì';
      introEl.textContent = 'Ogni domanda veloce vale 1 punto (2 se approfondita, +3 se serve internet, +1 per documenti molto lunghi). Voce e immagini hanno limiti separati.';
    }
    renderSummary(opts.status || lastStatus);
    renderCards((opts.plan || (lastStatus && lastStatus.plan) || 'gratis'), (lastStatus && lastStatus.plans) || DEFAULT_PLANS);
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
      if (btnPlan) {
        btnPlan.hidden = false;
        btnPlan.textContent = data.planName + ' · ' + data.pointsLeft + '/' + data.pointsMax;
        btnPlan.classList.toggle('low', data.pointsLeft <= Math.max(2, Math.floor(data.pointsMax * 0.15)));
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
    open: function () { openDialog({ exhausted: false }); },
    showLimit: function (err) {
      var st = null;
      if (err && err.usage && err.limits) {
        st = {
          plan: err.plan || 'gratis',
          planName: err.planName || 'Gratis',
          period: err.period || 'week',
          pointsUsed: err.usage.pointsUsed || 0,
          pointsMax: err.limits.points || 12,
          voiceMinutesUsed: Math.round(((err.usage.voiceSecondsUsed || 0) / 60) * 10) / 10,
          voiceMinutesMax: err.limits.voiceMinutes || 5,
          imagesUsed: err.usage.imagesUsed || 0,
          imagesMax: err.limits.images || 2
        };
      }
      openDialog({
        exhausted: true,
        code: err && err.code,
        plan: err && err.plan,
        period: err && err.period,
        message: err && err.message,
        status: st
      });
    }
  };

  setTimeout(refresh, 400);
})();
