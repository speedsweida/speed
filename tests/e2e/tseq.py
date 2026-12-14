# Numéros de commande : un compteur par restaurant (0001, 0002…) et un pour les taxis ; une commande annulée garde son numéro
# (jamais réutilisé) ; Speed Admin montre aussi l'identifiant unique ; les anciennes commandes ne changent pas.
from playwright.sync_api import sync_playwright
import json
def route(pg):
    for pat in ['**/www.gstatic.com/**', '**/vendor/firebase/**', '**/tile.openstreetmap.org/**', '**/router.project-osrm.org/**', '**/routing.openstreetmap.de/**', '**/server.arcgisonline.com/**']: pg.route(pat, lambda r: r.abort())
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.js', content_type='application/javascript'))
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.css', content_type='text/css'))
M = lambda i, n, p: {'id': i, 'n': n, 'p': p, 'av': True}
R = {'rA': dict(name='مطعم الشام', cui='shawarma', at='soueida-centre', menu=[M('a1', 'شاورما', 2), M('a2', 'فلافل', 1), M('a3', 'عصير', 1)]),
     'rB': dict(name='بيتزا الجبل', cui='pizza', at='soueida-centre', menu=[M('b1', 'بيتزا', 4)])}
for r in R.values(): r.update(status='approved', open=True, phone='0990000100', owner='x')
OLD = {'old1': {'cid': 'cliX', 'service': 'food', 'rid': 'rA', 'rname': 'مطعم الشام', 'no': '0417', 'status': 3, 'total': 3, 'sub': 2, 'fee': 1, 'items': [{'n': 'شاورما', 'q': 1, 'p': 2}], 'from': 'soueida-centre', 'to': 'soueida-centre', 'createdAt': 1}}
SEED = {'restos': R, 'orders': OLD, 'private': {'cliX': {'role': 'client', 'client': {'fn': 'Lina', 'ln': 'L', 'ph': '0990000002', 'em': 'l@l.l', 'vil': 'soueida-centre'}}}}
db = lambda pg: json.loads(pg.evaluate("localStorage.getItem('osgo-demo-db')"))
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, geolocation={'latitude': 32.7089, 'longitude': 36.5694}, permissions=['geolocation'])
    C = ctx.new_page(); C.on('pageerror', lambda e: errs.append(str(e))); route(C); C.on('dialog', lambda d: d.accept())
    C.add_init_script("if(!sessionStorage.getItem('osgo-demo-uid')){sessionStorage.setItem('osgo-demo-uid','cliX');sessionStorage.setItem('osgo-demo-user','0990000002@t');localStorage.setItem('osgo-demo-db',JSON.stringify(%s));localStorage.setItem('osgo-lang','fr');localStorage.setItem('osgo-tour','1');localStorage.setItem('osgo-first','1')}" % json.dumps(SEED, ensure_ascii=False))
    C.goto('http://localhost:8766/?app=go'); C.wait_for_timeout(2500)
    def food(rid, items):
        C.click('#v-client .gnav [data-t="c-new"]'); C.wait_for_timeout(300); C.click('#cgrid [data-s="food"] >> nth=0'); C.wait_for_timeout(600)
        C.click(f'[data-fr="{rid}"] >> visible=true'); C.wait_for_timeout(500)
        for k in items: C.click(f'[data-q="{rid}:{k}"][data-d="1"] >> visible=true'); C.wait_for_timeout(200)
        C.click('#v-client .gnav [data-gx="cart"]'); C.wait_for_timeout(700); C.click('#csend'); C.wait_for_timeout(1500)
    def mine(): return sorted([(k, v) for k, v in db(C)['orders'].items() if v.get('cid') == 'cliX' and k != 'old1'], key=lambda x: x[1].get('createdAt', 0))
    food('rA', ['a1']); food('rA', ['a2']); food('rB', ['b1'])
    O = mine(); print([(v['rid'], v.get('rno'), v['no']) for k, v in O])
    assert [(v['rid'], v.get('rno'), v['no']) for k, v in O] == [('rA', 1, '0001'), ('rA', 2, '0002'), ('rB', 1, '0001')], 'un compteur par restaurant'
    # taxi : compteur à part
    C.click('#v-client .gnav [data-t="c-new"]'); C.wait_for_timeout(300); C.click('#cgrid .ghero.taxi [data-s="taxi"]'); C.wait_for_timeout(700)
    C.evaluate("(()=>{for(const [i,v] of [['#from','soueida-centre'],['#to','shahba']]){const s=document.querySelector(i);s.value=v;s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('change',{bubbles:true}))}})()"); C.wait_for_timeout(1000); C.click('#csend'); C.wait_for_timeout(1500)
    tx = [v for k, v in mine() if v['service'] == 'taxi']; print('taxi', tx[0].get('tno'), tx[0]['no']); assert tx[0].get('tno') == 1 and tx[0]['no'] == '0001' and 'rno' not in tx[0]
    # annulation de la n° 0002 de rA, puis nouvelle commande : 0003 (jamais 0002 à nouveau)
    oid2 = [k for k, v in mine() if v.get('rid') == 'rA' and v.get('rno') == 2][0]
    C.click('#v-client .gnav [data-t="c-list"]'); C.wait_for_timeout(600); C.click(f'[data-a="cancel"][data-id="{oid2}"]'); C.wait_for_timeout(1000)
    assert db(C)['orders'][oid2]['status'] == -1
    food('rA', ['a3']); n3 = [v for k, v in mine() if v.get('rid') == 'rA'][-1]; print('après annulation', n3.get('rno'), n3['no']); assert n3.get('rno') == 3 and n3['no'] == '0003'
    assert db(C)['orders'][oid2]['no'] == '0002', 'la commande annulée garde son numéro'
    assert db(C)['orders']['old1']['no'] == '0417' and 'rno' not in db(C)['orders']['old1'], 'anciennes commandes inchangées'
    assert db(C)['counters']['r_rA']['n'] == 3 and db(C)['counters']['r_rB']['n'] == 1 and db(C)['counters']['taxi']['n'] == 1, db(C)['counters']
    # Speed Admin : numéro + identifiant unique
    A = ctx.new_page(); route(A); A.on('pageerror', lambda e: errs.append('A ' + str(e))); A.add_init_script("sessionStorage.setItem('osgo-demo-admin','1')")
    A.goto('http://localhost:8766/#gestion-be34863c'); A.wait_for_timeout(2500); A.click('[data-asec="orders"]'); A.wait_for_timeout(900)
    tA = A.inner_text('#v-admin'); assert ('ID ' + oid2) in tA and 'n° 0003' in tA, tA[:500]
    print('errs', errs); assert not errs, errs; b.close(); print('OK tseq')
