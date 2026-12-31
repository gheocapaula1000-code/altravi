const test = require('node:test');
const assert = require('node:assert');
const D = require('../unione-dati.js');
const fs = require('fs');

test('il QR contiene gli stessi dati di Lostey', () => {
  const p = { name: 'Maria Rossi', birthYear: '1940', allergie: 'penicillina', farmaci: 'cardioaspirina', patologie: 'diabete', altroMedico: 'porta pacemaker', emergencyPhone: '333 1234567', iceName: 'Luca', iceRelation: 'figlio', backupPhone: '02 1234567' };
  assert.equal(D.qrData(p, 'CALL_ONLY'), 'tel:+393331234567');
  assert.equal(D.qrData(p, 'EMERGENCY_TEXT'), 'EMERGENZA! MARIA ROSSI (1940) CHIAMA +393331234567');
  assert.match(D.qrData(p, 'FULL_VCARD'), /X-LO-CRC:97A0/);
  assert.ok(D.qrData(p, 'SMS_PRESET').startsWith('sms:+393331234567?body='));
});

test('riconosce le copie salvate', () => {
  const rec = D.leggiCopia(JSON.stringify({ app: 'lostey-recupero', v: 1, profilo: { name: 'Maria', emergencyPhone: '333' }, cura: { v: 1, parentName: 'Rosa', members: [] } }));
  assert.equal(rec.tipo, 'recupero');
  assert.equal(rec.profilo.name, 'Maria');
  const cura = D.leggiCopia(JSON.stringify({ app: 'lostey-cura-famiglia', state: { v: 1, parentName: 'Rosa', members: [] } }));
  assert.equal(cura.tipo, 'cura');
  const sib = D.leggiCopia(JSON.stringify({ app: 'sibkeep', state: { v: 1, settings: { parentName: 'Gino' }, members: [{ id: '1', name: 'Sara' }], emergency: { allergies: 'lattice' } } }));
  assert.equal(sib.cura.parentName, 'Gino');
  assert.equal(sib.cura.parent.allergies, 'lattice');
  assert.equal(D.leggiCopia('{"ciao":1}'), null);
  assert.equal(D.leggiCopia('non json'), null);
});

test('il nome del prodotto sta in un solo file', () => {
  const nome = fs.readFileSync(__dirname + '/../nome.js', 'utf8');
  assert.match(nome, /nome: 'Assistente famiglia'/);
  const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
  assert.match(html, /nome.js/);
  assert.match(html, /id="screen-qr"/);
  assert.match(html, /id="screen-cura"/);
  assert.match(html, /id="screen-recupero"/);
});
