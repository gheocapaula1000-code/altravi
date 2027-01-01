/* Altravì — La mia memoria (memoria personale). v0.1.62 */
(function () {
  var API = 'https://jpunnzgixcghuydstdlt.supabase.co/functions/v1/altravi-ia';
  var btn = document.getElementById('storico-memoria');
  var dlg = document.getElementById('dlg-memoria');
  if (!btn || !dlg) return;
  var sw = document.getElementById('memoria-attiva');
  var stato = document.getElementById('memoria-stato');
  var lista = document.getElementById('memoria-lista');
  var tutto = document.getElementById('memoria-cancella-tutto');
  var msg = document.getElementById('memoria-msg');
  var confermaTutto = false;

  function getToken() {
    try {
      var s = JSON.parse(localStorage.getItem('altravia_session') || 'null');
      return (s && s.access_token) || '';
    } catch (_) { return ''; }
  }
  function call(method, query, body) {
    var h = { 'Content-Type': 'application/json' };
    var tok = getToken();
    if (tok) h.Authorization = 'Bearer ' + tok;
    return fetch(API + '/memory' + (query || ''), { method: method, headers: h, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { d._status = r.status; return d; }); });
  }
  function say(t) { if (msg) msg.textContent = t || ''; }

  function render(d) {
    lista.innerHTML = '';
    confermaTutto = false;
    tutto.textContent = 'Cancella tutta la memoria';
    if (!getToken()) {
      sw.disabled = true;
      stato.textContent = 'Per usare la memoria entra con la tua email.';
      tutto.hidden = true;
      return;
    }
    sw.disabled = false;
    var items = (d && d.memories) || [];
    sw.checked = !(d && d.enabled === false);
    sw.parentNode.querySelector('span').textContent = sw.checked ? 'Memoria accesa' : 'Memoria spenta';
    if (!sw.checked) stato.textContent = 'La memoria è spenta: non uso quello che ho ricordato e non salvo cose nuove. Quello che avevo ricordato resta qui finché non lo cancelli.';
    else if (!items.length) stato.textContent = 'Non ho ancora ricordato niente di te. Raccontami qualcosa, per esempio come ti chiami o come preferisci le risposte.';
    else stato.textContent = items.length === 1 ? 'Ho ricordato una cosa di te:' : 'Ho ricordato ' + items.length + ' cose di te:';
    items.forEach(function (m) {
      var row = document.createElement('div');
      row.className = 'memoria-riga';
      var t = document.createElement('span');
      t.className = 'memoria-testo';
      t.textContent = m.content;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'memoria-cancella';
      b.textContent = 'Cancella';
      b.setAttribute('aria-label', 'Cancella: ' + m.content);
      b.addEventListener('click', function () {
        b.disabled = true;
        call('DELETE', '?id=' + encodeURIComponent(m.id)).then(function (r) {
          if (r && r.ok) { say('Cancellato.'); load(); }
          else { b.disabled = false; say('Non riesco a cancellare adesso. Riprova tra poco.'); }
        }).catch(function () { b.disabled = false; say('Non riesco a cancellare adesso. Riprova tra poco.'); });
      });
      row.appendChild(t);
      row.appendChild(b);
      lista.appendChild(row);
    });
    tutto.hidden = !items.length;
  }

  function load() {
    if (!getToken()) { render(null); return; }
    stato.textContent = 'Sto leggendo…';
    call('GET').then(function (d) {
      if (d && d.ok) render(d);
      else { stato.textContent = (d && d.error && d.error.message) || 'Non riesco a leggere la tua memoria adesso. Riprova tra poco.'; }
    }).catch(function () { stato.textContent = 'Non riesco a leggere la tua memoria adesso. Riprova tra poco.'; });
  }

  btn.addEventListener('click', function () {
    say('');
    try { dlg.showModal(); } catch (_) { dlg.setAttribute('open', ''); }
    load();
    var st = document.getElementById('storico');
    if (st && window.innerWidth < 900 && document.body.classList.contains('storico-aperto')) {
      var c = document.getElementById('storico-close'); if (c) c.click();
    }
  });

  sw.addEventListener('change', function () {
    var on = sw.checked;
    sw.disabled = true;
    call('POST', '', { enabled: on }).then(function (r) {
      if (!(r && r.ok)) say('Non riesco a cambiare questa impostazione adesso. Riprova tra poco.');
      else say(on ? 'Memoria accesa.' : 'Memoria spenta.');
      load();
    }).catch(function () { say('Non riesco a cambiare questa impostazione adesso. Riprova tra poco.'); load(); });
  });

  tutto.addEventListener('click', function () {
    if (!confermaTutto) { confermaTutto = true; tutto.textContent = 'Tocca di nuovo per cancellare tutto'; return; }
    tutto.disabled = true;
    call('DELETE', '?all=1').then(function (r) {
      tutto.disabled = false;
      if (r && r.ok) { say('Ho cancellato tutta la memoria.'); load(); }
      else say('Non riesco a cancellare adesso. Riprova tra poco.');
    }).catch(function () { tutto.disabled = false; say('Non riesco a cancellare adesso. Riprova tra poco.'); });
  });
})();
