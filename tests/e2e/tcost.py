# Coût Firebase d'une journée type, mesuré en mode démo (compteur « comme Firestore » : window.__fsm).
# 8 restaurants avec photos de menu, 1 client qui commande, 1 client qui regarde, 2 chauffeurs en ligne, 1 restaurant, 1 admin.
# Affiche le JSON des lectures / écritures / octets par rôle : à l'ouverture, puis pour une commande repas complète.
from playwright.sync_api import sync_playwright
import json, time, io, base64, random, sys
from PIL import Image
import hashlib
random.seed(7)
LIGHT = 'light' in sys.argv   # fiches déjà allégées : photos dans mimg/{sha256}, la fiche ne garde que l'empreinte
def photo():
    im = Image.new('RGB', (280, 280)); px = im.load()
    c = (random.randint(60, 230), random.randint(40, 200), random.randint(20, 160))
    for x in range(280):
        for y in range(280): px[x, y] = tuple(max(0, min(255, v + random.randint(-40, 40) + (x * y) % 37)) for v in c)
    b = io.BytesIO(); im.save(b, 'JPEG', quality=72); return 'data:image/jpeg;base64,' + base64.b64encode(b.getvalue()).decode()
PH = [photo() for _ in range(12)]
def menu(k):
    m = [{'id': 'm1', 'n': 'Shawarma', 'p': 2, 'av': True, 'ph': PH[0]}, {'id': 'm2', 'n': 'Falafel', 'p': 1, 'av': True, 'ph': PH[1]}]
    return m + [{'id': f'm{i}', 'n': f'Plat {k}-{i}', 'p': 1 + i % 4, 'av': True, 'ph': PH[i % 12]} for i in range(3, 13)]
RESTOS = {'resX': {'name': 'Chez Sami', 'phone': '0990000003', 'owner': 'Sami A', 'status': 'approved', 'open': True, 'at': 'soueida-centre', 'cui': 'grill', 'menu': menu(0)}}
MIMG = {}
def light(m):
    if not LIGHT or 'ph' not in m: return m
    h = hashlib.sha256(m['ph'].encode()).hexdigest(); MIMG[h] = {'d': m['ph'], 'rid': 'x', 'at': 1}; m = dict(m); del m['ph']; m['phk'] = h; return m
for k in range(1, 8): RESTOS[f'r{k}'] = {'name': f'Resto {k}', 'phone': '09900001%02d' % k, 'owner': f'O {k}', 'status': 'approved', 'open': True, 'at': 'soueida-centre', 'cui': 'grill', 'menu': menu(k)}
def route(pg):
    pg.route('**/www.gstatic.com/**', lambda r: r.abort()); pg.route('**/vendor/firebase/**', lambda r: r.abort())
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.js', content_type='application/javascript'))
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.css', content_type='text/css'))
    pg.route('**/tile.openstreetmap.org/**', lambda r: r.abort()); pg.route('**/server.arcgisonline.com/**', lambda r: r.abort())
    pg.route('**/router.project-osrm.org/**', lambda r: r.abort()); pg.route('**/routing.openstreetmap.de/**', lambda r: r.abort())
def slide(pg, sel):
    k = pg.query_selector(sel + ' .slk'); box = k.bounding_box(); w = pg.query_selector(sel).bounding_box()
    x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
    pg.mouse.move(x, y); pg.mouse.down()
    for i in range(1, 11): pg.mouse.move(x + (w['width'] - box['width']) * i / 10, y)
    pg.mouse.up(); pg.wait_for_timeout(900)
BASE = __import__('os').environ.get('BASE', 'http://localhost:8766')
M = "JSON.stringify(window.__fsm||{})"
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, geolocation={'latitude': 32.7089, 'longitude': 36.5694}, permissions=['geolocation'], service_workers='block')
    errs = []; pages = {}
    for r in RESTOS.values(): r['menu'] = [light(m) for m in r['menu']]
    seed0 = 'd.restos=Object.assign(d.restos||{},%s);d.mimg=Object.assign(d.mimg||{},%s);' % (json.dumps(RESTOS), json.dumps(MIMG))
    def page(role, uid, email, seed, url, admin=False):
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(uid + ' ' + str(e)[:200])); route(pg)
        pg.add_init_script("if(!sessionStorage.getItem('osgo-demo-uid')){sessionStorage.setItem('osgo-demo-uid','%s');%ssessionStorage.setItem('osgo-demo-user','%s');const K='osgo-demo-db';const d=JSON.parse(localStorage.getItem(K)||'{}');%s;localStorage.setItem(K,JSON.stringify(d));}" % (uid, "sessionStorage.setItem('osgo-demo-admin','1');" if admin else '', email, seed))
        pg.goto(url); pg.wait_for_timeout(2500); pages[role] = pg; return pg
    R = page('resto', 'resX', '0990000003@t', seed0 + "d.private=d.private||{};d.private.resX={role:'resto',resto:{fn:'Sami',ln:'A',ph:'0990000003',em:'s@s.s',rn:'Chez Sami',ra:'soueida-centre'}}", BASE + '/?app=store')
    R.wait_for_timeout(5000)   # laisse finir les écritures du restaurant (le mode démo partage une seule base entre onglets)
    D = page('driver', 'drvX', '0990000001@t', "d.private=d.private||{};d.private.drvX={role:'pro',pro:{fn:'Kamal',ln:'K',ph:'0990000001',em:'k@k.k'}};d.pros=d.pros||{};d.pros.drvX={name:'Kamal K',status:'approved',skills:['food','taxi'],veh:1,at:'soueida-centre',rad:10}", BASE + '/?app=driver')
    D.evaluate("localStorage.setItem('osgo-pro',JSON.stringify({name:'Kamal K',phone:'',skills:['food','taxi'],at:'soueida-centre',rad:10,veh:1,online:false}))"); D.reload(); D.wait_for_timeout(2000)
    D.evaluate("document.querySelector('#ptog').click()"); D.wait_for_timeout(800)
    D2 = page('driver_idle', 'drvY', '0990000004@t', "d.private=d.private||{};d.private.drvY={role:'pro',pro:{fn:'Rami',ln:'R',ph:'0990000004',em:'r@r.r'}};d.pros=d.pros||{};d.pros.drvY={name:'Rami R',status:'approved',skills:['taxi'],veh:1,at:'shahba',rad:3}", BASE + '/?app=driver')
    D2.evaluate("localStorage.setItem('osgo-pro',JSON.stringify({name:'Rami R',phone:'',skills:['taxi'],at:'shahba',rad:3,veh:1,online:false}))"); D2.reload(); D2.wait_for_timeout(2000)
    D2.evaluate("document.querySelector('#ptog').click()"); D2.wait_for_timeout(800)
    A = page('admin', 'admX', 'a@t', '', BASE + '/#gestion-be34863c', admin=True)
    Bv = page('client_browse', 'cliY', '0990000005@t', "d.private=d.private||{};d.private.cliY={role:'client',client:{fn:'Nour',ln:'N',ph:'0990000005',em:'n@n.n',vil:'soueida-centre'}}", BASE + '/?app=go')
    C = page('client', 'cliX', '0990000002@t', "d.private=d.private||{};d.private.cliX={role:'client',client:{fn:'Lina',ln:'L',ph:'0990000002',em:'l@l.l',vil:'soueida-centre'}}", BASE + '/?app=go')
    for pg in (C, Bv): pg.click('[data-s="food"]'); pg.wait_for_timeout(1200); pg.mouse.wheel(0, 3000); pg.wait_for_timeout(600)
    Bv.click('[data-fr="r3"]'); Bv.wait_for_timeout(1200); Bv.mouse.wheel(0, 3000); Bv.wait_for_timeout(800)
    open_ = {k: json.loads(pg.evaluate(M)) for k, pg in pages.items()}
    # ---- une commande repas complète ----
    C.click('[data-fr="resX"]'); C.wait_for_timeout(800)
    C.click('[data-q="resX:m1"][data-d="1"]'); C.wait_for_timeout(300)
    C.click('[data-fc]'); C.wait_for_timeout(800); C.click('#csend', force=True); C.wait_for_timeout(2000)
    R.bring_to_front(); R.wait_for_timeout(1500)
    if R.query_selector('[data-a="racc"]'): R.click('[data-a="racc"]'); R.wait_for_timeout(1000)
    if R.query_selector('[data-a="rready"]'): R.click('[data-a="rready"]'); R.wait_for_timeout(1000)
    D.bring_to_front(); D.wait_for_timeout(5000)
    if D.query_selector('.ofacc'): D.click('.ofacc')
    D.wait_for_timeout(1500); R.bring_to_front(); R.wait_for_timeout(2000)
    code = R.evaluate("(document.querySelector('.hqc')||{}).textContent")
    D.bring_to_front(); D.wait_for_timeout(800)
    if D.query_selector('[data-a="scanqr"]'):
        D.click('[data-a="scanqr"]'); D.wait_for_timeout(800); D.fill('.qrman input', code or ''); D.click('.qrman [data-k="ok"]'); D.wait_for_timeout(1500)
    # trajet en ville : 120 s de positions (1 par seconde) à 1,7 km du point d'arrivée : 20 s arrêté (feu, bouchon), puis ≈ 20 km/h (5,5 m/s)
    lat, lon = 32.7089 + 0.015, 36.5694
    for i in range(120):
        if i >= 20: lat -= 0.00005
        D.evaluate("([a,b,s])=>window.__speedPos(a,b,{speed:s,acc:10})", [lat, lon, 0 if i < 20 else 5.5]); D.wait_for_timeout(1000)
    for i in range(4):
        if D.query_selector('.slide.tmain:not(.acc)'): slide(D, '.slide.tmain:not(.acc)')
    D.wait_for_timeout(2500)
    after = {k: json.loads(pg.evaluate(M)) for k, pg in pages.items()}
    st = [(x['status'], x.get('rstatus')) for x in json.loads(C.evaluate("localStorage.getItem('osgo-demo-db')")).get('orders', {}).values()]
    sz = len(C.evaluate("localStorage.getItem('osgo-demo-db')"))
    def d(a, b0): return {'r': a.get('r', 0) - b0.get('r', 0), 'w': a.get('w', 0) - b0.get('w', 0), 'kb': round((a.get('b', 0) - b0.get('b', 0)) / 1024), 'by': {k: v - b0.get('by', {}).get(k, 0) for k, v in a.get('by', {}).items() if v - b0.get('by', {}).get(k, 0)}, 'wby': {k: v - b0.get('wby', {}).get(k, 0) for k, v in a.get('wby', {}).items() if v - b0.get('wby', {}).get(k, 0)}}
    out = {'open': {k: d(v, {}) for k, v in open_.items()}, 'order': {k: d(after[k], open_[k]) for k in after}, 'final_status': st, 'restos_kb': round(len(json.dumps(RESTOS)) / 1024), 'db_kb': round(sz / 1024)}
    print(json.dumps(out)); print('errors', errs[:5]); b.close()
