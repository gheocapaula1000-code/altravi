/* Altravì Assistente 1.1.9 — Bonus che potrebbero spettarti, Voglio disdire, Scadenze dell'anno.
   Tutto funziona sul telefono: nessuna chiamata al servizio intelligente e nessun credito usato. */
(function () {
  'use strict';

  var B = window.__altraviBridge;
  if (!B) return;
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var VERIFICATO = 'verificato il 30/12/2026';

  // ---------------- WhatsApp ai familiari ----------------
  function cleanPhone(raw) {
    var d = String(raw || '').replace(/[^\d+]/g, '');
    if (d.indexOf('00') === 0) d = '+' + d.slice(2);
    if (d.indexOf('+') === 0) d = d.slice(1);
    if (/^3\d{8,9}$/.test(d)) d = '39' + d;
    return d;
  }
  function waHref(phone, text) {
    var num = cleanPhone(phone);
    return (num ? 'https://wa.me/' + num : 'https://wa.me/') + '?text=' + encodeURIComponent(text);
  }
  function familyButtons(text, label) {
    var list = [];
    try { list = (B.contacts ? B.contacts() : []) || []; } catch (e) { list = []; }
    list = list.filter(function (c) { return c && (c.phone || c.name); }).slice(0, 3);
    var html = '<div class="aiuti-wa">';
    if (!list.length) {
      html += '<a class="btn btn-wa btn-block" href="' + esc(waHref('', text)) + '" target="_blank" rel="noopener">💬 ' + esc(label) + '</a>';
    } else {
      list.forEach(function (c) {
        var msg = c.name ? text.replace(/^Ciao,/, 'Ciao ' + c.name + ',') : text;
        html += '<a class="btn btn-wa btn-block" href="' + esc(waHref(c.phone, msg)) + '" target="_blank" rel="noopener">💬 ' + esc(label) + (c.name && list.length > 1 ? ' (' + esc(c.name) + ')' : (c.name ? ' ' + esc(c.name) : '')) + '</a>';
      });
    }
    html += '</div>';
    return html;
  }

  // ================================================================
  // 1. BONUS CHE POTREBBERO SPETTARTI
  // ================================================================
  var SRC = {
    isee: { label: 'INPS – Portale unico ISEE', url: 'https://www.inps.it/it/it/dettaglio-scheda.it.schede-servizio-strumento.schede-servizi.Portale-unico-ISEE.html' },
    iseeValidita: { label: 'INPS – Carta acquisti (validità dell\'ISEE)', url: 'https://www.inps.it/it/it/dettaglio-approfondimento.schede-informative.la-carta-acquisti.html' },
    arera: { label: 'ARERA – soglia ISEE dei bonus sociali', url: 'https://www.arera.it/comunicati-stampa/dettaglio/bonus-sociali-arera-alza-a-9796-euro-la-soglia-isee-per-laccesso-alle-agevolazioni-per-acqua-luce-gas-e-rifiuti' },
    rifiuti: { label: 'ARERA – bonus sociale rifiuti', url: 'https://www.arera.it/consumatori/bonus-sociale/bonus-sociale-per-disagio-economico/bonus-sociale-rifiuti-2-1' },
    carta: { label: 'INPS – La Carta acquisti', url: 'https://www.inps.it/it/it/dettaglio-approfondimento.schede-informative.la-carta-acquisti.html' },
    dedicata: { label: 'INPS – Carta «Dedicata a te» 2026-2027', url: 'https://www.inps.it/it/it/inps-comunica/notizie/dettaglio-news-page.news.2026.09.carta-dedicata-a-te-modalit-operative-per-il-2026-2027.html' },
    rai: { label: 'Agenzia delle Entrate – canone TV over 75', url: 'https://www.agenziaentrate.gov.it/portale/schede/agevolazioni/canone-tv/casi-particolari-di-esonero-tv/cittadini-ultrasettantacinquenni' },
    quattordicesima: { label: 'INPS – Quattordicesima', url: 'https://www.inps.it/it/it/dettaglio-scheda.it.schede-servizio-strumento.schede-servizi.quattordicesima-50602.quattordicesima.html' },
    assegno: { label: 'INPS – Assegno sociale', url: 'https://www.inps.it/it/it/dettaglio-scheda.it.schede-servizio-strumento.schede-servizi.assegno-sociale-50184.assegno-sociale.html' },
    pu: { label: 'INPS – Prestazione Universale', url: 'https://www.inps.it/it/it/dettaglio-scheda.it.schede-servizio-strumento.schede-servizi.decreto-anziani-prestazione-universale.html' },
    mef: { label: 'MEF – principali misure della manovra 2027', url: 'https://www.mef.gov.it/focus/Principali-misure-della-manovra-2027/' },
    auu: { label: 'INPS – Assegno Unico', url: 'https://www.inps.it/it/it/dettaglio-scheda.it.schede-servizio-strumento.schede-servizi.assegno-unico-e-universale-per-i-figli-a-carico-55984.assegno-unico-e-universale-per-i-figli-a-carico.html' }
  };

  // gruppi: tutti = sempre mostrato; over65, over75, pensione, famiglia, figli
  var BONUS = [
    {
      id: 'isee', gruppi: ['tutti'], nome: 'ISEE: il documento da cui partono molti aiuti',
      cosa: 'L\'ISEE è un documento che riassume la situazione economica della famiglia. Serve per chiedere molti bonus e sconti.',
      chi: 'Chiunque voglia chiedere un aiuto legato al reddito.',
      quanto: 'L\'ISEE vale dalla data in cui lo presenti fino al 31 dicembre dello stesso anno. A gennaio va rifatto.',
      come: ['Vai al CAF, che spesso lo fa gratis, oppure fallo online sul sito INPS.', 'Porta i documenti che ti chiede il CAF.', 'Tieni l\'ISEE nuovo: serve per i bonus dell\'anno.'],
      fonti: [SRC.isee, SRC.iseeValidita]
    },
    {
      id: 'bollette', gruppi: ['tutti'], nome: 'Sconto sulle bollette di luce, gas e acqua',
      cosa: 'Si chiama bonus sociale. È uno sconto sulle bollette per le famiglie con ISEE basso. Arriva da solo: non devi fare domanda.',
      chi: 'Famiglie con ISEE basso, anche chi vive in condominio.',
      quanto: 'Dal 1° gennaio 2026 lo sconto spetta con ISEE fino a 9.796 €, oppure fino a 20.000 € se in famiglia ci sono almeno 4 figli a carico. ARERA aggiorna questa soglia ogni tre anni. La soglia per il 2027 non è ancora stata pubblicata da ARERA: controlla la pagina ufficiale.',
      come: ['Fai l\'ISEE ogni anno, al CAF o sul sito INPS.', 'Se l\'ISEE è sotto la soglia, lo sconto arriva da solo in bolletta.', 'Controlla sulla bolletta se c\'è la voce dello sconto.'],
      fonti: [SRC.arera]
    },
    {
      id: 'rifiuti', gruppi: ['tutti'], nome: 'Sconto sulla tassa dei rifiuti (TARI)',
      cosa: 'È uno sconto del 25% sulla tassa dei rifiuti, per chi ha un ISEE basso. Arriva da solo, l\'anno dopo.',
      chi: 'Famiglie con ISEE basso. La tassa deve essere intestata a una persona della famiglia.',
      quanto: 'Sconto del 25%. Le soglie ISEE sono le stesse delle bollette: dal 2026 fino a 9.796 €, oppure fino a 20.000 € con almeno 4 figli a carico. La soglia 2027 non è ancora pubblicata.',
      come: ['Fai l\'ISEE ogni anno.', 'Lo sconto arriva nell\'avviso TARI dell\'anno successivo.'],
      fonti: [SRC.rifiuti, SRC.arera]
    },
    {
      id: 'carta', gruppi: ['over65', 'figli'], nome: 'Carta acquisti (la «Social Card»)',
      cosa: 'Una carta per fare la spesa e pagare le bollette di luce e gas. Non si possono ritirare contanti.',
      chi: 'Chi ha 65 anni o più, oppure famiglie con un bambino sotto i 3 anni, con redditi e ISEE bassi.',
      quanto: 'Sulla carta arrivano 80 € ogni due mesi. Per il 2026 l\'ISEE deve essere sotto 8.230,81 €. I limiti per il 2027 non sono ancora pubblicati dall\'INPS.',
      come: ['Fai l\'ISEE.', 'Compila il modulo di domanda e portalo in un ufficio postale.', 'Se la domanda è accettata, ritiri la carta in posta.'],
      fonti: [SRC.carta]
    },
    {
      id: 'dedicata', gruppi: ['tutti'], nome: 'Carta «Dedicata a te»',
      cosa: 'Una carta per comprare cibo. Non si fa domanda: le famiglie vengono scelte in automatico.',
      chi: 'Famiglie che vivono in Italia con ISEE fino a 15.000 €. Non spetta a chi riceve già l\'Assegno di Inclusione, la Carta acquisti o altri aiuti contro la povertà.',
      quanto: '500 € per il 2026 e 500 € per il 2027. La ricarica del 2027 arriva da aprile 2027.',
      come: ['Non serve fare domanda.', 'Il Comune pubblica l\'elenco di chi la riceve.', 'La carta si ritira in posta.'],
      fonti: [SRC.dedicata]
    },
    {
      id: 'rai', gruppi: ['over75'], nome: 'Non pagare il canone TV dopo i 75 anni',
      cosa: 'Chi ha compiuto 75 anni e ha redditi bassi può chiedere di non pagare il canone della TV.',
      chi: 'Chi ha almeno 75 anni, se il reddito suo e del coniuge insieme non supera 8.000 € l\'anno, e se in casa non vivono altre persone con un reddito proprio (colf e badanti non contano).',
      quanto: 'Non si paga il canone. Se hai compiuto 75 anni entro il 31 gennaio, vale per tutto l\'anno. Se li hai compiuti tra il 1° febbraio e il 31 luglio, vale dalla seconda metà dell\'anno.',
      come: ['Compila la dichiarazione per l\'esonero del canone (la trovi sul sito dell\'Agenzia delle Entrate).', 'Mandala per raccomandata, per PEC, oppure consegnala a un ufficio dell\'Agenzia delle Entrate.', 'Se le condizioni restano uguali, l\'anno dopo non devi rifarla.'],
      fonti: [SRC.rai]
    },
    {
      id: 'salute75', gruppi: ['over75', 'pensione'], nome: 'Contributo di 300 € per le spese di salute',
      cosa: 'Un aiuto una tantum, cioè dato una sola volta, per comprare medicine e prestazioni sanitarie. È previsto dalla legge di bilancio 2027.',
      chi: 'Chi ha compiuto 75 anni entro il 31 dicembre 2026 e riceve pensioni e assegni per non più di 28.000 € l\'anno (riferiti al 2025).',
      quanto: '300 €, dati su domanda e accreditati sulla pensione.',
      come: ['Chiedi al CAF o al patronato come e quando si fa la domanda: le istruzioni precise devono ancora essere pubblicate.', 'Non pagare nessuno che ti chiede soldi per «sbloccare» questo contributo.'],
      fonti: [SRC.mef]
    },
    {
      id: 'quattordicesima', gruppi: ['pensione', 'over65'], nome: 'Quattordicesima: una mensilità in più',
      cosa: 'Una somma in più sulla pensione, pagata a luglio o a dicembre. Di solito arriva da sola.',
      chi: 'Pensionati di almeno 64 anni con reddito non alto. Non spetta a chi riceve solo l\'assegno sociale o la pensione di invalidità civile.',
      quanto: 'L\'importo dipende dagli anni di contributi e dal reddito. Gli importi e i limiti di reddito per il 2027 non sono ancora pubblicati dall\'INPS. Per il 2026 andavano da 336 € a 655 €.',
      come: ['Guarda il cedolino della pensione di luglio o di dicembre.', 'Se pensi di averne diritto e non l\'hai ricevuta, chiedi al patronato: l\'aiuto del patronato di solito è gratuito.'],
      fonti: [SRC.quattordicesima]
    },
    {
      id: 'assegno', gruppi: ['over65'], nome: 'Assegno sociale',
      cosa: 'Un assegno mensile per chi ha pochi redditi e non ha una pensione sufficiente.',
      chi: 'Chi ha almeno 67 anni, ha redditi bassi e vive in Italia da almeno 10 anni.',
      quanto: 'Per il 2026 era di 546,24 € al mese per 13 mensilità. L\'importo per il 2027 non è ancora pubblicato dall\'INPS.',
      come: ['Fai domanda all\'INPS, da solo o con l\'aiuto del patronato.', 'Ogni anno l\'INPS ricontrolla redditi e residenza.'],
      fonti: [SRC.assegno]
    },
    {
      id: 'pu', gruppi: ['over75'], nome: 'Aiuto per anziani non autosufficienti',
      cosa: 'Si chiama Prestazione Universale. È un aiuto per chi ha più di 80 anni, riceve già l\'indennità di accompagnamento e ha bisogno di molta assistenza.',
      chi: 'Chi ha almeno 80 anni, riceve l\'accompagnamento e ha un ISEE basso.',
      quanto: 'La pagina INPS dice che questa prova dura fino al 31 dicembre 2026, con ISEE fino a 6.000 €. Non ho trovato sulla pagina INPS una conferma per il 2027: chiedi al patronato prima di fare domanda.',
      come: ['Chiedi al patronato se nel 2027 si può ancora chiedere.', 'Se sì, la domanda si fa online sul sito INPS o tramite il patronato.'],
      fonti: [SRC.pu]
    },
    {
      id: 'auu', gruppi: ['figli', 'famiglia'], nome: 'Assegno Unico per i figli',
      cosa: 'Un aiuto mensile per ogni figlio a carico.',
      chi: 'Famiglie con figli a carico, anche nonni che hanno nipoti a carico.',
      quanto: 'L\'importo dipende dall\'ISEE e dal numero di figli. Gli importi 2027 vanno controllati sulla pagina INPS.',
      come: ['Fai domanda all\'INPS o tramite il patronato.', 'Tieni l\'ISEE aggiornato per avere l\'importo giusto.'],
      fonti: [SRC.auu]
    }
  ];

  var scelte = {};
  function gruppiScelti() {
    var g = { tutti: true };
    Object.keys(scelte).forEach(function (k) { if (scelte[k]) g[k] = true; });
    if (g.over75) g.over65 = true;
    return g;
  }

  function fontiHtml(fonti) {
    return '<p class="aiuti-fonte">Fonte: ' + fonti.map(function (f) {
      return '<a href="' + esc(f.url) + '" target="_blank" rel="noopener">' + esc(f.label) + ' ↗</a>';
    }).join(' · ') + '<br><span class="aiuti-verificato">✓ ' + VERIFICATO + '</span></p>';
  }

  function bonusCard(b) {
    var html = '<article class="rcard bonus aiuti-card" data-bonus="' + esc(b.id) + '">';
    html += '<h3>' + esc(b.nome) + '</h3>';
    html += '<p>' + esc(b.cosa) + '</p>';
    html += '<p><strong>Per chi:</strong> ' + esc(b.chi) + '</p>';
    html += '<p><strong>Quanto e quando:</strong> ' + esc(b.quanto) + '</p>';
    html += '<p><strong>Cosa fare:</strong></p><ol class="steps">' + b.come.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>';
    html += fontiHtml(b.fonti);
    html += familyButtons('Ciao, ti scrivo da Altravì. Vorrei sapere se posso avere questo aiuto: ' + b.nome + '. Mi aiuti a controllare?', 'Chiedi a un familiare');
    html += '</article>';
    return html;
  }

  function renderBonusLista() {
    var box = $('bonus-lista');
    if (!box) return;
    var g = gruppiScelti();
    var nessuna = !scelte.over65 && !scelte.over75 && !scelte.pensione && !scelte.famiglia && !scelte.figli;
    var list = BONUS.filter(function (b) {
      if (nessuna) return true;
      return b.gruppi.some(function (x) { return g[x]; });
    });
    var html = '<p class="muted">' + (nessuna ? 'Ecco tutti gli aiuti. Tocca i tasti qui sopra per vedere solo quelli che ti riguardano.' : 'Ecco gli aiuti da controllare per te.') + ' Sono indicazioni semplici: il diritto vero lo confermano il CAF, il patronato o l\'ente.</p>';
    html += list.map(bonusCard).join('');
    box.innerHTML = html;
  }

  function initBonus() {
    var filtri = $('bonus-filtri');
    if (filtri) {
      filtri.addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-filtro]');
        if (!b) return;
        var k = b.getAttribute('data-filtro');
        if (k === 'tutti') scelte = {};
        else scelte[k] = !scelte[k];
        filtri.querySelectorAll('[data-filtro]').forEach(function (x) {
          var kk = x.getAttribute('data-filtro');
          var on = kk === 'tutti' ? !(scelte.over65 || scelte.over75 || scelte.pensione || scelte.famiglia || scelte.figli) : !!scelte[kk];
          x.setAttribute('aria-pressed', String(on));
        });
        renderBonusLista();
      });
    }
    renderBonusLista();
  }

  // ================================================================
  // 2. VOGLIO DISDIRE
  // ================================================================
  var GUIDE = [
    { id: 'tim', nome: 'TIM', gruppo: 'Telefono e internet', risposta: 'Il modo più rapido è chiamare il 187, oppure usare il modulo online nella tua area MyTIM.', passi: [
      'Decidi se chiudere la linea fissa o solo TIMVISION. TIMVISION si può togliere senza chiudere la linea.',
      'Tieni pronti: numero della linea, nome e cognome del titolare, codice fiscale, indirizzo, un numero per essere richiamato.',
      'Scegli come farlo: chiama il 187 (linea fissa), usa il modulo in MyTIM, oppure manda il modulo TIM per PEC a disattivazioni_clientiprivati@pec.telecomitalia.it o per raccomandata a Casella Postale 111, 00054 Fiumicino (RM).',
      'Se scrivi, allega la copia di un documento d\'identità.',
      'Se hai un modem TIM in noleggio o comodato, restituiscilo come dice TIM. Conserva la ricevuta.'
    ], fonte: 'https://www.tim.it/assistenza/per-la-tua-linea/cessazione-fisso' },
    { id: 'vodafone', nome: 'Vodafone', gruppo: 'Telefono e internet', risposta: 'Il modo più rapido è mandare la richiesta con il modulo online nella tua area Fai Da Te.', passi: [
      'Tieni pronti i tuoi dati e il numero o codice cliente. Firma la richiesta.',
      'Scegli come farlo: modulo online nel Fai Da Te, telefono 190, negozio Vodafone, PEC a servizioclienti@vodafone.pec.it oppure raccomandata a Servizio clienti Vodafone, casella postale 190, 10015 Ivrea.',
      'Per PEC, raccomandata o negozio allega il documento d\'identità.',
      'Se la richiesta è incompleta, Vodafone ti contatta. Rispondi, così la chiusura va avanti.'
    ], fonte: 'https://privati.vodafone.it/privati/area-supporto/disdetta.html' },
    { id: 'windtre', nome: 'WindTre', gruppo: 'Telefono e internet', risposta: 'Il modo più rapido è chiamare gratis il 159, oppure caricare il modulo firmato sul sito WindTre.', passi: [
      'Scegli la linea da chiudere: fisso e mobile hanno moduli diversi.',
      'Se usi il modulo, compilalo e firmalo a mano. Allega documento d\'identità e codice fiscale.',
      'Scegli come farlo: modulo sul sito WindTre, telefono 159, negozio WindTre, PEC a servizioclienti159@pec.windtre.it (solo da una PEC) oppure raccomandata a Wind Tre S.p.A., Casella Postale 159, 20152 Milano.',
      'Se vuoi tenere il numero e portarlo a un altro operatore, fallo entro 60 giorni dalla chiusura.'
    ], fonte: 'https://www.windtre.it/come-faccio-per/come-posso-recedere-da-un-contratto-windtre-fisso' },
    { id: 'fastweb', nome: 'Fastweb', gruppo: 'Telefono e internet', risposta: 'Il modo più rapido è compilare il modulo di disdetta nell\'area clienti MyFastweb.', passi: [
      'Tieni pronta la copia di un documento d\'identità.',
      'Usa il modulo in MyFastweb, chiama il 192.193, oppure vai in un negozio Fastweb con il documento.',
      'Solo per contratti firmati fino al 13 marzo 2022 puoi anche usare la PEC fwgestionedisattivazioni@pec.fastweb.it o la raccomandata a Fastweb Spa, C.P. 126, 20092 Cinisello Balsamo (MI).',
      'Aspetta l\'SMS e l\'email di Fastweb. Poi restituisci gli apparecchi tramite Poste Italiane entro 45 giorni.'
    ], fonte: 'https://www.fastweb.it/myfastweb/assistenza/guide/come-posso-gestire-la-mia-offerta/' },
    { id: 'sky', nome: 'Sky', gruppo: 'TV e film', risposta: 'Il modo più rapido è «Disdici online» sul sito Sky, entrando con lo Sky iD di chi ha firmato il contratto.', passi: [
      'Se hai firmato online o al telefono da meno di 14 giorni, puoi ripensarci senza penali.',
      'Tieni pronti lo Sky iD, il codice cliente e il codice fiscale.',
      'Scegli come farlo: «Disdici online» sul sito Sky, telefono 02 917171 (per Sky Wifi o Sky Glass il 170), PEC a servizioclientisky@pec.skytv.it oppure raccomandata a Sky Italia, Casella Postale 13057, 20141 Milano.',
      'Quando Sky conferma la chiusura, hai 60 giorni per restituire decoder, tessera, telecomando e cavi.'
    ], fonte: 'https://assistenza.sky.it/abbonamento/guida-info-disdetta-sky' },
    { id: 'now', nome: 'NOW', gruppo: 'TV e film', risposta: 'Il modo più rapido è andare su «My Account» nel sito NOW, scegliere il Pass e toccare «Disdici».', passi: [
      'Controlla se paghi NOW sul sito NOW o tramite un altro servizio, per esempio Amazon. In quel caso si disdice da lì.',
      'Ogni Pass va disdetto a parte.',
      'Vai su My Account, scegli il Pass, tocca «Disdici» e continua fino alla conferma.',
      'Conserva l\'email di conferma.'
    ], fonte: 'https://www.nowtv.it/assistenza/articolo/come-disattivare-o-riattivare-il-mio-pass' },
    { id: 'netflix', nome: 'Netflix', gruppo: 'TV e film', risposta: 'Il modo più rapido è aprire «Gestisci abbonamento» nel tuo account, toccare «Disdici abbonamento» e poi «Conferma disdetta».', passi: [
      'Controlla se paghi Netflix direttamente o tramite un altro servizio. In quel caso si disdice da lì.',
      'Entra nel tuo account e apri «Gestisci abbonamento».',
      'Tocca «Disdici abbonamento» e poi «Conferma disdetta».',
      'Conserva l\'email di conferma.'
    ], fonte: 'https://help.netflix.com/it/node/407' },
    { id: 'dazn', nome: 'DAZN', gruppo: 'TV e film', risposta: 'Il modo più rapido è entrare nel sito DAZN, aprire «Il mio Account» e scegliere di disdire il piano.', passi: [
      'Controlla se paghi DAZN direttamente o tramite un altro servizio, come TIM o Apple.',
      'Guarda il tuo piano e la data del prossimo pagamento. Per il piano mensile serve un preavviso di 30 giorni.',
      'Disdici da «Il mio Account», oppure chiama lo 02 82958308, scrivi in chat o manda un\'email a help@dazn.com.',
      'Conserva la conferma.'
    ], fonte: 'https://www.dazn.com/' },
    { id: 'disney', nome: 'Disney+', gruppo: 'TV e film', risposta: 'Il modo più rapido è entrare in Disney+ da un browser, aprire Profilo, poi Account, e toccare «Disdici abbonamento».', passi: [
      'Controlla se paghi Disney+ direttamente o tramite Amazon, Apple, Google o TIM. In quel caso si disdice da lì.',
      'Da browser: Profilo, poi Account, scegli l\'abbonamento e tocca «Disdici abbonamento».',
      'Se paghi con Apple: Impostazioni, il tuo nome, Abbonamenti, Disney+.',
      'Puoi guardare Disney+ fino alla fine del periodo già pagato.'
    ], fonte: 'https://help.disneyplus.com/it/article/disneyplus-cancel' },
    { id: 'prime', nome: 'Amazon Prime', gruppo: 'TV e film', risposta: 'Il modo più rapido è cambiare le impostazioni di Prime in «Il mio account» su Amazon.it.', passi: [
      'Controlla se paghi Prime ad Amazon o tramite un altro servizio.',
      'Su Amazon.it apri «Il mio account», cambia le impostazioni di Prime e conferma la chiusura. Oppure chiedi al Servizio Clienti Amazon.',
      'Controlla che arrivi la conferma e, se ti spetta, il rimborso.'
    ], fonte: 'https://www.amazon.it/gp/help/customer/display.html?nodeId=G2B9L3YR7LR8J4XP' },
    { id: 'telepass', nome: 'Telepass', gruppo: 'Altri servizi', risposta: 'Il modo più rapido è chiamare il numero verde 800 69 77 87, ricevere un codice PIN e restituire il dispositivo.', passi: [
      'Tieni pronti codice fiscale o codice contratto, documento d\'identità e dispositivo Telepass.',
      'Chiama l\'800 69 77 87, oppure porta il dispositivo in un Telepass Store.',
      'Oppure scrivi per PEC a assistenza@pec.telepass.com o per posta a Telepass S.p.A., Via del Serafico 49, 00142 Roma, con la copia del documento.',
      'Restituisci il dispositivo con il PIN e conserva la ricevuta.'
    ], fonte: 'https://www.telepass.com/it/privati/supporto/domande-frequenti/assistenza/disdetta' },
    { id: 'spid', nome: 'SPID di Poste', gruppo: 'Altri servizi', risposta: 'Per chiudere lo SPID di Poste mandi il modulo di revoca firmato, con la copia del documento e della tessera sanitaria.', passi: [
      'Prima controlla di avere un altro modo per entrare nei siti pubblici, come la Carta d\'Identità Elettronica. La chiusura non si può annullare.',
      'Scarica il «Modulo di richiesta revoca titolare», compilalo e firmalo.',
      'Manda modulo e documenti a revoca.posteid@posteitaliane.it oppure per PEC a revoca.posteid@pec.posteitaliane.it.'
    ], fonte: 'https://www.poste.it/assistenza/faq-poste-id' }
  ];

  var LETTERE = [
    { id: 'disdetta', nome: 'Voglio chiudere un contratto di telefono o internet', oggetto: 'Richiesta di chiusura del contratto', testo: 'Spett.le [nome dell\'azienda],\n\nio sottoscritto/a [nome e cognome], codice fiscale [codice fiscale], chiedo la chiusura del contratto [numero di telefono o codice cliente].\n\nVi chiedo di confermarmi per iscritto che avete ricevuto questa richiesta, la data di chiusura e l\'eventuale costo.\n\nAllego la copia del mio documento d\'identità.\n\nCordiali saluti,\n[nome e cognome]\n[indirizzo]\n[numero di telefono]' },
    { id: 'non-richiesto', nome: 'Mi hanno attivato un servizio che non ho chiesto', oggetto: 'Servizio attivato senza il mio consenso: richiesta di chiusura e rimborso', testo: 'Spett.le [nome dell\'azienda],\n\nio sottoscritto/a [nome e cognome], titolare del numero o codice cliente [numero], ho visto che mi viene addebitato il servizio «[nome del servizio]» da [mese].\n\nNon ho mai chiesto questo servizio. Vi chiedo di chiuderlo subito e di restituirmi quanto mi è stato addebitato.\n\nVi chiedo una risposta scritta.\n\nCordiali saluti,\n[nome e cognome]' },
    { id: 'rinnovo', nome: 'Il contratto si è rinnovato da solo e non lo voglio', oggetto: 'Richiesta di annullamento del rinnovo', testo: 'Spett.le [nome dell\'azienda],\n\nio sottoscritto/a [nome e cognome], codice cliente [codice cliente], ho visto che il contratto [nome del servizio] si è rinnovato.\n\nNon voglio continuare. Vi chiedo di annullare il rinnovo, di dirmi da quando finisce il servizio e se mi spetta un rimborso.\n\nCordiali saluti,\n[nome e cognome]' },
    { id: 'ripensamento', nome: 'Ho firmato da poco e ci ho ripensato', oggetto: 'Ripensamento entro 14 giorni', testo: 'Spett.le [nome dell\'azienda],\n\nio sottoscritto/a [nome e cognome] ho firmato il contratto [nome del servizio o numero ordine] il [data].\n\nVi comunico che ci ho ripensato e non voglio più questo contratto. Vi chiedo di confermarmi la chiusura e di restituirmi quanto ho già pagato, se previsto.\n\nCordiali saluti,\n[nome e cognome]' },
    { id: 'bolletta', nome: 'La bolletta è troppo alta: voglio un controllo', oggetto: 'Richiesta di controllo della bolletta n. [numero]', testo: 'Spett.le [nome dell\'azienda],\n\nio sottoscritto/a [nome e cognome], codice cliente [codice cliente], ho ricevuto la bolletta n. [numero] del [data] di [importo] €.\n\nL\'importo mi sembra troppo alto rispetto al solito. Vi chiedo di controllarla e di spiegarmi per iscritto come è stato calcolato.\n\nCordiali saluti,\n[nome e cognome]' },
    { id: 'addebito', nome: 'Mi hanno addebitato soldi dopo la disdetta', oggetto: 'Addebito dopo la disdetta: richiesta di rimborso', testo: 'Spett.le [nome dell\'azienda],\n\nio sottoscritto/a [nome e cognome], account o codice cliente [codice], ho disdetto il servizio il [data].\n\nNonostante questo, il [data] mi sono stati addebitati [importo] €. Vi chiedo di rimborsarmi e di confermarmi per iscritto che non ci saranno altri addebiti.\n\nAllego la conferma della disdetta.\n\nCordiali saluti,\n[nome e cognome]' }
  ];

  function isCompleto() {
    try {
      var p = JSON.parse(localStorage.getItem('altravi-assistente-plan-cache') || 'null');
      return !!(p && p.plan === 'completo');
    } catch (e) { return false; }
  }

  function renderGuideList() {
    var box = $('disdire-lista');
    if (!box) return;
    var gruppi = [];
    GUIDE.forEach(function (g) { if (gruppi.indexOf(g.gruppo) === -1) gruppi.push(g.gruppo); });
    box.innerHTML = gruppi.map(function (gr) {
      return '<h2 class="sub">' + esc(gr) + '</h2><div class="choices">' + GUIDE.filter(function (g) { return g.gruppo === gr; }).map(function (g) {
        return '<button type="button" class="choice" data-guida="' + esc(g.id) + '">Come disdire ' + esc(g.nome) + ' →</button>';
      }).join('') + '</div>';
    }).join('');
    $('disdire-lista').hidden = false;
    $('disdire-dettaglio').hidden = true;
  }

  function renderGuida(id) {
    var g = GUIDE.filter(function (x) { return x.id === id; })[0];
    if (!g) return;
    var html = '<button type="button" class="btn btn-secondary btn-block" data-disdire-indietro>← Scegli un altro servizio</button>';
    html += '<article class="rcard"><h2>Come disdire ' + esc(g.nome) + '</h2>';
    html += '<p class="disdire-risposta"><strong>' + esc(g.risposta) + '</strong></p>';
    html += '<ol class="steps disdire-passi">' + g.passi.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ol>';
    html += '<p class="aiuti-fonte">Informazioni prese dalle pagine ufficiali di ' + esc(g.nome) + ', controllate il 21/11/2026. Prima di mandare, ricontrolla sul sito dell\'azienda. <a href="' + esc(g.fonte) + '" target="_blank" rel="noopener">Sito di ' + esc(g.nome) + ' ↗</a></p>';
    html += '<p class="privacy">⚠️ Non chiamare mai numeri trovati in SMS o email sospette: usa solo quelli scritti qui o sulla tua bolletta.</p>';
    html += familyButtons('Ciao, ti scrivo da Altravì. Vorrei disdire ' + g.nome + '. Mi aiuti?', 'Chiedi a un familiare');
    html += '<button type="button" class="btn btn-primary btn-block" data-vai-lettere>✍️ Ti serve una lettera? Vai alle lettere pronte</button>';
    html += '</article>';
    var d = $('disdire-dettaglio');
    d.innerHTML = html;
    d.hidden = false;
    $('disdire-lista').hidden = true;
    d.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function renderLettere() {
    var box = $('lettere-box');
    if (!box) return;
    if (!isCompleto()) {
      box.innerHTML = '<p class="plan-soon">Le lettere pronte sono incluse nel piano Completo (11,90 € al mese).</p>' +
        '<p>Le guide «Come disdire» qui sopra sono gratis per tutti.</p>' +
        '<button type="button" class="btn btn-secondary btn-block" data-go="piani">⭐ Guarda i piani</button>';
      return;
    }
    var html = '<label class="label" for="lettera-tipo">Quale lettera ti serve?</label><select id="lettera-tipo">' +
      LETTERE.map(function (l) { return '<option value="' + esc(l.id) + '">' + esc(l.nome) + '</option>'; }).join('') + '</select>';
    html += '<label class="label" for="lettera-nome">Il tuo nome e cognome (facoltativo)</label><input type="text" id="lettera-nome" maxlength="80" placeholder="Mario Rossi" />';
    html += '<label class="label" for="lettera-azienda">Nome dell\'azienda (facoltativo)</label><input type="text" id="lettera-azienda" maxlength="80" placeholder="Esempio: TIM" />';
    html += '<button type="button" class="btn btn-primary btn-block" id="btn-lettera">✍️ Prepara la lettera</button>';
    html += '<div id="lettera-risultato" hidden aria-live="polite"></div>';
    box.innerHTML = html;
  }

  function preparaLettera() {
    var tipo = $('lettera-tipo') ? $('lettera-tipo').value : '';
    var l = LETTERE.filter(function (x) { return x.id === tipo; })[0];
    if (!l) return;
    var nome = ($('lettera-nome').value || '').trim();
    var az = ($('lettera-azienda').value || '').trim();
    var testo = l.testo;
    if (nome) testo = testo.split('[nome e cognome]').join(nome);
    if (az) testo = testo.split('[nome dell\'azienda]').join(az);
    var pieno = 'Oggetto: ' + l.oggetto + '\n\n' + testo;
    var out = $('lettera-risultato');
    out.innerHTML = '<div class="card"><h3>Lettera pronta da controllare</h3>' +
      '<p class="label">Oggetto</p><p class="draft-subject">' + esc(l.oggetto) + '</p>' +
      '<p class="label">Testo</p><textarea id="lettera-testo" rows="12" readonly>' + esc(testo) + '</textarea>' +
      '<button type="button" class="btn btn-primary btn-block" id="btn-lettera-copia">📋 Copia la lettera</button>' +
      '<button type="button" class="btn btn-secondary btn-block" id="btn-lettera-stampa">🖨️ Stampa</button>' +
      '<ul class="steps"><li>Al posto delle parole tra parentesi quadre scrivi i tuoi dati.</li><li>Controlla nomi, date e codici prima di mandarla.</li><li>Altravì non manda nulla al posto tuo. Conserva la ricevuta.</li></ul></div>';
    out.hidden = false;
    $('btn-lettera-copia').addEventListener('click', function () {
      var b = $('btn-lettera-copia');
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(pieno).then(function () { b.textContent = '✅ Lettera copiata!'; });
      else { var ta = $('lettera-testo'); ta.select(); document.execCommand('copy'); b.textContent = '✅ Lettera copiata!'; }
    });
    $('btn-lettera-stampa').addEventListener('click', function () {
      var w = window.open('', '_blank');
      if (!w) return;
      w.document.write('<pre style="font:16px/1.5 sans-serif;white-space:pre-wrap">' + esc(pieno) + '</pre>');
      w.document.close();
      w.focus();
      w.print();
    });
    out.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function initDisdire() {
    var lista = $('disdire-lista');
    if (!lista) return;
    renderGuideList();
    document.addEventListener('click', function (ev) {
      var g = ev.target.closest('[data-guida]');
      if (g) { renderGuida(g.getAttribute('data-guida')); return; }
      if (ev.target.closest('[data-disdire-indietro]')) { renderGuideList(); $('screen-disdire').scrollIntoView({ block: 'start' }); return; }
      if (ev.target.closest('[data-vai-lettere]')) { var lb = $('lettere-card'); if (lb) lb.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      if (ev.target.closest('#btn-lettera')) preparaLettera();
    });
    document.addEventListener('altravi:screen', function (e) {
      if (e.detail && e.detail.name === 'disdire') { renderGuideList(); renderLettere(); }
    });
    renderLettere();
  }

  // ================================================================
  // 3. LE MIE SCADENZE DELL'ANNO
  // ================================================================
  function iso(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function prossima(mese, giorno) {
    var oggi = new Date(); oggi.setHours(0, 0, 0, 0);
    var d = new Date(oggi.getFullYear(), mese - 1, giorno);
    if (d < oggi) d = new Date(oggi.getFullYear() + 1, mese - 1, giorno);
    return d;
  }
  function dataIt(d) {
    return d.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  var ANNO = [
    { id: 'isee', titolo: 'Rinnova l\'ISEE', mese: 1, giorno: 15, quando: 'A gennaio', nota: 'L\'ISEE vale fino al 31 dicembre dell\'anno in cui lo fai. A gennaio rifallo, se ti serve per i bonus. Il 15 gennaio è solo un promemoria.', kind: 'ufficio' },
    { id: 'quattordicesima', titolo: 'Guarda se è arrivata la quattordicesima', mese: 7, giorno: 1, quando: 'A luglio', nota: 'Controlla il cedolino della pensione di luglio. Per alcuni arriva a dicembre.', kind: 'ufficio' },
    { id: 'tari', titolo: 'Controlla la TARI (tassa rifiuti)', mese: 0, giorno: 0, quando: 'Quando arriva l\'avviso', nota: 'Le date cambiano da Comune a Comune. Usa la data scritta sul tuo avviso.', kind: 'bolletta' },
    { id: 'imu-acconto', titolo: 'IMU: prima rata (se hai una seconda casa)', mese: 6, giorno: 16, quando: '16 giugno', nota: 'Di solito la prima casa non paga l\'IMU. Controlla con il CAF.', kind: 'bolletta' },
    { id: 'imu-saldo', titolo: 'IMU: seconda rata (se hai una seconda casa)', mese: 12, giorno: 16, quando: '16 dicembre', nota: 'Di solito la prima casa non paga l\'IMU. Controlla con il CAF.', kind: 'bolletta' },
    { id: 'bollo', titolo: 'Bollo auto (se hai l\'auto)', mese: 0, giorno: 0, quando: 'Dipende dall\'auto', nota: 'La scadenza dipende dal mese in cui è stata immatricolata l\'auto. Guarda il tuo ultimo bollo.', kind: 'altro' }
  ];

  function renderAnno() {
    var box = $('anno-lista');
    if (!box) return;
    box.innerHTML = ANNO.map(function (a) {
      var html = '<div class="due-card anno-card"><p class="due-title">' + esc(a.titolo) + '</p>';
      if (a.mese) {
        var d = prossima(a.mese, a.giorno);
        html += '<p class="due-meta">' + esc(a.quando) + ' · prossimo: ' + esc(dataIt(d)) + '</p>';
      } else {
        html += '<p class="due-meta">' + esc(a.quando) + '</p>';
      }
      html += '<p class="muted">' + esc(a.nota) + '</p>';
      if (a.mese) {
        html += '<button type="button" class="btn btn-primary btn-block" data-anno-add="' + esc(a.id) + '">📅 Ricordamelo</button>';
      } else {
        html += '<button type="button" class="btn btn-secondary btn-block" data-anno-manuale="' + esc(a.titolo) + '">➕ Segna la data del mio avviso</button>';
      }
      html += '</div>';
      return html;
    }).join('');
  }

  function initAnno() {
    var box = $('anno-lista');
    if (!box) return;
    renderAnno();
    box.addEventListener('click', function (ev) {
      var add = ev.target.closest('[data-anno-add]');
      if (add) {
        var a = ANNO.filter(function (x) { return x.id === add.getAttribute('data-anno-add'); })[0];
        if (!a || !B.addDeadlineItem) return;
        var d = prossima(a.mese, a.giorno);
        B.addDeadlineItem({ title: a.titolo, dateIso: iso(d), kind: a.kind, note: 'Scadenza dell\'anno' });
        if (B.refreshDeadlines) B.refreshDeadlines();
        add.textContent = '✓ Salvato nelle tue scadenze';
        add.disabled = true;
        return;
      }
      var man = ev.target.closest('[data-anno-manuale]');
      if (man) {
        var toggle = $('btn-due-add-toggle');
        if (toggle && !toggle.hidden) toggle.click();
        var nome = $('due-name');
        if (nome) { nome.value = man.getAttribute('data-anno-manuale'); }
        var data = $('due-date');
        if (data) { data.value = ''; data.focus(); }
      }
    });
    document.addEventListener('altravi:screen', function (e) {
      if (e.detail && e.detail.name === 'scadenze') {
        renderAnno();
      }
    });
  }

  initBonus();
  initDisdire();
  initAnno();

  window.__altraviAiuti = { BONUS: BONUS, GUIDE: GUIDE, LETTERE: LETTERE, VERIFICATO: VERIFICATO };
})();
