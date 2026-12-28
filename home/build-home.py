#!/usr/bin/env python3
"""Genera la home ombrello di altravi.com (index.html).
Per aggiungere o togliere un'app: modifica solo l'elenco APPS qui sotto e rilancia:
    python3 home/build-home.py
La parte di Altravì OS (per chi ha l'app installata o apre /?app=os) viene presa da home/os-index.html.
"""
import json, html, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# group: famiglia | diritti | lavoro | guide
APPS = [
  dict(id="assistente", name="Assistente Altravì", url="https://altravi.com/assistente/", group="famiglia", featured=True,
       line="Ti spiega lettere, bollette e SMS in parole semplici, controlla le truffe e ti aiuta con bonus e INPS.",
       note="Pensato per chi usa solo il telefono."),
  dict(id="wyloni", name="Wyloni", url="https://wyloni.com/", group="famiglia",
       line="L'ufficio digitale per la famiglia: bollette, contratti, bonus e scadenze in un solo posto."),
  dict(id="lostey", name="Lostey", url="https://lostey.app/", group="famiglia",
       line="QR di emergenza per anziani e persone fragili, con il check-in quotidiano «Sto bene»."),
  dict(id="filogik", name="Filogik", url="https://filogik.com/", group="famiglia",
       line="Salva PDF, foto e link dal telefono: li mette in ordine da solo e ti ricorda le scadenze."),
  dict(id="sqoober", name="Sqoober Pets", url="https://sqoober.com/", group="famiglia",
       line="Medaglietta QR per cani e gatti: chi li trova legge i tuoi contatti anche senza internet."),
  dict(id="dirittiok", name="DirittiOk", url="https://dirittiok.com/", group="diritti",
       line="Bonus, aiuti pubblici e ISEE spiegati in modo semplice: scopri cosa puoi chiedere."),
  dict(id="ricongiungimenti", name="Ricongiungimenti", url="https://ricongiungimenti.it/", group="diritti",
       line="Requisiti, documenti e plico PDF per il ricongiungimento familiare, in 7 lingue."),
  dict(id="os", name="Altravì OS", url="/?app=os", group="lavoro",
       line="Clienti, trattative, attività e note del tuo team in un solo posto. Funziona anche offline."),
  dict(id="bastauno", name="BastaUno", url="https://bastauno.com/", group="lavoro",
       line="Fattura elettronica, IVA, spese e scadenze per partita IVA, forfettari e PMI."),
  dict(id="keydraft", name="KeyDraft", url="https://keydraft.app/", group="lavoro",
       line="Dalle foto dell'immobile prepara annuncio, scheda tecnica e locandina. Comprende Sottra e Civiko One."),
  dict(id="ueradar", name="UEradar", url="https://ueradar.com/", group="lavoro",
       line="Bandi e incentivi adatti alla tua PMI o partita IVA, con la bozza della domanda."),
  dict(id="b2bfinder", name="B2BFinder", url="https://b2bfinder.eu/", group="lavoro",
       line="Per le fiere: fotografa il biglietto da visita, apre la trattativa e prepara il messaggio."),
  dict(id="newfill", name="NewFill Estetica", url="https://newfill.app/", group="lavoro",
       line="Richiami, agenda e buoni regalo per centri estetici."),
  dict(id="onequix", name="OneQuix", url="https://onequix.com/", group="lavoro",
       line="Servizi tecnici per aziende e ristoranti: siti più veloci, accessibilità, prenotazioni dirette e SEO locale."),
  dict(id="blog", name="Blog Altravì", url="https://blog.altravi.com/", group="guide",
       line="Guide pratiche e verificate su PMI, casa, diritti e viaggi."),
]

GROUPS = [
  ("famiglia", "Per te e la tua famiglia", "Aiuto ogni giorno con documenti, bollette, emergenze e cose di casa."),
  ("diritti", "Per i tuoi diritti", "Bonus, aiuti pubblici e pratiche spiegati passo per passo."),
  ("lavoro", "Per lavoro e partita IVA", "Strumenti semplici per professionisti, negozi, studi e piccole aziende."),
  ("guide", "Guide pratiche", "Risposte chiare, basate su fonti ufficiali."),
]

E = html.escape

def card(a):
    ext = a["url"].startswith("http") and "altravi.com" not in a["url"]
    rel = ' rel="noopener"' if ext else ''
    cls = "card featured" if a.get("featured") else "card"
    note = f'<p class="note">{E(a["note"])}</p>' if a.get("note") else ''
    label = "Apri l'Assistente" if a.get("featured") else "Apri"
    return f'''<article class="{cls}" id="app-{a['id']}">
        <div class="card-body">
          <h3>{E(a['name'])}</h3>
          <p>{E(a['line'])}</p>
          {note}
        </div>
        <a class="btn {'btn-light' if a.get('featured') else 'btn-primary'}" href="{E(a['url'])}"{rel} aria-label="Apri {E(a['name'])}">{label} <span aria-hidden="true">→</span></a>
      </article>'''

def sections():
    out = []
    for gid, title, sub in GROUPS:
        items = [a for a in APPS if a["group"] == gid]
        if not items:
            continue
        cards = "\n      ".join(card(a) for a in items)
        nxt = {
          "famiglia": ('<a class="next" href="#diritti">Cerchi bonus o aiuti? Vai a «Per i tuoi diritti» <span aria-hidden="true">→</span></a>'),
          "diritti": ('<a class="next" href="#lavoro">Lavori in proprio? Vai a «Per lavoro e partita IVA» <span aria-hidden="true">→</span></a>'),
          "lavoro": ('<a class="next" href="#guide">Vuoi capire meglio? Leggi le guide pratiche <span aria-hidden="true">→</span></a>'),
          "guide": ('<a class="next" href="#sostieni">Vuoi dare una mano? Scopri come sostenere Altravì <span aria-hidden="true">→</span></a>'),
        }[gid]
        out.append(f'''<section class="group" id="{gid}" aria-labelledby="h-{gid}">
      <div class="group-head">
        <h2 id="h-{gid}">{E(title)}</h2>
        <p>{E(sub)}</p>
      </div>
      <div class="cards">
      {cards}
      </div>
      <p class="next-wrap">{nxt}</p>
    </section>''')
    return "\n\n    ".join(out)

def paths():
    out = []
    icons = {"famiglia": "⌂", "diritti": "§", "lavoro": "▣", "guide": "✎"}
    for gid, title, sub in GROUPS:
        if not any(a["group"] == gid for a in APPS):
            continue
        out.append(f'<a class="path" href="#{gid}"><span class="path-t">{E(title)}</span><span class="path-s">{E(sub)}</span><span class="path-go" aria-hidden="true">→</span></a>')
    return "\n        ".join(out)

def jsonld():
    items = []
    for i, a in enumerate(APPS, 1):
        url = a["url"] if a["url"].startswith("http") else "https://altravi.com/?app=os"
        items.append({"@type": "ListItem", "position": i, "name": a["name"], "url": url})
    graph = [
      {"@type": "Organization", "@id": "https://altravi.com/#organizzazione", "name": "Altravì", "url": "https://altravi.com/",
       "logo": "https://altravi.com/home/simbolo-altravi.png",
       "founder": {"@type": "Person", "name": "Paula Gheoca"},
       "email": "info@pigiservice.com"},
      {"@type": "WebSite", "@id": "https://altravi.com/#sito", "name": "Altravì", "url": "https://altravi.com/", "inLanguage": "it",
       "publisher": {"@id": "https://altravi.com/#organizzazione"}},
      {"@type": "ItemList", "@id": "https://altravi.com/#app", "name": "Le app di Altravì", "itemListElement": items},
    ]
    return json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False)

def os_parts():
    src = open(os.path.join(ROOT, "home", "os-index.html"), encoding="utf-8").read()
    head = src[src.find("<head>") + 6: src.find("</head>")]
    body = src[src.find("<body>") + 6: src.rfind("</body>")]
    # via il titolo/meta propri della home: restano manifest, icone, script e stili dell'app
    return head, body

CSS = r'''
    :root{--bg:#f6faf8;--surface:#fff;--ink:#0f172a;--muted:#475569;--em:#0f5c4d;--em-dark:#0a4237;--em-light:#e6f4ef;--soft:#edf7f3;--border:#d9e6e0;--amber:#ffb84d;--r:20px;--shadow:0 10px 28px rgba(15,92,77,.09);--max:1120px}
    *{box-sizing:border-box}
    html{scroll-behavior:smooth;scroll-padding-top:84px}
    body{margin:0;background:var(--bg);color:var(--ink);font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;font-size:17px;line-height:1.55;-webkit-text-size-adjust:100%}
    a{color:var(--em)}
    img{max-width:100%;height:auto}
    .skip{position:absolute;left:-999px;top:8px;background:#fff;padding:10px 14px;border-radius:10px;z-index:99}
    .skip:focus{left:8px}
    .wrap{max-width:var(--max);margin:0 auto;padding:0 18px}
    header.top{position:sticky;top:0;z-index:50;background:rgba(246,250,248,.92);backdrop-filter:saturate(1.4) blur(10px);border-bottom:1px solid var(--border)}
    .top-in{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:68px}
    .brand{display:flex;align-items:center;gap:10px;text-decoration:none;color:var(--ink);font-weight:800;font-size:1.35rem;letter-spacing:-.01em;min-height:44px}
    .brand img{width:40px;height:40px;border-radius:10px}
    nav.main{display:flex;align-items:center;gap:6px}
    nav.main a{display:inline-flex;align-items:center;min-height:44px;padding:8px 12px;border-radius:12px;text-decoration:none;color:var(--ink);font-weight:600}
    nav.main a:hover{background:var(--em-light)}
    nav.main a.nav-cta{background:var(--em);color:#fff;padding:8px 16px}
    nav.main a.nav-cta:hover{background:var(--em-dark)}
    @media (max-width:420px){nav.main a.hide-xs{display:none}}
    .hero{padding:40px 0 28px}
    .eyebrow{display:inline-flex;align-items:center;gap:8px;background:#fff;border:1px solid var(--border);border-radius:999px;padding:6px 14px;font-weight:600;color:var(--em-dark);font-size:.95rem;margin:0 0 18px}
    .eyebrow i{width:9px;height:9px;border-radius:50%;background:#22c55e;display:inline-block}
    h1{font-size:clamp(2.1rem,6.4vw,3.6rem);line-height:1.08;letter-spacing:-.025em;margin:0 0 16px;font-weight:800;max-width:18ch}
    h1 .accent{color:#b45309}
    .lead{font-size:1.15rem;color:#334155;max-width:40rem;margin:0 0 24px}
    .hero-cta{display:flex;flex-wrap:wrap;gap:12px}
    .btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:52px;padding:12px 22px;border-radius:14px;font-weight:700;font-size:1.05rem;text-decoration:none;border:2px solid transparent;line-height:1.2;cursor:pointer}
    .btn:focus-visible,.path:focus-visible,a:focus-visible{outline:3px solid var(--amber);outline-offset:2px}
    .btn-primary{background:var(--em);color:#fff;box-shadow:0 8px 20px rgba(15,92,77,.22)}
    .btn-primary:hover{background:var(--em-dark)}
    .btn-secondary{background:#fff;color:var(--em);border-color:var(--em)}
    .btn-secondary:hover{background:var(--em-light)}
    .btn-light{background:#fff;color:var(--em-dark)}
    .hero-note{margin:14px 0 0;color:var(--muted);font-size:.98rem}
    .paths{display:grid;gap:12px;margin-top:32px}
    @media (min-width:760px){.paths{grid-template-columns:repeat(3,1fr)}}
    .path{position:relative;display:flex;flex-direction:column;gap:4px;background:#fff;border:1px solid var(--border);border-radius:var(--r);padding:18px 48px 18px 18px;text-decoration:none;color:var(--ink);box-shadow:var(--shadow);min-height:44px}
    .path:hover{border-color:var(--em)}
    .path-t{font-weight:800;font-size:1.1rem;color:var(--em-dark)}
    .path-s{color:var(--muted);font-size:.98rem}
    .path-go{position:absolute;right:18px;top:50%;transform:translateY(-50%);color:var(--em);font-size:1.4rem;font-weight:700}
    main{padding-bottom:24px}
    .apps-title{margin:36px 0 0;font-size:1rem;color:var(--muted);font-weight:600;text-transform:uppercase;letter-spacing:.06em}
    .group{padding:28px 0 8px}
    .group-head h2{font-size:clamp(1.5rem,4vw,2rem);margin:0 0 6px;letter-spacing:-.015em;color:var(--em-dark)}
    .group-head p{margin:0 0 18px;color:var(--muted)}
    .cards{display:grid;gap:14px}
    @media (min-width:700px){.cards{grid-template-columns:repeat(2,1fr)}}
    @media (min-width:1000px){.cards{grid-template-columns:repeat(3,1fr)}}
    .card{display:flex;flex-direction:column;justify-content:space-between;gap:16px;background:#fff;border:1px solid var(--border);border-radius:var(--r);padding:20px;box-shadow:var(--shadow)}
    .card h3{margin:0 0 6px;font-size:1.25rem;letter-spacing:-.01em}
    .card p{margin:0;color:#334155}
    .card .btn{align-self:flex-start;min-height:48px}
    .card.featured{background:linear-gradient(135deg,var(--em-dark),var(--em));color:#fff;border-color:transparent}
    .card.featured p{color:#e6f4ef}
    .card.featured .note{margin-top:8px;font-size:.95rem;color:#cfe9e1}
    @media (min-width:700px){.card.featured{grid-column:1/-1;flex-direction:row;align-items:center}.card.featured .btn{align-self:center;flex:none}}
    .next-wrap{margin:18px 0 0}
    .next{display:inline-flex;align-items:center;gap:6px;min-height:44px;font-weight:700;text-decoration:none;color:var(--em)}
    .next:hover{text-decoration:underline}
    .support{margin:36px 0 12px;background:#fff;border:1px solid var(--border);border-radius:24px;padding:26px 22px;box-shadow:var(--shadow);display:grid;gap:18px}
    @media (min-width:800px){.support{grid-template-columns:1.4fr 1fr;align-items:center;padding:32px}}
    .support h2{margin:0 0 8px;font-size:1.6rem;color:var(--em-dark)}
    .support p{margin:0;color:#334155}
    .support .acts{display:flex;flex-direction:column;gap:10px}
    .about{padding:20px 0 8px;color:var(--muted)}
    footer{margin-top:32px;background:var(--em-dark);color:#e6f4ef;padding:32px 0 28px}
    footer a{color:#e6f4ef}
    footer .small a{display:inline-flex;align-items:center;min-height:44px}
    .footer-links{display:flex;flex-wrap:wrap;gap:6px 18px;margin-bottom:16px}
    .footer-links a{display:inline-flex;align-items:center;min-height:44px}
    footer .small{font-size:.95rem;margin-top:6px}
    .nowrap{white-space:nowrap}
'''

def build():
    head_os, body_os = os_parts()
    title = "Altravì — la casa delle app semplici per tutti"
    desc = "Altravì raccoglie app italiane semplici per la famiglia, i diritti e il lavoro: Assistente Altravì, DirittiOk, BastaUno, Wyloni e altre. Scegli quella che ti serve e aprila subito."
    page = f'''<!doctype html>
<html lang="it">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <script>
    /* Altravì OS viveva su questa pagina. Chi ha installato Altravì OS (avvio da /?source=pwa o finestra app)
       e chi apre /?app=os continua a trovare Altravì OS qui, senza cambiare indirizzo. Tutti gli altri vedono la home di Altravì. */
    (function () {{
      var os = false;
      try {{
        var q = new URLSearchParams(location.search);
        var standalone = (window.matchMedia && (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: minimal-ui)').matches)) || navigator.standalone === true;
        os = q.get('source') === 'pwa' || q.get('app') === 'os' || standalone;
        if (q.get('app') === 'os') {{ try {{ sessionStorage.setItem('altravi-os-sessione', '1'); }} catch (e) {{}} }}
        if (!os && /^\\/(dashboard|pipeline|tasks|accounts|settings|plans)(\\/|$)/.test(location.pathname)) os = true;
      }} catch (e) {{}}
      window.__altraviOS = os;
      if (os) document.documentElement.className += ' os-boot';
    }})();
  </script>
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
  <meta name="google-site-verification" content="OY_ax2BUA9IBOO_AhyvhOrnVYTDHSSLXreV3y1R_yz8" />
  <title>{title}</title>
  <meta name="description" content="{desc}" />
  <link rel="canonical" href="https://altravi.com/" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Altravì" />
  <meta property="og:locale" content="it_IT" />
  <meta property="og:url" content="https://altravi.com/" />
  <meta property="og:title" content="{title}" />
  <meta property="og:description" content="{desc}" />
  <meta property="og:image" content="https://altravi.com/home/og-altravi.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="Altravì, la casa delle app semplici" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="{title}" />
  <meta name="twitter:description" content="{desc}" />
  <meta name="twitter:image" content="https://altravi.com/home/og-altravi.png" />
  <meta name="theme-color" content="#0f5c4d" />
  <link rel="icon" href="/home/simbolo-altravi.png" type="image/png" />
  <link rel="apple-touch-icon" href="/home/simbolo-altravi.png" />
  <link rel="sitemap" type="application/xml" href="/sitemap.xml" />
  <style>{CSS}  </style>
  <script type="application/ld+json">{jsonld()}</script>
</head>
<body>
  <a class="skip" href="#contenuto">Vai al contenuto</a>
  <header class="top">
    <div class="wrap top-in">
      <a class="brand" href="/" aria-label="Altravì, home"><img src="/home/simbolo-altravi.png" width="40" height="40" alt="" /> Altravì</a>
      <nav class="main" aria-label="Menu principale">
        <a class="hide-xs" href="#app">Le app</a>
        <a class="hide-xs" href="#guide">Guide</a>
        <a class="nav-cta" href="/sostieni/">Sostieni</a>
      </nav>
    </div>
  </header>

  <main id="contenuto">
    <section class="hero wrap" aria-labelledby="titolo">
      <p class="eyebrow"><i aria-hidden="true"></i> App italiane semplici, create da Paula</p>
      <h1 id="titolo">Altravì, la casa delle <span class="accent">app semplici</span>.</h1>
      <p class="lead">Tecnologia che non lascia indietro nessuno: app facili per le famiglie, per le persone e per le piccole attività. Pochi passaggi chiari e sempre il passo successivo pronto.</p>
      <div class="hero-cta">
        <a class="btn btn-primary" href="#app">Scegli la tua app <span aria-hidden="true">→</span></a>
        <a class="btn btn-secondary" href="/assistente/">Apri l'Assistente Altravì</a>
      </div>
      <p class="hero-note">Si aprono dal browser, sul telefono o sul computer. Non serve passare dall'App Store.</p>

      <div class="paths" id="app" aria-label="Scegli in base a cosa ti serve">
        {paths()}
      </div>
    </section>

    <div class="wrap">
    {sections()}

    <section class="support" id="sostieni" aria-labelledby="h-sostieni">
      <div>
        <h2 id="h-sostieni">Sostieni Altravì</h2>
        <p>Con il tuo sostegno aiutiamo a creare strumenti ancora più semplici, per chi fa fatica con la tecnologia. Puoi iniziare da 9&nbsp;€.</p>
      </div>
      <div class="acts">
        <a class="btn btn-primary" href="/sostieni/">Scopri come sostenere <span aria-hidden="true">→</span></a>
        <a class="btn btn-secondary" href="/licenza-aziende/">Licenza per aziende</a>
      </div>
    </section>

    <section class="about" aria-labelledby="h-about">
      <h2 id="h-about" style="font-size:1.2rem;color:var(--em-dark);margin:0 0 6px">Chi c'è dietro</h2>
      <p style="margin:0">Altravì è ideato, sviluppato e seguito da Paula Gheoca, a Padova. <a href="/sostieni/#storia">Leggi la sua storia</a>.</p>
    </section>
    </div>
  </main>

  <footer>
    <div class="wrap">
      <div class="footer-links">
        <a href="/sostieni/">Sostieni Altravì</a>
        <a href="/licenza-aziende/">Licenza per aziende</a>
        <a href="https://blog.altravi.com/">Guide pratiche</a>
        <a href="/sostieni/condizioni/">Condizioni di vendita e recesso</a>
        <a href="/licenza-aziende/termini/">Termini di licenza B2B</a>
        <a href="/sostieni/privacy/">Privacy e GDPR</a>
        <a href="/contatti">Contatti</a>
        <a href="/cookie">Cookie</a>
      </div>
      <div>© 2026 <strong>Altravì</strong> · altravi.com · Paula Gheoca, Padova</div>
      <div class="small">Dati legali e fiscali: Pi.Gi Service di Gheoca Paula · Via Guido Reni 8, 35133 Padova (PD) · <span class="nowrap">P.IVA&nbsp;05770260288</span> · <a href="mailto:info@pigiservice.com">info@pigiservice.com</a></div>
    </div>
  </footer>

  <template id="os-head">{head_os}</template>
  <template id="os-body">{body_os}</template>
  <script>
    /* Se serve Altravì OS, sostituisce la home con l'app (stesso codice di prima). */
    (function () {{
      if (!window.__altraviOS) return;
      var head = document.getElementById('os-head').content;
      var body = document.getElementById('os-body').content;
      function addNode(target, node) {{
        if (node.nodeName === 'SCRIPT') {{
          var s = document.createElement('script');
          for (var i = 0; i < node.attributes.length; i++) s.setAttribute(node.attributes[i].name, node.attributes[i].value);
          s.textContent = node.textContent;
          target.appendChild(s);
        }} else {{
          target.appendChild(document.importNode(node, true));
        }}
      }}
      document.title = 'Altravi OS — il sistema operativo del tuo team';
      var keep = document.head.querySelector('meta[name="google-site-verification"]');
      Array.prototype.slice.call(document.head.childNodes).forEach(function (n) {{
        if (n !== keep && !(n.nodeName === 'META' && /^(charset|viewport)$/i.test(n.getAttribute && (n.getAttribute('charset') ? 'charset' : n.getAttribute('name')) || ''))) document.head.removeChild(n);
      }});
      Array.prototype.slice.call(head.childNodes).forEach(function (n) {{
        if (n.nodeName === 'META' && (n.hasAttribute('charset') || n.getAttribute('name') === 'viewport' || n.getAttribute('name') === 'google-site-verification')) return;
        addNode(document.head, n);
      }});
      document.body.className = '';
      document.body.innerHTML = '';
      Array.prototype.slice.call(body.childNodes).forEach(function (n) {{ addNode(document.body, n); }});
      document.documentElement.classList.remove('os-boot');
    }})();
  </script>
  <style>html.os-boot body{{visibility:hidden}}</style>
</body>
</html>
'''
    open(os.path.join(ROOT, "index.html"), "w", encoding="utf-8").write(page)
    print("ok", len(page))

if __name__ == "__main__":
    build()
