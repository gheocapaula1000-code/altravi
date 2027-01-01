/* Altravì — Invita un amico. v0.1.58 */
(function () {
  var btn = document.getElementById('storico-invita');
  var dlg = document.getElementById('dlg-invita');
  if (!btn || !dlg) return;
  var TESTO = 'Ciao! Ti va di provare Altravì? È un\'intelligenza artificiale semplice da usare: le scrivi o le parli a voce e ti risponde subito. Puoi provarla gratis qui: https://altravi.com';
  var VIDEO = '/condividi/altravi.mp4';
  var testo = document.getElementById('invita-testo');
  var manda = document.getElementById('invita-manda');
  var copia = document.getElementById('invita-copia');
  var stato = document.getElementById('invita-stato');
  if (testo) testo.textContent = TESTO;
  var file = null;
  function prepara() {
    if (file) return Promise.resolve(file);
    return fetch(VIDEO).then(function (r) { return r.ok ? r.blob() : null; }).then(function (b) {
      if (b) { try { file = new File([b], 'altravi.mp4', { type: 'video/mp4' }); } catch (_) {} }
      return file;
    }).catch(function () { return null; });
  }
  function puoFile() {
    try { return !!(file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })); } catch (_) { return false; }
  }
  function whatsapp() {
    stato.textContent = 'Si apre WhatsApp con il messaggio. Se vuoi, puoi mandare anche il video dalla pagina «Condividi Altravì».';
    var u = 'https://wa.me/?text=' + encodeURIComponent(TESTO);
    var w = window.open(u, '_blank', 'noopener');
    if (!w) location.href = u;
  }
  btn.addEventListener('click', function () {
    stato.textContent = '';
    prepara();
    try { dlg.showModal(); } catch (_) { dlg.setAttribute('open', ''); }
    if (window.innerWidth < 900) { var c = document.getElementById('storico-close'); if (c && document.getElementById('storico') && document.getElementById('storico').classList.contains('aperto')) c.click(); }
  });
  manda.addEventListener('click', function () {
    stato.textContent = '';
    if (puoFile()) {
      navigator.share({ files: [file], text: TESTO, title: 'Invito ad Altravì' }).then(function () {
        stato.textContent = 'Grazie per aver invitato un amico!';
      }, function (e) {
        if (e && e.name === 'AbortError') return;
        navigator.share({ files: [file] }).catch(function () { whatsapp(); });
      });
      return;
    }
    if (navigator.share && !file) {
      navigator.share({ text: TESTO, title: 'Invito ad Altravì' }).catch(function (e) { if (!(e && e.name === 'AbortError')) whatsapp(); });
      return;
    }
    whatsapp();
  });
  copia.addEventListener('click', function () {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(TESTO).then(function () { stato.textContent = 'Messaggio copiato. Incollalo dove vuoi.'; }, function () { stato.textContent = 'Non riesco a copiare. Tieni premuto sul messaggio per copiarlo.'; });
    } else stato.textContent = 'Tieni premuto sul messaggio per copiarlo.';
  });
})();
