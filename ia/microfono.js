/* Altravì — domande a voce con il riconoscimento del browser. */
(function () {
  'use strict';
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var button = document.getElementById('btn-mic');
  var status = document.getElementById('mic-status');
  var input = document.getElementById('msg');
  var send = document.getElementById('btn-send');
  var current = null;
  var submit = null;

  function show(text) {
    status.textContent = text || '';
    status.hidden = !text;
  }
  function state(on) {
    button.setAttribute('aria-pressed', on ? 'true' : 'false');
    button.setAttribute('aria-label', on ? 'Ferma il microfono e invia' : 'Parla: fai la domanda con il microfono');
    button.title = on ? 'Ferma e invia' : 'Parla';
    button.classList.toggle('listening', !!on);
  }
  function cancel() {
    var r = current;
    current = null;
    if (r) {
      r.onresult = r.onerror = r.onend = r.onstart = null;
      try { r.abort(); } catch (_) {}
    }
    if (button) state(false);
    if (status) show('');
  }
  function language() {
    var lang = navigator.language || (navigator.languages && navigator.languages[0]) || document.documentElement.lang || 'it-IT';
    if (/^it$/i.test(lang)) lang = 'it-IT';
    return lang || 'it-IT';
  }
  function hide() {
    cancel();
    button.hidden = true;
  }

  if (!button || !status || !input) return;
  if (!SR) {
    button.hidden = true;
  } else {
    button.hidden = false;
    button.addEventListener('click', function () {
      if (current) {
        var running = current;
        if (window.AltraviaVoice) window.AltraviaVoice.prepareSpeech();
        try { running.stop(); } catch (_) { cancel(); }
        return;
      }
      if (send && send.disabled) {
        show('Aspetta che Altravì finisca di rispondere.');
        return;
      }
      var V = window.AltraviaVoice;
      if (V) {
        V.stop();
        V.prepareSpeech();
      }
      try {
        if (navigator.audioSession) navigator.audioSession.type = 'auto';
      } catch (_) {}
      var r;
      try { r = new SR(); } catch (_) {
        show('Non riesco a usare il microfono. Puoi scrivere la tua domanda.');
        return;
      }
      var original = input.value.trim();
      var heard = '';
      var failed = '';
      current = r;
      r.lang = language();
      r.interimResults = true;
      r.continuous = false;
      r.maxAlternatives = 1;
      function combined() {
        return (original + (original && heard ? ' ' : '') + heard).trim().slice(0, 2000);
      }
      r.onstart = function () {
        if (current !== r) return;
        state(true);
        show('Ti ascolto… parla pure. Tocca di nuovo per inviare.');
      };
      r.onresult = function (e) {
        if (current !== r) return;
        var t = '';
        for (var i = 0; i < e.results.length; i++) t += e.results[i][0].transcript + (i < e.results.length - 1 ? ' ' : '');
        heard = t.replace(/\s+/g, ' ').trim();
        input.value = combined();
        input.dispatchEvent(new Event('input', { bubbles: true }));
      };
      r.onerror = function (e) {
        if (current !== r) return;
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          failed = 'Il microfono non è permesso. Puoi scrivere la tua domanda.';
          if (e.error === 'service-not-allowed') button.hidden = true;
        } else if (e.error === 'no-speech') {
          failed = 'Non ho sentito niente. Riprova oppure scrivi la tua domanda.';
        } else if (e.error === 'language-not-supported' && r.lang !== 'it-IT') {
          failed = 'Questa lingua non è disponibile per il microfono. Riprova in italiano oppure scrivi.';
          try { r.lang = 'it-IT'; } catch (_) {}
          fallbackItalian = true;
        } else if (e.error !== 'aborted') {
          failed = 'Non riesco a usare il microfono adesso. Puoi scrivere la tua domanda.';
        }
      };
      r.onend = function () {
        if (current !== r) return;
        current = null;
        state(false);
        show(failed);
        if (!heard) return;
        var text = combined();
        if (failed) {
          // Conserva il testo: la persona può inviarlo o correggerlo.
          show(failed + ' Il testo è rimasto nel campo.');
          return;
        }
        if (submit) submit(text);
      };
      r.beforeLanguage = function () {};
      state(true);
      input.blur();
      show('Ti ascolto… parla pure. Tocca di nuovo per inviare.');
      try {
        r.start();
      } catch (_) {
        current = null;
        state(false);
        show('Non riesco a usare il microfono adesso. Puoi scrivere la tua domanda.');
      }
    });
  }
  var fallbackItalian = false;
  if (SR) {
    var originalLanguage = language;
    language = function () { return fallbackItalian ? 'it-IT' : originalLanguage(); };
  }
  window.AltraviaMic = {
    cancel: cancel,
    onSubmit: function (fn) { submit = fn; },
    active: function () { return !!current; }
  };
})();
