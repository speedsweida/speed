# Speed Go, nouvelle interface : accueil (sans répétition), recherche, catégories, offres réelles, panier au centre,
# récapitulatif avant confirmation (mêmes montants que le devis), notifications, commander à nouveau, mode clair, RTL.
from playwright.sync_api import sync_playwright
import json, re, sys, os
LANG = 'ar'
def route(pg):
    for pat in ['**/www.gstatic.com/**', '**/vendor/firebase/**', '**/tile.openstreetmap.org/**', '**/router.project-osrm.org/**', '**/routing.openstreetmap.de/**', '**/server.arcgisonline.com/**']: pg.route(pat, lambda r: r.abort())
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.js', content_type='application/javascript'))
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.css', content_type='text/css'))
def M(i, n, p, cat=''): return {'id': i, 'n': n, 'p': p, 'cat': cat, 'av': True}
R = {'rA': dict(name='مطعم الشام', cui='shawarma', at='soueida-centre', rav=4.8, rcnt=126, promo={'pct': 15, 'min': 0}, menu=[M('a1', 'سندويشة شاورما دجاج', 2, 'سندويشات'), M('a5', 'عصير ليمون', 1, 'مشروبات')]),
     'rB': dict(name='بيتزا الجبل', cui='pizza', at='soueida-centre', rav=4.6, rcnt=88, menu=[M('b1', 'بيتزا مارغريتا', 4), M('b2', 'بيتزا خضار', 4.5)]),
     'rF': dict(name='فرن المدينة', cui='bakery', at='atil', open=False, menu=[M('f1', 'منقوشة زعتر', 0.5)])}
for r in R.values(): r.update(status='approved', open=r.get('open', True), phone='0990000100', owner='x')
SEED = {'restos': R, 'private': {'cliX': {'role': 'client', 'client': {'fn': 'لينا', 'ln': 'م', 'ph': '0990000002', 'em': 'l@l.l', 'vil': 'soueida-centre'}}}}
INIT = ("if(!sessionStorage.getItem('osgo-demo-uid')){sessionStorage.setItem('osgo-demo-uid','cliX');sessionStorage.setItem('osgo-demo-user','0990000002@t');"
        "localStorage.setItem('osgo-demo-db',JSON.stringify(%s));localStorage.setItem('osgo-lang','ar');localStorage.setItem('osgo-tour','1');localStorage.setItem('osgo-first','1')}" % json.dumps(SEED, ensure_ascii=False))
def db(pg): return json.loads(pg.evaluate("localStorage.getItem('osgo-demo-db')"))
def setdb(pg, js): pg.evaluate("(()=>{const d=JSON.parse(localStorage.getItem('osgo-demo-db'));%s;localStorage.setItem('osgo-demo-db',JSON.stringify(d))})()" % js)
num = lambda s: int(re.sub(r'[^\d]', '', s.translate(str.maketrans('٠١٢٣٤٥٦٧٨٩', '0123456789')).split('ل.س')[0]) or 0)
# aucun accès Firebase dans le module de l'accueil : coût nul
import urllib.request
src = urllib.request.urlopen('http://localhost:8766/js/gohome.js').read().decode()
if src: assert not re.search(r'\bstore\.|firestore|\.watch\(|\.put\(', src), 'gohome.js ne doit faire aucune lecture/écriture Firebase'
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, geolocation={'latitude': 32.7089, 'longitude': 36.5694}, permissions=['geolocation'])
    C = ctx.new_page(); C.on('pageerror', lambda e: errs.append(str(e))); route(C); C.add_init_script(INIT)
    C.goto('http://localhost:8766/?app=go'); C.wait_for_timeout(2600)
    # 1) accueil : Taxi et Restaurants mis en avant, services secondaires une seule fois, pas de répétition
    assert C.query_selector('#cgrid .ghero.food[data-s="food"]') and C.query_selector('#cgrid .ghero.taxi [data-s="taxi"]'), 'Taxi et Restaurants'
    sv = [e.get_attribute('data-s') for e in C.query_selector_all('#cgrid .gsvs [data-s]')]
    assert sv and 'taxi' not in sv and 'food' not in sv and len(sv) == len(set(sv)), sv
    assert not C.query_selector('#cgrid .gchips'), 'ancienne rangée en double supprimée'
    assert C.query_selector('#cgrid [data-where]'), 'recherche de destination dans la carte Taxi'
    open_ids = [e.get_attribute('data-id') for e in C.query_selector_all('#cgrid .glist .grc')]
    assert open_ids[:2] == ['rA', 'rB'] and 'rF' not in open_ids, ('restaurants ouverts et populaires', open_ids)
    assert C.query_selector('#cgrid .gcats [data-k="pizza"]') and not C.query_selector('#cgrid .gcats [data-k="burger"]'), 'catégories réelles seulement'
    assert C.query_selector('#cgrid .grow2 [data-id="rA"] .gpromo'), 'offre réelle (promotion du restaurant) sur l’accueil'
    # carte du solde plus petite, recharge toujours là
    # solde : pastille sur l'accueil, carte complète (recharge et code) dans « Mon compte »
    C.click('#cgrid [data-gx="wal"]'); C.wait_for_timeout(300); assert C.query_selector('#c-me.on #cwal .wcard').is_visible(), 'solde dans le compte'
    assert C.query_selector('#cwal [data-p="buy"]') and C.query_selector('#cwal [data-p="code"]'), 'recharge conservée'
    # aide dans la barre du haut, cloche, barre du bas à 5 boutons
    assert C.query_selector('#c-me .gmenu [data-g="help"]').is_visible() and C.query_selector('#c-me .gset [data-lang]').is_visible(), 'aide et langue dans le compte'
    C.click('#v-client .gnav [data-t="c-new"]'); C.wait_for_timeout(300)
    vis = lambda q: C.query_selector(q).is_visible()
    assert vis('#v-client .top [data-gx="bell"]') and vis('#v-client .gnav [data-t="c-list"]') and vis('#v-client .gnav [data-t="c-me"]'), 'cloche, commandes et compte en haut'
    assert C.evaluate("[...document.querySelectorAll('#v-client .gnav button')].filter(b=>b.offsetParent&&b.getBoundingClientRect().top>200).length") == 0, 'plus de barre du bas'
    assert not vis('#v-client .gnav .gcart') and not vis('#glive'), 'panier vide et aucune commande : bas de l’écran libre'
    assert C.evaluate("document.documentElement.dir") == 'rtl', 'RTL'
    # 2) recherche : plat, restaurant, catégorie
    C.click('[data-gx="search"]'); C.wait_for_timeout(300); C.fill('#gsq', 'مارغريتا'); C.wait_for_timeout(300)
    assert 'بيتزا مارغريتا' in C.inner_text('#gsres'), 'plat trouvé'
    C.fill('#gsq', 'بيتزا'); C.wait_for_timeout(300); assert C.query_selector('#gsres [data-gx="cat"][data-k="pizza"]') and C.query_selector('#gsres [data-id="rB"]'), 'catégorie et restaurant'
    C.fill('#gsq', 'زززز'); C.wait_for_timeout(300); assert C.query_selector('#gsres .gempty'), 'aucun résultat : message clair'
    C.fill('#gsq', 'بيتزا'); C.press('#gsq', 'Enter'); C.click('#gsres [data-gx="cat"][data-k="pizza"]'); C.wait_for_timeout(800)
    assert C.query_selector('[data-fcat="pizza"][aria-pressed="true"]') and C.query_selector('[data-fr="rB"]') and not C.query_selector('[data-fr="rA"]'), 'catégorie ouverte'
    C.click('#cfback'); C.wait_for_timeout(400); C.click('[data-gx="search"]'); C.wait_for_timeout(300)
    assert 'بيتزا' in C.inner_text('#gsres'), 'recherches récentes'; C.click('#gxsearch [data-gx="sclose"]')
    # 3) ajout de plats → nombre sur le panier flottant (hors commande) → panier
    C.click('#cgrid [data-s="food"]'); C.wait_for_timeout(700)
    C.click('[data-fr="rA"] >> visible=true'); C.wait_for_timeout(600)
    assert C.query_selector('.gstp li.on') and '2' in C.inner_text('.gstp li.on'), 'étape 2 : plats'
    for k in ['a1', 'a1', 'a5']: C.click(f'[data-q="rA:{k}"][data-d="1"] >> visible=true'); C.wait_for_timeout(250)
    assert C.inner_text('#v-client .gnav .gcn') == '3', 'nombre d’articles sur le panier'
    C.evaluate("document.querySelector('#v-client .gnav [data-t=\"c-list\"]').click()"); C.wait_for_timeout(300); assert vis('#v-client .gnav .gcart'), 'panier flottant'; C.click('#v-client .gnav [data-gx="cart"]'); C.wait_for_timeout(800)
    assert C.query_selector('#crecap:not([hidden])'), 'récapitulatif avant confirmation'
    rc = C.inner_text('#crecap'); print(rc.replace('\n', ' | '))
    rows = [num(x) for x in C.evaluate("[...document.querySelectorAll('#crecap .sumrow > b')].map(b => b.textContent)")]  # lus d'un seul coup : un redessin entre deux lectures collait « −15 % » au montant
    items, promo, fee, tot = rows[0], rows[1], rows[2], rows[-1]
    rate = items / 5  # 2 × 2 $ + 1 × 1 $ en livres affichées
    assert abs(items - promo + fee - tot) <= 2, ('total = articles − réduction + livraison', rows)
    assert C.inner_text('#csend') == 'تأكيد الطلب'
    C.click('#csend'); C.wait_for_timeout(1500)
    o = [v for v in db(C)['orders'].values() if v.get('cid') == 'cliX'][0]
    print('order total', o['total'], 'recap', tot); assert abs(round(o['total'] * rate) - tot) <= 2, 'montant envoyé = montant affiché'
    C.click('#v-client .gnav [data-t="c-new"]'); C.wait_for_timeout(400); assert vis('#glive'), 'commande en cours en bas de l’accueil'; C.click('#glive'); C.wait_for_timeout(400); assert C.query_selector('#c-list.on')
    # 4) notifications : le restaurant accepte, puis livraison → 2 notifications, marquer comme lu, supprimer
    oid = [k for k, v in db(C)['orders'].items() if v.get('cid') == 'cliX'][0]
    setdb(C, f"d.orders['{oid}'].rstatus='accepted'"); C.reload(); C.wait_for_timeout(2300)
    setdb(C, f"Object.assign(d.orders['{oid}'],{{status:3,rstatus:'picked',pid:'drvX',pname:'K'}})"); C.reload(); C.wait_for_timeout(2300)
    bell = C.query_selector('#v-client [data-gx="bell"]'); assert bell.get_attribute('data-n') == '2', bell.get_attribute('data-n')
    C.click('#v-client [data-gx="bell"]'); C.wait_for_timeout(300); t = C.inner_text('#gxnot'); assert 'المطعم قبل طلبك' in t and 'تم التوصيل' in t, t
    C.click('[data-gx="nread"]'); C.wait_for_timeout(200); assert not C.query_selector('#gxnot .gn.un'), 'tout lu'
    assert C.query_selector('#v-client [data-gx="bell"]').get_attribute('data-n') == ''
    C.click('[data-gx="nopen"] >> nth=0'); C.wait_for_timeout(500); assert C.query_selector('#c-list.on'), 'notification → mes commandes'
    C.click('#v-client [data-gx="bell"]'); C.click('[data-gx="ndel"]'); C.wait_for_timeout(200); assert C.query_selector('#gxnot .gempty'); C.click('[data-gx="nclose"]')
    # 5) commander à nouveau depuis l'accueil
    C.click('#v-client .gnav [data-t="c-new"]'); C.wait_for_timeout(500); assert C.query_selector('#cgrid .gag [data-gx="again"]'), 'commander à nouveau'
    C.click('#cgrid .gag [data-gx="again"]'); C.wait_for_timeout(800); assert C.query_selector('#crecap:not([hidden])') and C.inner_text('#v-client .gnav .gcn') == '3', 'panier refait'
    # 6) offres : seulement les vraies promotions ; aucune → message
    C.click('#cfback'); C.click('#cfback'); C.click('#cfback'); C.wait_for_timeout(300)
    C.click('#cgrid [data-gx="goff"] >> nth=0'); C.wait_for_timeout(500); assert C.query_selector('#c-offers [data-id="rA"] .gpromo') and not C.query_selector('#c-offers [data-id="rB"]'), 'offres réelles'
    setdb(C, "delete d.restos.rA.promo"); C.reload(); C.wait_for_timeout(2300); C.click('#cgrid [data-gx="goff"] >> nth=0'); C.wait_for_timeout(400)
    assert C.query_selector('#c-offers .gempty'), 'aucune fausse offre'
    # 7) mode clair au choix, sombre par défaut (identité Speed)
    bg = lambda: C.evaluate("getComputedStyle(document.querySelector('#v-client')).backgroundColor")
    assert bg() == 'rgb(10, 17, 40)', bg()
    C.click('#v-client .gnav [data-t="c-me"]'); C.wait_for_timeout(300)
    C.click('#c-me [data-theme-tog]'); C.wait_for_timeout(300); assert bg() == 'rgb(243, 247, 253)', bg()
    C.click('#c-me [data-theme-tog]'); C.wait_for_timeout(300); assert bg() == 'rgb(10, 17, 40)'
    # 8) petit écran : rien ne dépasse
    C.set_viewport_size({'width': 340, 'height': 700}); C.click('#v-client .gnav [data-t="c-new"]'); C.wait_for_timeout(500)
    ov = C.evaluate("document.documentElement.scrollWidth - window.innerWidth"); assert ov <= 1, ('débordement horizontal', ov)
    print('errs', errs); assert not errs, errs; b.close(); print('OK tgohome')
