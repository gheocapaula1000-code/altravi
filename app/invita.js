/* Altravì — Invita un amico (solo Base, Plus, Max: ricarica 5 € automatica, max 1 al mese). v0.1.73 */
(function () {
  var API = 'https://jpunnzgixcghuydstdlt.supabase.co/functions/v1/altravi-ia';
  var btn = document.getElementById('storico-invita');
  var dlg = document.getElementById('dlg-invita');
  if (!btn || !dlg) return;
  var testo = document.getElementById('invita-testo');
  var manda = document.getElementById('invita-manda');
  var copia = document.getElementById('invita-copia');
  var stato = document.getElementById('invita-stato');
  var currentText = "Ciao! Uso Altravì tutti i giorni: è un'intelligenza artificiale semplice da usare, anche a voce. Scoprila dal mio invito: https://altravi.com";

  function getToken() {
    try {
      var s = JSON.parse(localStorage.getItem('altravia_session') || 'null');
      return (s && s.access_token) || '';
    } catch (_) { return ''; }
  }

  async function openInvite() {
    if (window.innerWidth < 900) {
      var c = document.getElementById('storico-close');
      if (c && document.getElementById('storico') && document.getElementById('storico').classList.contains('aperto')) c.click();
    }
    var tok = getToken();
    if (!tok) {
      if (window.Altravia && window.Altravia.login) window.Altravia.login();
      return;
    }
    stato.textContent = 'Carico il tuo link di invito…';
    try {
      var res = await fetch(API + '/invite', { headers: { Authorization: 'Bearer ' + tok } });
      var data = await res.json().catch(function () { return {}; });
      if (res.status === 402) {
        if (window.AltraviaPiani && window.AltraviaPiani.openUpgrade) {
          window.AltraviaPiani.openUpgrade('Invita un amico è incluso nei piani Anziano e Famiglia.');
        }
        return;
      }
      if (res.ok && data && data.ok && data.url) {
        currentText = "Ciao! Uso Altravì tutti i giorni: è un'intelligenza artificiale semplice da usare, anche a voce. Scoprila dal mio invito: " + data.url;
        if (testo) testo.textContent = currentText;
        var rem = Math.max(0, (data.maxPerMonth || 1) - (data.rewardedThisMonth || 0));
        stato.textContent = rem > 0
          ? 'Quando un amico si abbona dal tuo link ricevi subito una ricarica gratuita da 5 € (max 1 al mese).'
          : 'Hai già ricevuto il premio invito di questo mese! Il prossimo mese potrai riceverne un altro.';
      } else {
        stato.textContent = (data && data.error && data.error.message) || 'Non riesco a caricare il link adesso.';
      }
    } catch (_) {
      stato.textContent = 'Errore di connessione.';
    }
    try { dlg.showModal(); } catch (_) { dlg.setAttribute('open', ''); }
  }

  btn.addEventListener('click', openInvite);
  manda.addEventListener('click', function () {
    if (navigator.share) {
      navigator.share({ text: currentText, title: 'Invito ad Altravì' }).catch(function () {});
      return;
    }
    var u = 'https://wa.me/?text=' + encodeURIComponent(currentText);
    var w = window.open(u, '_blank', 'noopener');
    if (!w) location.href = u;
  });
  copia.addEventListener('click', function () {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(currentText).then(function () {
        stato.textContent = 'Link e messaggio copiati! Incollali dove vuoi.';
      });
    }
  });
})();
