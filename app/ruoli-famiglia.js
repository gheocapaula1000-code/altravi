/* Altravì – Mai più soli (Fase 2) — v0.1.89
   Due aree separate («Per la persona anziana» e «Per i figli»), scelta iniziale con cambio rapido,
   collegamento famiglia reale con codice invito, bacheca live, avvisi automatici email/push e pagamento piano per il familiare. */
(function () {
  var API = 'https://jpunnzgixcghuydstdlt.supabase.co/functions/v1/altravi-ia';
  var K_ROLE = 'mps_area_role_v1';
  var K_HEALTH_CONSENT = 'mps_health_consent_v1';
  var WA_SUPPORT = 'https://wa.me/393520966114?text=' + encodeURIComponent('Ciao! Ti scrivo da Altravì – Mai più soli.');
  var state = { loaded: false, data: null };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function getToken() {
    try {
      var s = JSON.parse(localStorage.getItem('altravia_session') || 'null');
      return (s && s.access_token) || '';
    } catch (_) { return ''; }
  }
  async function api(path, method, body) {
    if (window.AltraviaSession && window.AltraviaSession.ensure) {
      try { await window.AltraviaSession.ensure(); } catch (_) {}
    }
    var tok = getToken();
    var headers = { 'Content-Type': 'application/json' };
    if (tok) headers.Authorization = 'Bearer ' + tok;
    var res = await fetch(API + path, {
      method: method || 'GET',
      headers: headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    var data = null;
    try { data = await res.json(); } catch (_) {}
    return { ok: res.ok, status: res.status, data: data || {} };
  }

  function getRole() {
    try {
      var r = localStorage.getItem(K_ROLE);
      return (r === 'anziano' || r === 'figli') ? r : '';
    } catch (_) { return ''; }
  }

  function setRole(role) {
    if (role !== 'anziano' && role !== 'figli') return;
    try { localStorage.setItem(K_ROLE, role); } catch (_) {}
    document.documentElement.setAttribute('data-area', role);
    if (role === 'anziano') {
      // Lato anziano: testi grandi e schermata pulita di default
      document.documentElement.setAttribute('data-facile', '1');
      try { localStorage.setItem('mps_facile_v1', '1'); } catch (_) {}
      var fb = $('mps-facile-btn');
      if (fb) {
        fb.setAttribute('aria-pressed', 'true');
        var lbl = fb.querySelector('.mps-facile-label');
        if (lbl) lbl.textContent = 'Modalità facile: ATTIVA (testi grandi)';
      }
    } else {
      document.documentElement.removeAttribute('data-facile');
      try { localStorage.setItem('mps_facile_v1', '0'); } catch (_) {}
      var fb2 = $('mps-facile-btn');
      if (fb2) {
        fb2.setAttribute('aria-pressed', 'false');
        var lbl2 = fb2.querySelector('.mps-facile-label');
        if (lbl2) lbl2.textContent = 'Modalità facile: testi grandi';
      }
    }
    updateRoleSwitchers();
    if (role === 'figli') loadFamilyDashboard();
  }

  function updateRoleSwitchers() {
    var role = getRole() || 'anziano';
    var pill = $('mps-role-pill');
    if (pill) {
      pill.textContent = role === 'anziano' ? '👴 Area Anziano · Cambia' : '👨‍👩‍👧‍👦 Area Figli · Cambia';
    }
    var bAnz = $('mps-sw-anziano');
    var bFig = $('mps-sw-figli');
    if (bAnz) bAnz.classList.toggle('is-active', role === 'anziano');
    if (bFig) bFig.classList.toggle('is-active', role === 'figli');
    var dash = $('mps-figli-home');
    if (dash) dash.hidden = (role !== 'figli');
  }

  function readLocalStatus() {
    function load(k, def) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (_) { return def; } }
    var d = new Date();
    var todayIso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    var sb = load('mps_stobene_v1', {});
    var care = load('mps_care_v1', {});
    var meds = load('mps_meds_v1', []);
    var tkAll = load('mps_meds_taken_v1', {});
    var deadline = localStorage.getItem('mps_stobene_reminder_v1') || '10:00';
    var todaySb = sb && sb[todayIso];
    return {
      displayName: (care && care.name) || '',
      checkinDeadlineHm: deadline,
      lastCheckinDate: todaySb ? todayIso : null,
      lastCheckinAt: todaySb && todaySb.at ? todaySb.at : null,
      medicines: Array.isArray(meds) ? meds : [],
      takenTodayDate: todayIso,
      takenToday: (tkAll && tkAll[todayIso]) || {},
      healthConsent: localStorage.getItem(K_HEALTH_CONSENT) === '1',
    };
  }

  async function syncFromLocal(extra) {
    if (!getToken()) return { ok: false };
    var payload = Object.assign(readLocalStatus(), extra || {});
    return await api('/family/sync', 'POST', payload);
  }

  async function triggerAutoSos(note) {
    if (!getToken()) return { ok: false, error: 'login' };
    var st = readLocalStatus();
    return await api('/family/sos', 'POST', {
      displayName: st.displayName || '',
      note: note || '',
    });
  }

  /* ---------- Scelta iniziale dell'area ---------- */
  function buildRolePicker() {
    if ($('dlg-role-picker')) return;
    var d = document.createElement('dialog');
    d.id = 'dlg-role-picker';
    d.className = 'mps-sheet mps-role-sheet';
    d.setAttribute('aria-labelledby', 'role-picker-title');
    d.innerHTML = [
      '<div class="mps-head"><h2 id="role-picker-title">Benvenuto in Altravì – Mai più soli</h2></div>',
      '<p class="mps-lead">Scegli chi sta usando l’app: vedrai solo quello che ti serve, in modo chiaro e semplice. Puoi cambiare area quando vuoi.</p>',
      '<div class="mps-role-choices">',
      '  <button type="button" class="mps-role-card mps-role-anziano" id="pick-role-anziano">',
      '    <span class="mps-role-ico" aria-hidden="true">👴👵</span>',
      '    <strong>Per la persona anziana</strong>',
      '    <span>Testi grandi, voce chiara, compagnia, «Sto bene», medicine, SOS e lettere spiegate.</span>',
      '  </button>',
      '  <button type="button" class="mps-role-card mps-role-figli" id="pick-role-figli">',
      '    <span class="mps-role-ico" aria-hidden="true">👨‍👩‍👧‍👦</span>',
      '    <strong>Per i figli e i familiari</strong>',
      '    <span>Bacheca famiglia, avvisi automatici email, codice invito, pratiche SPID/deleghe/104 e gestione piano.</span>',
      '  </button>',
      '</div>',
      '<p class="mps-legal-mini">Altravì – Mai più soli non sostituisce il 112 né il medico.</p>'
    ].join('\n');
    document.body.appendChild(d);

    $('pick-role-anziano').addEventListener('click', function () {
      setRole('anziano');
      try { d.close(); } catch (_) { d.removeAttribute('open'); }
    });
    $('pick-role-figli').addEventListener('click', function () {
      setRole('figli');
      try { d.close(); } catch (_) { d.removeAttribute('open'); }
    });
  }

  function openRolePicker() {
    buildRolePicker();
    var d = $('dlg-role-picker');
    if (d) { try { if (!d.open) d.showModal(); } catch (_) { d.setAttribute('open', ''); } }
  }

  /* ---------- Dialogo «Collega un familiare» (lato Anziano) ---------- */
  function buildSeniorLinkDialog() {
    if ($('dlg-family-link')) return;
    var d = document.createElement('dialog');
    d.id = 'dlg-family-link';
    d.className = 'mps-sheet';
    d.setAttribute('aria-labelledby', 'fl-title');
    d.innerHTML = [
      '<div class="mps-head"><h2 id="fl-title">👨‍👩‍👧 Collega un figlio o familiare</h2><button type="button" class="mps-x" data-fl-close aria-label="Chiudi">✕</button></div>',
      '<p class="mps-lead">Crea un codice invito per tuo figlio o un familiare fidato: riceverà avvisi automatici via email se premi SOS, se dimentichi «Sto bene oggi» o una medicina.</p>',
      '<div class="mps-box">',
      '  <label class="mps-label" for="fl-senior-name">Il tuo nome (come vuoi apparire negli avvisi)</label>',
      '  <input id="fl-senior-name" class="mps-in" type="text" placeholder="Es. Mamma Maria o Papà Giuseppe">',
      '  <label class="mps-label" for="fl-relation">Chi vuoi collegare?</label>',
      '  <input id="fl-relation" class="mps-in" type="text" value="Figlio / Figlia" placeholder="Es. Figlia Elena">',
      '  <label class="mps-check-row"><input type="checkbox" id="fl-health-consent"> <span>Acconsento a condividere lo stato «Sto bene», gli orari delle medicine e gli avvisi SOS con i familiari che collego (consenso dati salute, revocabile quando voglio).</span></label>',
      '  <div class="mps-btn-row"><button type="button" class="mps-btn mps-btn-primary" id="fl-create-btn">Crea codice invito</button></div>',
      '  <div id="fl-code-box" class="mps-code-box" hidden></div>',
      '</div>',
      '<div class="mps-box"><h3>Familiari collegati</h3><div id="fl-list"><p class="mps-lead">Caricamento…</p></div></div>',
      '<p class="mps-legal-mini">Puoi scollegare un familiare in qualsiasi momento con un tocco.</p>'
    ].join('\n');
    document.body.appendChild(d);

    d.querySelector('[data-fl-close]').addEventListener('click', function () {
      try { d.close(); } catch (_) { d.removeAttribute('open'); }
    });

    $('fl-create-btn').addEventListener('click', async function () {
      var consent = $('fl-health-consent').checked;
      if (!consent) {
        alert('Spunta prima la casella del consenso per condividere gli avvisi con il familiare.');
        return;
      }
      try { localStorage.setItem(K_HEALTH_CONSENT, '1'); } catch (_) {}
      var seniorName = $('fl-senior-name').value.trim();
      var relation = $('fl-relation').value.trim() || 'Familiare';
      $('fl-create-btn').disabled = true;
      await syncFromLocal({ displayName: seniorName || undefined, healthConsent: true });
      var r = await api('/family/invite', 'POST', { seniorName: seniorName, relation: relation });
      $('fl-create-btn').disabled = false;
      var box = $('fl-code-box');
      if (r.ok && r.data && r.data.inviteCode) {
        var code = r.data.inviteCode;
        var url = r.data.inviteUrl || ('https://altravi.com/?invito=' + code);
        var waMsg = 'Ciao! Collegati al mio Altravì – Mai più soli per ricevere gli avvisi automatici. Usa questo codice: ' + code + ' oppure apri: ' + url;
        box.hidden = false;
        box.innerHTML = [
          '<div class="mps-code-big">' + esc(code) + '</div>',
          '<p class="mps-lead" style="margin:6px 0 10px">Dai questo codice a tuo figlio oppure invialo su WhatsApp:</p>',
          '<div class="mps-btn-row">',
          '  <button type="button" class="mps-btn mps-btn-soft" id="fl-copy-code">Copia codice</button>',
          '  <a class="mps-btn mps-btn-green" href="https://wa.me/?text=' + encodeURIComponent(waMsg) + '" target="_blank" rel="noopener">Invia su WhatsApp</a>',
          '</div>'
        ].join('');
        $('fl-copy-code').addEventListener('click', function () {
          try { navigator.clipboard.writeText(code); $('fl-copy-code').textContent = '✓ Copiato!'; } catch (_) {}
        });
        renderSeniorLinksList();
      } else {
        box.hidden = false;
        box.innerHTML = '<p class="mps-lead">' + esc((r.data && r.data.error && r.data.error.message) || 'Entra prima con la tua email per creare il codice.') + '</p>';
      }
    });
  }

  async function renderSeniorLinksList() {
    var list = $('fl-list');
    if (!list) return;
    if (!getToken()) { list.innerHTML = '<p class="mps-lead">Accedi con la tua email per vedere i familiari collegati.</p>'; return; }
    var r = await api('/family', 'GET');
    if (!r.ok || !r.data || !r.data.ok) { list.innerHTML = '<p class="mps-lead">Non riesco a caricare l’elenco adesso.</p>'; return; }
    state.data = r.data; state.loaded = true;
    var rels = r.data.myRelatives || [];
    if (!rels.length) {
      list.innerHTML = '<p class="mps-lead">Nessun familiare collegato ancora. Crea un codice qui sopra.</p>';
      return;
    }
    list.innerHTML = rels.map(function (l) {
      var st = l.status === 'active' ? '✓ Collegato' : ('In attesa · codice ' + l.invite_code);
      return '<div class="mps-item">'
        + '<div class="mps-item-main">'
        + '<div class="mps-item-title">' + esc(l.relative_name || l.relation || 'Familiare') + '</div>'
        + '<div class="mps-item-meta">' + esc(st) + (l.alert_email ? ' · ' + esc(l.alert_email) : '') + '</div>'
        + '</div>'
        + '<button type="button" class="mps-mini-btn" data-fl-revoke="' + esc(l.id) + '">Scollega</button>'
        + '</div>';
    }).join('');
    list.querySelectorAll('[data-fl-revoke]').forEach(function (b) {
      b.addEventListener('click', async function () {
        if (!confirm('Vuoi scollegare questo familiare dagli avvisi automatici?')) return;
        await api('/family/link?id=' + encodeURIComponent(b.getAttribute('data-fl-revoke')), 'DELETE');
        renderSeniorLinksList();
      });
    });
  }

  function openSeniorLinkDialog() {
    buildSeniorLinkDialog();
    var st = readLocalStatus();
    if ($('fl-senior-name') && !$('fl-senior-name').value && st.displayName) $('fl-senior-name').value = st.displayName;
    if ($('fl-health-consent')) $('fl-health-consent').checked = localStorage.getItem(K_HEALTH_CONSENT) === '1';
    renderSeniorLinksList();
    var d = $('dlg-family-link');
    if (d) { try { d.showModal(); } catch (_) { d.setAttribute('open', ''); } }
  }

  /* ---------- Area dedicata «Per i figli» (Bacheca live + strumenti) ---------- */
  function buildFigliDashboard() {
    var intro = $('intro');
    if (!intro || $('mps-figli-home')) return;

    // Selettore rapido area in cima
    var switcher = document.createElement('div');
    switcher.id = 'mps-area-switcher';
    switcher.className = 'mps-area-switcher';
    switcher.innerHTML = [
      '<button type="button" id="mps-sw-anziano" class="mps-sw-btn">👴 Per la persona anziana</button>',
      '<button type="button" id="mps-sw-figli" class="mps-sw-btn">👨‍👩‍👧‍👦 Per i figli</button>'
    ].join('');
    var facileBar = intro.querySelector('.mps-facile-bar');
    if (facileBar) intro.insertBefore(switcher, facileBar);
    else intro.appendChild(switcher);

    $('mps-sw-anziano').addEventListener('click', function () { setRole('anziano'); });
    $('mps-sw-figli').addEventListener('click', function () { setRole('figli'); });

    // Pulsante vocale grande in cima all'area anziano
    var home = $('mps-home');
    if (home && !$('mps-senior-voice-hero')) {
      var hero = document.createElement('button');
      hero.type = 'button';
      hero.id = 'mps-senior-voice-hero';
      hero.className = 'mps-voice-hero';
      hero.innerHTML = '<span class="mps-vh-ico" aria-hidden="true">🎤</span><span class="mps-vh-txt"><strong>Parla con Altravì</strong><small>Tocca qui e fai due chiacchiere a voce</small></span>';
      hero.addEventListener('click', function () {
        var planNow = window.AltraviaPiani && window.AltraviaPiani.status();
        if (planNow && planNow.paying && !planNow.has_full_features) {
          window.AltraviaPiani.openUpgrade('La compagnia a voce ogni giorno con Livia e Andrea è inclusa nei piani Anziano e Famiglia.');
          return;
        }
        if (window.AltraviMps && window.AltraviMps.openTool) window.AltraviMps.openTool('compagnia', 'Parla o scrivi ad Altravì: come va oggi?');
        var bv = $('btn-voice');
        if (bv && bv.getAttribute('aria-pressed') !== 'true') bv.click();
        var bm = $('btn-mic');
        if (bm) bm.click();
      });
      home.insertBefore(hero, home.firstChild);

      // Aggiungi la card «Collega un familiare» nella griglia anziano
      var grid = home.querySelector('.mps-grid');
      if (grid && !$('mps-card-collega')) {
        var c = document.createElement('button');
        c.type = 'button';
        c.id = 'mps-card-collega';
        c.className = 'mps-card';
        c.innerHTML = '<div class="mps-card-top"><span class="mps-card-ico" aria-hidden="true">🔗</span><span class="mps-badge">Avvisi</span></div><div class="mps-card-title">Collega i figli</div><div class="mps-card-sub">Codice invito per avvisi automatici email</div>';
        c.addEventListener('click', openSeniorLinkDialog);
        grid.appendChild(c);
      }
    }

    // Bacheca dedicata «Per i figli»
    var sec = document.createElement('section');
    sec.id = 'mps-figli-home';
    sec.className = 'mps-figli-home';
    sec.hidden = true;
    sec.setAttribute('aria-label', 'Area Per i figli');
    sec.innerHTML = [
      '<div class="mps-figli-head">',
      '  <h2>👨‍👩‍👧‍👦 Area «Per i figli» · Bacheca famiglia</h2>',
      '  <p>Controlla da qui se mamma o papà hanno confermato «Sto bene», gli avvisi automatici, le medicine e tutte le pratiche burocratiche.</p>',
      '</div>',
      '<div class="mps-box" id="figli-join-box">',
      '  <h3>🔗 Collega mamma o papà con il codice invito</h3>',
      '  <div class="mps-row-2">',
      '    <div><label class="mps-label" for="fj-code">Codice invito (8 caratteri)</label><input id="fj-code" class="mps-in" type="text" placeholder="Es. K7M4P9QR" maxlength="12" style="text-transform:uppercase"></div>',
      '    <div><label class="mps-label" for="fj-name">Il tuo nome</label><input id="fj-name" class="mps-in" type="text" placeholder="Es. Elena"></div>',
      '  </div>',
      '  <div class="mps-row-2">',
      '    <div><label class="mps-label" for="fj-rel">Grado di parentela</label><input id="fj-rel" class="mps-in" type="text" value="Figlio / Figlia"></div>',
      '    <div><label class="mps-label" for="fj-email">Email dove ricevere gli avvisi</label><input id="fj-email" class="mps-in" type="email" placeholder="tua@email.it"></div>',
      '  </div>',
      '  <div class="mps-btn-row"><button type="button" class="mps-btn mps-btn-primary" id="fj-join-btn">Collega familiare</button><button type="button" class="mps-btn mps-btn-soft" id="fj-refresh-btn">Aggiorna bacheca</button></div>',
      '  <div id="fj-msg" class="mps-lead" style="margin-top:8px"></div>',
      '</div>',
      '<div id="figli-linked-list"><div class="mps-box"><p class="mps-lead">Caricamento bacheca famiglia…</p></div></div>',
      '<div class="mps-box">',
      '  <h3>📂 Pratiche e strumenti per i figli (per te o per mamma/papà)</h3>',
      '  <p class="mps-lead">SPID e CIE, autocertificazioni e deleghe in PDF, scadenze casa e tasse, bonus invalidità e Legge 104, confronto bollette luce/gas/internet, diario salute e guide pratiche.</p>',
      '  <div class="mps-btn-row">',
      '    <button type="button" class="mps-btn mps-btn-primary" id="fj-open-pratiche">Apri tutte le pratiche e i moduli PDF</button>',
      '    <a class="mps-btn mps-btn-green" href="' + WA_SUPPORT + '" target="_blank" rel="noopener">💬 Chatta con noi! (WhatsApp)</a>',
      '  </div>',
      '</div>',
      '<p class="mps-legal-mini">Altravì – Mai più soli non sostituisce il 112 né il medico. In caso di emergenza chiama sempre il 112.</p>'
    ].join('\n');

    if (home && home.parentNode) home.parentNode.insertBefore(sec, home.nextSibling);
    else intro.appendChild(sec);

    $('fj-join-btn').addEventListener('click', async function () {
      var code = $('fj-code').value.trim().toUpperCase();
      var name = $('fj-name').value.trim();
      var rel = $('fj-rel').value.trim() || 'Familiare';
      var em = $('fj-email').value.trim();
      if (!code) { $('fj-msg').textContent = 'Inserisci il codice invito di 8 caratteri.'; return; }
      $('fj-join-btn').disabled = true;
      $('fj-msg').textContent = 'Collegamento in corso…';
      var r = await api('/family/join', 'POST', { code: code, relativeName: name, relation: rel, alertEmail: em });
      $('fj-join-btn').disabled = false;
      if (r.ok && r.data && r.data.ok) {
        $('fj-msg').textContent = '✓ Collegamento attivo! Ora riceverai gli avvisi automatici via email.';
        $('fj-code').value = '';
        loadFamilyDashboard();
      } else {
        $('fj-msg').textContent = (r.data && r.data.error && r.data.error.message) || 'Codice non valido.';
      }
    });

    $('fj-refresh-btn').addEventListener('click', loadFamilyDashboard);
    $('fj-open-pratiche').addEventListener('click', function () {
      var btn = $('mps-side-figli') || $('mps-home-figli-btn');
      if (btn) btn.click();
    });
  }

  function payForSenior(seniorUserId, planId) {
    var entry = ((state.data && state.data.linkedSeniors) || []).find(function (e) { return e.link && e.link.senior_user_id === seniorUserId; }) || {};
    var l = entry.link || {};
    var name = (entry.status && entry.status.display_name) || l.senior_name || l.senior_email || 'il tuo familiare';
    if (window.AltraviaPiani) {
      window.AltraviaPiani.open({
        forUserId: seniorUserId,
        forName: name,
        forPlan: entry.plan && entry.plan.paying ? entry.plan.plan : 'nessuno',
        plan: planId || undefined,
        choose: !!planId
      });
    }
  }

  async function loadFamilyDashboard() {
    var box = $('figli-linked-list');
    if (!box) return;
    if (!getToken()) {
      box.innerHTML = '<div class="mps-box"><p class="mps-lead">Accedi con la tua email («Le mie cose» in alto) per vedere lo stato del familiare collegato.</p></div>';
      return;
    }
    try {
      var sess = JSON.parse(localStorage.getItem('altravia_session') || '{}');
      if ($('fj-email') && !$('fj-email').value && sess.email) $('fj-email').value = sess.email;
    } catch (_) {}

    var r = await api('/family', 'GET');
    if (!r.ok || !r.data || !r.data.ok) {
      box.innerHTML = '<div class="mps-box"><p class="mps-lead">Non riesco a caricare la bacheca in questo momento.</p></div>';
      return;
    }
    state.data = r.data; state.loaded = true;
    var seniors = r.data.linkedSeniors || [];
    var today = r.data.todayRome || '';

    if (!seniors.length) {
      box.innerHTML = '<div class="mps-box"><p class="mps-lead">Non hai ancora collegato nessun familiare. Chiedi a mamma o papà di aprire «Collega i figli» e di darti il codice di 8 caratteri.</p></div>';
      return;
    }

    box.innerHTML = seniors.map(function (entry) {
      var l = entry.link;
      var st = entry.status || {};
      var who = st.display_name || l.senior_name || l.senior_email || 'Familiare';
      var sbOk = st.last_checkin_date === today;
      var sbBadge = sbOk
        ? '<span class="mps-badge mps-badge-ok">✓ Sto bene confermato oggi</span>'
        : '<span class="mps-badge mps-badge-warn">In attesa (entro le ' + esc(st.checkin_deadline_hm || '10:00') + ')</span>';
      var meds = Array.isArray(st.medicines) ? st.medicines : [];
      var taken = (st.taken_today_date === today && st.taken_today) ? st.taken_today : {};
      var medsHtml = meds.length
        ? meds.map(function (m) {
            var ok = !!taken[m.id];
            return '<div class="mps-item"><div class="mps-item-main"><div class="mps-item-title">' + (ok ? '✅ ' : '⏰ ') + esc(m.name) + (m.dose ? ' · ' + esc(m.dose) : '') + '</div><div class="mps-item-meta">Orario ' + esc(m.time || '—') + (ok ? ' · Presa alle ' + esc(taken[m.id]) : ' · Non ancora segnata') + (m.stock != null ? ' · Scorta: ' + m.stock : '') + '</div></div></div>';
          }).join('')
        : '<p class="mps-lead">Nessuna medicina inserita ancora.</p>';

      var alerts = entry.alerts || [];
      var alertsHtml = alerts.length
        ? alerts.slice(0, 6).map(function (a) {
            var ico = a.kind === 'sos' ? '🆘' : (a.kind === 'stobene_missed' ? '💚' : '💊');
            var dt = String(a.created_at || '').slice(0, 16).replace('T', ' ');
            return '<div class="mps-item"><div class="mps-item-main"><div class="mps-item-title">' + ico + ' ' + esc(a.subject || a.kind) + '</div><div class="mps-item-meta">' + esc(dt) + ' UTC · ' + (a.delivered ? '✓ Inviato (' + esc(a.channel) + ')' : 'Non consegnato') + '</div></div></div>';
          }).join('')
        : '<p class="mps-lead">Nessun avviso recente: tutto tranquillo.</p>';

      var planName = (entry.plan && entry.plan.planName) || 'Nessun piano';
      var fullFamily = !!entry.fullFamily;
      var payButtons =
        '  <div class="mps-btn-row" style="margin-top:8px">' +
        '    <button type="button" class="mps-btn mps-btn-primary" data-pay-plan="" data-pay-for="' + esc(l.senior_user_id) + '">Paga tu un piano per ' + esc(who) + '</button>' +
        (entry.payerCanManage ? '<button type="button" class="mps-btn mps-btn-soft" data-manage-for="' + esc(l.senior_user_id) + '">Gestisci o disdici l’abbonamento</button>' : '') +
        '  </div>';
      var header =
        '<div class="mps-box mps-senior-card" data-link-id="' + esc(l.id) + '" data-senior-id="' + esc(l.senior_user_id) + '">' +
        '<div class="mps-senior-top"><h3>👤 ' + esc(who) + '</h3>' + (fullFamily ? sbBadge : '') + '</div>' +
        '<p class="mps-lead">Piano attuale: <strong>' + esc(planName) + '</strong> · Avvisi email a: <strong>' + esc(l.alert_email || l.relative_email) + '</strong></p>';
      var prefs = [
        '  <div class="mps-pref-row">',
        '    <label><input type="checkbox" data-pref="alert_sos" ' + (l.alert_sos ? 'checked' : '') + '> Avviso SOS immediato</label>',
        '    <label><input type="checkbox" data-pref="alert_stobene" ' + (l.alert_stobene ? 'checked' : '') + '> Avviso «Sto bene» mancato</label>',
        '    <label><input type="checkbox" data-pref="alert_medicine" ' + (l.alert_medicine ? 'checked' : '') + '> Avviso medicine non prese</label>',
        '  </div>'
      ].join('');
      if (!fullFamily) {
        return header + prefs +
          '<p class="mps-lead">Ricevi gli avvisi automatici se il piano del tuo familiare è attivo. La bacheca famiglia e tutta l’area «Per i figli» sono incluse nel piano Famiglia, per un massimo di due figli.</p>' +
          payButtons + '</div>';
      }
      return [
        header, prefs, payButtons,
        '  <div class="mps-btn-row" style="margin-top:8px">',
        '    <button type="button" class="mps-btn mps-btn-soft" data-check-now="' + esc(l.senior_user_id) + '">Controlla avvisi adesso</button>',
        '  </div>',
        '  <h4 style="margin:14px 0 6px">💊 Medicine di oggi</h4>' + medsHtml,
        '  <h4 style="margin:14px 0 6px">🔔 Ultimi avvisi automatici</h4>' + alertsHtml,
        '</div>'
      ].join(String.fromCharCode(10));
    }).join('');

    box.querySelectorAll('.mps-senior-card').forEach(function (card) {
      var linkId = card.getAttribute('data-link-id');
      card.querySelectorAll('[data-pref]').forEach(function (cb) {
        cb.addEventListener('change', async function () {
          var p = { id: linkId };
          p[cb.getAttribute('data-pref')] = cb.checked;
          await api('/family/link', 'PATCH', p);
        });
      });
      var chk = card.querySelector('[data-check-now]');
      if (chk) chk.addEventListener('click', async function () {
        chk.disabled = true;
        var res = await api('/family/check-alerts', 'POST', { seniorUserId: chk.getAttribute('data-check-now') });
        chk.disabled = false;
        alert(res.ok ? ('Controllo completato. Nuovi avvisi inviati: ' + ((res.data && res.data.sent) || 0)) : 'Errore nel controllo.');
        loadFamilyDashboard();
      });
      card.querySelectorAll('[data-manage-for]').forEach(function (mb) {
        mb.addEventListener('click', async function () {
          mb.disabled = true;
          var res = await api('/portal', 'POST', { forUserId: mb.getAttribute('data-manage-for') });
          mb.disabled = false;
          if (res.ok && res.data && res.data.portalUrl) location.href = res.data.portalUrl;
          else alert((res.data && res.data.error && res.data.error.message) || 'Non riesco ad aprire la gestione adesso.');
        });
      });
      card.querySelectorAll('[data-pay-for]').forEach(function (pb) {
        pb.addEventListener('click', function () {
          payForSenior(pb.getAttribute('data-pay-for'), pb.getAttribute('data-pay-plan'));
        });
      });
    });
  }

  /* ---------- Aggancio automatico ai pulsanti esistenti di Sto bene, Medicine e SOS ---------- */
  function hookExistingActions() {
    document.addEventListener('click', function (ev) {
      var t = ev.target && ev.target.closest ? ev.target.closest('button') : null;
      if (!t) return;
      if (t.id === 'mps-sb-confirm') {
        setTimeout(function () { syncFromLocal({ confirmStoBene: true }); }, 150);
      } else if (t.id === 'mps-sb-save-rem' || t.id === 'mps-med-add' || t.hasAttribute('data-med-take') || t.hasAttribute('data-med-del') || t.id === 'mps-c-save') {
        setTimeout(function () { syncFromLocal(); }, 200);
      } else if (t.id === 'mps-sos-auto-btn') {
        t.disabled = true;
        t.textContent = 'Invio avviso automatico…';
        triggerAutoSos('').then(function (r) {
          t.disabled = false;
          t.textContent = (r.ok && r.data && r.data.sent > 0)
            ? ('✓ Avviso email inviato a ' + r.data.sent + ' familiare/i!')
            : 'Nessun familiare collegato (usa «Collega i figli»)';
        });
      }
    });

    // Inserisce il pulsante «Invia avviso automatico email ai familiari» nel dialogo SOS
    var obs = new MutationObserver(function () {
      var sosDlg = $('dlg-sos');
      if (sosDlg && !$('mps-sos-auto-btn')) {
        var row = sosDlg.querySelector('.mps-box');
        if (row) {
          var b = document.createElement('button');
          b.type = 'button';
          b.id = 'mps-sos-auto-btn';
          b.className = 'mps-btn mps-btn-danger';
          b.style.width = '100%';
          b.style.marginBottom = '10px';
          b.textContent = '🚨 Invia subito avviso automatico email ai familiari collegati';
          row.parentNode.insertBefore(b, row);
        }
      }
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }

  function start() {
    buildFigliDashboard();
    buildRolePicker();
    hookExistingActions();

    // Controlla se l'URL ha ?invito=CODICE
    var params = new URLSearchParams(location.search);
    var invito = params.get('invito');
    if (invito) {
      setRole('figli');
      if ($('fj-code')) $('fj-code').value = invito.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
    } else {
      var savedRole = getRole();
      if (savedRole) {
        setRole(savedRole);
      } else {
        // Default pulito + richiesta scelta alla prima apertura
        document.documentElement.setAttribute('data-area', 'anziano');
        updateRoleSwitchers();
        setTimeout(openRolePicker, 350);
      }
    }

    // Sincronizzazione iniziale leggera se loggato
    if (getToken()) syncFromLocal();
  }

  window.AltraviFamiglia = {
    setRole: setRole,
    getRole: getRole,
    openRolePicker: openRolePicker,
    openSeniorLinkDialog: openSeniorLinkDialog,
    loadFamilyDashboard: loadFamilyDashboard,
    syncFromLocal: syncFromLocal,
    triggerAutoSos: triggerAutoSos,
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
