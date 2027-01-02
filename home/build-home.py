#!/usr/bin/env python3
"""Genera la home ombrello di altravi.com (index.html).
Per aggiungere o togliere un'app: modifica solo l'elenco APPS qui sotto e rilancia:
    python3 home/build-home.py
La parte di Altravì OS (per chi ha l'app installata o apre /?app=os) viene presa da home/os-index.html.
"""
import json, html, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Gruppo Altravì: aree -> settori -> app principale del settore (dominio proprio) -> moduli dentro l'app.
# Per aggiungere o togliere un'app o un modulo si modifica solo questo elenco.
AREAS = [
  ("persone", "Per te e la tua famiglia", "Aiuto ogni giorno per la casa, i documenti e le persone a cui vuoi bene."),
  ("diritti", "Diritti e pratiche", "Aiuto per chiedere contributi e preparare documenti."),
  ("lavoro", "Per il tuo lavoro", "App semplici per chi lavora da solo, ha un negozio o gestisce un'azienda."),
  ("guide", "Guide e consigli", "Spiegazioni semplici per la vita di tutti i giorni."),
]

SECTORS = [
  dict(id='anziani', area='persone', name='Anziani e famiglia',
       apps=[
         dict(id='lostey', name='Lostey', url='https://lostey.app/', featured=True, line='Serve per aiutare gli anziani e permettere ai parenti di dividersi i compiti.',
              modules=[
                ('Contatti di emergenza', 'https://lostey.app/', 'chi trova la persona vede chi avvisare'),
                ('Sto bene', 'https://lostey.app/sto-bene', 'ogni giorno avvisi i tuoi cari che stai bene'),
                ('Cura famiglia', 'https://lostey.app/cura-famiglia', 'turni tra parenti, visite, farmaci e spese per mamma o papà'),
                ('Assistente Altravì', 'https://altravi.com/assistente/', 'ti spiega lettere e bollette e controlla i messaggi sospetti'),
              ]),
       ]),
  dict(id='famiglia', area='persone', name='Casa e documenti',
       apps=[
         dict(id='wyloni', name='Wyloni', url='https://wyloni.com/', line='Serve per tenere in ordine bollette, contratti e scadenze della famiglia.',
              modules=[
                ('Documenti per oggetti consegnati o prestati', 'https://wyloni.com/', ''),
              ]),
       ]),
  dict(id='documenti', area='persone', name='Documenti e foto sul telefono',
       apps=[
         dict(id='filogik', name='Filogik', url='https://filogik.com/', line='Serve per salvare e ritrovare documenti, foto e indirizzi di siti sul telefono.'),
       ]),
  dict(id='animali', area='persone', name='Animali',
       apps=[
         dict(id='sqoober', name='Sqoober Pets', url='https://sqoober.com/', line='Serve per preparare al tuo cane o gatto una medaglietta con i tuoi contatti.'),
       ]),
  dict(id='aiuti', area='diritti', name='Diritti e aiuti',
       apps=[
         dict(id='dirittiok', name='DirittiOk', url='https://dirittiok.com/', line='Serve per scoprire quali aiuti e soldi puoi chiedere allo Stato.'),
       ]),
  dict(id='ricongiungimento', area='diritti', name='Famiglia dall’estero',
       apps=[
         dict(id='ricongiungimenti', name='Ricongiungimenti', url='https://ricongiungimenti.it/', line='Serve per preparare i documenti per far arrivare in Italia i tuoi familiari.'),
       ]),
  dict(id='contabilita', area='lavoro', name='Partita IVA e bandi',
       apps=[
         dict(id='bastauno', name='BastaUno', url='https://bastauno.com/', line='Serve per fare le fatture e controllare spese, tasse e scadenze.',
              modules=[
                ('Guida per vendere su internet con partita IVA', 'https://bastauno.com/vendi-online-partita-iva', ''),
              ]),
         dict(id='ueradar', name='UEradar', url='https://ueradar.com/', line='Serve per trovare contributi per la tua attività e preparare la domanda.'),
       ]),
  dict(id='team', area='lavoro', name='Clienti e vendite',
       apps=[
         dict(id='os', name='Altravì OS', url='/os/', line='Serve per seguire i clienti e le vendite insieme alle persone con cui lavori.', address='altravi.com/os'),
         dict(id='b2bfinder', name='B2BFinder', url='https://b2bfinder.eu/', line='Serve per fotografare i biglietti da visita delle fiere e scrivere ai nuovi clienti.'),
       ]),
  dict(id='immobiliare', area='lavoro', name='Vendere e affittare case',
       apps=[
         dict(id='keydraft', name='KeyDraft', url='https://keydraft.app/', line='Serve per preparare l’annuncio di una casa partendo dalle sue foto.',
              modules=[
                ('Descrizione della casa dalle foto', 'https://keydraft.app/scheda-tecnica', ''),
                ('Affidare la vendita della casa solo alla tua agenzia', 'https://keydraft.app/esclusiva', ''),
              ]),
       ]),
  dict(id='estetica', area='lavoro', name='Estetica',
       apps=[
         dict(id='newfill', name='NewFill Estetica', url='https://newfill.app/', line='Serve per gestire appuntamenti e buoni regalo in un centro estetico.'),
       ]),
  dict(id='web', area='lavoro', name='Siti internet',
       apps=[
         dict(id='onequix', name='OneQuix', url='https://onequix.com/', line='Serve per migliorare i siti internet e le prenotazioni di aziende e ristoranti.'),
       ]),
  dict(id='guide', area='guide', name='Consigli utili',
       apps=[
         dict(id='blog', name='Blog Altravì', url='https://blog.altravi.com/', line='Serve per leggere consigli semplici su casa, lavoro, diritti e viaggi.'),
       ]),
]

E = html.escape

def link_attrs(url):
    ext = url.startswith("http") and "altravi.com" not in url
    return ' rel="noopener"' if ext else ''

def modules_html(a):
    mods = a.get("modules") or []
    if not mods:
        return ''
    lis = []
    for name, url, note in mods:
        n = f' <span class="mod-note">{E(note)}</span>' if note else ''
        lis.append(f'<li><a href="{E(url)}"{link_attrs(url)}>{E(name)}</a>{n}</li>')
    return '<div class="mods"><p class="mods-t">Dentro ' + E(a["name"]) + ':</p><ul>' + "".join(lis) + '</ul></div>'

def address_html(a):
    if not a.get("address"):
        return ''
    return f'<p class="app-address">Indirizzo: <a href="{E(a["url"])}">{E(a["address"])}</a></p>'

def card(a, sector_apps=1):
    cls = "card featured" if a.get("featured") else "card"
    label = "Apri " + a["name"]
    return f'''<article class="{cls}" id="app-{a['id']}">
        <div class="card-body">
          <h4>{E(a['name'])}</h4>
          <p>{E(a['line'])}</p>
          {address_html(a)}
          {modules_html(a)}
        </div>
        <a class="btn {'btn-light' if a.get('featured') else 'btn-primary'}" href="{E(a['url'])}"{link_attrs(a['url'])} aria-label="{E(label)}">Apri <span aria-hidden="true">→</span></a>
      </article>'''

def sector_html(sec):
    apps = sec["apps"]
    cards = "\n        ".join(card(a, len(apps)) for a in apps)
    note = f'<p class="sector-note">{E(sec["note"])}</p>' if sec.get("note") else ''
    multi = " multi" if len(apps) > 1 else ""
    return f'''<article class="sector{multi}" id="settore-{sec['id']}" aria-labelledby="s-{sec['id']}">
        <h3 id="s-{sec['id']}">{E(sec['name'])}</h3>
        {note}
        <div class="sector-apps">
        {cards}
        </div>
      </article>'''

def sections():
    out = []
    ids = [a[0] for a in AREAS]
    for i, (gid, title, sub) in enumerate(AREAS):
        secs = [x for x in SECTORS if x["area"] == gid]
        if not secs:
            continue
        body = "\n      ".join(sector_html(x) for x in secs)
        if i + 1 < len(AREAS):
            nid, ntitle, _ = AREAS[i + 1]
            nxt = f'<a class="next" href="#{nid}">Vai a «{E(ntitle)}» <span aria-hidden="true">→</span></a>'
        else:
            nxt = '<a class="next" href="#sostieni">Vuoi tutte le app? Scopri l’abbonamento completo <span aria-hidden="true">→</span></a>'
        out.append(f'''<section class="group" id="{gid}" aria-labelledby="h-{gid}">
      <div class="group-head">
        <h2 id="h-{gid}">{E(title)}</h2>
        <p>{E(sub)}</p>
      </div>
      <div class="sectors">
      {body}
      </div>
      <p class="next-wrap">{nxt}</p>
    </section>''')
    return "\n\n    ".join(out)

def paths():
    out = []
    for gid, title, sub in AREAS:
        secs = [x for x in SECTORS if x["area"] == gid]
        if not secs:
            continue
        names = " · ".join(x["name"] for x in secs)
        out.append(f'<a class="path" href="#{gid}"><span class="path-t">{E(title)}</span><span class="path-s">{E(names)}</span><span class="path-go" aria-hidden="true">→</span></a>')
    return "\n        ".join(out)

def jsonld():
    items = []
    n = 0
    for sec in SECTORS:
        for a in sec["apps"]:
            n += 1
            url = a["url"] if a["url"].startswith("http") else "https://altravi.com" + a["url"]
            items.append({"@type": "ListItem", "position": n, "name": a["name"], "url": url})
            for name, murl, _ in a.get("modules") or []:
                if murl.rstrip("/") == a["url"].rstrip("/"):
                    continue
                n += 1
                items.append({"@type": "ListItem", "position": n, "name": f"{name} ({a['name']})", "url": murl})
    graph = [
      {"@type": "Organization", "@id": "https://altravi.com/#organizzazione", "name": "Altravì", "alternateName": "Gruppo Altravì", "url": "https://altravi.com/",
       "logo": "https://altravi.com/app/icons/altravi-a-192.png?v=0.1.96",
       "founder": {"@type": "Person", "name": "Paula Gheoca"},
       "email": "info@pigiservice.com"},
      {"@type": "WebSite", "@id": "https://altravi.com/#sito", "name": "Altravì", "url": "https://altravi.com/", "inLanguage": "it",
       "publisher": {"@id": "https://altravi.com/#organizzazione"}},
      {"@type": "ItemList", "@id": "https://altravi.com/#app", "name": "Le app del Gruppo Altravì", "itemListElement": items},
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
    footer{margin-top:32px;background:var(--em-dark);color:#e6f4ef;padding:32px 0 calc(28px + env(safe-area-inset-bottom,0px))}
    /* Spazio in fondo per la barra flottante di Safari su iPhone, così non copre i tasti «Apri» né la fine della pagina. */
    body{padding-bottom:calc(56px + env(safe-area-inset-bottom,0px))}
    html{scroll-padding-bottom:calc(72px + env(safe-area-inset-bottom,0px))}
    footer a{color:#e6f4ef}
    footer .small a{display:inline-flex;align-items:center;min-height:44px}
    .footer-links{display:flex;flex-wrap:wrap;gap:6px 18px;margin-bottom:16px}
    .footer-links a{display:inline-flex;align-items:center;min-height:44px}
    footer .small{font-size:.95rem;margin-top:6px}
    .sectors{display:grid;gap:16px}
    @media (min-width:760px){.sectors{grid-template-columns:repeat(2,1fr)}}
    .sector{background:var(--soft);border:1px solid var(--border);border-radius:24px;padding:16px}
    .sector.multi{grid-column:1/-1}
    .sector-k{margin:0;font-size:.8rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
    .sector h3{margin:2px 0 12px;font-size:1.35rem;color:var(--em-dark);letter-spacing:-.01em}
    .sector-note{margin:-6px 0 12px;color:#334155}
    .sector-apps{display:grid;gap:12px}
    .sector.multi .sector-apps{grid-template-columns:1fr}
    @media (min-width:760px){.sector.multi .sector-apps{grid-template-columns:repeat(2,1fr)}}
    .sector .card h4{margin:0 0 6px;font-size:1.2rem;letter-spacing:-.01em}
    .mods{margin-top:12px;border-top:1px dashed var(--border);padding-top:10px}
    .mods-t{margin:0 0 4px;font-weight:700;font-size:.95rem;color:var(--em-dark)}
    .mods ul{list-style:none;margin:0;padding:0}
    .mods li{padding:5px 0;line-height:1.35}
    .mods a{font-weight:700;text-underline-offset:2px}
    .mod-note{color:var(--muted);font-size:.92rem}
    .card.featured .mods{border-top-color:rgba(255,255,255,.35)}
    .card.featured .mods-t,.card.featured .mods a{color:#fff}
    .card.featured .mod-note{color:#cfe9e1}
    .paths{grid-template-columns:1fr}
    @media (min-width:760px){.paths{grid-template-columns:repeat(2,1fr)}}
    .nowrap{white-space:nowrap}
    .card .app-address{margin-top:10px;font-size:1rem}
    .app-address a{display:inline-flex;align-items:center;min-height:40px;font-weight:700}
'''

def build():
    head_os, body_os = os_parts()
    title = "Gruppo Altravì — la casa delle app semplici, per te e per il tuo lavoro"
    desc = "Gruppo Altravì: tutte le app semplici create da Paula, divise per bisogno. Lostey per anziani e famiglia, BastaUno per chi ha la partita IVA, KeyDraft per vendere case e altre app."
    page = f'''<!doctype html>
<html lang="it">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <script>
    /* Altravì OS vive su /os/. Su questa pagina resta solo per compatibilità:
       chi ha installato la vecchia app Altravì OS la apre da /?source=pwa (start_url del vecchio manifest),
       e chi apre /?app=os continua a trovare Altravì OS qui. Una visita semplice a / mostra SEMPRE la home di Altravì,
       anche dentro una finestra app (niente più controllo «standalone», che faceva comparire Altravì OS al posto della home). */
    (function () {{
      var os = false;
      try {{
        var q = new URLSearchParams(location.search);
        os = q.get('source') === 'pwa' || q.get('app') === 'os';
        if (!os && /^\/os(\/|$)/.test(location.pathname)) os = true;
        if (!os && /^\/(dashboard|pipeline|tasks|accounts|settings|plans)(\/|$)/.test(location.pathname)) os = true;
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
  <meta property="og:image" content="https://altravi.com/home/og-altravi.png?v=0.1.96" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="Gruppo Altravì, la casa delle app semplici" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="{title}" />
  <meta name="twitter:description" content="{desc}" />
  <meta name="twitter:image" content="https://altravi.com/home/og-altravi.png?v=0.1.96" />
  <meta name="theme-color" content="#0f5c4d" />
  <link rel="icon" href="/app/icons/altravi-a-192.png?v=0.1.96" type="image/png" />
  <link rel="apple-touch-icon" href="/app/icons/altravi-a-192.png?v=0.1.96" />
  <link rel="sitemap" type="application/xml" href="/sitemap.xml" />
  <style>{CSS}  </style>
  <script type="application/ld+json">{jsonld()}</script>
</head>
<body>
  <a class="skip" href="#contenuto">Vai al contenuto</a>
  <header class="top">
    <div class="wrap top-in">
      <a class="brand" href="/" aria-label="Altravì, home"><img src="/app/icons/altravi-a-192.png?v=0.1.96" width="40" height="40" alt="" /> Altravì</a>
      <nav class="main" aria-label="Menu principale">
        <a class="hide-xs" href="#app">Le app</a>
        <a class="hide-xs" href="#guide">Guide</a>
        <a class="nav-cta" href="/sostieni/">Sostieni</a>
      </nav>
    </div>
  </header>

  <main id="contenuto">
    <section class="hero wrap" aria-labelledby="titolo">
      <p class="eyebrow"><i aria-hidden="true"></i> Gruppo Altravì · app italiane semplici, create da Paula</p>
      <h1 id="titolo">Gruppo Altravì, la casa delle <span class="accent">app semplici</span>.</h1>
      <p class="lead">Tutte queste app sono di Altravì. Scegli quella che ti serve: puoi abbonarti a una sola app oppure prendere il Pass Altravì, un unico abbonamento per tutte.</p>
      <div class="hero-cta">
        <a class="btn btn-primary" href="#app">Scegli l'app che ti serve <span aria-hidden="true">→</span></a>
        <a class="btn btn-secondary" href="#settore-anziani">Anziani e famiglia: Lostey</a>
      </div>
      <p class="hero-note">Si aprono su internet, dal telefono o dal computer. Non serve scaricarle.</p>

      <div class="paths" id="app" aria-label="Scegli in base a cosa ti serve">
        {paths()}
      </div>
    </section>

    <div class="wrap">
    {sections()}

    <section class="support" id="sostieni" aria-labelledby="h-sostieni">
      <div>
        <h2 id="h-sostieni">Sostieni Altravì</h2>
        <p>Con il tuo aiuto possiamo creare altre app semplici, anche per chi usa poco il telefono. Puoi iniziare da 9&nbsp;€.</p>
      </div>
      <div class="acts">
        <a class="btn btn-primary" href="/sostieni/">Scopri come sostenere <span aria-hidden="true">→</span></a>
        <a class="btn btn-secondary" href="/licenza-aziende/">Abbonamento per aziende</a>
      </div>
    </section>

    <section class="about" aria-labelledby="h-about">
      <h2 id="h-about" style="font-size:1.2rem;color:var(--em-dark);margin:0 0 6px">Chi c'è dietro</h2>
      <p style="margin:0">Altravì è stato creato ed è seguito da Paula Gheoca, a Padova. <a href="/sostieni/#storia">Leggi la sua storia</a>.</p>
    </section>
    </div>
  </main>

  <footer>
    <div class="wrap">
      <div class="footer-links">
        <a href="/sostieni/">Sostieni Altravì</a>
        <a href="/licenza-aziende/">Abbonamento per aziende</a>
        <a href="https://blog.altravi.com/">Guide pratiche</a>
        <a href="/sostieni/condizioni/">Condizioni di vendita e recesso</a>
        <a href="/licenza-aziende/termini/">Condizioni per le aziende</a>
        <a href="/sostieni/privacy/">Come proteggiamo i tuoi dati</a>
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
