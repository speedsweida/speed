# Speed Go (nouvelle interface) : réservation de taxi complète depuis l'accueil, prix envoyé = prix affiché,
# annulation par le client → notification « annulée », solde Speed inchangé (aucun paiement), cloche et barre du bas.
from playwright.sync_api import sync_playwright
import json
def route(pg):
    for pat in ['**/www.gstatic.com/**', '**/vendor/firebase/**', '**/tile.openstreetmap.org/**', '**/router.project-osrm.org/**', '**/routing.openstreetmap.de/**', '**/server.arcgisonline.com/**']: pg.route(pat, lambda r: r.abort())
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.js', content_type='application/javascript'))
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.css', content_type='text/css'))
def db(pg): return json.loads(pg.evaluate("localStorage.getItem('osgo-demo-db')"))
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, geolocation={'latitude': 32.7089, 'longitude': 36.5694}, permissions=['geolocation'])
    C = ctx.new_page(); C.on('pageerror', lambda e: errs.append(str(e))); route(C)
    C.add_init_script("if(!sessionStorage.getItem('osgo-demo-uid')){sessionStorage.setItem('osgo-demo-uid','cliX');sessionStorage.setItem('osgo-demo-user','0990000002@t');const d={private:{cliX:{role:'client',client:{fn:'Lina',ln:'L',ph:'0990000002',em:'l@l.l',vil:'soueida-centre'}}},wallets:{cliX:{bal:500}}};localStorage.setItem('osgo-demo-db',JSON.stringify(d));localStorage.setItem('osgo-lang','ar');localStorage.setItem('osgo-tour','1');localStorage.setItem('osgo-first','1')}")
    C.goto('http://localhost:8766/?app=go'); C.wait_for_timeout(2600)
    bal0 = (db(C).get('wallets') or {}).get('cliX')
    C.click('#cgrid .ghero.taxi [data-s="taxi"]'); C.wait_for_timeout(800)
    assert not C.query_selector('#cform').is_hidden() and C.query_selector('#ctrip:not([hidden])'), 'formulaire taxi'
    C.evaluate("(()=>{const s=document.querySelector('#to');s.value='shahba';s.dispatchEvent(new Event('change',{bubbles:true}))})()"); C.wait_for_timeout(800)
    pt = C.inner_text('#ptot').split('\n'); shown = pt[0]; usd = float(''.join(c for c in pt[1] if c.isdigit() or c == '.')); print('prix affiché', shown, usd)
    C.click('#csend'); C.wait_for_timeout(1500)
    O = [(k, v) for k, v in db(C)['orders'].items() if v.get('cid') == 'cliX']; assert len(O) == 1, O
    oid, o = O[0]; print('commande', o['service'], o['to'], o['total'], o['status'])
    assert o['service'] == 'taxi' and o['to'] == 'shahba' and o['status'] == 0
    assert abs(o['total'] - usd) < 0.01, ('prix envoyé = prix affiché', o['total'], usd)
    assert C.query_selector('#c-list.on'), 'après l’envoi : Mes commandes'
    C.on('dialog', lambda d: d.accept())
    C.click(f'[data-a="cancel"][data-id="{oid}"]'); C.wait_for_timeout(1200)
    assert db(C)['orders'][oid]['status'] == -1, 'annulée'
    bell = C.query_selector('#v-client [data-gx="bell"]').get_attribute('data-n'); print('cloche', bell)
    C.click('#v-client [data-gx="bell"]'); C.wait_for_timeout(300); assert 'تم إلغاء الطلب' in C.inner_text('#gxnot'), 'notification d’annulation'
    assert (db(C).get('wallets') or {}).get('cliX') == bal0, 'solde inchangé'
    print('errs', errs); assert not errs, errs; b.close(); print('OK tgotaxi')
