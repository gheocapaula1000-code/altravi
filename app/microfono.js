/* Altravì — domande a voce dal pulsante microfono nella barra di scrittura.
   Su iPhone (Safari e app dalla schermata Home) e quando il browser non offre l'ascolto,
   registra la voce e la trascrive con Altravì. */
(function () {
  'use strict';
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var button = document.getElementById('btn-mic');
  var status = document.getElementById('mic-status');
  var input = document.getElementById('msg');
  var send = document.getElementById('btn-send');
  var current = null;
  var submit = null;
  var recActive = false;
  var recCancelled = false;
  var recControl = null;
  var recStream = null;
  var fallbackItalian = false;

  function isIOS() {
    var ua = navigator.userAgent || '';
    return /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function isStandalone() {
    try { return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true; } catch (_) { return false; }
  }
  function getRecorder() {
    return window.AltraviaRecorder && window.AltraviaRecorder.supported() ? window.AltraviaRecorder : null;
  }
  function preferRecorder() {
    return !!getRecorder(); /* 0.1.41: anche Android registra e trascrive */
  }
  function setAudioSession(type) {
    try { if (navigator.audioSession) navigator.audioSession.type = type; } catch (_) {}
  }
  function deniedMessage() {
    if (isIOS() && isStandalone()) {
      return 'Il microfono non è permesso. Chiudi Altravì, aprila da Safari e consenti il microfono, oppure controlla Impostazioni → Safari → Microfono.';
    }
    if (isIOS()) {
      return 'Il microfono non è permesso. Tocca «aA» accanto all\'indirizzo, poi Impostazioni sito web → Microfono → Consenti.';
    }
    return 'Il microfono non è permesso. Consenti il microfono nel browser oppure scrivi la tua domanda.';
  }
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
  function closeStream() {
    if (recStream) {
      try { recStream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {}
      recStream = null;
    }
  }
  function cancel() {
    var r = current;
    current = null;
    if (r) {
      r.onresult = r.onerror = r.onend = r.onstart = null;
      try { r.abort(); } catch (_) {}
    }
    if (recActive || recControl || recStream) {
      recCancelled = true;
      recActive = false;
      var ctl = recControl;
      recControl = null;
      if (ctl && ctl.stop) { try { ctl.stop(false); } catch (_) {} }
      closeStream();
      setAudioSession('playback');
    }
    if (button) state(false);
    if (status) show('');
  }
  function baseLanguage() {
    var lang = navigator.language || (navigator.languages && navigator.languages[0]) || document.documentElement.lang || 'it-IT';
    if (/^it$/i.test(lang)) lang = 'it-IT';
    return lang || 'it-IT';
  }
  function language() {
    return fallbackItalian ? 'it-IT' : baseLanguage();
  }
  function shortLang() {
    return String(language() || 'it').split('-')[0].toLowerCase() || 'it';
  }

  function startRecorderFlow() {
    var R = getRecorder();
    if (!R) {
      show('Non riesco a usare il microfono su questo dispositivo. Puoi scrivere la tua domanda.');
      return;
    }
    var V = window.AltraviaVoice;
    if (V) {
      V.stop();
      if (V.unlockKeepSession) V.unlockKeepSession();
    }
    R.primeAudioContext();
    setAudioSession('play-and-record');
    var micPromise = R.getMicStream ? R.getMicStream() : navigator.mediaDevices.getUserMedia({ audio: true });
    if (!micPromise) {
      show('Non riesco a usare il microfono. Puoi scrivere la tua domanda.');
      return;
    }
    var original = input.value.trim();
    recActive = true;
    recCancelled = false;
    recControl = null;
    state(true);
    input.blur();
    show('Accendo il microfono…');

    micPromise.then(function (s) {
      if (!recActive || recCancelled) {
        try { s.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {}
        return;
      }
      recStream = s;
      recControl = {};
      var ctl = recControl;
      show('Ti ascolto… parla pure. Tocca di nuovo per inviare.');
      return R.record(s, {
        control: ctl,
        cancel: function () { return recCancelled || !recActive; }
      }).then(function (out) {
        if (recControl === ctl) recControl = null;
        closeStream();
        setAudioSession('playback');
        if (recCancelled || (out && out.cancelled)) {
          recActive = false;
          state(false);
          return;
        }
        var hasAudio = out && out.blob && out.blob.size >= 400;
        var shouldSend = hasAudio && (out.spoke || out.manual || !out.meterUsed);
        if (!shouldSend) {
          recActive = false;
          state(false);
          show('Non ho sentito niente. Riprova oppure scrivi la tua domanda.');
          return;
        }
        state(false);
        show('Sto capendo quello che hai detto…');
        return R.transcribe(out.blob, shortLang()).then(function (text) {
          recActive = false;
          if (recCancelled) return;
          if (!text) {
            show('Non ho sentito niente. Riprova oppure scrivi la tua domanda.');
            return;
          }
          show('');
          var combined = (original + (original && text ? ' ' : '') + text).trim().slice(0, 2000);
          input.value = combined;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          if (submit) submit(combined);
        }, function (err) {
          recActive = false;
          state(false);
          show((err && err.message) || 'Non sono riuscita a capire la voce. Riprova oppure scrivi la tua domanda.');
        });
      }, function () {
        recActive = false;
        recControl = null;
        closeStream();
        setAudioSession('playback');
        state(false);
        show('Non riesco a usare il microfono adesso. Puoi scrivere la tua domanda.');
      });
    }, function (err) {
      recActive = false;
      recControl = null;
      closeStream();
      setAudioSession('playback');
      state(false);
      var name = err && err.name;
      if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') {
        show(deniedMessage());
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        show('Non trovo un microfono su questo dispositivo. Puoi scrivere la tua domanda.');
      } else {
        show('Non riesco a usare il microfono adesso. Puoi scrivere la tua domanda.');
      }
    });
  }

  function startSpeechRecognitionFlow() {
    var V = window.AltraviaVoice;
    if (V) {
      V.stop();
      if (V.unlockKeepSession) V.unlockKeepSession();
    }
    setAudioSession('play-and-record');
    var r;
    try { r = new SR(); } catch (_) {
      if (getRecorder()) { startRecorderFlow(); return; }
      show('Non riesco a usare il microfono. Puoi scrivere la tua domanda.');
      return;
    }
    var original = input.value.trim();
    var heard = '';
    var failed = '';
    var fellBack = false;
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
      if ((e.error === 'service-not-allowed' || e.error === 'network') && getRecorder()) {
        fellBack = true;
        current = null;
        r.onresult = r.onerror = r.onend = r.onstart = null;
        try { r.abort(); } catch (_) {}
        startRecorderFlow();
        return;
      }
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        failed = deniedMessage();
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
      if (fellBack || current !== r) return;
      current = null;
      state(false);
      setAudioSession('playback');
      show(failed);
      if (!heard) return;
      var text = combined();
      if (failed) {
        show(failed + ' Il testo è rimasto nel campo.');
        return;
      }
      if (submit) submit(text);
    };
    state(true);
    input.blur();
    show('Ti ascolto… parla pure. Tocca di nuovo per inviare.');
    try {
      r.start();
    } catch (_) {
      current = null;
      state(false);
      if (getRecorder()) { startRecorderFlow(); return; }
      show('Non riesco a usare il microfono adesso. Puoi scrivere la tua domanda.');
    }
  }

  if (!button || !status || !input) return;
  if (!SR && !getRecorder()) {
    button.hidden = true;
  } else {
    button.hidden = false;
    button.addEventListener('click', function () {
      if (recActive) {
        if (window.AltraviaVoice) window.AltraviaVoice.prepareSpeech();
        if (recControl && recControl.stop) {
          recControl.stop(true);
        } else {
          cancel();
        }
        return;
      }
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
      if (preferRecorder()) {
        startRecorderFlow();
      } else {
        startSpeechRecognitionFlow();
      }
    });
  }

  window.AltraviaMic = {
    cancel: cancel,
    onSubmit: function (fn) { submit = fn; },
    active: function () { return !!(current || recActive); }
  };
})();
