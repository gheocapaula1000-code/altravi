# Home di Altravì (altravi.com)

`index.html` nella radice è la home ombrello di Altravì. Si genera con:

    python3 home/build-home.py

Per aggiungere o togliere un'app si modifica solo l'elenco `APPS` in `home/build-home.py`, poi si rigenera.

Altravì OS resta sulla stessa pagina, allo stesso indirizzo di prima:
- chi ha installato Altravì OS lo apre da `/?source=pwa` (start_url del manifest) o in finestra app: vede Altravì OS;
- `/os/` è l'indirizzo semplice da mostrare al pubblico: porta subito a `/?app=os` (è il bottone «Apri» della scheda Altravì OS);
- `/?app=os` apre Altravì OS dal browser;
- le pagine interne (`/dashboard`, `/pipeline`, …) e le lingue (`/en`, …) restano Altravì OS.

`home/os-index.html` è la copia della vecchia pagina di Altravì OS usata dal generatore.
Dopo ogni modifica a `index.html` aggiornare la revisione di `index.html` in `sw.js` (md5 del file).

Dal 29/12/2026 Altravì OS ha una pagina propria:
- `/os/` è la pagina di Altravì OS (non rimanda più a `/?app=os`), con il suo manifest `/os/manifest.webmanifest` (start_url `/os/`, scope `/os/`, id `/os/`);
- dentro `/os/` i collegamenti dell'app restano sotto `/os/` (basename `/os` in `assets/dates-BETiexcS.js`);
- una visita semplice a `/` mostra sempre la home del Gruppo Altravì, anche in finestra app;
- chi ha installato la vecchia app Altravì OS (`/?source=pwa`) e chi apre `/?app=os` trova ancora Altravì OS su `/`;
- il vecchio manifest `/manifest.webmanifest` resta com'è (start_url `/?source=pwa`) per le app già installate; la home non propone installazioni;
- i manifest delle lingue (`/en`, `/de`, …) hanno scope limitato alla loro lingua.

Dal 31/12/2026 l'intelligenza artificiale Altravì è su /app/ (il vecchio /ia/ rimanda a /app/). La pagina iniziale / mostra per prima Altravì con un pulsante per /app/. Non rigenerare questa pagina con home/build-home.py senza riportare queste modifiche.
