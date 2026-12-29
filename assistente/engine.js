/*!
 * Altravì — motore di analisi locale (assistantEngine)
 * Funziona tutto nel telefono: nessuna foto e nessun testo viene inviato fuori.
 * Hook opzionale per il futuro: assistantEngine.setRemoteAnalyzer(fn) permette di
 * collegare un servizio esterno senza cambiare l'interfaccia.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.assistantEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VERSION = '1.0.11';
  var remoteAnalyzer = null;

  function setRemoteAnalyzer(fn) { remoteAnalyzer = (typeof fn === 'function') ? fn : null; }
  function hasRemoteAnalyzer() { return !!remoteAnalyzer; }

  // ---------- utilità testo ----------
  function norm(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/[àá]/g, 'a').replace(/[èé]/g, 'e').replace(/[ìí]/g, 'i')
      .replace(/[òó]/g, 'o').replace(/[ùú]/g, 'u')
      .replace(/[’']/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }
  function has(t, re) { return re.test(t); }
  function clean(s) { return String(s || '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim(); }

  var MESI = { gennaio: 1, febbraio: 2, marzo: 3, aprile: 4, maggio: 5, giugno: 6, luglio: 7, agosto: 8, settembre: 9, ottobre: 10, novembre: 11, dicembre: 12 };
  var MESI_NOMI = ['', 'gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  /** Trova le date nel testo. Restituisce [{raw, iso, label, index, near}] in ordine di apparizione. */
  function findDates(text) {
    var src = String(text || '');
    var out = [];
    var re = /\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})\b/g, m;
    while ((m = re.exec(src))) {
      var d = +m[1], mo = +m[2], y = +m[3];
      if (y < 100) y += 2000;
      if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) out.push({ raw: m[0], iso: y + '-' + pad(mo) + '-' + pad(d), label: d + ' ' + MESI_NOMI[mo] + ' ' + y, index: m.index });
    }
    var re2 = /\b(\d{1,2})\s*(?:°)?\s+(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\s+(\d{4})\b/gi;
    while ((m = re2.exec(src))) {
      var d2 = +m[1], mo2 = MESI[m[2].toLowerCase()], y2 = +m[3];
      out.push({ raw: m[0], iso: y2 + '-' + pad(mo2) + '-' + pad(d2), label: d2 + ' ' + MESI_NOMI[mo2] + ' ' + y2, index: m.index });
    }
    out.sort(function (a, b) { return a.index - b.index; });
    var low = norm(src);
    out.forEach(function (x) {
      var before = low.slice(Math.max(0, x.index - 45), x.index);
      x.near = /(scadenz|entro|entro il|pagare entro|termine|da pagare entro|ultimo giorno)/.test(before);
    });
    return out;
  }

  function findDueDate(text) {
    var ds = findDates(text);
    if (!ds.length) return null;
    for (var i = 0; i < ds.length; i++) if (ds[i].near) return ds[i];
    return ds[ds.length - 1];
  }

  /** Trova importi in euro. Preferisce quello vicino a "totale" / "da pagare" / "importo". */
  function findAmount(text) {
    var src = String(text || '');
    var re = /(?:€|eur\b|euro)?\s*(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2}|\d+(?:\.\d{2})?)\s*(?:€|eur\b|euro)?/gi;
    var m, found = [];
    while ((m = re.exec(src))) {
      var raw = m[0];
      var hasCurrency = /€|eur/i.test(raw);
      var num = m[1];
      var hasDecimals = /[.,]\d{2}$/.test(num);
      if (!hasCurrency && !hasDecimals) continue;
      // evita di prendere pezzi di date o codici
      var before = src.slice(Math.max(0, m.index - 40), m.index).toLowerCase();
      if (/[\/.\-]$/.test(src.slice(Math.max(0, m.index - 1), m.index))) continue;
      var val = num.indexOf(',') !== -1 ? parseFloat(num.replace(/\./g, '').replace(',', '.')) : parseFloat(num);
      if (!isFinite(val)) continue;
      var score = 0;
      if (/(totale|da pagare|importo|saldo|dovut)/.test(before)) score += 3;
      if (hasCurrency) score += 1;
      found.push({ raw: raw.trim(), value: val, label: formatEuro(val), score: score, index: m.index });
    }
    if (!found.length) return null;
    found.sort(function (a, b) { return b.score - a.score || a.index - b.index; });
    return found[0];
  }

  function formatEuro(v) {
    var s = v.toFixed(2).replace('.', ',');
    return s.replace(/\B(?=(\d{3})+(?!\d)(?=,))/g, '.') + ' €';
  }

  function findEmails(text) {
    var m = String(text || '').match(/[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}/gi) || [];
    return m.map(function (e) { return e.replace(/[.,;]+$/, ''); });
  }

  function findLinks(text) {
    var m = String(text || '').match(/(?:https?:\/\/|www\.)[^\s<>"')]+|\b[a-z0-9\-]+\.(?:xyz|top|icu|click|shop|online|site|info|live|buzz|rest|cfd)\b(?:\/[^\s]*)?/gi) || [];
    return m;
  }

  // ---------- mittenti noti ----------
  var SENDERS = [
    { key: 'inps', label: 'INPS', re: /\binps\b|istituto nazionale (?:della )?previdenza|pensione|cedolino/ },
    { key: 'ade', label: 'Agenzia delle Entrate', re: /agenzia delle entrate|agenzia entrate|cartella di pagamento|avviso bonario|a\.?d\.?e\b/ },
    { key: 'ader', label: 'Agenzia Entrate-Riscossione', re: /entrate[- ]riscossione|riscossione|cartella esattoriale/ },
    { key: 'comune', label: 'Comune', re: /\bcomune\b|ufficio tributi|\btari\b|\bimu\b|anagrafe/ },
    { key: 'luce', label: 'fornitore della luce', re: /\bluce\b|energia elettrica|elettric|\bkwh\b|corrente/ },
    { key: 'gas', label: 'fornitore del gas', re: /\bgas\b|\bsmc\b|metano/ },
    { key: 'acqua', label: 'fornitore dell\'acqua', re: /\bacqua\b|servizio idrico|acquedotto/ },
    { key: 'telefono', label: 'operatore telefonico', re: /telefon|fibra|internet|\bsim\b|linea fissa/ },
    { key: 'banca', label: 'banca', re: /\bbanca\b|\bbanco\b|conto corrente|postepay|carta di credito|carta di debito|home banking|\biban\b/ },
    { key: 'poste', label: 'Poste Italiane', re: /poste italiane|\bposte\b|banco ?posta|raccomandata/ },
    { key: 'salute', label: 'servizio sanitario', re: /\basl\b|\bulss\b|\bausl\b|cup\b|ospedal|visita medica|ticket sanitario|fascicolo sanitario/ },
    { key: 'corriere', label: 'corriere', re: /corriere|spedizion|pacco|consegn|\bbrt\b|\bdhl\b|\bgls\b|sda\b/ }
  ];
  function detectSender(t) {
    for (var i = 0; i < SENDERS.length; i++) if (SENDERS[i].re.test(t)) return SENDERS[i];
    return null;
  }

  // ---------- segnali di truffa ----------
  var SCAM_SIGNALS = [
    { re: /(codice|codici|pin|password|credenziali|dati) (della |del |di )?(carta|bancomat|conto|accesso|sicurezza)|inserisc[ia] (il |i )?(codice|pin|password|dati)|conferm[ia] (subito )?(i suoi |i tuoi |le sue |i )?(dati|codice|credenziali)|comunic[ai] (il |i )?(codice|pin|dati)/, why: 'Chiede codici, password o dati della carta: INPS, banche e poste non lo fanno mai per messaggio.' },
    { re: /otp|codice di verifica|codice temporaneo/, why: 'Chiede un codice di verifica (OTP): quel codice non va dato a nessuno.' },
    { re: /(sospes|bloccat|disattivat|scadut|annullat|limitat)[oaie]?/, why: 'Dice che qualcosa è sospeso o bloccato, per metterti fretta e farti paura.' },
    { re: /entro (24|48|12|2|1) ?or|immediatamente|subito|urgente|con urgenza|ultimo avviso|oggi stesso/, why: 'Mette fretta ("subito", "entro 24 ore"): è un trucco tipico dei truffatori.' },
    { re: /clicc[ah]|clicca qui|premi (qui|sul link)|accedi (qui|al link)|segua il link|apri il link/, why: 'Invita a cliccare su un link: da lì possono rubare i tuoi dati.' },
    { re: /\.(xyz|top|icu|click|shop|online|site|buzz|rest|cfd)\b|bit\.ly|tinyurl|cutt\.ly|t\.co\//, why: 'Il link porta a un sito strano, diverso da quello ufficiale.' },
    { re: /hai vinto|ha vinto|premio|vincita|rimborso (di|in arrivo)|ti spetta un rimborso|bonus in arrivo/, why: 'Promette premi o rimborsi inattesi: spesso è un\'esca.' },
    { re: /pacco (in giacenza|bloccato|in attesa)|spese di (spedizione|consegna) (non pagate|da pagare)|indirizzo (errato|incompleto)|consegna non riuscita/, why: 'Parla di un pacco bloccato o di piccole spese di consegna: è una truffa molto diffusa.' },
    { re: /mand[ai] (il |un )?(codice|denaro|soldi)|ricarica|buono amazon|gift card|paysafecard|western union/, why: 'Chiede di pagare con ricariche o buoni regalo: nessun ente vero lo chiede.' },
    { re: /sono (tuo|tua) (figlio|figlia|nipote)|ho cambiato numero|nuovo numero|mamma ho|papa ho|mi serve aiuto.*soldi/, why: 'Dice di essere un figlio o nipote con un numero nuovo: prima di fare qualsiasi cosa, chiama il familiare al numero che conosci già.' },
    { re: /multa|verbale|sanzione.*(pagare|link)/, why: 'Parla di multe da pagare tramite link: le multe vere arrivano per posta, non con un link via SMS.' }
  ];

  function scamScore(t, rawText) {
    var reasons = [];
    SCAM_SIGNALS.forEach(function (s) { if (s.re.test(t)) reasons.push(s.why); });
    var links = findLinks(rawText);
    var official = /(inps\.it|agenziaentrate\.gov\.it|poste\.it|pagopa\.gov\.it|\.gov\.it\b)/i;
    var strangeLinks = links.filter(function (l) { return !official.test(l); });
    if (strangeLinks.length && !reasons.some(function (r) { return /link/.test(r); })) {
      reasons.push('Contiene un link (' + strangeLinks[0].slice(0, 60) + '): non aprirlo prima di aver chiesto a qualcuno di fiducia.');
    }
    var pretends = /(inps|banca|poste|agenzia delle entrate|agenzia entrate|carta)/.test(t);
    var score = reasons.length + (pretends && reasons.length ? 1 : 0) + (strangeLinks.length ? 1 : 0);
    return { score: score, reasons: reasons, pretends: pretends, links: strangeLinks };
  }

  // ---------- tipi di documento ----------
  function detectType(t) {
    if (/\btari\b|tassa (sui )?rifiuti/.test(t)) return 'tari';
    if (/raccomandata|avviso di giacenza|atto giudiziario|messo notificatore/.test(t)) return 'raccomandata';
    if (/bollett|fattura|\bkwh\b|\bsmc\b|consumo|fornitura|totale da pagare|importo da pagare|periodo di fatturazione/.test(t)) return 'bolletta';
    if (/\bsms\b|messaggio|whatsapp/.test(t) && t.length < 700) return 'sms';
    if (/contratto|condizioni generali|recesso|firma/.test(t)) return 'contratto';
    if (/\bisee\b|\bdsu\b|assegno unico|invalidita|accompagnamento|verbale/.test(t)) return 'inps';
    if (/agenzia delle entrate|cartella|avviso bonario|730|f24/.test(t)) return 'fisco';
    if (/visita|appuntamento|prenotazione|\bcup\b|referto/.test(t)) return 'appuntamento';
    if (/multa|verbale di contestazione|codice della strada/.test(t)) return 'multa';
    return 'documento';
  }

  var TYPE_NAMES = {
    tari: 'un avviso di pagamento TARI (la tassa sui rifiuti)',
    raccomandata: 'una raccomandata o un avviso di giacenza',
    bolletta: 'una bolletta',
    sms: 'un messaggio (SMS)',
    contratto: 'un contratto',
    inps: 'una comunicazione che riguarda INPS o bonus',
    fisco: 'una comunicazione dell\'Agenzia delle Entrate o una cartella',
    appuntamento: 'un appuntamento o una prenotazione',
    multa: 'una multa',
    documento: 'un documento o una lettera'
  };

  function utilityName(t) {
    if (/\btari\b|rifiuti/.test(t)) return 'della TARI';
    if (/\bluce\b|energia elettrica|elettric|\bkwh\b/.test(t)) return 'della luce';
    if (/\bgas\b|\bsmc\b|metano/.test(t)) return 'del gas';
    if (/\bacqua\b|idrico|acquedotto/.test(t)) return 'dell\'acqua';
    if (/telefon|fibra|internet/.test(t)) return 'del telefono';
    return '';
  }

  // ---------- link pronti ----------
  function normalizePhone(phone) {
    var p = String(phone || '').replace(/[^\d+]/g, '');
    if (!p) return '';
    if (p.indexOf('00') === 0) p = '+' + p.slice(2);
    if (p.charAt(0) === '+') p = p.slice(1);
    if (/^3\d{8,9}$/.test(p)) p = '39' + p; // cellulare italiano senza prefisso
    return p.replace(/\D/g, '');
  }

  function buildMailto(opts) {
    opts = opts || {};
    var to = String(opts.to || '').trim();
    var q = [];
    if (opts.subject) q.push('subject=' + encodeURIComponent(opts.subject));
    if (opts.body) q.push('body=' + encodeURIComponent(opts.body));
    return 'mailto:' + encodeURIComponent(to).replace(/%40/g, '@') + (q.length ? '?' + q.join('&') : '');
  }

  function buildWhatsApp(opts) {
    opts = opts || {};
    var num = normalizePhone(opts.phone);
    return 'https://wa.me/' + num + '?text=' + encodeURIComponent(opts.text || '');
  }

  // ---------- bozze ----------
  function draftEmail(res) {
    var tipo = res.typeLabel || 'documento';
    if (res.level === 'red') {
      return {
        to: '',
        subject: 'Segnalazione di un messaggio sospetto',
        body: 'Buongiorno,\n\nho ricevuto un messaggio che sembra una truffa. Non ho cliccato su nessun link e non ho comunicato alcun dato.\n\nRiassunto del messaggio:\n' + res.excerpt + '\n\nChiedo cortesemente se potete confermarmi che non proviene da voi e indicarmi come segnalarlo.\n\nGrazie,\nCordiali saluti'
      };
    }
    if (res.type === 'bolletta' || res.type === 'tari') {
      var righe = ['Buongiorno,', '', 'vi scrivo in merito a ' + tipo + (res.amount ? ', di importo ' + res.amount.label : '') + (res.dueDate ? ', con scadenza ' + res.dueDate.label : '') + '.'];
      if (res.increase) righe.push('Ho notato un aumento rispetto al periodo precedente e vorrei capire il motivo.');
      righe.push('', 'Vi chiedo cortesemente di spiegarmi in modo semplice le voci principali e, se ci sono errori, di correggerli.', '', 'Resto in attesa di un vostro gentile riscontro.', '', 'Cordiali saluti');
      return { to: res.emails[0] || '', subject: 'Richiesta di chiarimenti su ' + tipo, body: righe.join('\n') };
    }
    if (res.type === 'raccomandata' || res.dueDate) {
      return {
        to: res.emails[0] || '',
        subject: 'Richiesta di chiarimenti sulla comunicazione ricevuta',
        body: 'Buongiorno,\n\nho ricevuto una comunicazione' + (res.dueDate ? ' con scadenza ' + res.dueDate.label : '') + ' e vorrei capire bene cosa mi viene chiesto.\n\nVi chiedo cortesemente di spiegarmi in modo semplice cosa devo fare e se la scadenza indicata è corretta.\n\nGrazie,\nCordiali saluti'
      };
    }
    return {
      to: res.emails[0] || '',
      subject: 'Richiesta di chiarimenti',
      body: 'Buongiorno,\n\nho ricevuto un documento e vorrei capire meglio cosa significa e cosa devo fare.\n\nVi chiedo cortesemente una spiegazione semplice.\n\nGrazie,\nCordiali saluti'
    };
  }

  function familySummary(res, familyName) {
    var lines = ['Ciao' + (familyName ? ' ' + familyName : '') + ', ti mando il riassunto di Altravì.'];
    lines.push('Documento: ' + (res.typeLabel || 'documento') + '.');
    if (res.level === 'red') lines.push('⚠️ Sembra una possibile TRUFFA. Non ho cliccato niente.');
    else if (res.level === 'yellow') lines.push('🟡 C\'è una scadenza da ricordare.');
    else lines.push('🟢 Sembra tutto regolare.');
    if (res.amount) lines.push('Importo: ' + res.amount.label + '.');
    if (res.dueDate) lines.push('Scadenza: ' + res.dueDate.label + '.');
    if (res.whatIs && res.whatIs.length) lines.push(res.whatIs[0]);
    lines.push('Puoi darmi una mano quando hai un momento? Grazie.');
    return lines.join('\n');
  }

  // ---------- analisi documento ----------
  function excerptOf(text) {
    var s = clean(text).replace(/\n+/g, ' ');
    return s.length > 280 ? s.slice(0, 277) + '…' : s;
  }

  function analyzeDocumentSync(text, options) {
    options = options || {};
    var raw = clean(text);
    var t = norm(raw);
    var res = {
      ok: true,
      version: VERSION,
      source: 'locale',
      inputLength: raw.length,
      excerpt: excerptOf(raw),
      emails: findEmails(raw),
      amount: findAmount(raw),
      dueDate: findDueDate(raw),
      increase: /(aument|rincar|piu alt|cresciut|\+\s?\d+\s?%)/.test(t),
      type: 'documento',
      level: 'green',
      reasons: [],
      whatIs: [],
      steps: []
    };

    if (!t || t.replace(/[^a-z0-9]/g, '').length < 8) {
      res.ok = false;
      res.type = 'vuoto';
      res.typeLabel = 'un documento poco leggibile';
      res.level = 'yellow';
      res.title = 'Non riesco a leggere bene';
      res.whatIs = ['La foto o il file è poco leggibile.', 'Forse è sfocata, storta o troppo scura.', 'Riprova con più luce e con il foglio ben dritto.'];
      res.steps = ['Appoggia il foglio su un tavolo, con tanta luce.', 'Tieni il telefono dritto sopra il foglio.', 'Scatta di nuovo la foto.'];
      res.email = { to: '', subject: 'Richiesta di aiuto per un documento', body: 'Buongiorno,\n\nho un documento che non riesco a leggere bene. Puoi aiutarmi?\n\nGrazie' };
      res.whatsappText = familySummary(res, options.familyName);
      res.speech = res.whatIs.join(' ') + ' ' + res.steps.join(' ');
      return res;
    }

    var type = detectType(t);
    var sender = detectSender(t);
    var scam = scamScore(t, raw);
    var isShortMessage = t.length < 700;
    var looksLikeSms = type === 'sms' || /(sms|messaggio)/.test(t) || (isShortMessage && scam.links.length > 0);

    // Truffa: almeno 2 segnali, oppure 1 segnale forte + link strano / finta autorità
    var strong = scam.reasons.length;
    var isScam = scam.score >= 3 || (strong >= 2) || (strong >= 1 && scam.links.length > 0 && looksLikeSms);
    // Una bolletta vera con "scadenza" non è una truffa: serve prudenza
    if (isScam && (type === 'bolletta' || type === 'tari') && !scam.links.length && !/(codice|pin|password|otp|carta di credito)/.test(t)) {
      if (strong < 2) isScam = false;
    }

    res.type = type;
    var util = utilityName(t);
    res.typeLabel = TYPE_NAMES[type] + (type === 'bolletta' && util ? ' ' + util : '');

    if (isScam) {
      res.level = 'red';
      res.title = 'Attenzione: potrebbe essere una truffa';
      res.reasons = scam.reasons.slice(0, 4);
      var chi = sender && scam.pretends ? sender.label : 'qualcuno';
      res.whatIs = [
        'Questo messaggio dice di arrivare da ' + chi + ', ma ci sono segnali di truffa.',
        'Vuole farti cliccare un link o darti fretta per ottenere i tuoi dati.',
        'INPS, banche e Poste non chiedono mai codici o dati della carta per SMS o email.'
      ];
      res.steps = [
        'Non cliccare su nessun link e non rispondere.',
        'Non dare codici, password o dati della carta a nessuno.',
        'Fai vedere il messaggio a ' + (options.familyName || 'un familiare') + ' o a una persona di fiducia.',
        'Se hai già cliccato o dato dei dati, chiama subito la tua banca dal numero scritto sulla carta.'
      ];
    } else {
      var overdue = false;
      if (res.dueDate && options.today) overdue = res.dueDate.iso < options.today;
      var hasDeadline = !!res.dueDate || /scadenz|entro il|sollecito|mancato pagamento|moros/.test(t);
      var urgent = /sollecito|mancato pagamento|moros|ultimo avviso|intimazione|messa in mora|pignorament|distacco|sospensione della fornitura/.test(t);

      if (type === 'bolletta' || type === 'tari') {
        res.whatIs.push('È ' + res.typeLabel + (sender && type === 'bolletta' ? ', inviata dal ' + sender.label : '') + '.');
        if (res.amount && res.dueDate) res.whatIs.push('Devi pagare ' + res.amount.label + ' entro il ' + res.dueDate.label + '.');
        else if (res.amount) res.whatIs.push('L\'importo da pagare è ' + res.amount.label + '.');
        else if (res.dueDate) res.whatIs.push('La scadenza indicata è il ' + res.dueDate.label + '.');
        else res.whatIs.push('Controlla l\'importo e la scadenza scritti sul foglio.');
        if (res.increase) res.whatIs.push('Il documento parla di un aumento rispetto a prima: puoi chiedere spiegazioni.');
        else res.whatIs.push('Se qualcosa non ti torna, puoi chiedere spiegazioni al mittente.');
      } else if (type === 'raccomandata') {
        res.whatIs.push('È una raccomandata o un avviso di giacenza: è posta importante.');
        res.whatIs.push(res.dueDate ? 'C\'è una data da ricordare: ' + res.dueDate.label + '.' : 'Va ritirata o letta presto, perché può contenere scadenze.');
        res.whatIs.push('Se è un avviso di giacenza, la lettera ti aspetta all\'ufficio postale.');
      } else if (type === 'contratto') {
        res.whatIs.push('È un contratto o una proposta di contratto.');
        res.whatIs.push('Prima di firmare, controlla durata, costi e come si disdice.');
        res.whatIs.push(res.dueDate ? 'C\'è una data indicata: ' + res.dueDate.label + '.' : 'Non firmare se qualcosa non ti è chiaro.');
      } else {
        res.whatIs.push('È ' + res.typeLabel + (sender ? ', da parte di ' + sender.label : '') + '.');
        if (res.dueDate) res.whatIs.push('C\'è una data da ricordare: ' + res.dueDate.label + '.');
        if (res.amount) res.whatIs.push('L\'importo indicato è ' + res.amount.label + '.');
        if (res.whatIs.length < 3) res.whatIs.push('Leggi con calma i passi qui sotto per sapere cosa fare.');
      }
      res.whatIs = res.whatIs.slice(0, 3);

      if (urgent || overdue) {
        res.level = 'red';
        res.title = overdue ? 'Attenzione: la scadenza sembra passata' : 'Attenzione: c\'è un sollecito';
        res.reasons.push(overdue ? 'La data indicata (' + res.dueDate.label + ') risulta già passata.' : 'Il documento parla di un sollecito o di un mancato pagamento.');
        res.steps = [
          'Controlla se hai già pagato: cerca la ricevuta.',
          'Se non hai pagato, occupatene oggi stesso o chiedi aiuto a ' + (options.familyName || 'un familiare') + '.',
          'Se hai già pagato, tieni la ricevuta e mandala al mittente con l\'email pronta qui sotto.'
        ];
      } else if (hasDeadline || type === 'raccomandata') {
        res.level = 'yellow';
        res.title = 'C\'è una scadenza da ricordare';
        res.reasons.push(res.dueDate ? 'Scadenza trovata: ' + res.dueDate.label + '.' : 'Il documento parla di una scadenza o è posta importante.');
      } else {
        res.level = 'green';
        res.title = 'Sembra tutto regolare';
        res.reasons.push('Non ho trovato richieste di codici, link strani o minacce.');
      }

      if (!res.steps.length) {
        if (type === 'bolletta' || type === 'tari') {
          res.steps = [
            res.dueDate ? 'Segna la scadenza: ' + res.dueDate.label + '.' : 'Cerca la scadenza scritta sul foglio e segnala.',
            'Paga con il metodo che preferisci: posta, banca o online, come indicato nel foglio.',
            'Conserva la ricevuta del pagamento.'
          ];
          if (res.increase) res.steps.push('Se l\'aumento ti sembra sbagliato, usa l\'email pronta qui sotto per chiedere spiegazioni.');
        } else if (type === 'raccomandata') {
          res.steps = [
            'Se è un avviso, vai all\'ufficio postale con l\'avviso e un documento.',
            'Leggi la lettera con calma e cerca eventuali date.',
            'Se non capisci, mandane il riassunto a ' + (options.familyName || 'un familiare') + ' con il tasto qui sotto.'
          ];
        } else if (type === 'contratto') {
          res.steps = ['Non firmare subito.', 'Leggi durata, prezzo e condizioni per disdire.', 'Fallo vedere a ' + (options.familyName || 'una persona di fiducia') + ' prima di firmare.'];
        } else {
          res.steps = ['Leggi con calma cosa viene chiesto.', res.dueDate ? 'Segna la data: ' + res.dueDate.label + '.' : 'Controlla se ci sono date o importi.', 'Se hai dubbi, chiedi aiuto a ' + (options.familyName || 'un familiare') + ' con il tasto qui sotto.'];
        }
      }
    }

    res.email = draftEmail(res);
    res.whatsappText = familySummary(res, options.familyName);
    res.speech = [res.title + '.', res.whatIs.join(' '), 'Cosa fare adesso.', res.steps.map(function (s, i) { return (i + 1) + '. ' + s; }).join(' ')].join(' ');
    return res;
  }

  /** Analisi documento. Se è collegato un servizio esterno, prova quello e in caso di errore usa l'analisi locale. */
  function analyzeDocument(text, options) {
    var local = analyzeDocumentSync(text, options);
    if (!remoteAnalyzer) return Promise.resolve(local);
    return Promise.resolve()
      .then(function () { return remoteAnalyzer({ kind: 'document', text: text, options: options || {}, local: local }); })
      .then(function (r) { return r && typeof r === 'object' ? Object.assign({}, local, r, { source: 'esterno' }) : local; })
      .catch(function () { return local; });
  }

  // ---------- risposte alle domande ----------
  var LINKS = {
    cedolino: 'https://www.inps.it/it/it/dettaglio-scheda.it.schede-servizio-strumento.schede-servizi.cedolino-della-pensione-50615.cedolino-della-pensione.html',
    assegnoUnico: 'https://www.inps.it/it/it/dettaglio-scheda.it.schede-servizio-strumento.schede-servizi.assegno-unico-e-universale-per-i-figli-a-carico-55984.assegno-unico-e-universale-per-i-figli-a-carico.html',
    isee: 'https://www.inps.it/it/it/dettaglio-scheda.it.schede-servizio-strumento.schede-servizi.Portale-unico-ISEE.html',
    anpr: 'https://www.anagrafenazionale.interno.it/',
    fse: 'https://www.fascicolosanitario.gov.it/',
    bonusSociale: 'https://www.arera.it/consumatori/bonus-sociale',
    adi: 'https://www.inps.it/it/it/dettaglio-scheda.it.schede-servizio-strumento.schede-servizi.assegno-di-inclusione-adi.html',
    sfl: 'https://www.inps.it/it/it/dettaglio-scheda.it.schede-servizio-strumento.schede-servizi.supporto-per-la-formazione-e-il-lavoro-sfl-.html',
    permessi104: 'https://www.inps.it/it/it/dettaglio-scheda.it.schede-servizio-strumento.schede-servizi.50098.indennit-per-permessi-fruiti-dai-lavoratori-per-assistere-familiari-disabili-in-situazione-di-gravit-o-fruiti-dai-lavoratori-disabili.html',
    invalidita: 'https://www.inps.it/it/it/dettaglio-scheda.it.schede-servizio-strumento.schede-servizi.domanda-invalidita-civile-e-accertamento-sanitario-50004.accertamento-sanitario.html',
    dirittiok: 'https://dirittiok.com/'
  };

  function answerQuestionSync(question, options) {
    options = options || {};
    var t = norm(question);
    var fam = options.familyName || 'un familiare';
    var a = { ok: true, source: 'locale', title: '', text: [], steps: [], links: [], actions: [], level: 'green' };

    // se sembra il testo di un messaggio/documento incollato, analizzalo come documento
    var scam = scamScore(t, String(question || ''));
    if ((scam.score >= 3 || scam.reasons.length >= 2) && /(sms|messaggio|link|clicc|http|www\.)/.test(t)) {
      var d = analyzeDocumentSync(question, options);
      a.title = d.title; a.text = d.whatIs; a.steps = d.steps; a.level = d.level; a.document = d;
      a.actions = ['email', 'whatsapp', 'foto'];
      a.speech = d.speech;
      return a;
    }

    if (/truff|sms stran|messaggio stran|sospett|phishing/.test(t)) {
      a.title = 'Come riconoscere una truffa';
      a.text = ['Le truffe spesso arrivano per SMS, email o telefonata e dicono di venire da INPS, banca o Poste.', 'Chiedono di cliccare un link, di dare codici o mettono fretta.', 'Gli enti veri non chiedono mai password o dati della carta per messaggio.'];
      a.steps = ['Non cliccare e non rispondere.', 'Fotografa o fai uno screenshot del messaggio.', 'Mandalo a me con il tasto foto: ti dico se è una truffa.'];
      a.actions = ['foto', 'whatsapp'];
    } else if (/pension|cedolin/.test(t)) {
      a.title = 'Come vedere la pensione INPS';
      a.text = ['Il cedolino della pensione si vede sul sito INPS, entrando con il tuo SPID o la tua CIE.', 'Altravì non entra mai al posto tuo e non ti chiede password.', 'Se preferisci, il CAF o un patronato può stamparlo per te.'];
      a.steps = ['Tocca il link qui sotto: si apre la pagina giusta dell\'INPS.', 'Premi "Utilizza il servizio" ed entra con SPID o CIE.', 'Se ti blocchi, fai uno screenshot e mandamelo con il tasto foto.'];
      a.links = [{ label: 'Apri il cedolino pensione INPS', url: LINKS.cedolino }];
      a.actions = ['screenshot', 'whatsapp'];
    } else if (/bollett|luce|gas\b|rincar|consum/.test(t)) {
      a.title = 'Capire una bolletta';
      a.text = ['In una bolletta le cose importanti sono tre: quanto pagare, entro quando, e il consumo.', 'Se c\'è un aumento forte rispetto a prima, puoi chiedere spiegazioni al fornitore.', 'Io posso leggerla per te e prepararti l\'email già scritta.'];
      a.steps = ['Tocca il tasto foto e fotografa la bolletta.', 'Leggi il semaforo e i passi che ti mostro.', 'Se serve, apri l\'email pronta e premi solo Invia.'];
      a.actions = ['foto', 'whatsapp'];
    } else if (/bonus|agevolazion|contribut|aiut[oi] economic|carta acquisti|assegno unico|isee/.test(t)) {
      a.title = 'Quali bonus puoi chiedere';
      a.text = ['Dipende da età, ISEE e da chi vive con te.', 'Con 3 semplici domande ti mostro i bonus più adatti.', 'Poi puoi controllare anche su DirittiOk.'];
      a.steps = ['Tocca "Controlla i tuoi bonus".', 'Rispondi alle 3 domande.', 'Guarda l\'elenco e apri i link ufficiali.'];
      a.actions = ['bonus', 'whatsapp'];
      a.links = [{ label: 'Controlla i bonus su DirittiOk', url: LINKS.dirittiok }];
    } else if (/raccomandat|giacenza|postino/.test(t)) {
      a.title = 'Hai ricevuto una raccomandata';
      a.text = ['Una raccomandata è posta importante e può contenere scadenze.', 'Se non eri in casa, il postino lascia un avviso di giacenza: la lettera ti aspetta in posta.', 'Porta l\'avviso e un documento per ritirarla.'];
      a.steps = ['Ritira la lettera in posta se hai l\'avviso.', 'Fotografala con il tasto foto.', 'Ti dico cos\'è e cosa fare.'];
      a.actions = ['foto', 'whatsapp'];
    } else if (/spid|cie\b|password/.test(t)) {
      a.title = 'SPID e CIE';
      a.text = ['SPID e CIE sono personali: servono per entrare nei siti pubblici.', 'Altravì non ti chiederà mai la password dello SPID.', 'Se non riesci a entrare, puoi farti aiutare da ' + fam + ' o da un CAF.'];
      a.steps = ['Prepara telefono e password.', 'Se ti blocchi su una schermata, fai uno screenshot.', 'Mandamelo con il tasto foto e ti dico dove premere.'];
      a.actions = ['screenshot', 'whatsapp'];
    } else if (/certificat|anagraf|stato di famiglia|residenza/.test(t)) {
      a.title = 'Certificati anagrafici';
      a.text = ['Molti certificati anagrafici si scaricano gratis dal sito ANPR.', 'Si entra con SPID o CIE.', 'In alternativa li rilascia l\'anagrafe del Comune.'];
      a.steps = ['Tocca il link qui sotto.', 'Entra con SPID o CIE.', 'Scegli il certificato che ti serve.'];
      a.links = [{ label: 'Apri i certificati ANPR', url: LINKS.anpr }];
      a.actions = ['screenshot', 'whatsapp'];
    } else if (/medic|sanitar|fascicolo|visita|ricetta|esame/.test(t)) {
      a.title = 'Salute e Fascicolo Sanitario';
      a.text = ['Referti e ricette si trovano spesso nel Fascicolo Sanitario Elettronico.', 'Si entra con SPID o CIE.', 'Per prenotare una visita puoi chiamare il CUP.'];
      a.steps = ['Tocca il link qui sotto.', 'Entra con SPID o CIE.', 'Se ti blocchi, mandami uno screenshot.'];
      a.links = [{ label: 'Apri il Fascicolo Sanitario', url: LINKS.fse }];
      a.actions = ['screenshot', 'whatsapp'];
    } else if (/pec\b|posta certificata/.test(t)) {
      a.title = 'Mandare una PEC';
      a.text = ['La PEC è una email con valore legale.', 'Io posso prepararti il testo già scritto.', 'Poi lo copi nella tua PEC e premi Invia tu.'];
      a.steps = ['Fotografa il documento a cui vuoi rispondere.', 'Apri l\'email pronta e copia il testo.', 'Incollalo nella tua PEC e premi Invia.'];
      a.actions = ['foto', 'whatsapp'];
    } else {
      a.title = 'Ti aiuto volentieri';
      a.text = ['Posso spiegarti lettere, bollette, SMS e contratti.', 'Posso dirti se un messaggio sembra una truffa.', 'Posso mostrarti i bonus adatti a te e portarti sulle pagine giuste di INPS e PA.'];
      a.steps = ['Se hai un foglio o un messaggio, tocca "Fotografa".', 'Se cerchi un bonus, tocca "Controlla i tuoi bonus".', 'Oppure chiedi aiuto a ' + fam + ' con il tasto WhatsApp.'];
      a.actions = ['foto', 'bonus', 'whatsapp'];
    }
    a.speech = [a.title + '.', a.text.join(' '), a.steps.map(function (s, i) { return (i + 1) + '. ' + s; }).join(' ')].join(' ');
    return a;
  }

  function answerQuestion(question, options) {
    var local = answerQuestionSync(question, options);
    if (!remoteAnalyzer) return Promise.resolve(local);
    return Promise.resolve()
      .then(function () { return remoteAnalyzer({ kind: 'question', text: question, options: options || {}, local: local }); })
      .then(function (r) { return r && typeof r === 'object' ? Object.assign({}, local, r, { source: 'esterno' }) : local; })
      .catch(function () { return local; });
  }

  // ---------- bonus ----------
  var BONUS = {
    assegnoUnico: { id: 'assegnoUnico', name: 'Assegno Unico e Universale', desc: 'Un aiuto mensile per ogni figlio a carico fino a 21 anni. Si chiede all\'INPS, anche senza ISEE (in quel caso con l\'importo minimo).', url: LINKS.assegnoUnico },
    bonusSociale: { id: 'bonusSociale', name: 'Bonus Sociale luce, gas e acqua', desc: 'Uno sconto automatico sulle bollette per chi ha un ISEE basso. Serve avere un ISEE aggiornato: non si fa domanda.', url: LINKS.bonusSociale },
    cartaAcquisti: { id: 'cartaAcquisti', name: 'Carta Acquisti', desc: 'Una carta con cui lo Stato aiuta a pagare cibo, bollette e medicine. Per chi ha almeno 65 anni oppure bambini sotto i 3 anni, con ISEE basso.', url: LINKS.invalidita.replace(/domanda-invalidita.*/, '') && 'https://www.inps.it/it/it.html' },
    dedicata: { id: 'dedicata', name: 'Carta "Dedicata a te"', desc: 'Una carta per la spesa alimentare destinata a famiglie con ISEE basso. Viene assegnata dai Comuni in base alle liste disponibili.', url: 'https://www.inps.it/it/it.html' },
    ticket: { id: 'ticket', name: 'Esenzione ticket sanitario', desc: 'Permette di non pagare il ticket per visite ed esami. Spesso spetta agli over 65 con reddito basso, ai bambini sotto i 6 anni e per alcune condizioni.', url: LINKS.fse },
    adi: { id: 'adi', name: 'Assegno di Inclusione (ADI)', desc: 'Un sostegno per famiglie in difficoltà con almeno un componente minorenne, over 60, disabile o in condizione di svantaggio, con ISEE basso.', url: LINKS.adi },
    sfl: { id: 'sfl', name: 'Supporto Formazione e Lavoro (SFL)', desc: 'Un aiuto mensile per chi ha tra 18 e 59 anni e partecipa a percorsi di formazione o lavoro, con ISEE basso.', url: LINKS.sfl },
    legge104: { id: 'legge104', name: 'Legge 104 e supporto al caregiver', desc: 'Permessi sul lavoro e agevolazioni per chi ha una disabilità o assiste un familiare. Alcune Regioni hanno anche contributi per i caregiver.', url: LINKS.permessi104 }
  };
  // La Carta Acquisti è gestita con Poste: la pagina INPS dedicata non è stabile, quindi si rimanda alla pagina ufficiale INPS.
  BONUS.cartaAcquisti.url = 'https://www.inps.it/it/it.html';
  BONUS.dedicata.url = 'https://www.inps.it/it/it.html';

  var INVALIDITA_URL = 'https://www.inps.it/it/it/dettaglio-scheda.it.schede-servizio-strumento.schede-servizi.domanda-invalidita-civile-e-accertamento-sanitario-50004.accertamento-sanitario.html';
  var BONUS_DIS = {
    assegnoInvalidita: { id: 'assegnoInvalidita', name: 'Assegno mensile di invalidità civile', desc: 'Un assegno mensile per chi ha un\'invalidità riconosciuta tra il 74% e il 99%, se il reddito rientra nelle soglie previste. Da verificare con Patronato o INPS.', url: INVALIDITA_URL },
    ticketInvalidita: { id: 'ticketInvalidita', name: 'Esenzione ticket sanitario per invalidità', desc: 'Con un\'invalidità riconosciuta si può avere l\'esenzione dal ticket, in base alla percentuale e alla condizione riconosciuta. Si verifica con la ASL.', url: LINKS.fse },
    ausili: { id: 'ausili', name: 'Ausili e protesi tramite ASL', desc: 'La ASL può fornire ausili e protesi previsti per la tua condizione, con la prescrizione dello specialista. Chiedi all\'ufficio protesi della ASL.', url: LINKS.fse },
    accompagnamento: { id: 'accompagnamento', name: 'Indennità di accompagnamento', desc: 'Un aiuto mensile per chi non riesce a camminare senza aiuto o non può fare da solo le attività quotidiane. Se riconosciuta, non dipende dal reddito.', url: 'https://www.inps.it/it/it/dettaglio-approfondimento.schede-informative.indennit-di-accompagnamento-agli-invalidi-civili.html' },
    pensioneInabilita: { id: 'pensioneInabilita', name: 'Pensione di inabilità civile (100%)', desc: 'Una pensione per chi ha un\'invalidità del 100%, se il reddito rientra nelle soglie previste. Da verificare con Patronato o INPS.', url: 'https://www.inps.it/it/it/dettaglio-approfondimento.schede-informative.pensione-di-inabilit-agli-invalidi-civili.html' },
    ticketTotale: { id: 'ticketTotale', name: 'Esenzione totale ticket sanitario', desc: 'Con invalidità del 100% si ha di solito l\'esenzione totale dal ticket per visite ed esami. Controlla il codice di esenzione con la ASL.', url: LINKS.fse },
    prestazioneUniversale: { id: 'prestazioneUniversale', name: 'Prestazione Universale per anziani non autosufficienti', desc: 'Un sostegno per chi ha più di 80 anni, riceve l\'indennità di accompagnamento e ha un ISEE basso. Da verificare all\'INPS o al Patronato.', url: 'https://www.inps.it/it/it/dettaglio-scheda.it.schede-servizio-strumento.schede-servizi.decreto-anziani-prestazione-universale.html' },
    agevolazioni104: { id: 'agevolazioni104', name: 'Agevolazioni Legge 104', desc: 'Con la Legge 104 riconosciuta si possono avere IVA al 4% e detrazione del 19% su ausili, tecnologia e auto per la disabilità, ed esenzione dal bollo auto dove prevista.', url: 'https://www.inps.it/it/it/dettaglio-approfondimento.schede-informative.50651.agevolazioni-fiscali-e-contrassegno-invalidi.html' },
    permessi104: { id: 'permessi104', name: 'Permessi lavorativi per il familiare che assiste', desc: 'Il familiare che assiste una persona con Legge 104 in situazione di gravità può avere permessi retribuiti sul lavoro.', url: LINKS.permessi104 },
    detrazioniCarico: { id: 'detrazioniCarico', name: 'Detrazioni fiscali per familiari a carico', desc: 'Chi ha familiari a carico può avere detrazioni nella dichiarazione dei redditi. Da verificare con CAF o commercialista.', url: 'https://www.agenziaentrate.gov.it/portale/' },
    nucleoCarico: { id: 'nucleoCarico', name: 'Assegno Unico e agevolazioni per il nucleo familiare', desc: 'Con familiari a carico conviene controllare l\'Assegno Unico e le agevolazioni legate all\'ISEE, tenendo l\'ISEE aggiornato.', url: LINKS.assegnoUnico },
    chiediDisabilita: { id: 'chiediDisabilita', name: 'Non sai se hai diritto a invalidità, 104 o accompagnamento?', desc: 'Puoi chiedere con calma al tuo medico di base, oppure a un Patronato, che di solito è gratuito. Ti diranno se si può fare domanda e quali documenti servono.', url: INVALIDITA_URL }
  };

  /**
   * profile: { age: 'under18'|'18-59'|'60-66'|'67plus', isee: 'basso'|'medio'|'alto'|'nonso', household: 'solo'|'coppia'|'figli'|'disabilita' }
   */
  function filterBonus(profile) {
    profile = profile || {};
    var age = profile.age || '';
    var isee = profile.isee || 'nonso';
    var hh = profile.household || '';
    var lowOrUnknown = isee === 'basso' || isee === 'nonso' || isee === '';
    var out = [];
    function add(b, note) { var x = Object.assign({}, b); if (note) x.note = note; if (!out.some(function (o) { return o.id === x.id; })) out.push(x); }

    if (hh === 'figli') add(BONUS.assegnoUnico);
    if (lowOrUnknown) add(BONUS.bonusSociale, isee === 'nonso' ? 'Serve conoscere l\'ISEE: puoi farlo al CAF, spesso gratis.' : '');
    if (lowOrUnknown && (age === '67plus' || age === '60-66' || hh === 'figli')) add(BONUS.cartaAcquisti, 'Per over 65 o bambini sotto i 3 anni.');
    if (lowOrUnknown) add(BONUS.dedicata);
    if (age === '67plus' || age === '60-66' || isee === 'basso' || hh === 'figli') add(BONUS.ticket);
    if (lowOrUnknown && (hh === 'figli' || hh === 'disabilita' || age === '60-66' || age === '67plus')) add(BONUS.adi);
    if (lowOrUnknown && (age === '18-59' || age === 'under18')) add(BONUS.sfl);
    if (hh === 'disabilita') add(BONUS.legge104);

    var dis = profile.disability || '';
    if (dis === 'parziale') {
      add(BONUS_DIS.assegnoInvalidita);
      add(BONUS_DIS.ticketInvalidita);
      add(BONUS_DIS.ausili);
    } else if (dis === 'totale') {
      add(BONUS_DIS.accompagnamento);
      add(BONUS_DIS.pensioneInabilita);
      add(BONUS_DIS.ticketTotale);
      if ((age === '67plus') && lowOrUnknown) add(BONUS_DIS.prestazioneUniversale, 'Pensata per chi ha più di 80 anni.');
    } else if (dis === 'legge104') {
      add(BONUS_DIS.agevolazioni104);
      add(BONUS_DIS.permessi104);
    } else if (dis === 'nonso') {
      add(BONUS_DIS.chiediDisabilita);
    }
    if (hh === 'carico') {
      add(BONUS_DIS.detrazioniCarico);
      add(BONUS_DIS.nucleoCarico);
    }
    if (!out.length) {
      add(BONUS.bonusSociale, 'Anche con ISEE medio può valere la pena verificare le soglie aggiornate.');
      add(BONUS.ticket);
    }
    return out;
  }


  /* ─── CONTROLLO SICURO DEI LINK (email, SMS, lettere) ─── */
  var OFFICIAL_DOMAINS = [
    { d: 'inps.it', name: 'INPS' },
    { d: 'poste.it', name: 'Poste Italiane' },
    { d: 'postecert.it', name: 'PosteCert (PEC)' },
    { d: 'agenziaentrate.gov.it', name: 'Agenzia delle Entrate' },
    { d: 'agenziaentrateriscossione.gov.it', name: 'Agenzia Entrate-Riscossione' },
    { d: 'pagopa.gov.it', name: 'PagoPA' },
    { d: 'spid.gov.it', name: 'SPID' },
    { d: 'salute.gov.it', name: 'Ministero della Salute' },
    { d: 'gov.it', name: 'Ente pubblico italiano (.gov.it)' },
    { d: 'fascicolosanitario.regione.veneto.it', name: 'Fascicolo Sanitario' },
    { d: 'aruba.it', name: 'Aruba' },
    { d: 'pec.it', name: 'Aruba PEC' },
    { d: 'legalmail.it', name: 'Legalmail PEC' },
    { d: 'intesasanpaolo.com', name: 'Intesa Sanpaolo' },
    { d: 'unicredit.it', name: 'UniCredit' },
    { d: 'finecobank.com', name: 'Fineco' },
    { d: 'bper.it', name: 'BPER Banca' },
    { d: 'bancobpm.it', name: 'Banco BPM' },
    { d: 'nexi.it', name: 'Nexi' },
    { d: 'paypal.com', name: 'PayPal' },
    { d: 'enel.it', name: 'Enel' },
    { d: 'eni.com', name: 'Eni' },
    { d: 'eniplenitude.com', name: 'Eni Plenitude' },
    { d: 'a2a.it', name: 'A2A' },
    { d: 'gruppohera.it', name: 'Hera' },
    { d: 'tim.it', name: 'TIM' },
    { d: 'vodafone.it', name: 'Vodafone' },
    { d: 'windtre.it', name: 'WINDTRE' },
    { d: 'iliad.it', name: 'Iliad' },
    { d: 'google.com', name: 'Google' },
    { d: 'amazon.it', name: 'Amazon' },
    { d: 'altravi.com', name: 'Altravì' },
    { d: 'lostey.app', name: 'Lostey' }
  ];

  var BRAND_TOKENS = [
    { tok: 'inps', name: 'INPS', official: ['inps.it'] },
    { tok: 'postepay', name: 'PostePay', official: ['poste.it', 'postepay.it'] },
    { tok: 'bancoposta', name: 'BancoPosta', official: ['poste.it'] },
    { tok: 'poste', name: 'Poste Italiane', official: ['poste.it', 'postecert.it'] },
    { tok: 'agenziaentrate', name: 'Agenzia delle Entrate', official: ['agenziaentrate.gov.it', 'agenziaentrateriscossione.gov.it'] },
    { tok: 'pagopa', name: 'PagoPA', official: ['pagopa.gov.it', 'pagopa.it'] },
    { tok: 'spid', name: 'SPID', official: ['spid.gov.it'] },
    { tok: 'intesa', name: 'Intesa Sanpaolo', official: ['intesasanpaolo.com'] },
    { tok: 'unicredit', name: 'UniCredit', official: ['unicredit.it'] },
    { tok: 'fineco', name: 'Fineco', official: ['finecobank.com'] },
    { tok: 'nexi', name: 'Nexi', official: ['nexi.it'] },
    { tok: 'paypal', name: 'PayPal', official: ['paypal.com'] },
    { tok: 'enel', name: 'Enel', official: ['enel.it', 'enel.com'] },
    { tok: 'amazon', name: 'Amazon', official: ['amazon.it', 'amazon.com'] },
    { tok: 'aruba', name: 'Aruba', official: ['aruba.it', 'pec.it'] },
    { tok: 'dhl', name: 'DHL', official: ['dhl.com', 'dhl.it'] },
    { tok: 'brt', name: 'BRT', official: ['brt.it'] },
    { tok: 'gls', name: 'GLS', official: ['gls-italy.com', 'gls-group.eu'] }
  ];

  var SHORTENER_DOMAINS = ['bit.ly', 'tinyurl.com', 't.co', 'cutt.ly', 'rb.gy', 'is.gd', 'ow.ly', 'shorturl.at', 'rebrand.ly', 'tiny.cc', 'goo.gl'];
  var RISKY_TLDS = ['xyz', 'top', 'click', 'loan', 'buzz', 'tk', 'ml', 'ga', 'cf', 'gq', 'work', 'cam', 'icu', 'rest', 'monster'];

  function hostMatches(host, base) {
    return host === base || host.slice(-(base.length + 1)) === '.' + base;
  }

  function extractLinks(text) {
    var src = String(text || '');
    var rx = /(?:https?:\/\/[^\s<>"'()\[\]]+|\bwww\.[a-z0-9.-]+\.[a-z]{2,}(?:\/[^\s<>"'()\[\]]*)?)/gi;
    var out = [];
    var seen = {};
    var m;
    while ((m = rx.exec(src)) !== null) {
      var u = m[0].replace(/[.,;:!?)'"\]]+$/, '');
      if (/^www\./i.test(u)) u = 'https://' + u;
      if (!seen[u]) {
        seen[u] = true;
        out.push(u);
      }
      if (out.length >= 12) break;
    }
    return out;
  }

  function inspectLink(rawUrl) {
    var input = String(rawUrl || '').trim();
    if (/^www\./i.test(input)) input = 'https://' + input;
    var parsed;
    try { parsed = new URL(input); } catch (e) {
      return {
        url: input,
        domain: input,
        protocol: '',
        level: 'red',
        badge: 'Indirizzo non valido',
        title: 'Questo link non sembra un sito vero',
        explanation: 'L\'indirizzo è scritto in modo strano o incompleto. Non aprirlo e fallo vedere a un familiare.',
        reasons: ['Indirizzo web non valido'],
        isOfficial: false,
        officialName: '',
        speech: 'Attenzione: questo link non sembra un sito vero. Non aprirlo e chiedi a un familiare.'
      };
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        url: input,
        domain: parsed.hostname || input,
        protocol: parsed.protocol,
        level: 'red',
        badge: 'Link bloccato per sicurezza',
        title: 'Questo tipo di collegamento non è sicuro',
        explanation: 'Apri solo normali siti internet che iniziano con https.',
        reasons: ['Tipo di collegamento non sicuro'],
        isOfficial: false,
        officialName: '',
        speech: 'Attenzione: questo collegamento non è sicuro. Chiudilo senza aprirlo.'
      };
    }

    var host = (parsed.hostname || '').toLowerCase().replace(/^www\./, '');
    var reasons = [];
    var level = 'yellow';
    var officialName = '';

    for (var i = 0; i < OFFICIAL_DOMAINS.length; i++) {
      if (hostMatches(host, OFFICIAL_DOMAINS[i].d)) {
        officialName = OFFICIAL_DOMAINS[i].name;
        break;
      }
    }

    var hasAtTrick = Boolean(parsed.username || parsed.password || /@/.test(parsed.href.split('/')[2] || ''));
    var isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
    var isPuny = /(^|\.)xn--/.test(host);
    var isShortener = SHORTENER_DOMAINS.some(function (d) { return hostMatches(host, d); });
    var tld = host.split('.').pop() || '';
    var isRiskyTld = RISKY_TLDS.indexOf(tld) !== -1;

    var fakeBrand = '';
    if (!officialName) {
      for (var b = 0; b < BRAND_TOKENS.length; b++) {
        var bt = BRAND_TOKENS[b];
        var inOfficial = bt.official.some(function (od) { return hostMatches(host, od); });
        if (!inOfficial && (host.indexOf(bt.tok) !== -1 || parsed.pathname.toLowerCase().indexOf('/' + bt.tok) !== -1)) {
          fakeBrand = bt.name;
          break;
        }
      }
    }

    if (hasAtTrick) { level = 'red'; reasons.push('Usa un trucco nell\'indirizzo (@) per fingere di essere un altro sito.'); }
    if (isIp) { level = 'red'; reasons.push('È fatto solo di numeri invece di un nome vero.'); }
    if (isPuny) { level = 'red'; reasons.push('Contiene caratteri camuffati per imitare un altro sito.'); }
    if (fakeBrand) { level = 'red'; reasons.push('Nomina ' + fakeBrand + ', ma il vero sito è ' + host + ' — NON è il sito ufficiale di ' + fakeBrand + '.'); }
    if (isShortener) { level = 'red'; reasons.push('È un link accorciato: nasconde il vero sito dove porta.'); }
    if (isRiskyTld) { level = 'red'; reasons.push('Finisce con .' + tld + ', spesso usato per siti truffa.'); }

    if (level !== 'red') {
      if (officialName) {
        if (parsed.protocol === 'http:') {
          level = 'yellow';
          reasons.push('È il sito di ' + officialName + ', ma il link non usa la connessione protetta (https).');
        } else {
          level = 'green';
          reasons.push('Indirizzo ufficiale riconosciuto: ' + officialName + ' (' + host + ').');
        }
      } else {
        level = 'yellow';
        if (parsed.protocol === 'http:') reasons.push('Il sito non ha il lucchetto di sicurezza (usa http invece di https).');
        reasons.push('Non è nella lista degli enti ufficiali (INPS, Poste, banche): aprilo solo se conosci bene chi te l\'ha mandato.');
      }
    }

    var badge = level === 'red' ? 'Attenzione: possibile truffa' : (level === 'green' ? 'Sito ufficiale riconosciuto' : 'Controlla bene prima di aprire');
    var title = level === 'red'
      ? (fakeBrand ? 'Non è il vero sito di ' + fakeBrand : 'Questo link ha segnali di truffa')
      : (level === 'green' ? 'Porta al sito ufficiale di ' + officialName : 'Questo link porta a: ' + host);
    var explanation = level === 'red'
      ? 'Ti consiglio di NON aprirlo e di non inserire mai codici, password o numeri di carta. Se hai dubbi, mandalo a un familiare qui sotto.'
      : (level === 'green'
        ? 'Il dominio vero è ' + host + '. Anche sui siti ufficiali, non dare mai codici ricevuti per SMS a nessuno.'
        : 'Il vero sito a cui porta è ' + host + '. Se non conosci chi ti ha scritto, chiedi prima a un familiare.');
    var speech = (level === 'red' ? 'Attenzione! ' : '') + title + '. ' + reasons.join(' ') + ' ' + explanation;

    return {
      url: parsed.href,
      domain: host,
      protocol: parsed.protocol,
      level: level,
      badge: badge,
      title: title,
      explanation: explanation,
      reasons: reasons,
      isOfficial: Boolean(officialName && level === 'green'),
      officialName: officialName,
      speech: speech
    };
  }

  /* ─── ESTRAZIONE SCADENZA DA LETTERA O EMAIL ─── */
  function extractDeadlineCandidate(text, fallbackTitle) {
    var raw = String(text || '');
    var due = findDueDate(raw);
    if (!due) {
      var dates = findDates(raw);
      if (dates && dates.length) due = dates[0];
    }
    if (!due || !due.iso) return null;
    var iso = due.iso;
    var amtObj = findAmount(raw);
    var amt = amtObj ? (amtObj.label || amtObj.raw || '') : '';
    var kind = /visita|ospedale|medico|esame|analisi|ambulatorio|dottor/i.test(raw) ? 'visita'
      : (/bolletta|fattura|tari|luce|gas|acqua|pagare|importo|rata/i.test(raw) ? 'bolletta'
      : (/inps|pensione|caf|patronato|comune|agenzia/i.test(raw) ? 'ufficio' : 'altro'));
    var title = String(fallbackTitle || '').trim();
    if (!title) {
      title = kind === 'visita' ? 'Visita o esame medico'
        : (kind === 'ufficio' ? 'Pratica INPS o ufficio'
        : (kind === 'bolletta' ? 'Bolletta o pagamento' : 'Promemoria da lettera'));
    }
    return {
      title: title.slice(0, 70),
      dateIso: iso,
      dateLabel: due.label || iso,
      amount: amt || '',
      kind: kind
    };
  }

  /* ─── RISPOSTA LOCALE PER «CHIACCHIERA CON ME» (quando il servizio AI non risponde) ─── */
  function localChatReply(text, mode) {
    var q = String(text || '').trim();
    var low = q.toLowerCase();

    if (/dolore al petto|non respiro|manca il respiro|svenut|cadut[oa]|ambulanza|sangue|infarto|ictus|sto molto male|aiutami sto male/i.test(low)) {
      return {
        reply: 'Se non ti senti bene o è un\'emergenza, chiama subito il 112 oppure avvisa un familiare qui sotto. Non aspettare.',
        speech: 'Se non ti senti bene o è un\'emergenza, chiama subito il 112 oppure avvisa un familiare.',
        emergency: true,
        suggestFamilyAlert: true
      };
    }

    if (/\b(pensione|inps|bolletta|luce|gas|tari|sms|truffa|link|bonus|isee|spid|cie|raccomandata|delega|pec|gmail|email|posta)\b/i.test(low)) {
      var ans = answerQuestionSync(q);
      var r = (ans.title ? ans.title + '. ' : '') + (ans.explanation || '') + (ans.steps && ans.steps.length ? ' ' + ans.steps[0] : '');
      return { reply: r, speech: r, emergency: false, suggestFamilyAlert: false };
    }

    if (/\b(ciao|buongiorno|buonasera|buonanotte|salve|come stai|tutto bene)\b/i.test(low)) {
      var g = mode === 'sera'
        ? 'Buonasera! Che piacere sentirti. Com\'è andata la tua giornata? Se vuoi possiamo chiacchierare un po\', oppure controllare le medicine o una lettera.'
        : 'Ciao! Sono qui con te, tutto bene. Tu come ti senti oggi? Dimmi pure cosa ti passa per la testa, oppure se hai bisogno di una mano con una lettera o le tue email.';
      return { reply: g, speech: g, emergency: false, suggestFamilyAlert: false };
    }

    if (/\b(solo|sola|triste|gi[uù]|malincon|nessuno|paura|preoccupat|ansia)\b/i.test(low)) {
      var s = 'Mi dispiace sentirti così, ma hai fatto bene a scrivermi. A volte basta una voce amica per sentirsi un po\' più leggeri: vuoi raccontarmi cosa ti preoccupa, oppure vuoi mandare un salutino veloce a un familiare su WhatsApp?';
      return { reply: s, speech: s, emergency: false, suggestFamilyAlert: true };
    }

    if (/\b(grazie|gentile|brav[oa])\b/i.test(low)) {
      var t = 'Ma figurati, è sempre un piacere! Quando vuoi fare due chiacchiere o hai bisogno di controllare una lettera o una medicina, io sono sempre qui.';
      return { reply: t, speech: t, emergency: false, suggestFamilyAlert: false };
    }

    if (/\b(medicin|pillol|farmac|pressione|dottore|visita)\b/i.test(low)) {
      var m = 'Per le medicine e le visite è sempre meglio seguire le indicazioni del tuo medico. Se vuoi, nella schermata «Le mie medicine» puoi segnare quelle di oggi e avvisare i tuoi familiari su WhatsApp.';
      return { reply: m, speech: m, emergency: false, suggestFamilyAlert: false };
    }

    var fallback = 'Ti ascolto volentieri. Raccontami pure con calma! Se invece hai un dubbio su una bolletta, un SMS strano, le tue email o l\'INPS, posso aiutarti subito dai tasti grandi della schermata iniziale.';
    return { reply: fallback, speech: fallback, emergency: false, suggestFamilyAlert: false };
  }

  return {
    VERSION: VERSION,
    extractLinks: extractLinks,
    inspectLink: inspectLink,
    extractDeadlineCandidate: extractDeadlineCandidate,
    localChatReply: localChatReply,
    LINKS: LINKS,
    BONUS: BONUS,
    setRemoteAnalyzer: setRemoteAnalyzer,
    hasRemoteAnalyzer: hasRemoteAnalyzer,
    normalizeText: norm,
    findDates: findDates,
    findDueDate: findDueDate,
    findAmount: findAmount,
    findEmails: findEmails,
    normalizePhone: normalizePhone,
    buildMailto: buildMailto,
    buildWhatsApp: buildWhatsApp,
    analyzeDocument: analyzeDocument,
    analyzeDocumentSync: analyzeDocumentSync,
    answerQuestion: answerQuestion,
    answerQuestionSync: answerQuestionSync,
    filterBonus: filterBonus
  };
});
