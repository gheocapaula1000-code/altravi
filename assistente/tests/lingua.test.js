const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../lingua.js');

test('lingua: conserva italiano, accenti, simboli ed emoji', () => {
  const t = "È già così: più perché, città, Altravì. 💚 👨‍👩‍👧‍👦 1️⃣ ✨ ℹ️ 💳\nPaga 186,40 € entro il 31/01/2027 — ok! Caffè, écrito... François.";
  assert.equal(L.hasForeign(t), false);
  assert.equal(L.clean(t, 'chat'), t);
});

test('lingua: corregge la parola araba vista in chat', () => {
  const t = "Puoi provare a tenere un bicchiere sempre vicino a te sul tavolo, oppure a bere un piccolo sorso ogni volta che suona la ساعة o guardi l'ora.";
  assert.equal(L.clean(t, 'chat'), "Puoi provare a tenere un bicchiere sempre vicino a te sul tavolo, oppure a bere un piccolo sorso ogni volta che suona l'orologio o guardi l'ora.");
});

test('lingua: toglie frasi in arabo, cirillico, cinese, giapponese, coreano, ebraico e greco', () => {
  for (const w of ['مرحبا', 'привет', '你好', 'こんにちは', '안녕하세요', 'שלום', 'γειά', 'नमस्ते']) {
    const t = 'Oggi è una bella giornata. Guarda ' + w + ' fuori. Ti va di raccontarmi?';
    assert.equal(L.clean(t, 'chat'), 'Oggi è una bella giornata. Ti va di raccontarmi?');
    assert.equal(L.clean(w, 'chat'), 'Scusa, non sono riuscito a risponderti bene. Me lo puoi ripetere?');
  }
  assert.equal(L.clean('Bevi un bicchiere (الماء).', 'chat'), 'Bevi un bicchiere.');
});

test('lingua: conserva i numeri di emergenza', () => {
  const t = L.clean('اتصل بالرقم 112', 'chat');
  assert.match(t, /112/);
  assert.equal(L.hasForeign(t), false);
});

test('lingua: pulisce chat, lettura lettere, truffe e bozze senza toccare i dati tecnici', () => {
  const chat = L.sanitizeResponse('assistente-chat', { ok: true, reply: 'Ciao 你好', speech: 'مرحبا', chat: { remaining: 3 } });
  assert.equal(L.hasForeign(chat.reply + chat.speech), false);
  assert.deepEqual(chat.chat, { remaining: 3 });

  const orig = {
    ok: true, source: 'ai', level: 'red', title: 'È una bolletta привет',
    whatIs: ['Devi pagare 80 euro. مرحبا بك'], steps: ['你好'], redFlags: ['C\'è un link sospetto.'],
    emailDraft: { to: '', subject: 'Richiesta', body: 'Gentile ufficio.\nNoto un errore. من فضلك' },
    whatsappSummary: 'Ciao,你好', speech: 'È una bolletta.'
  };
  const doc = L.sanitizeResponse('assistente-analyze-document', orig);
  assert.deepEqual(doc.whatIs, ['Devi pagare 80 euro.']);
  assert.equal(doc.steps.length, 1);
  assert.equal(doc.level, 'red');
  assert.equal(doc.source, 'ai');
  assert.equal(JSON.stringify(doc).includes('مرحبا'), false);
  assert.equal(L.hasForeign(JSON.stringify(doc)), false);
  assert.equal(orig.title, 'È una bolletta привет');

  const draft = L.sanitizeResponse('assistente-draft', {
    ok: true, subject: 'Reclamo', body: 'Gentile ufficio,\n\nchiedo un controllo. شكرًا لكم\n\nCordiali saluti',
    checklist: ['Controlla il testo.'],
    mailtoHref: 'mailto:info@example.com?subject=' + encodeURIComponent('Reclamo') + '&body=' + encodeURIComponent('chiedo un controllo. شكرًا لكم')
  });
  assert.equal(L.hasForeign(draft.body), false);
  assert.match(draft.body, /Cordiali saluti/);
  assert.equal(L.hasForeign(decodeURIComponent(draft.mailtoHref)), false);
  assert.match(decodeURIComponent(draft.mailtoHref), /^mailto:info@example.com/);

  const plan = { ok: true, name: 'Mario 你好' };
  assert.equal(L.sanitizeResponse('assistente-plan', plan), plan);
});
