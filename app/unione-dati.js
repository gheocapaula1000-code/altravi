/* Dati dell'app unita: QR di emergenza (stesso contenuto di Lostey, così i QR già stampati restano validi)
   e lettura delle copie salvate di Lostey, Cura famiglia e Sibkeep. Funziona nella pagina e nelle prove sul computer. */
(function (root) {
  'use strict';

  function sanitizeInput(input) {
    return String(input || '')
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\n/g, '\\n')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function formatPhoneNumber(phone) {
    var cleaned = String(phone || '').replace(/[^\d+]/g, '');
    if (cleaned.indexOf('00') === 0) cleaned = '+' + cleaned.slice(2);
    if (cleaned.charAt(0) !== '+') cleaned = '+39' + cleaned;
    return cleaned;
  }
  function parseNameParts(name) {
    var parts = name.trim().split(/\s+/);
    if (parts.length <= 1) return { family: parts[0] || '', given: '' };
    return { family: parts[parts.length - 1], given: parts.slice(0, -1).join(' ') };
  }
  function buildMedicalNote(p) {
    var segs = [];
    if ((p.allergie || '').trim()) segs.push('ALL: ' + sanitizeInput(p.allergie).toUpperCase());
    if ((p.farmaci || '').trim()) segs.push('FARM: ' + sanitizeInput(p.farmaci).toUpperCase());
    if ((p.patologie || '').trim()) segs.push('PATO: ' + sanitizeInput(p.patologie).toUpperCase());
    if ((p.altroMedico || '').trim()) segs.push('ALT: ' + sanitizeInput(p.altroMedico).toUpperCase());
    return segs.join('. ');
  }
  function crc16(str) {
    var crc = 0xFFFF;
    for (var i = 0; i < str.length; i++) {
      crc ^= str.charCodeAt(i) << 8;
      for (var j = 0; j < 8; j++) crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xFFFF;
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
  }
  function generateVCard(p) {
    var name = sanitizeInput(p.name).toUpperCase();
    var phone = formatPhoneNumber(p.emergencyPhone);
    var np = parseNameParts(name);
    var note = buildMedicalNote(p);
    var ice = [];
    if (p.iceName) {
      var rel = p.iceRelation ? sanitizeInput(p.iceRelation).toUpperCase() : '';
      ice.push('ICE: ' + sanitizeInput(p.iceName).toUpperCase() + (rel ? ' (' + rel + ')' : ''));
    }
    var noteParts = ['LO1-EMERGENZA'].concat(note ? ['NOTE: ' + note] : [], ice, ['CHIAMA: ' + phone, 'SE NON RISPONDO INVIA SMS']);
    var lines = [
      'BEGIN:VCARD', 'VERSION:3.0',
      'N:' + np.family + ';' + np.given + ';;;',
      'FN:' + (p.birthYear ? name + ' (' + p.birthYear + ')' : name),
      'NOTE:' + noteParts.join('. '),
      'TEL;TYPE=CELL,VOICE,PREF:' + phone,
      'TEL;TYPE=ICE:' + phone
    ];
    if (p.backupPhone) lines.push('TEL;TYPE=CELL,VOICE:' + formatPhoneNumber(p.backupPhone));
    var sum = crc16(lines.join('\r\n'));
    lines.push('X-LO-CRC:' + sum);
    lines.push('END:VCARD');
    return lines.join('\r\n');
  }
  function qrData(p, mode) {
    var phone = formatPhoneNumber(p.emergencyPhone);
    var name = sanitizeInput(p.name).toUpperCase();
    if (mode === 'CALL_ONLY') return 'tel:' + phone;
    if (mode === 'EMERGENCY_TEXT') return 'EMERGENZA! ' + name + (p.birthYear ? ' (' + p.birthYear + ')' : '') + ' CHIAMA ' + phone;
    if (mode === 'SMS_PRESET') return 'sms:' + phone + '?body=' + encodeURIComponent('Ho trovato ' + name + ' che ha bisogno di aiuto! Sono al sicuro con me. Contattami appena puoi.');
    return generateVCard(p);
  }
  function phoneOk(phone) {
    var d = String(phone || '').replace(/[^\d+]/g, '');
    return d.replace(/\D/g, '').length >= 6;
  }

  // ---------- copie salvate ----------
  function parseJson(text) { try { return JSON.parse(text); } catch (e) { return null; } }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }

  /** Riconosce una copia salvata. Restituisce { tipo, ... } oppure null. */
  function leggiCopia(text) {
    var d = parseJson(text);
    if (!isObj(d)) return null;
    if (d.app === 'lostey-recupero' && d.v === 1) {
      return { tipo: 'recupero', profilo: isObj(d.profilo) ? d.profilo : null, impostazioni: isObj(d.impostazioni) ? d.impostazioni : null, cura: isObj(d.cura) ? d.cura : null };
    }
    if (d.app === 'lostey-cura-famiglia' && isObj(d.state)) return { tipo: 'cura', cura: d.state };
    if (d.app === 'sibkeep' && isObj(d.state)) return { tipo: 'cura', cura: daSibkeep(d.state) };
    if (d.v === 1 && isObj(d.settings) && Array.isArray(d.members)) return { tipo: 'cura', cura: daSibkeep(d) };
    if (d.v === 1 && typeof d.parentName === 'string' && Array.isArray(d.members)) return { tipo: 'cura', cura: d };
    if (typeof d.emergencyPhone === 'string' || typeof d.name === 'string' && ('allergie' in d || 'iceName' in d)) return { tipo: 'profilo', profilo: d };
    return null;
  }
  function daSibkeep(st) {
    var s = isObj(st.settings) ? st.settings : {};
    var em = isObj(st.emergency) ? st.emergency : {};
    var out = {};
    for (var k in st) if (Object.prototype.hasOwnProperty.call(st, k)) out[k] = st[k];
    out.parentName = typeof s.parentName === 'string' ? s.parentName : (st.parentName || '');
    out.careLang = s.careLang || st.careLang || 'it';
    out.parent = { birth: em.birth || '', blood: em.blood || '', allergies: em.allergies || '', conditions: em.conditions || '', doctor: em.doctor || '', doctorPhone: em.doctorPhone || '', address: em.address || '', notes: em.notes || '' };
    return out;
  }

  var api = { qrData: qrData, formatPhoneNumber: formatPhoneNumber, phoneOk: phoneOk, leggiCopia: leggiCopia, crc16: crc16 };
  root.UnioneDati = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
