(function () {
  var API = 'https://jpunnzgixcghuydstdlt.supabase.co/functions/v1/altravi-ia';
  var WA = 'https://wa.me/393520966114?text=' + encodeURIComponent('Ciao, vorrei attivare o cambiare piano su Altravì');
  var DEFAULT_PLANS = [
    {
      id: 'essenziale', name: 'Essenziale', priceEur: 9.9, yearlyEur: 99,
      description: 'Per le necessità di ogni giorno.',
      features: [
        '«Sto bene» ogni giorno',
        'SOS con avvisi automatici ai familiari',
        'Promemoria per le medicine',
        '«È una truffa?» e «Lettere spiegate»',
        'Un po’ di conversazione a voce'
      ]
    },
    {
      id: 'base', name: 'Anziano', priceEur: 19.9, yearlyEur: 199,
      description: 'Tutto per la persona anziana.',
      features: [
        'Tutto quello che c’è in Essenziale',
        'Compagnia a voce ogni giorno con Livia o Andrea',
        'Notizie, musica, foto e tutte le altre funzioni per te',
        'I figli si collegano per ricevere gli avvisi'
      ]
    },
    {
      id: 'famiglia', name: 'Famiglia', priceEur: 24.9, yearlyEur: 249,
      description: 'Per la persona anziana e fino a due figli.',
      features: [
        'Tutto quello che c’è in Anziano',
        'Fino a due figli collegati',
        'Per i figli: aiuto con documenti, pratiche e salute',
        'Bacheca famiglia per vedere come sta il tuo caro',
        'Lo stesso utilizzo settimanale condiviso in famiglia'
      ]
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
    if (k === 'curioso' || k === 'sicuro' || k === 'anziano') return 'base';
    if (k === 'esperto') return 'plus';
    if (k === 'premium') return 'max';
    if (k === 'essenziale' || k === 'base' || k === 'famiglia' || k === 'plus' || k === 'max') return k;
    return 'nessuno';
  }

  function esc(v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function getToken() {
    try {
      var raw = localStorage.getItem('altravia_session');
      if (!raw) return '';
      var s = JSON.parse(raw);
      return (s && s.access_token) || '';
    } catch (_) { return ''; }
  }

  var payFor = '';
  var relatives = [];
  var pendingBuy = null;

  function currentForPayment(currentPlan) {
    if (!payFor && lastStatus && lastStatus.unlimited) return 'nessuno';
    if (!payFor) return normalizePlanId(currentPlan);
    var found = relatives.find(function (r) { return r.id === payFor; });
    return normalizePlanId(found && found.plan);
  }
  function selectedRelative() {
    return relatives.find(function (r) { return r.id === payFor; }) || null;
  }

  function st0Checkout() {
    if (!lastStatus) return true;
    return lastStatus.checkoutEnabled !== false;
  }

  function renderCards(currentPlan, list) {
    if (!cardsEl) return;
    var cur = currentForPayment(currentPlan);
    cardsEl.innerHTML = '';
    DEFAULT_PLANS.forEach(function (p, index) {
      var pid = p.id;
      var card = document.createElement('div');
      card.className = 'plan-card mps-plan' + (pid === cur ? ' active' : '') + (pid === 'base' ? ' recommended' : '');
      card.setAttribute('data-plan', pid);
      var price = periodo === 'year' ? fmtEur(p.yearlyEur) : fmtEur(p.priceEur);
      var unit = periodo === 'year' ? 'all’anno' : 'al mese';
      var other = periodo === 'year' ? 'oppure ' + fmtEur(p.priceEur) + ' al mese' : 'oppure ' + fmtEur(p.yearlyEur) + ' all’anno';
      card.innerHTML =
        (pid === 'base' ? '<div class="mps-plan-badge">Consigliato</div>' : '') +
        '<div class="mps-plan-head"><div><h3>' + (index + 1) + '. ' + esc(p.name) + '</h3><p class="mps-plan-desc">' + esc(p.description) + '</p></div>' +
        (pid === cur ? '<span class="mps-plan-current">Piano attivo</span>' : '') + '</div>' +
        '<div class="mps-plan-price"><strong>' + price + '</strong><span>' + unit + '</span><small>' + other + '</small></div>' +
        '<ul>' + p.features.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>';
      if (pid !== cur && st0Checkout()) {
        var buy = document.createElement('button');
        buy.type = 'button';
        buy.className = 'btn plan-buy ' + (pid === 'base' ? 'btn-primary' : 'mps-plan-secondary');
        buy.setAttribute('data-buy-plan', pid);
        var rel = selectedRelative();
        buy.textContent = rel ? 'Paga ' + p.name + ' per ' + rel.name : 'Scegli ' + p.name;
        card.appendChild(buy);
      }
      cardsEl.appendChild(card);
    });
    var qr = document.createElement('div');
    qr.className = 'plan-card mps-plan mps-plan-qr';
    qr.setAttribute('data-plan', 'qr');
    qr.innerHTML = '<div class="mps-plan-head"><div><h3>4. QR di emergenza</h3><p class="mps-plan-desc">Un biglietto da stampare con contatti, allergie e medicine, utile in caso di emergenza.</p></div></div>' +
      '<div class="mps-plan-price"><strong>Gratis</strong><span>senza abbonamento</span></div>' +
      '<button type="button" class="btn plan-buy mps-plan-secondary" id="plan-open-qr">Crea il QR di emergenza</button>';
    cardsEl.appendChild(qr);
  }

  function renderSummary(st) {
    if (!summaryEl) return;
    if (!st || !st.paying) {
      summaryEl.hidden = true;
      return;
    }
    if (st.unlimited) {
      summaryEl.hidden = false;
      summaryEl.innerHTML = '<div class="plan-summary-head"><strong>Account amministratore</strong><span>Senza limiti</span></div>';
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

  async function loadRelatives() {
    var tok = getToken();
    if (!tok) { relatives = []; payFor = ''; return; }
    try {
      var res = await fetch(API + '/family', { headers: { Authorization: 'Bearer ' + tok } });
      if (!res.ok) return;
      var data = await res.json();
      var seen = {};
      relatives = [];
      (data.linkedSeniors || []).forEach(function (entry) {
        var l = entry.link || {};
        if (!l.senior_user_id || seen[l.senior_user_id]) return;
        seen[l.senior_user_id] = true;
        relatives.push({
          id: l.senior_user_id,
          name: (entry.status && entry.status.display_name) || l.senior_name || l.senior_email || 'il tuo familiare',
          plan: entry.plan && entry.plan.paying ? entry.plan.plan : 'nessuno'
        });
      });
      if (payFor && !seen[payFor]) payFor = '';
    } catch (_) {}
  }

  function rerender() {
    renderShop(lastStatus);
    renderCards((lastStatus && lastStatus.plan) || 'nessuno', DEFAULT_PLANS);
    updateBuyState();
  }

  function openDialog(opts) {
    if (!dlg) return;
    opts = opts || {};
    var st = opts.status || lastStatus;
    var resetText = formatReset((opts.resets_at) || (st && st.resets_at));
    pendingBuy = null;
    if (opts.forUserId) {
      payFor = opts.forUserId;
      var exists = relatives.find(function (r) { return r.id === payFor; });
      if (!exists) relatives.push({ id: payFor, name: opts.forName || 'il tuo familiare', plan: opts.forPlan || 'nessuno' });
    } else {
      payFor = '';
    }
    if (opts.interval) periodo = opts.interval === 'year' ? 'year' : 'month';
    if (opts.upgradeMessage) {
      titleEl.textContent = 'Scegli il piano che ti serve';
      introEl.textContent = opts.upgradeMessage.replace(/Base, Plus e Max|Base, Plus o Max/g, 'Anziano e Famiglia');
    } else if (opts.exhausted) {
      titleEl.textContent = 'Hai usato tutto per questa settimana';
      introEl.textContent = 'Puoi aggiungere una ricarica da 5 € oppure aspettare ' + resetText + '.';
    } else {
      titleEl.textContent = 'Scegli il tuo piano';
      introEl.textContent = payFor ? 'Puoi pagare tu il piano per il tuo familiare.' : 'Tre piani per Altravì – Mai più soli e il QR di emergenza gratis.';
    }
    exhaustedView = !!opts.exhausted || !!opts.focusRicarica;
    renderSummary(payFor ? null : st);
    renderShop(lastStatus || st);
    renderCards(opts.choose ? ((st && st.plan) || 'nessuno') : (opts.plan || (st && st.plan) || 'nessuno'), DEFAULT_PLANS);
    updateBuyState();
    placeManage(lastStatus || st);
    if (ctaEl) ctaEl.href = WA;
    try { if (!dlg.open) dlg.showModal(); } catch (_) { dlg.setAttribute('open', ''); }
    var inner = dlg.querySelector('.sheet-inner');
    if (inner) inner.scrollTop = 0;
    if (opts.plan && opts.choose) {
      pendingBuy = { plan: normalizePlanId(opts.plan) };
      rerender();
      setTimeout(function () {
        var box = document.getElementById('plan-confirmation');
        if (box) box.scrollIntoView({ block: 'center' });
      }, 50);
    }
    loadRelatives().then(function () {
      if (dlg.open && getToken()) rerender();
    });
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
          btnPlan.textContent = data.unlimited ? 'Piani' : (data.planName || 'Piano');
          btnPlan.setAttribute('title', data.unlimited ? 'Account amministratore, senza limiti' : 'Piano ' + (data.planName || '') + ' — ' + pct + '% usato questa settimana');
          btnPlan.setAttribute('aria-label', data.unlimited ? 'Account amministratore, senza limiti. Vedi i piani' : 'Piano ' + (data.planName || '') + ', utilizzo di questa settimana ' + pct + '%. Tocca per vedere il piano');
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
  var confirmEl = null;
  function ensureShop() {
    if (shopEl || !cardsEl) return shopEl;
    shopEl = document.createElement('div');
    shopEl.id = 'plan-shop';
    shopEl.className = 'plan-shop';
    cardsEl.parentNode.insertBefore(shopEl, cardsEl);
    confirmEl = document.createElement('div');
    confirmEl.id = 'plan-confirmation';
    confirmEl.className = 'mps-plan-confirmation';
    cardsEl.parentNode.insertBefore(confirmEl, cardsEl.nextSibling);
    shopEl.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-periodo]') : null;
      if (!b) return;
      periodo = b.getAttribute('data-periodo') === 'year' ? 'year' : 'month';
      rerender();
    });
    shopEl.addEventListener('change', function (e) {
      if (e.target && e.target.id === 'plan-pay-for') {
        payFor = e.target.value || '';
        pendingBuy = null;
        rerender();
      }
    });
    confirmEl.addEventListener('change', function (e) {
      if (e.target && e.target.matches && e.target.matches('.plan-check input')) updateBuyState();
    });
    dlg.addEventListener('click', function (e) {
      var buy = e.target.closest ? e.target.closest('[data-buy-plan], [data-buy-ricarica]') : null;
      if (buy) { startCheckout(buy); return; }
      if (e.target.closest && e.target.closest('#plan-open-qr')) {
        try { dlg.close(); } catch (_) {}
        var qr = document.getElementById('mps-card-qr');
        if (qr) qr.click();
        return;
      }
      var man = e.target.closest ? e.target.closest('#plan-manage') : null;
      if (man) openPortal(man);
    });
    return shopEl;
  }

  function consentBoxes() {
    return confirmEl ? Array.prototype.slice.call(confirmEl.querySelectorAll('.plan-check input')) : [];
  }
  function allChecked() {
    var b = consentBoxes();
    return b.length === 3 && b.every(function (x) { return x.checked; });
  }
  function updateBuyState() {
    var ok = allChecked();
    var finalBtn = document.getElementById('plan-confirm-pay');
    if (finalBtn) {
      finalBtn.disabled = !ok;
      finalBtn.setAttribute('aria-disabled', ok ? 'false' : 'true');
    }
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
    if (relatives.length) {
      html += '<label class="mps-pay-for" for="plan-pay-for">Per chi vuoi pagare?</label><select id="plan-pay-for" class="mps-pay-for-select"><option value="">Per me</option>' +
        relatives.map(function (r) {
          return '<option value="' + esc(r.id) + '"' + (r.id === payFor ? ' selected' : '') + '>Per ' + esc(r.name) + '</option>';
        }).join('') + '</select>';
    }
    if (on) {
      html += '<div class="plan-periodo" role="group" aria-label="Pagamento mensile o annuale">' +
        '<button type="button" data-periodo="month" aria-pressed="' + (periodo === 'month') + '">Mensile</button>' +
        '<button type="button" data-periodo="year" aria-pressed="' + (periodo === 'year') + '">Annuale</button></div>';
    }
    if (st && st.paying && (exhaustedView || (pendingBuy && pendingBuy.ricarica))) {
      html += '<div class="plan-ricarica" id="plan-ricarica">' +
        '<div class="plan-ricarica-text"><p class="plan-card-title">Ricarica da 5 €</p>' +
        '<p class="plan-card-meta">Aggiungi 5 € e continui a usare Altravì</p></div>' +
        (on ? '<button type="button" class="btn btn-primary plan-buy" data-buy-ricarica="1">Ricarica 5 €</button>'
            : '<span class="plan-soon">Presto disponibile</span>') +
        '</div>';
    }
    shopEl.innerHTML = html;

    var chosen = pendingBuy && pendingBuy.plan ? DEFAULT_PLANS.find(function (p) { return p.id === pendingBuy.plan; }) : null;
    var rel = selectedRelative();
    var label = '';
    var attrs = '';
    if (chosen) {
      label = chosen.name + ' · ' + fmtEur(periodo === 'year' ? chosen.yearlyEur : chosen.priceEur) + (periodo === 'year' ? ' all’anno' : ' al mese') + (rel ? ' · per ' + rel.name : '');
      attrs = 'data-buy-plan="' + chosen.id + '" data-final="1"';
    } else if (pendingBuy && pendingBuy.ricarica) {
      label = 'Ricarica da 5 €';
      attrs = 'data-buy-ricarica="1" data-final="1"';
    }
    var bottom = '';
    if (on) {
      bottom += '<h3>' + (label ? esc(label) : 'Prima di pagare') + '</h3>';
      bottom += '<div class="plan-checks" id="plan-checks">' +
        '<label class="plan-check"><input type="checkbox" id="plan-check-termini"> <span>Accetto i <a href="/termini/" target="_blank" rel="noopener">Termini</a></span></label>' +
        '<label class="plan-check"><input type="checkbox" id="plan-check-privacy"> <span>Ho letto la <a href="/privacy/" target="_blank" rel="noopener">Privacy</a></span></label>' +
        '<label class="plan-check"><input type="checkbox" id="plan-check-recesso"> <span>' + WAIVER + '</span></label>' +
        '<p class="plan-check-hint" id="plan-check-hint">Per continuare, spunta le tre caselle.</p>' +
        '</div>';
      if (label) bottom += '<button type="button" class="btn btn-primary plan-buy" id="plan-confirm-pay" ' + attrs + '>Vai al pagamento sicuro</button>';
      bottom += '<p class="mps-plan-note">Il pagamento si rinnova ogni mese o ogni anno, secondo la tua scelta. Puoi disdire quando vuoi.</p>';
    }
    bottom += '<p class="plan-pay-err" id="plan-pay-err" hidden></p>';
    confirmEl.hidden = !pendingBuy;
    confirmEl.innerHTML = bottom;
    consentBoxes().forEach(function (box, i) { if (prev[i]) box.checked = true; });
    updateBuyState();
  }

  function showErr(msg) {
    var e = document.getElementById('plan-pay-err');
    if (!e) return;
    if (msg && confirmEl) confirmEl.hidden = false;
    e.textContent = msg || '';
    e.hidden = !msg;
  }

  async function startCheckout(btn) {
    showErr('');
    var tok = getToken();
    if (!tok) {
      try { dlg.close(); } catch (_) {}
      if (window.Altravia && window.Altravia.login) window.Altravia.login();
      return;
    }
    var isRic = btn.hasAttribute('data-buy-ricarica');
    if (!btn.hasAttribute('data-final')) {
      pendingBuy = isRic ? { ricarica: true } : { plan: btn.getAttribute('data-buy-plan') };
      rerender();
      confirmEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (!allChecked()) { updateBuyState(); return; }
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
      if (payFor) payload.forUserId = payFor;
      try { var ic = localStorage.getItem('altravia_invite_code'); if (ic) payload.inviteCode = ic; } catch (_) {}
    }
    if (window.AltraviaSession && window.AltraviaSession.ensure) {
      try { await window.AltraviaSession.ensure(); } catch (_) {}
      tok = getToken();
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
    openUpgrade: function (msg) { return openDialog({ exhausted: false, upgradeMessage: msg || 'Questa funzione è inclusa nei piani Anziano e Famiglia.' }); },
    showLimit: function (err) {
      var code = err && err.code ? String(err.code) : '';
      if (code === 'plan_required' || (err && err.requires_plan)) {
        return openDialog({ exhausted: false, plan: 'nessuno' });
      }
      if (code === 'plan_upgrade_required' || code === 'video_plan_required' || code === 'paid_plan_required') {
        return openDialog({ exhausted: false, upgradeMessage: (err && err.message) || 'Questa funzione è inclusa nei piani Anziano e Famiglia.' });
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
  function handlePlanUrl() {
    var params = new URLSearchParams(location.search);
    var wants = params.get('piani') === '1' || params.has('piano') || params.get('qr') === '1';
    var paid = params.get('pagamento') === 'ok';
    if (!wants && !paid) return;
    setTimeout(function () {
      refresh().then(function () {
        if (params.get('qr') === '1') {
          var qr = document.getElementById('mps-card-qr');
          if (qr) { qr.click(); return; }
        }
        if (paid) {
          alert('Pagamento ricevuto. Il piano si attiva tra pochi istanti.');
          return;
        }
        var plan = normalizePlanId(params.get('piano'));
        var valid = DEFAULT_PLANS.some(function (p) { return p.id === plan; });
        if (params.get('area') === 'figli' && window.AltraviFamiglia) window.AltraviFamiglia.setRole('figli');
        if (valid && lastStatus && lastStatus.plan === plan && !params.get('area')) valid = false;
        if (params.get('area') === 'figli') {
          var linked = false;
          loadRelatives().then(function () {
            linked = relatives.length > 0;
            openDialog({
              exhausted: false,
              interval: params.get('periodo') === 'year' ? 'year' : 'month',
              forUserId: linked ? relatives[0].id : undefined,
              plan: valid ? plan : undefined,
              choose: valid && linked && normalizePlanId(relatives[0].plan) !== plan
            });
          });
        } else {
          openDialog({ exhausted: false, interval: params.get('periodo') === 'year' ? 'year' : 'month', plan: valid ? plan : undefined, choose: valid });
        }
      });
    }, 700);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', handlePlanUrl);
  else handlePlanUrl();


  // Senza piano a pagamento restano gratis solo il QR di emergenza e l'SOS (chiamata al 112).
  // Ogni altra funzione apre la scelta del piano.
  (function () {
    var ALLOW = '#mps-card-qr, #dlg-qr, #dlg-qr *, #mps-card-sos, #dlg-sos, #dlg-plan, #dlg-plan *, #btn-plan, #btn-menu, #btn-account, #btn-logout, #btn-tema, #dlg-login, #dlg-login *, .mps-role-btn, [data-role], #mps-facile-btn, .mps-sw-btn, #mps-sw-figli, #mps-sw-anziano, #mps-install, #mps-install *, a[href^="/privacy"], a[href^="/termini"], a[href^="/cookie"], a[href^="/contatti"], a[href^="https://wa.me"], a[href^="tel:112"], [data-close], .mps-x, dialog[open] > .sheet-inner > button[aria-label="Chiudi"]';
    function unpaid() { return !!(window.AltraviaPiani && window.AltraviaPiani.status() && !window.AltraviaPiani.status().paying); }
    function allowed(t) {
      if (!t || !t.closest) return true;
      if (t.closest(ALLOW)) return true;
      // dentro l'SOS il tasto del QR resta libero
      return false;
    }
    function block(e) {
      if (!unpaid()) return;
      var t = e.target;
      if (allowed(t)) return;
      var interactive = t.closest && t.closest('button, a, input, textarea, select, summary, [role="button"], label');
      if (!interactive && e.type !== 'submit') return;
      // chiusura dei riquadri sempre permessa
      if (interactive && (interactive.classList.contains('mps-x') || /^\s*(✕|Chiudi)\s*$/.test(interactive.textContent || ''))) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      window.AltraviaPiani.openUpgrade('Per usare Altravì – Mai più soli scegli un piano. Il QR di emergenza è gratis per tutti.');
    }
    document.addEventListener('click', block, true);
    document.addEventListener('submit', function (e) {
      if (!unpaid()) return;
      if (e.target && e.target.closest && e.target.closest('#dlg-qr, #dlg-plan, #dlg-login')) return;
      block(e);
    }, true);
  })();

})();

