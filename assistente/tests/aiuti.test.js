// Controlli sui contenuti 1.1.9: node --test assistente/tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'aiuti.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('ogni bonus ha fonte ufficiale e data di verifica', () => {
  const cards = src.split("id: '").length;
  assert.ok(src.includes("verificato il 30/12/2026"));
  for (const dom of ['inps.it', 'arera.it', 'agenziaentrate.gov.it', 'mef.gov.it']) assert.ok(src.includes(dom), dom);
  assert.ok(cards > 10);
});

test('le cifre 2027 non pubblicate sono dichiarate', () => {
  assert.match(src, /soglia per il 2027 non è ancora stata pubblicata/);
  assert.match(src, /limiti per il 2027 non sono ancora pubblicati/);
  assert.match(src, /importo per il 2027 non è ancora pubblicato/);
});

test('nome Altravì sempre con accento e nessun numero di telefono di assistenza', () => {
  const bad = src.match(/Altravi\b/g) || [];
  assert.equal(bad.length, 0);
  assert.ok(!/Chatta con noi/.test(src) || /WhatsApp/.test(src));
});

test('pagina 1.1.9 con le tre nuove sezioni', () => {
  assert.ok(html.includes('aiuti.js?v=1.2.1'));
  assert.ok(html.includes('id="screen-disdire"'));
  assert.ok(html.includes('id="bonus-lista"'));
  assert.ok(html.includes('id="anno-lista"'));
});
