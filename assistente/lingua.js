/* Altravì — controlla che le risposte dell'assistente siano in italiano. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.altraviLingua = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var scriptCheck;
  try {
    scriptCheck = {
      letter: /[\p{L}\p{N}]/u,
      allowed: /[\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u,
      mark: /\p{M}/u,
    };
  } catch (_) {
    scriptCheck = null;
  }

  function foreignChar(ch) {
    var cp = ch.codePointAt(0);
    if (cp < 128) return false;
    // Punteggiatura e numeri di altri alfabeti.
    if ((cp >= 0x0600 && cp <= 0x08ff) || (cp >= 0x0900 && cp <= 0x0dff) ||
        (cp >= 0x3000 && cp <= 0x303f) || (cp >= 0xff01 && cp <= 0xff60)) return true;
    if (cp === 0x200e || cp === 0x200f || cp === 0x061c || (cp >= 0x202a && cp <= 0x202e) || (cp >= 0x2066 && cp <= 0x2069)) return true;
    if (scriptCheck) {
      if (scriptCheck.letter.test(ch)) return !scriptCheck.allowed.test(ch);
      if (scriptCheck.mark.test(ch)) {
        return !((cp >= 0x0300 && cp <= 0x036f) || cp === 0xfe0e || cp === 0xfe0f || cp === 0x20e3 || (cp >= 0xe0020 && cp <= 0xe007f));
      }
      return false;
    }
    if (cp >= 0x1f000) return false;
    return (cp >= 0x0370 && cp <= 0x058f) || (cp >= 0x0590 && cp <= 0x2bff && !(cp >= 0x2000 && cp <= 0x2bff)) ||
      (cp >= 0x2e80 && cp <= 0x9fff) || (cp >= 0xac00 && cp <= 0xd7af) || (cp >= 0xf900 && cp <= 0xfaff);
  }

  function hasForeign(text) {
    if (typeof text !== 'string') return false;
    var chars = Array.from(text);
    for (var i = 0; i < chars.length; i++) if (foreignChar(chars[i])) return true;
    return false;
  }

  var FALLBACK = {
    chat: 'Scusa, non sono riuscito a risponderti bene. Me lo puoi ripetere?',
    document: 'Non riesco a spiegarti bene questa parte. Controlla il documento o chiedi aiuto a un familiare.',
    draft: '[Completa questa parte del messaggio con parole tue.]'
  };

  function emergencyNote(text) {
    var notes = [];
    if (/\b112\b/.test(text)) notes.push("Se c'è un pericolo immediato, chiama il 112.");
    if (/02\s*2327\s*2327/.test(text)) notes.push('Puoi chiamare Telefono Amico al 02 2327 2327.');
    if (/\b118\b/.test(text)) notes.push("Per un'emergenza medica, chiama il 118.");
    return notes.join(' ');
  }

  function clean(text, kind, emptyFallback) {
    if (typeof text !== 'string' || !hasForeign(text)) return text;
    var s = text;
    // Toglie solo una parentesi aggiuntiva scritta in un altro alfabeto.
    s = s.replace(/[ \t]*\([^()\n]*\)/g, function (part) { return hasForeign(part) ? '' : part; });
    // Parola comparsa per errore in una risposta precedente.
    s = s.replace(/\bla ساعة/gi, "l'orologio").replace(/\buna ساعة/gi, 'un orologio').replace(/ساعة/g, 'orologio');

    if (hasForeign(s)) {
      // Le righe separate vanno controllate separatamente.
      var out = [];
      var paragraphs = s.split('\n');
      paragraphs.forEach(function (line) {
        if (!hasForeign(line)) { out.push(line); return; }
        var sentences = line.match(/[^.!?…。؟]+[.!?…。؟]*[ \t]*|[。؟]+/g) || [];
        var kept = [];
        sentences.forEach(function (sentence) {
          if (!hasForeign(sentence)) { kept.push(sentence); return; }
          var note = emergencyNote(sentence);
          if (note) kept.push(note + ' ');
        });
        var joined = kept.join('').trim();
        if (joined || !line.trim()) out.push(joined);
      });
      s = out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/[ \t]+\n/g, '\n').trim();
    }
    s = s.replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+([,.;:!?])/g, '$1').trim();
    if (!s) return emptyFallback === true ? '' : (FALLBACK[kind] || FALLBACK.chat);
    return s;
  }

  var fields = {
    title: 1, whatIs: 1, redFlags: 1, reasons: 1, steps: 1, reply: 1, speech: 1,
    sender: 1, emailDraft: 1, email: 1, whatsappSummary: 1, whatsappText: 1,
    draft: 1, subject: 1, body: 1, checklist: 1, tips: 1, text: 1, summary: 1,
    amount: 1, dueDate: 1, label: 1
  };
  function sanitizeResponse(name, data) {
    if (!data || typeof data !== 'object') return data;
    var kind = name === 'assistente-chat' ? 'chat' :
      name === 'assistente-analyze-document' || name === 'assistente-mail' ? 'document' :
      name === 'assistente-draft' ? 'draft' : '';
    if (!kind) return data;

    function walk(value, key, allowed) {
      if (typeof value === 'string') {
        if (!allowed || !hasForeign(value)) return value;
        var isOptional = key === 'sender' || key === 'speech';
        var result = clean(value, kind, isOptional);
        if (!result && key === 'speech') return '';
        return result;
      }
      if (Array.isArray(value)) {
        if (!allowed) return value;
        var arr = [];
        value.forEach(function (item) {
          if (typeof item === 'string') {
            if (!hasForeign(item)) arr.push(item);
            else {
              var cleaned = clean(item, kind, true);
              if (cleaned) arr.push(cleaned);
            }
          } else arr.push(walk(item, key, true));
        });
        if (!arr.length && value.length && (key === 'whatIs' || key === 'steps')) arr.push(FALLBACK[kind]);
        return arr;
      }
      if (value && typeof value === 'object') {
        var out = {};
        Object.keys(value).forEach(function (k) {
          var next = allowed ? (k !== 'to') : !!fields[k];
          out[k] = walk(value[k], k, next);
        });
        return out;
      }
      return value;
    }

    var result = walk(data, '', false);
    // Il collegamento per aprire l'email contiene anche il testo della bozza.
    ['mailtoHref', 'mailtoUrl'].forEach(function (k) {
      if (typeof data[k] !== 'string' || data[k].indexOf('mailto:') !== 0) return;
      var q = data[k].indexOf('?');
      if (q < 0) return;
      var changed = false;
      var query = data[k].slice(q + 1).split('&').map(function (pair) {
        var eq = pair.indexOf('=');
        if (eq < 0) return pair;
        var key = pair.slice(0, eq);
        if (key !== 'subject' && key !== 'body') return pair;
        try {
          var decoded = decodeURIComponent(pair.slice(eq + 1));
          if (!hasForeign(decoded)) return pair;
          changed = true;
          return key + '=' + encodeURIComponent(clean(decoded, 'draft'));
        } catch (_) { return pair; }
      });
      if (changed) result[k] = data[k].slice(0, q + 1) + query.join('&');
    });
    if (name === 'assistente-chat' && data.speech && result.speech === '') result.speech = result.reply || FALLBACK.chat;
    return result;
  }
  return { hasForeign: hasForeign, clean: clean, sanitizeResponse: sanitizeResponse };
});
