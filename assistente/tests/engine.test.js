// Test del motore di analisi Altravì — eseguire con: node --test assistente/tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');

const SMS_TRUFFA = 'Messaggio SMS Da: +39 351 000 0000 INPS: la sua pensione e stata sospesa. Confermi subito i suoi dati e il codice della carta di credito cliccando qui: https://inps-verifica-sicurezza.xyz/login entro 24 ore, altrimenti il pagamento sara bloccato definitivamente.';
const BOLLETTA = 'BOLLETTA DELLA LUCE Energia Elettrica - Mercato libero Intestatario: MARIO ROSSI Codice cliente: 1234567890 Periodo: 1 ottobre - 30 novembre 2026 Consumo: 420 kWh TOTALE DA PAGARE: 186,40 euro SCADENZA PAGAMENTO: 15/01/2027 Attenzione: il prezzo della luce e aumentato del 22% rispetto alla bolletta precedente. Puoi pagare in posta, in banca o online.';
const TARI = 'COMUNE - UFFICIO TRIBUTI AVVISO DI PAGAMENTO TARI 2026 Tassa sui rifiuti Contribuente: MARIO ROSSI Codice avviso: 3020 1234 5678 9012 34 IMPORTO DA PAGARE: 142,00 euro SCADENZA: 31/01/2027 Il pagamento puo essere fatto con il modulo allegato in posta, in banca oppure online con pagoPA. Dopo la scadenza possono essere applicate sanzioni e interessi.';
const RACCOMANDATA = 'Poste Italiane - Avviso di giacenza. Raccomandata n. 12345 in giacenza presso l\'ufficio postale. Da ritirare entro il 20 gennaio 2027 con documento di identità.';

test('SMS di phishing: semaforo rosso con motivi concreti', () => {
  const r = E.analyzeDocumentSync(SMS_TRUFFA, { today: '2026-12-28' });
  assert.equal(r.level, 'red');
  assert.match(r.title, /truffa/i);
  assert.ok(r.reasons.length >= 2, 'deve dare motivi concreti');
  assert.ok(r.steps.some(s => /Non cliccare/i.test(s)));
});

test('domanda vocale «Ho ricevuto un SMS strano» con testo sospetto', () => {
  const a = E.answerQuestionSync('Ho ricevuto un SMS strano: la banca dice conto bloccato, clicca qui https://secure-banca.top/login', {});
  assert.equal(a.level, 'red');
});

test('bolletta luce con rincaro: importo, scadenza, tipo', () => {
  const r = E.analyzeDocumentSync(BOLLETTA, { today: '2026-12-28' });
  assert.equal(r.type, 'bolletta');
  assert.notEqual(r.level, 'red');
  assert.equal(r.level, 'yellow');
  assert.equal(r.amount.value, 186.4);
  assert.equal(r.dueDate.iso, '2027-01-15');
  assert.equal(r.increase, true);
  assert.match(r.typeLabel, /luce/);
  assert.ok(r.whatIs.length <= 3 && r.whatIs.length >= 2);
});

test('avviso TARI: scadenza gialla', () => {
  const r = E.analyzeDocumentSync(TARI, { today: '2026-12-28' });
  assert.equal(r.type, 'tari');
  assert.equal(r.level, 'yellow');
  assert.equal(r.amount.value, 142);
  assert.equal(r.dueDate.iso, '2027-01-31');
});

test('raccomandata / avviso di giacenza', () => {
  const r = E.analyzeDocumentSync(RACCOMANDATA, { today: '2026-12-28' });
  assert.equal(r.type, 'raccomandata');
  assert.equal(r.level, 'yellow');
  assert.equal(r.dueDate.iso, '2027-01-20');
});

test('scadenza passata: rosso', () => {
  const r = E.analyzeDocumentSync(BOLLETTA, { today: '2027-02-01' });
  assert.equal(r.level, 'red');
});

test('documento semplice senza scadenze: verde', () => {
  const r = E.analyzeDocumentSync('Gentile cliente, la informiamo che il suo nuovo libretto di risparmio è disponibile presso la filiale. Cordiali saluti.', { today: '2026-12-28' });
  assert.equal(r.level, 'green');
});

test('testo illeggibile: messaggio chiaro e passi per rifare la foto', () => {
  const r = E.analyzeDocumentSync('  .. ', {});
  assert.equal(r.ok, false);
  assert.ok(r.steps.length >= 2);
});

test('mailto precompilato con oggetto e testo', () => {
  const r = E.analyzeDocumentSync(BOLLETTA + ' Contatti: clienti@fornitore-esempio.it', { today: '2026-12-28' });
  assert.equal(r.email.to, 'clienti@fornitore-esempio.it');
  const link = E.buildMailto(r.email);
  assert.ok(link.startsWith('mailto:clienti@fornitore-esempio.it?'));
  const q = new URLSearchParams(link.split('?')[1]);
  assert.match(q.get('subject'), /chiarimenti/i);
  assert.match(q.get('body'), /Buongiorno/);
  assert.match(q.get('body'), /186,40/);
});

test('mailto senza destinatario noto resta valido', () => {
  const link = E.buildMailto({ to: '', subject: 'Ciao', body: 'Testo' });
  assert.equal(link, 'mailto:?subject=Ciao&body=Testo');
});

test('WhatsApp al familiare con numero normalizzato e riassunto', () => {
  const r = E.analyzeDocumentSync(TARI, { today: '2026-12-28', familyName: 'Luca' });
  const link = E.buildWhatsApp({ phone: '333 123 4567', text: r.whatsappText });
  assert.ok(link.startsWith('https://wa.me/393331234567?text='));
  const text = decodeURIComponent(link.split('text=')[1]);
  assert.match(text, /Luca/);
  assert.match(text, /142,00/);
  assert.match(text, /31 gennaio 2027/);
  assert.equal(E.normalizePhone('+39 333-1234567'), '393331234567');
  assert.equal(E.normalizePhone('0039 333 1234567'), '393331234567');
  assert.ok(E.buildWhatsApp({ phone: '', text: 'x' }).startsWith('https://wa.me/?text='));
});

test('bonus: famiglia con figli e ISEE basso', () => {
  const ids = E.filterBonus({ age: '18-59', isee: 'basso', household: 'figli' }).map(b => b.id);
  assert.ok(ids.includes('assegnoUnico'));
  assert.ok(ids.includes('bonusSociale'));
  assert.ok(!ids.includes('legge104'));
});

test('bonus: anziano solo con ISEE basso', () => {
  const ids = E.filterBonus({ age: '67plus', isee: 'basso', household: 'solo' }).map(b => b.id);
  assert.ok(ids.includes('cartaAcquisti'));
  assert.ok(ids.includes('ticket'));
  assert.ok(!ids.includes('assegnoUnico'));
  assert.ok(!ids.includes('sfl'));
});

test('bonus: disabilità in famiglia', () => {
  const ids = E.filterBonus({ age: '60-66', isee: 'medio', household: 'disabilita' }).map(b => b.id);
  assert.ok(ids.includes('legge104'));
});

test('bonus: ogni bonus ha nome, descrizione e link https', () => {
  for (const p of [{ age: '18-59', isee: 'alto', household: 'coppia' }, { age: 'under18', isee: 'nonso', household: 'figli' }]) {
    const list = E.filterBonus(p);
    assert.ok(list.length >= 1);
    list.forEach(b => { assert.ok(b.name && b.desc); assert.match(b.url, /^https:\/\//); });
  }
});

test('risposte alle domande rapide con passi successivi', () => {
  for (const q of ['Come vedo la pensione INPS?', 'Non capisco una bolletta', 'Quali bonus posso chiedere?', 'boh']) {
    const a = E.answerQuestionSync(q, {});
    assert.ok(a.title);
    assert.ok(a.steps.length >= 2, q);
    assert.ok(a.actions.length >= 1, q);
  }
  const p = E.answerQuestionSync('Come vedo la pensione INPS?', {});
  assert.ok(p.links.some(l => /cedolino/.test(l.url)));
});

test('hook esterno opzionale: se fallisce si usa l\'analisi locale', async () => {
  E.setRemoteAnalyzer(() => Promise.reject(new Error('offline')));
  const r = await E.analyzeDocument(SMS_TRUFFA, {});
  assert.equal(r.level, 'red');
  assert.equal(r.source, 'locale');
  E.setRemoteAnalyzer(async () => ({ title: 'Risposta esterna' }));
  const r2 = await E.analyzeDocument(SMS_TRUFFA, {});
  assert.equal(r2.title, 'Risposta esterna');
  assert.equal(r2.source, 'esterno');
  E.setRemoteAnalyzer(null);
  assert.equal(E.hasRemoteAnalyzer(), false);
});

// ---- versione 1.0.4: invalidità, Legge 104, accompagnamento, familiari a carico ----
test('bonus 1.0.4: invalidità parziale', () => {
  const ids = E.filterBonus({ age: '18-59', isee: 'medio', household: 'solo', disability: 'parziale' }).map(b => b.id);
  for (const id of ['assegnoInvalidita', 'ticketInvalidita', 'ausili']) assert.ok(ids.includes(id), id);
  assert.ok(!ids.includes('accompagnamento'));
});

test('bonus 1.0.4: invalidità 100% o accompagnamento', () => {
  const ids = E.filterBonus({ age: '60-66', isee: 'medio', household: 'coppia', disability: 'totale' }).map(b => b.id);
  for (const id of ['accompagnamento', 'pensioneInabilita', 'ticketTotale']) assert.ok(ids.includes(id), id);
  assert.ok(!ids.includes('prestazioneUniversale'), 'non per 60-66');
});

test('bonus 1.0.4: anziano con accompagnamento e ISEE basso: Prestazione Universale', () => {
  for (const isee of ['basso', 'nonso']) {
    const ids = E.filterBonus({ age: '67plus', isee, household: 'solo', disability: 'totale' }).map(b => b.id);
    assert.ok(ids.includes('prestazioneUniversale'), isee);
  }
  const alto = E.filterBonus({ age: '67plus', isee: 'alto', household: 'solo', disability: 'totale' }).map(b => b.id);
  assert.ok(!alto.includes('prestazioneUniversale'));
});

test('bonus 1.0.4: Legge 104', () => {
  const ids = E.filterBonus({ age: '18-59', isee: 'alto', household: 'coppia', disability: 'legge104' }).map(b => b.id);
  assert.ok(ids.includes('agevolazioni104'));
  assert.ok(ids.includes('permessi104'));
});

test('bonus 1.0.4: non so se ho invalidità', () => {
  const list = E.filterBonus({ age: '67plus', isee: 'medio', household: 'solo', disability: 'nonso' });
  const b = list.find(x => x.id === 'chiediDisabilita');
  assert.ok(b);
  assert.match(b.desc, /medico di base/);
  assert.match(b.desc, /Patronato/);
});

test('bonus 1.0.4: familiari a carico', () => {
  const ids = E.filterBonus({ age: '18-59', isee: 'medio', household: 'carico', disability: 'nessuna' }).map(b => b.id);
  assert.ok(ids.includes('detrazioniCarico'));
  assert.ok(ids.includes('nucleoCarico'));
});

test('bonus 1.0.4: nessuna invalidità non aggiunge voci di disabilità', () => {
  const ids = E.filterBonus({ age: '18-59', isee: 'medio', household: 'solo', disability: 'nessuna' }).map(b => b.id);
  for (const id of ['assegnoInvalidita', 'accompagnamento', 'agevolazioni104', 'chiediDisabilita', 'detrazioniCarico']) assert.ok(!ids.includes(id), id);
});

test('bonus 1.0.4: tutte le nuove voci hanno nome, descrizione e link https', () => {
  const profiles = [
    { age: '18-59', isee: 'basso', household: 'carico', disability: 'parziale' },
    { age: '67plus', isee: 'nonso', household: 'solo', disability: 'totale' },
    { age: '60-66', isee: 'medio', household: 'disabilita', disability: 'legge104' },
    { age: 'under18', isee: 'alto', household: 'figli', disability: 'nonso' }
  ];
  for (const p of profiles) {
    const list = E.filterBonus(p);
    assert.ok(list.length >= 1);
    assert.equal(new Set(list.map(b => b.id)).size, list.length, 'nessun doppione');
    list.forEach(b => { assert.ok(b.name && b.desc); assert.match(b.url, /^https:\/\//); });
  }
});

test('link checker: estrae link da email e riconosce sito ufficiale INPS', () => {
  const links = E.extractLinks('Controlla la pensione su https://www.inps.it/portale/cedolino oppure www.poste.it.');
  assert.deepEqual(links, ['https://www.inps.it/portale/cedolino', 'https://www.poste.it']);
  const r = E.inspectLink(links[0]);
  assert.equal(r.level, 'green');
  assert.equal(r.domain, 'inps.it');
  assert.equal(r.isOfficial, true);
});

test('link checker: blocca falso INPS / Poste / banca (rosso)', () => {
  const fakeInps = E.inspectLink('https://inps-rimborso-pensione.xyz/verifica');
  assert.equal(fakeInps.level, 'red');
  assert.match(fakeInps.title, /INPS/i);

  const fakePoste = E.inspectLink('https://poste-sblocco.com/accesso');
  assert.equal(fakePoste.level, 'red');
  assert.match(fakePoste.title, /Poste/i);

  const shortUrl = E.inspectLink('https://bit.ly/3xFake123');
  assert.equal(shortUrl.level, 'red');

  const atTrick = E.inspectLink('https://inps.it@truffa.info/login');
  assert.equal(atTrick.level, 'red');
});

test('link checker: dominio sconosciuto ma normale è giallo', () => {
  const r = E.inspectLink('https://farmaciacentrale.it/orari');
  assert.equal(r.level, 'yellow');
  assert.equal(r.domain, 'farmaciacentrale.it');
});

test('estrazione scadenza da lettera/email per «Scadenze e visite»', () => {
  const c = E.extractDeadlineCandidate('Avviso TARI Comune di Padova: importo 142,50 € entro il 15/01/2027.', 'Avviso TARI');
  assert.ok(c);
  assert.equal(c.dateIso, '2027-01-15');
  assert.equal(c.kind, 'bolletta');
  assert.match(c.amount, /142/);
});

test('localChatReply: risponde con calore e rileva emergenze senza bloccarsi', () => {
  const hello = E.localChatReply('Ciao, come stai?', 'compagnia');
  assert.equal(hello.emergency, false);
  assert.ok(hello.reply.length > 20);

  const emer = E.localChatReply('Aiuto ho un forte dolore al petto e non respiro');
  assert.equal(emer.emergency, true);
  assert.match(emer.reply, /112/);
});
