/* =====================================================================
   NOME DELL'APP PER ANZIANI E FAMIGLIE (unione di Altravì Over e Lostey)
   ---------------------------------------------------------------------
   Per cambiare nome si modifica SOLO questo file.
   «Altravì» resta soltanto il nome dell'intelligenza artificiale
   (altravi.com/app/): qui non va usato come nome dell'app.
   Finché Max non sceglie, si usa il nome di lavoro neutro qui sotto.
   ===================================================================== */
(function () {
  'use strict';
  var NOME = {
    nome: 'Assistente famiglia',          // nome completo, in cima alla pagina
    nomeBreve: 'Assistente famiglia',     // nome sotto l'icona sul telefono
    nomeParlato: 'Assistente famiglia',   // come viene detto nei messaggi WhatsApp
    icona: '/app/icons/altravi-a-192.png?v=0.1.94',
    provvisorio: true                    // true = nome di lavoro, in attesa della scelta
  };
  window.NOME_APP = NOME;

  function applica() {
    var d = document;
    d.title = NOME.nome + ' — aiuto per anziani e famiglie: lettere, medicine, Sto bene e QR di emergenza';
    var meta = d.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (meta) meta.setAttribute('content', NOME.nomeBreve);
    var nodes = d.querySelectorAll('[data-nome]');
    for (var i = 0; i < nodes.length; i++) {
      var tipo = nodes[i].getAttribute('data-nome');
      nodes[i].textContent = tipo === 'breve' ? NOME.nomeBreve : NOME.nome;
    }
    var brand = d.getElementById('btn-home');
    if (brand) brand.setAttribute('aria-label', NOME.nome + ' — torna all\'inizio');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', applica);
  else applica();
})();
