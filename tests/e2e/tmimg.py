# Photos des plats hors de la fiche restaurant : une ancienne fiche (photos dedans) est allégée à l'ouverture de Speed Store,
# les photos vont dans mimg/{sha256}, le client les voit quand même (chargées à l'affichage), un nouveau plat suit le même chemin.
from playwright.sync_api import sync_playwright
import json, hashlib
PH = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg=='
PH2 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
def route(pg):
    pg.route('**/vendor/firebase/**', lambda r: r.abort()); pg.route('**/tile.openstreetmap.org/**', lambda r: r.abort()); pg.route('**/server.arcgisonline.com/**', lambda r: r.abort())
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.js', content_type='application/javascript'))
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.css', content_type='text/css'))
def db(pg): return json.loads(pg.evaluate("localStorage.getItem('osgo-demo-db')"))
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block'); errs = []
    def page(uid, email, seed, url):
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(uid + ' ' + str(e)[:200])); route(pg)
        pg.add_init_script("if(!sessionStorage.getItem('osgo-demo-uid')){sessionStorage.setItem('osgo-demo-uid','%s');sessionStorage.setItem('osgo-demo-user','%s');const K='osgo-demo-db';const d=JSON.parse(localStorage.getItem(K)||'{}');%s;localStorage.setItem(K,JSON.stringify(d));}" % (uid, email, seed))
        pg.goto(url); pg.wait_for_timeout(2500); return pg
    R = page('resX', '0990000003@t', "d.private=d.private||{};d.private.resX={role:'resto',resto:{fn:'Sami',ln:'A',ph:'0990000003',em:'s@s.s',rn:'Chez Sami',ra:'soueida-centre'}};d.restos=d.restos||{};d.restos.resX={name:'Chez Sami',phone:'0990000003',owner:'Sami A',status:'approved',open:true,at:'soueida-centre',cui:'grill',updatedAt:1,menu:[{id:'m1',n:'Shawarma',p:2,av:true,ph:%s},{id:'m2',n:'Falafel',p:1,av:true,ph:%s}]}" % (json.dumps(PH), json.dumps(PH2)), 'http://localhost:8766/?app=store')
    R.wait_for_timeout(5000)
    d = db(R); menu = d['restos']['resX']['menu']; h1 = hashlib.sha256(PH.encode()).hexdigest()
    print('menu light', [('ph' in m, m.get('phk', '')[:8]) for m in menu])
    print('photos stored', sorted(k[:8] for k in d.get('mimg', {})), 'hash ok', h1 in d.get('mimg', {}), 'rid', d.get('mimg', {}).get(h1, {}).get('rid'))
    print('resto own menu lists photos', R.evaluate("document.querySelectorAll('#rmenu img.mimg[data-phk]').length"))
    C = page('cliX', '0990000002@t', "d.private=d.private||{};d.private.cliX={role:'client',client:{fn:'Lina',ln:'L',ph:'0990000002',em:'l@l.l',vil:'soueida-centre'}}", 'http://localhost:8766/?app=go')
    C.click('[data-s="food"]'); C.wait_for_timeout(800); C.click('[data-fr="resX"]'); C.wait_for_timeout(1500)
    print('client sees photos', C.evaluate("[...document.querySelectorAll('.mitem img.mimg')].filter(i=>i.src.startsWith('data:image')).length"), 'reads mimg', C.evaluate("(window.__fsm.by||{}).mimg||0"))
    C.evaluate("caches.delete('speed-mimg-v1')"); C.reload(); C.wait_for_timeout(2500)
    if C.query_selector('[data-s="food"]'): C.click('[data-s="food"]'); C.wait_for_timeout(800)
    if C.query_selector('[data-fr="resX"]'): C.click('[data-fr="resX"]'); C.wait_for_timeout(1500)
    print('after reload, empty phone cache: photos read from the database', C.evaluate("[...document.querySelectorAll('.mitem img.mimg')].filter(i=>i.src.startsWith('data:image')).length"), 'reads mimg', C.evaluate("(window.__fsm.by||{}).mimg||0"))
    # nouveau plat avec photo : directement hors de la fiche
    R.bring_to_front(); R.click('[data-t="r-menu"]'); R.wait_for_timeout(600); R.evaluate("""(async()=>{ const f=await (await fetch('%s')).blob(); const dt=new DataTransfer(); dt.items.add(new File([f],'p.png',{type:'image/png'})); const i=document.querySelector('#iphg'); i.files=dt.files; i.dispatchEvent(new Event('change',{bubbles:true})); })()""" % PH2)
    R.wait_for_timeout(1200); R.fill('#inm', 'Kebab'); R.fill('#ipr', '3'); R.click('#iadd'); R.wait_for_timeout(2500)
    m3 = [m for m in db(R)['restos']['resX']['menu'] if m['n'] == 'Kebab']
    print('new dish', [(('ph' in m), len(m.get('phk', ''))) for m in m3], 'webp', [v['d'][:15] for k, v in db(R)['mimg'].items() if m3 and k == m3[0].get('phk')])
    print('errors', errs[:5]); b.close()
