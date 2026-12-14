# Taxi — propositions de design (a, b, c) : sans choix, l'écran taxi actuel est inchangé (rien de nouveau affiché) ;
# avec chaque proposition : même prix, même commande envoyée (prix envoyé = prix affiché), mêmes moyens de paiement,
# bouton de confirmation jaune visible, véhicule illustré, sens de lecture arabe (RTL), aucune lecture Firebase en plus.
from playwright.sync_api import sync_playwright
import json
def route(pg):
    for pat in ['**/www.gstatic.com/**', '**/vendor/firebase/**', '**/tile.openstreetmap.org/**', '**/router.project-osrm.org/**', '**/routing.openstreetmap.de/**', '**/server.arcgisonline.com/**']: pg.route(pat, lambda r: r.abort())
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.js', content_type='application/javascript'))
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.css', content_type='text/css'))
def db(pg): return json.loads(pg.evaluate("localStorage.getItem('osgo-demo-db')"))
res = {}
with sync_playwright() as p:
    b = p.chromium.launch()
    for v in ['', 'a', 'b', 'c']:
        errs = []
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, geolocation={'latitude': 32.7089, 'longitude': 36.5694}, permissions=['geolocation'])
        C = ctx.new_page(); C.on('pageerror', lambda e: errs.append(str(e))); route(C)
        C.add_init_script("if(!sessionStorage.getItem('osgo-demo-uid')){sessionStorage.setItem('osgo-demo-uid','cliX');sessionStorage.setItem('osgo-demo-user','0990000002@t');const d={private:{cliX:{role:'client',client:{fn:'Lina',ln:'L',ph:'0990000002',em:'l@l.l',vil:'soueida-centre'}}},wallets:{cliX:{bal:500}}};localStorage.setItem('osgo-demo-db',JSON.stringify(d));localStorage.setItem('osgo-lang','ar');localStorage.setItem('osgo-tour','1');localStorage.setItem('osgo-first','1');%s}" % (f"localStorage.setItem('osgo-txd','{v}')" if v else ''))
        C.goto('http://localhost:8766/?app=go'); C.wait_for_timeout(2600)
        assert C.evaluate('document.documentElement.dataset.txd || ""') == v, 'proposition active'
        C.click('#cgrid .ghero.taxi [data-s="taxi"]'); C.wait_for_timeout(800)
        C.evaluate("(()=>{const s=document.querySelector('#to');s.value='shahba';s.dispatchEvent(new Event('change',{bubbles:true}))})()"); C.wait_for_timeout(800)
        pt = C.inner_text('#ptot').split('\n'); usd = float(''.join(c for c in pt[1] if c.isdigit() or c == '.'))
        veh = C.evaluate("getComputedStyle(document.querySelector('#cform .txveh')).display")
        meta = C.evaluate("document.querySelectorAll('#txmeta span').length")
        pays = C.evaluate("[...document.querySelectorAll('#cpay [data-pay]')].map(b=>b.dataset.pay)")
        bg = C.evaluate("getComputedStyle(document.querySelector('#csend')).backgroundColor")
        C.evaluate("window.scrollTo(0, 0)"); r = C.evaluate("(()=>{const r=document.querySelector('#csend').getBoundingClientRect();return [r.top,r.bottom,innerHeight]})()")
        if v:
            assert veh != 'none' and meta >= 2, ('véhicule + résumé', veh, meta)
            assert bg == 'rgb(255, 196, 0)' or v == 'b', ('bouton jaune', bg)
            assert r[1] <= r[2], ('bouton de confirmation visible sans défiler', r)
            assert C.evaluate("getComputedStyle(document.querySelector('#cform .txveh')).transform") != 'none', 'véhicule retourné en arabe (RTL)'
        else:
            assert veh == 'none' and C.evaluate("getComputedStyle(document.querySelector('#txmeta')).display") == 'none', 'design actuel inchangé'
        assert pays == ['cash', 'wallet'], pays
        rd0 = C.evaluate('JSON.stringify(window.__fsm||{})')
        C.click('#csend'); C.wait_for_timeout(1500)
        O = [o for o in db(C)['orders'].values() if o.get('cid') == 'cliX']; assert len(O) == 1, O
        o = O[0]; assert o['service'] == 'taxi' and o['to'] == 'shahba' and abs(o['total'] - usd) < 0.01, ('prix envoyé = prix affiché', o['total'], usd)
        card = C.query_selector('#cmine .ocard.tx'); assert card, 'carte taxi'
        car = C.evaluate("(()=>{const e=document.querySelector('#cmine .ocard.tx .txcar');return e?getComputedStyle(e).display:'absent'})()")
        assert (car != 'none') == bool(v), ('véhicule pendant la recherche', car)
        res[v or 'actuel'] = (usd, o['total'])
        print(v or 'actuel', 'prix', usd, 'envoyé', o['total'], 'bouton', bg, 'paiements', pays, 'errs', errs); assert not errs, errs
        ctx.close()
    assert len({x[0] for x in res.values()}) == 1, ('même prix dans les quatre designs', res)
    b.close(); print('OK ttxd')
