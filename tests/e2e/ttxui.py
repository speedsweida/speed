# Taxi — design définitif : grande carte, trajet par-dessus, véhicule + prix en vedette, bouton jaune toujours visible,
# options secondaires regroupées (remarque, code promo, pourboire, programmée, pour une autre personne) sans perte de valeur,
# prix envoyé = prix affiché, paiements inchangés (espèces / solde), arabe RTL, clair et sombre, aucune erreur.
from playwright.sync_api import sync_playwright
import json
def route(pg):
    for pat in ['**/www.gstatic.com/**', '**/vendor/firebase/**', '**/tile.openstreetmap.org/**', '**/router.project-osrm.org/**', '**/routing.openstreetmap.de/**', '**/server.arcgisonline.com/**']: pg.route(pat, lambda r: r.abort())
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.js', content_type='application/javascript'))
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.css', content_type='text/css'))
def db(pg): return json.loads(pg.evaluate("localStorage.getItem('osgo-demo-db')"))
with sync_playwright() as p:
    b = p.chromium.launch()
    for th in ['dark', 'light']:
        errs = []
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, geolocation={'latitude': 32.7089, 'longitude': 36.5694}, permissions=['geolocation'])
        C = ctx.new_page(); C.on('pageerror', lambda e: errs.append(str(e))); route(C)
        C.add_init_script("if(!sessionStorage.getItem('osgo-demo-uid')){sessionStorage.setItem('osgo-demo-uid','cliX');sessionStorage.setItem('osgo-demo-user','0990000002@t');const d={private:{cliX:{role:'client',client:{fn:'Lina',ln:'L',ph:'0990000002',em:'l@l.l',vil:'soueida-centre'}}},wallets:{cliX:{bal:500}}};localStorage.setItem('osgo-demo-db',JSON.stringify(d));localStorage.setItem('osgo-lang','ar');localStorage.setItem('osgo-tour','1');localStorage.setItem('osgo-first','1');localStorage.setItem('osgo-theme','%s')}" % th)
        C.goto('http://localhost:8766/?app=go'); C.wait_for_timeout(2600)
        C.click('#cgrid .ghero.taxi [data-s="taxi"]'); C.wait_for_timeout(800)
        C.evaluate("(()=>{const s=document.querySelector('#to');s.value='shahba';s.dispatchEvent(new Event('change',{bubbles:true}))})()"); C.wait_for_timeout(800)
        C.evaluate('window.scrollTo(0,0)')
        box = lambda s: C.evaluate("(s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.top,r.bottom,r.height]})", s)
        m, pr, bt = box('#cmap'), box('#ptot'), box('#csend')
        assert m[2] >= 240, ('grande carte', m)
        assert pr[1] <= bt[0] + 1 and pr[0] > 0, ('prix visible sans défiler, au-dessus du bouton', pr, bt)
        assert bt[1] <= 844 - 8, ('bouton de réservation entièrement visible (plus de barre du bas)', bt)
        assert C.evaluate("getComputedStyle(document.querySelector('#csend')).backgroundColor") == 'rgb(255, 196, 0)', 'bouton jaune'
        assert C.evaluate("getComputedStyle(document.querySelector('#cform .txveh')).display") != 'none', 'véhicule'
        assert C.evaluate("getComputedStyle(document.querySelector('#cform .txveh')).transform") != 'none', 'véhicule dans le sens arabe'
        assert C.evaluate("document.querySelectorAll('#txmeta span').length") >= 3, 'durée, distance, chauffeurs'
        assert C.evaluate("[...document.querySelectorAll('#cpay [data-pay]')].map(b=>b.dataset.pay)") == ['cash', 'wallet']
        # options regroupées : cachées, puis ouvertes ; le pourboire choisi est gardé et compté
        assert C.query_selector('#pnote').is_hidden() and C.query_selector('#xopts').is_hidden(), 'options secondaires regroupées'
        C.click('#txmore'); C.wait_for_timeout(200); assert C.query_selector('#pnote').is_visible() and C.query_selector('#xtip').is_visible(), 'options ouvertes'
        C.click('#xtip [data-tip="10"]'); C.wait_for_timeout(300); C.fill('#pnote', 'باب أخضر'); C.dispatch_event('#pnote', 'input'); C.wait_for_timeout(300)
        C.click('#txmore'); C.wait_for_timeout(200); assert C.query_selector('#xtip').is_hidden()
        assert C.inner_text('#txmoren').strip() in ('1', '2'), ('options actives comptées', C.inner_text('#txmoren'))
        pt = C.inner_text('#ptot').split('\n'); usd = float(''.join(c for c in pt[1] if c.isdigit() or c == '.'))
        C.click('#csend'); C.wait_for_timeout(1500)
        O = [o for o in db(C)['orders'].values() if o.get('cid') == 'cliX']; assert len(O) == 1, O
        o = O[0]; assert o['service'] == 'taxi' and o['to'] == 'shahba' and abs(o['total'] - usd) < 0.01, ('prix envoyé = prix affiché (pourboire compris)', o['total'], usd)
        assert (o.get('tip') or 0) > 0 and o.get('note', o.get('pnote', '')) != None, ('pourboire envoyé', o.get('tip'))
        assert C.evaluate("getComputedStyle(document.querySelector('#cmine .ocard.tx .txcar')).display") != 'none', 'véhicule pendant la recherche'
        print(th, 'prix', usd, 'envoyé', o['total'], 'pourboire', o.get('tip'), 'errs', errs); assert not errs, errs
        ctx.close()
    b.close(); print('OK ttxui')
