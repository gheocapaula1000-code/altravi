/* Altravì — misura la barra di scrittura e segue la tastiera del telefono. */
(function () {
  'use strict';
  var bar = document.getElementById('composer');
  var msg = document.getElementById('msg');
  var root = document.documentElement;
  if (!bar) return;
  var pending = false;
  var short = {
    'fisco': 'Scrivi la tua domanda',
    'lettera': 'Incolla o allega la lettera',
    'truffa': 'Incolla il messaggio',
    'modulo': 'Allega foto o scrivi',
    'bolletta': 'Allega foto o scrivi',
    'reclamo': 'Racconta cosa è successo',
    'contratto': 'Allega o incolla il contratto',
    'diritti': 'Descrivi la tua situazione',
    'ricongiungimento': 'Descrivi la tua situazione',
    'bandi': 'Descrivi la tua attività'
  };

  function update() {
    pending = false;
    var vv = window.visualViewport;
    var keyboard = 0;
    if (vv && msg && document.activeElement === msg && vv.scale <= 1.01) {
      var diff = window.innerHeight - (vv.height + vv.offsetTop);
      if (diff > 100) keyboard = Math.round(diff);
    }
    root.style.setProperty('--composer-keyboard', keyboard + 'px');
    bar.classList.toggle('tastiera-aperta', keyboard > 0);
    var h = bar.getBoundingClientRect().height;
    if (h > 0) root.style.setProperty('--composer-height', Math.ceil(h + keyboard) + 'px');
  }
  function schedule() {
    if (!pending) { pending = true; requestAnimationFrame(update); }
  }
  function fitPlaceholder() {
    if (!msg) return;
    var active = document.querySelector('.tool-btn.active[data-tool]');
    if (!active) return;
    var key = active.getAttribute('data-tool');
    if (window.matchMedia('(max-width: 699px)').matches && short[key] && msg.placeholder !== short[key]) {
      msg.placeholder = short[key];
    }
  }

  if (bar.parentElement !== document.body) document.body.appendChild(bar);
  if ('ResizeObserver' in window) {
    var observer = new ResizeObserver(schedule);
    try { observer.observe(bar, { box:'border-box' }); }
    catch (e) { observer.observe(bar); }
  }
  window.addEventListener('load', update);
  document.addEventListener('visibilitychange', update);
  window.addEventListener('resize', schedule);
  window.addEventListener('orientationchange', schedule);
  window.addEventListener('pageshow', schedule);
  window.addEventListener('scroll', function () {
    var h = bar.getBoundingClientRect().height;
    var keyboard = parseFloat(root.style.getPropertyValue('--composer-keyboard')) || 0;
    if (bar.classList.contains('tastiera-aperta') ||
        (h > 0 && root.style.getPropertyValue('--composer-height') !== Math.ceil(h + keyboard) + 'px')) schedule();
  }, { passive:true });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', schedule);
    window.visualViewport.addEventListener('scroll', schedule);
  }
  if (msg) {
    msg.addEventListener('focus', schedule);
    msg.addEventListener('blur', function () { schedule(); setTimeout(schedule, 250); });
    new MutationObserver(fitPlaceholder).observe(msg, { attributes:true, attributeFilter:['placeholder'] });
    fitPlaceholder();
  }
  update();
})();
