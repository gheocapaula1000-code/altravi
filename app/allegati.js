/* Altravì — allegati (foto, PDF, Word, testo, ZIP) e «Inquadra e chiedi». */
(function () {
  'use strict';
  var MAX_FILES = 5;
  var MAX_FILE_BYTES = 4 * 1024 * 1024;
  var MAX_TOTAL_BYTES = 8 * 1024 * 1024;
  var MAX_IMG_DIM = 1280;
  var IMG_QUALITY = 0.82;
  var SUPPORTED_EXT = /\.(jpg|jpeg|png|webp|gif|opus|ogg|oga|m4a|mp3|wav|aac|weba|pdf|docx|txt|md|markdown|csv|tsv|json|xml|html|htm|log|rtf|zip)$/i;

  var pending = [];
  var strip = document.getElementById('attach-strip');
  var fileInput = document.getElementById('file-attach');
  var btnAttach = document.getElementById('btn-attach');
  var btnCamera = document.getElementById('btn-camera');
  var btnCameraBar = document.getElementById('btn-camera-bar');

  // Elementi schermata fotocamera
  var camView = document.getElementById('camera-view');
  var camVideo = document.getElementById('camera-video');
  var camPreview = document.getElementById('camera-preview');
  var camFallback = document.getElementById('camera-fallback');
  var camFallbackMsg = document.getElementById('camera-fallback-msg');
  var camLiveControls = document.getElementById('camera-live-controls');
  var camAskBox = document.getElementById('camera-ask-box');
  var camInput = document.getElementById('camera-question');
  var camStatus = document.getElementById('camera-status');
  var camVoiceBtn = document.getElementById('camera-voice-btn');
  var camNativeInput = document.getElementById('camera-native-input');

  var camStream = null;
  var camShot = null;
  var camListening = false;
  var camRec = null;
  var camRecCtl = null;
  var camMicStream = null;

  function iconFor(name, type) {
    if ((type || '').indexOf('image/') === 0 || /\.(jpg|jpeg|png|webp|gif)$/i.test(name)) return '🖼️';
    if ((type || '').indexOf('audio/') === 0 || /\.(opus|ogg|oga|m4a|mp3|wav|aac|weba)$/i.test(name)) return '🎙️';
    if (/\.pdf$/i.test(name) || type === 'application/pdf') return '📄';
    if (/\.docx$/i.test(name)) return '📝';
    if (/\.zip$/i.test(name) || /zip/i.test(type || '')) return '🗜️';
    return '📃';
  }

  function showStripError(msg) {
    if (!strip) return;
    renderStrip();
    strip.hidden = false;
    var p = document.createElement('p');
    p.className = 'attach-err';
    p.textContent = msg;
    strip.appendChild(p);
  }

  function renderStrip() {
    if (!strip) return;
    strip.innerHTML = '';
    if (!pending.length) { strip.hidden = true; return; }
    strip.hidden = false;
    pending.forEach(function (item, idx) {
      var chip = document.createElement('div');
      chip.className = 'attach-chip';
      if (item.isImage && item.previewUrl) {
        var img = document.createElement('img');
        img.src = item.previewUrl;
        img.alt = item.name;
        chip.appendChild(img);
      } else {
        var ico = document.createElement('span');
        ico.className = 'attach-ico';
        ico.setAttribute('aria-hidden', 'true');
        ico.textContent = iconFor(item.name, item.type);
        chip.appendChild(ico);
      }
      var nm = document.createElement('span');
      nm.className = 'attach-name';
      nm.textContent = item.name;
      nm.title = item.name;
      chip.appendChild(nm);
      var rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'attach-rm';
      rm.setAttribute('aria-label', 'Togli ' + item.name);
      rm.textContent = '×';
      rm.addEventListener('click', function () {
        pending.splice(idx, 1);
        renderStrip();
      });
      chip.appendChild(rm);
      strip.appendChild(chip);
    });
  }

  function readAsDataUrl(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(String(r.result || '')); };
      r.onerror = function () { reject(new Error('Non riesco a leggere il file.')); };
      r.readAsDataURL(file);
    });
  }

  // Ridimensiona le foto grandi sul telefono per inviarle subito e tenere bassi i costi.
  function compressImageFile(file) {
    return readAsDataUrl(file).then(function (dataUrl) {
      if (file.size <= 320 * 1024 && /^image\/(jpeg|png|webp)$/i.test(file.type)) {
        return { name: file.name || 'foto.jpg', type: file.type, data: dataUrl.split(',')[1] || '', previewUrl: dataUrl, size: file.size, isImage: true };
      }
      return new Promise(function (resolve) {
        var img = new Image();
        img.onload = function () {
          try {
            var w = img.naturalWidth || img.width;
            var h = img.naturalHeight || img.height;
            var scale = Math.min(1, MAX_IMG_DIM / Math.max(w, h, 1));
            var cw = Math.max(1, Math.round(w * scale));
            var ch = Math.max(1, Math.round(h * scale));
            var canvas = document.createElement('canvas');
            canvas.width = cw;
            canvas.height = ch;
            canvas.getContext('2d').drawImage(img, 0, 0, cw, ch);
            var outUrl = canvas.toDataURL('image/jpeg', IMG_QUALITY);
            var b64 = outUrl.split(',')[1] || '';
            var outName = (file.name || 'foto.jpg').replace(/\.[^.]+$/, '') + '.jpg';
            resolve({ name: outName, type: 'image/jpeg', data: b64, previewUrl: outUrl, size: Math.floor(b64.length * 0.75), isImage: true });
          } catch (_) {
            resolve({ name: file.name || 'foto.jpg', type: file.type || 'image/jpeg', data: dataUrl.split(',')[1] || '', previewUrl: dataUrl, size: file.size, isImage: true });
          }
        };
        img.onerror = function () {
          resolve({ name: file.name || 'foto.jpg', type: file.type || 'image/jpeg', data: dataUrl.split(',')[1] || '', previewUrl: dataUrl, size: file.size, isImage: true });
        };
        img.src = dataUrl;
      });
    });
  }

  async function addFiles(fileList) {
    var files = fileList ? Array.prototype.slice.call(fileList) : [];
    if (!files.length) return;
    var err = '';
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (!f) continue;
      if (pending.length >= MAX_FILES) {
        err = 'Puoi allegare al massimo ' + MAX_FILES + ' file alla volta.';
        break;
      }
      var isImg = /^image\//i.test(f.type || '') || /\.(jpg|jpeg|png|webp|gif|heic|heif)$/i.test(f.name || '');
      var isAudio = !isImg && (/^audio\//i.test(f.type || '') || /\.(opus|ogg|oga|m4a|mp3|wav|aac|weba)$/i.test(f.name || ''));
      if (!isImg && !isAudio && !SUPPORTED_EXT.test(f.name || '') && !/^(application\/(pdf|zip|x-zip-compressed|json|xml|vnd\.openxmlformats-officedocument\.wordprocessingml\.document)|text\/)/i.test(f.type || '')) {
        err = 'Non riesco ad aprire «' + f.name + '». Puoi allegare foto, PDF, Word (.docx), testo, ZIP o messaggi vocali.';
        continue;
      }
      if (!isImg && f.size > MAX_FILE_BYTES) {
        err = 'Il file «' + f.name + '» è troppo grande (massimo 4 MB).';
        continue;
      }
      try {
        var entry;
        if (isImg) {
          entry = await compressImageFile(f);
          if (entry.size > MAX_FILE_BYTES) {
            err = 'La foto «' + f.name + '» è troppo grande anche ridimensionata.';
            continue;
          }
        } else {
          var du = await readAsDataUrl(f);
          entry = { name: f.name || 'file', type: f.type || 'application/octet-stream', data: du.split(',')[1] || '', previewUrl: '', size: f.size, isImage: false };
        }
        var total = pending.reduce(function (a, b) { return a + (b.size || 0); }, 0) + (entry.size || 0);
        if (total > MAX_TOTAL_BYTES) {
          err = 'I file allegati insieme sono troppo grandi (massimo 8 MB in tutto).';
          break;
        }
        pending.push(entry);
      } catch (_) {
        err = 'Non riesco a leggere «' + f.name + '». Riprova.';
      }
    }
    if (err) showStripError(err);
    else renderStrip();
  }

  if (btnAttach && fileInput) {
    btnAttach.addEventListener('click', function () { fileInput.value = ''; fileInput.click(); });
    fileInput.addEventListener('change', function () {
      if (fileInput.files && fileInput.files.length) addFiles(fileInput.files);
      fileInput.value = '';
    });
  }

  /* ---------- «Inquadra e chiedi» ---------- */
  function stopCamStream() {
    if (camStream) {
      try { camStream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {}
      camStream = null;
    }
    if (camVideo) { try { camVideo.srcObject = null; } catch (_) {} }
  }

  function stopCamVoice() {
    camListening = false;
    if (camVoiceBtn) { camVoiceBtn.classList.remove('listening'); camVoiceBtn.textContent = '🎤 Chiedi a voce'; }
    if (camRec) { try { camRec.stop(); } catch (_) {} camRec = null; }
    if (camRecCtl && camRecCtl.stop) { try { camRecCtl.stop(); } catch (_) {} camRecCtl = null; }
    if (camMicStream) { try { camMicStream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {} camMicStream = null; }
  }

  function showShotPreview(shot) {
    camShot = shot;
    stopCamStream();
    if (camVideo) camVideo.hidden = true;
    if (camFallback) camFallback.hidden = true;
    if (camPreview) { camPreview.src = shot.previewUrl; camPreview.hidden = false; }
    if (camLiveControls) camLiveControls.hidden = true;
    if (camAskBox) camAskBox.hidden = false;
    if (camStatus) camStatus.textContent = 'Foto pronta! Scrivi o chiedi a voce.';
    if (camInput) { camInput.value = ''; }
  }

  function openCamera() {
    if (!camView) return;
    camShot = null;
    stopCamVoice();
    camView.hidden = false;
    document.body.style.overflow = 'hidden';
    if (camPreview) { camPreview.hidden = true; camPreview.src = ''; }
    if (camAskBox) camAskBox.hidden = true;
    if (camFallback) camFallback.hidden = true;
    if (camLiveControls) camLiveControls.hidden = false;
    if (camStatus) camStatus.textContent = '';

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (camVideo) camVideo.hidden = true;
      if (camLiveControls) camLiveControls.hidden = true;
      if (camFallback) camFallback.hidden = false;
      if (camFallbackMsg) camFallbackMsg.textContent = 'Apri la fotocamera del telefono per scattare una foto da mostrare ad Altravì.';
      return;
    }
    if (camVideo) camVideo.hidden = false;
    // Chiama getUserMedia subito nel tocco (fondamentale su iPhone dalla schermata Home).
    navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } },
      audio: false
    }).then(function (stream) {
      if (camView.hidden) { try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {} return; }
      camStream = stream;
      camVideo.srcObject = stream;
      var p = camVideo.play();
      if (p && p.catch) p.catch(function () {});
    }).catch(function (err) {
      if (camView.hidden) return;
      if (camVideo) camVideo.hidden = true;
      if (camLiveControls) camLiveControls.hidden = true;
      if (camFallback) camFallback.hidden = false;
      var denied = err && (err.name === 'NotAllowedError' || err.name === 'SecurityError');
      if (camFallbackMsg) {
        camFallbackMsg.textContent = denied
          ? 'La fotocamera dal vivo non è permessa qui. Puoi comunque scattare subito con la fotocamera del telefono:'
          : 'Non riesco ad aprire l\'anteprima dal vivo. Usa il pulsante qui sotto per scattare con la fotocamera del telefono:';
      }
    });
  }

  function closeCamera() {
    stopCamVoice();
    stopCamStream();
    camShot = null;
    if (camView) camView.hidden = true;
    document.body.style.overflow = '';
  }

  function captureFrame() {
    if (!camVideo || !camVideo.videoWidth) return;
    var w = camVideo.videoWidth;
    var h = camVideo.videoHeight;
    var scale = Math.min(1, MAX_IMG_DIM / Math.max(w, h, 1));
    var cw = Math.max(1, Math.round(w * scale));
    var ch = Math.max(1, Math.round(h * scale));
    var canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    canvas.getContext('2d').drawImage(camVideo, 0, 0, cw, ch);
    var url = canvas.toDataURL('image/jpeg', IMG_QUALITY);
    var b64 = url.split(',')[1] || '';
    showShotPreview({
      name: 'foto-altravi.jpg',
      type: 'image/jpeg',
      data: b64,
      previewUrl: url,
      size: Math.floor(b64.length * 0.75),
      isImage: true
    });
  }

  function submitCameraQuestion(questionText, spoken) {
    if (!camShot) return;
    var shot = camShot;
    var q = String(questionText || '').trim() || 'Cosa vedi in questa foto? Spiegamelo in modo semplice.';
    closeCamera();
    if (pending.length >= MAX_FILES) pending.shift();
    pending.push(shot);
    renderStrip();
    if (window.AltraviaAsk) window.AltraviaAsk(q, !!spoken);
  }

  function isIOSDevice() {
    var ua = navigator.userAgent || '';
    return /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function askCameraByVoice() {
    if (camListening) {
      if (camRecCtl && camRecCtl.stop) { camRecCtl.stop(true); return; }
      stopCamVoice();
      return;
    }
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    var R = window.AltraviaRecorder && window.AltraviaRecorder.supported() ? window.AltraviaRecorder : null;
    camListening = true;
    if (camVoiceBtn) { camVoiceBtn.classList.add('listening'); camVoiceBtn.textContent = '⏹️ Sto ascoltando…'; }
    if (camStatus) camStatus.textContent = 'Fai la tua domanda a voce…';

    // Su iPhone (Safari e app da schermata Home) o senza SpeechRecognition: registra e trascrive sul server.
    if ((isIOSDevice() || !SR) && R) {
      if (R.primeAudioContext) R.primeAudioContext();
      var micP = R.getMicStream ? R.getMicStream() : navigator.mediaDevices.getUserMedia({ audio: true });
      micP.then(function (s) {
        if (!camListening) { try { s.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {} return; }
        camMicStream = s;
        camRecCtl = {};
        return R.record(s, { control: camRecCtl, cancel: function () { return !camListening; } }).then(function (out) {
          stopCamVoice();
          if (!out || !out.blob || out.blob.size < 200 || (!out.spoke && !out.manual && out.meterUsed)) {
            if (camStatus) camStatus.textContent = 'Non ho sentito nulla. Riprova o scrivi qui sopra.';
            return;
          }
          if (camStatus) camStatus.textContent = 'Sto capendo la tua domanda…';
          return R.transcribe(out.blob, 'it').then(function (text) {
            if (text) submitCameraQuestion(text, true);
            else if (camStatus) camStatus.textContent = 'Non ho capito bene. Riprova o scrivi qui sopra.';
          }, function (e) {
            if (camStatus) camStatus.textContent = (e && e.message) || 'Non sono riuscita a capire la voce.';
          });
        });
      }).catch(function () {
        stopCamVoice();
        if (camStatus) camStatus.textContent = 'Microfono non disponibile. Scrivi la domanda qui sopra.';
      });
      return;
    }

    if (!SR) {
      stopCamVoice();
      if (camStatus) camStatus.textContent = 'Scrivi la domanda qui sopra o usa il microfono della tastiera.';
      return;
    }
    try {
      var r = new SR();
      camRec = r;
      r.lang = 'it-IT';
      r.interimResults = false;
      r.maxAlternatives = 1;
      var heard = '';
      r.onresult = function (e) {
        if (e.results && e.results[0] && e.results[0][0]) heard = String(e.results[0][0].transcript || '').trim();
      };
      r.onerror = function () {
        stopCamVoice();
        if (camStatus) camStatus.textContent = 'Non sono riuscita ad ascoltare. Riprova o scrivi qui sopra.';
      };
      r.onend = function () {
        stopCamVoice();
        if (heard) submitCameraQuestion(heard, true);
        else if (camStatus) camStatus.textContent = 'Non ho sentito nulla. Riprova o scrivi qui sopra.';
      };
      r.start();
    } catch (_) {
      stopCamVoice();
      if (camStatus) camStatus.textContent = 'Scrivi la domanda qui sopra.';
    }
  }

  if (btnCamera) btnCamera.addEventListener('click', openCamera);
  if (btnCameraBar) btnCameraBar.addEventListener('click', openCamera);
  var camCloseBtn = document.getElementById('camera-close');
  if (camCloseBtn) camCloseBtn.addEventListener('click', closeCamera);
  var camShutterBtn = document.getElementById('camera-shutter');
  if (camShutterBtn) camShutterBtn.addEventListener('click', captureFrame);
  var camRetakeBtn = document.getElementById('camera-retake');
  if (camRetakeBtn) camRetakeBtn.addEventListener('click', openCamera);
  var camSendBtn = document.getElementById('camera-send-btn');
  if (camSendBtn) camSendBtn.addEventListener('click', function () { submitCameraQuestion(camInput ? camInput.value : '', false); });
  if (camVoiceBtn) camVoiceBtn.addEventListener('click', askCameraByVoice);
  if (camInput) camInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); submitCameraQuestion(camInput.value, false); }
  });
  var camNativeTrigger = document.getElementById('camera-native-btn');
  var camNativeTrigger2 = document.getElementById('camera-native-btn2');
  function pickNative() { if (camNativeInput) { camNativeInput.value = ''; camNativeInput.click(); } }
  if (camNativeTrigger) camNativeTrigger.addEventListener('click', pickNative);
  if (camNativeTrigger2) camNativeTrigger2.addEventListener('click', pickNative);
  if (camNativeInput) {
    camNativeInput.addEventListener('change', function () {
      if (camNativeInput.files && camNativeInput.files[0]) {
        compressImageFile(camNativeInput.files[0]).then(showShotPreview);
      }
      camNativeInput.value = '';
    });
  }

  window.AltraviaAttachments = {
    getPending: function () { return pending.slice(); },
    clear: function () { pending = []; renderStrip(); },
    addFiles: addFiles,
    addShot: function (shot) { if (!shot) return; if (pending.length >= MAX_FILES) pending.shift(); pending.push(shot); renderStrip(); },
    openCamera: openCamera,
    closeCamera: closeCamera
  };
})();
