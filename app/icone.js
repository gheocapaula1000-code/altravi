/* Altravì — icone uniformi per i comandi che cambiano durante l'uso. */
(function () {
  'use strict';
  var paths = {
    on: '<path d="M11 5 6 9H3v6h3l5 4V5z"/><path d="M15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>',
    off: '<path d="M11 5 6 9H3v6h3l5 4V5z"/><path d="m16 9 5 6m0-6-5 6"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    bulb: '<path d="M9 18h6m-5 3h4M8 14a6 6 0 1 1 8 0c-1 1-1 2-1 2H9s0-1-1-2z"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',
    share: '<path d="M12 15V3m-4 8 4-8 4 8"/><path d="M12 15V3m-4 4 4-4 4 4"/><path d="M8 10H5v10h14V10h-3"/>',
    tool: '<path d="m12 3 2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z"/>'
  };
  var re = /^(🔊|🔇|⏹\uFE0F?|💡|📅|📲|[\u2000-\u2BFF\u{1F000}-\u{1FAFF}][^\S\n\w]*[\u200D\uFE0F\u{1F000}-\u{1FAFF}]*)\s*/u;
  function fix(el) {
    if (!el) return;
    var toolIcon = el.matches('#tool-banner-text, #mic-status');
    var first = el.firstChild;
    if (!first || first.nodeType !== 3) return;
    var text = first.nodeValue;
    var m = /^(🔊|🔇|⏹\uFE0F?|💡|📅|📲)\s*/u.exec(text);
    var key = null;
    if (m) {
      key = { '🔊':'on','🔇':'off','⏹':'stop','💡':'bulb','📅':'cal','📲':'share' }[m[1].replace('\uFE0F','')] || 'tool';
    } else if (el.id === 'tool-banner-text') {
      var parts = text.split(' — ');
      var label = parts[0];
      var idx = label.search(/[A-Za-zÀ-ÿ]/);
      if (idx > 0) {
        m = [label.slice(0, idx)];
        key = 'tool';
      }
    }
    if (!m) return;
    var source = null;
    if (el.id === 'tool-banner-text') {
      var idx2 = text.search(/[A-Za-zÀ-ÿ]/);
      var name = text.slice(idx2).split(' — ')[0].trim();
      Array.prototype.some.call(document.querySelectorAll('.tool-btn'), function (b) {
        var n = b.querySelector('.t-name');
        if (n && n.textContent.trim() === name) { source = b.querySelector('.t-ico svg'); return true; }
        return false;
      });
    }
    var span = document.createElement('span');
    span.className = 'ico-dinamica';
    span.setAttribute('aria-hidden','true');
    if (source) {
      span.appendChild(source.cloneNode(true));
    } else {
      span.innerHTML = '<svg class="ico-svg" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths[key || 'tool'] + '</svg>';
    }
    first.nodeValue = text.slice(m[0].length);
    el.insertBefore(span, first);
  }
  function scan() {
    Array.prototype.forEach.call(document.querySelectorAll('#btn-voice, .ascolta, .azioni button, #tool-banner-text, #mic-status'), fix);
  }
  function start() {
    scan();
    var pending = false;
    new MutationObserver(function () {
      if (pending) return;
      pending = true;
      requestAnimationFrame(function () { pending = false; scan(); });
    }).observe(document.body, { childList:true, characterData:true, subtree:true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
