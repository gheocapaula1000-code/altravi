/* Altravì — tasto «Condividi» con il marchio Altravì su risposte, immagini e video. v0.1.66 */
(function () {
  var FIRMA = 'Fatto con Altravì — altravi.com';
  var chat = document.getElementById('chat');
  if (!chat) return;

  function flash(btn, text) {
    var old = btn.getAttribute('data-label') || btn.textContent;
    btn.setAttribute('data-label', old);
    btn.textContent = text;
    setTimeout(function () { btn.textContent = old; }, 1800);
  }

  function testoRisposta(msg) {
    var clone = msg.cloneNode(true);
    Array.prototype.forEach.call(clone.querySelectorAll('.azioni, .more, .nota, .sicura, .video-progress'), function (n) { n.remove(); });
    return (clone.innerText || clone.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
  }

  function copiaTesto(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return Promise.reject(new Error('no clipboard'));
  }

  function condividiTesto(text, btn) {
    var out = text + '\n\n' + FIRMA;
    if (navigator.share) {
      navigator.share({ title: 'Altravì', text: out }).catch(function (e) {
        if (e && e.name === 'AbortError') return;
        copiaTesto(out).then(function () { flash(btn, 'Copiato'); }, function () {});
      });
      return;
    }
    copiaTesto(out).then(function () { flash(btn, 'Copiato, incollalo dove vuoi'); }, function () {
      window.open('https://wa.me/?text=' + encodeURIComponent(out), '_blank', 'noopener');
    });
  }

  function scaricaBlob(blob, nome) {
    var a = document.createElement('a');
    var obj = URL.createObjectURL(blob);
    a.href = obj;
    a.download = nome;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(obj); a.remove(); }, 4000);
  }

  function caricaImmagine(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      if (!/^data:/.test(src)) img.crossOrigin = 'anonymous';
      img.onload = function () { resolve(img); };
      img.onerror = reject;
      img.src = src;
    });
  }

  var logoPromise = null;
  function logo() {
    if (!logoPromise) logoPromise = caricaImmagine('/app/icons/altravi-a-192.png?v=0.1.94').catch(function () { return null; });
    return logoPromise;
  }

  /* Aggiunge in basso una fascia con il simbolo e il nome Altravì. */
  function immagineConMarchio(src) {
    return Promise.all([caricaImmagine(src), logo()]).then(function (r) {
      var img = r[0], lg = r[1];
      var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
      var fascia = Math.max(56, Math.round(w * 0.09));
      var c = document.createElement('canvas');
      c.width = w;
      c.height = h + fascia;
      var g = c.getContext('2d');
      g.drawImage(img, 0, 0, w, h);
      var grad = g.createLinearGradient(0, h, w, h + fascia);
      grad.addColorStop(0, '#1b1440');
      grad.addColorStop(1, '#3b2a7a');
      g.fillStyle = grad;
      g.fillRect(0, h, w, fascia);
      var pad = Math.round(fascia * 0.18);
      var x = pad;
      if (lg) {
        var s = fascia - pad * 2;
        g.drawImage(lg, x, h + pad, s, s);
        x += s + pad;
      }
      g.fillStyle = '#ffffff';
      g.textBaseline = 'middle';
      g.font = '700 ' + Math.round(fascia * 0.40) + 'px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
      g.fillText('Altravì', x, h + fascia * 0.40);
      g.font = '400 ' + Math.round(fascia * 0.27) + 'px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
      g.fillStyle = '#d9d2ff';
      g.fillText('Fatto con Altravì · altravi.com', x, h + fascia * 0.72);
      return new Promise(function (resolve) { c.toBlob(function (b) { resolve(b); }, 'image/png'); });
    });
  }

  function condividiImmagine(src, btn) {
    var old = btn.textContent;
    btn.textContent = 'Preparo…';
    immagineConMarchio(src).then(function (blob) {
      btn.textContent = old;
      if (!blob) throw new Error('blob');
      var file = null;
      try { file = new File([blob], 'altravi-immagine.png', { type: 'image/png' }); } catch (_) {}
      if (file && navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
        return navigator.share({ files: [file], title: 'Immagine creata con Altravì', text: FIRMA }).catch(function () {});
      }
      scaricaBlob(blob, 'altravi-immagine.png');
      flash(btn, 'Salvata con il marchio Altravì');
    }).catch(function () {
      btn.textContent = old;
      flash(btn, 'Non riesco a prepararla');
    });
  }

  function condividiVideo(video, btn) {
    var url = video.currentSrc || video.src;
    var old = btn.textContent;
    btn.textContent = 'Preparo il video…';
    fetch(url).then(function (r) { return r.blob(); }).then(function (blob) {
      btn.textContent = old;
      var file = null;
      try { file = new File([blob], 'altravi-video.mp4', { type: 'video/mp4' }); } catch (_) {}
      if (file && navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
        return navigator.share({ files: [file], title: 'Video creato con Altravì', text: FIRMA }).catch(function () {});
      }
      if (navigator.share) return navigator.share({ title: 'Video creato con Altravì', text: FIRMA, url: url }).catch(function () {});
      scaricaBlob(blob, 'altravi-video.mp4');
      copiaTesto(FIRMA).catch(function () {});
      flash(btn, 'Video salvato');
    }).catch(function () { btn.textContent = old; window.open(url, '_blank', 'noopener'); });
  }

  function condividiAudio(audio, btn) {
    var url = audio.currentSrc || audio.src;
    var fname = audio.getAttribute('data-filename') || 'altravi-canzone.mp3';
    var old = btn.textContent;
    btn.textContent = 'Preparo…';
    fetch(url).then(function (r) { return r.blob(); }).then(function (blob) {
      btn.textContent = old;
      var file = null;
      try { file = new File([blob], fname, { type: 'audio/mpeg' }); } catch (_) {}
      if (file && navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
        return navigator.share({ files: [file], title: 'Canzone creata con Altravì', text: FIRMA }).catch(function () {});
      }
      scaricaBlob(blob, fname);
      copiaTesto(FIRMA).catch(function () {});
      flash(btn, 'Canzone salvata');
    }).catch(function () { btn.textContent = old; flash(btn, 'Non riesco a prepararla'); });
  }

  function bottone() {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'condividi-altravi';
    b.innerHTML = '<span class="condividi-marchio" aria-hidden="true"></span>Condividi';
    return b;
  }

  function sistema(msg) {
    if (!msg || msg.nodeType !== 1 || !msg.classList || !msg.classList.contains('bot')) return;
    if (msg.classList.contains('video-progress') || msg.classList.contains('error')) return;
    var azioni = msg.querySelector('.azioni');
    if (!azioni || azioni.querySelector('.condividi-altravi')) return;
    var img = msg.querySelector('img.gen-img');
    var video = msg.querySelector('video.gen-video');
    var audio = msg.querySelector('audio.gen-audio');
    var vecchio = azioni.querySelector('.condividi-video');
    if (vecchio) vecchio.remove();
    var b = bottone();
    if (img) {
      b.addEventListener('click', function () { condividiImmagine(img.currentSrc || img.src, b); });
      var dl = azioni.querySelector('.scarica-img');
      if (dl && dl.nextSibling) azioni.insertBefore(b, dl.nextSibling); else azioni.appendChild(b);
    } else if (video) {
      b.addEventListener('click', function () { condividiVideo(video, b); });
      var dv = azioni.querySelector('.scarica-video');
      if (dv && dv.nextSibling) azioni.insertBefore(b, dv.nextSibling); else azioni.appendChild(b);
    } else if (audio) {
      b.addEventListener('click', function () { condividiAudio(audio, b); });
      var da = azioni.querySelector('.scarica-song');
      if (da && da.nextSibling) azioni.insertBefore(b, da.nextSibling); else azioni.appendChild(b);
    } else {
      if (msg.querySelector('.gen-img-wrap, .gen-video-wrap')) return;
      b.addEventListener('click', function () { condividiTesto(testoRisposta(msg), b); });
      var copia = azioni.querySelector('.copia');
      if (copia && copia.nextSibling) azioni.insertBefore(b, copia.nextSibling); else azioni.appendChild(b);
    }
  }

  function tutti() { Array.prototype.forEach.call(chat.querySelectorAll('.msg.bot'), sistema); }
  new MutationObserver(function () { tutti(); }).observe(chat, { childList: true, subtree: true });
  tutti();
})();
