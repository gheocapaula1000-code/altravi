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
