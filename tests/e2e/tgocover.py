# Speed Store : le restaurant ajoute sa photo de couverture (compressée, stockée dans mimg comme les photos des plats),
# Speed Go l'affiche (accueil, liste, menu, recherche). Retirer la photo : retour à la photo d'un plat ou à l'image de remplacement.
from playwright.sync_api import sync_playwright
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
JPG = next(p for p in [os.path.join(HERE, 'cover-test.jpg'), 'tests/e2e/cover-test.jpg', '/tmp/cover-test.jpg'] if os.path.exists(p))
SHOT = os.environ.get('GOSHOT')
def route(pg):
    for pat in ['**/www.gstatic.com/**', '**/vendor/firebase/**', '**/tile.openstreetmap.org/**', '**/router.project-osrm.org/**', '**/routing.openstreetmap.de/**', '**/server.arcgisonline.com/**']: pg.route(pat, lambda r: r.abort())
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.js', content_type='application/javascript'))
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.css', content_type='text/css'))
def db(pg): return json.loads(pg.evaluate("localStorage.getItem('osgo-demo-db')"))
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844}); errs = []
    def page(uid, user, seed, url, lang='ar'):
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(uid + ' ' + str(e))); route(pg)
        pg.add_init_script("if(!sessionStorage.getItem('osgo-demo-uid')){sessionStorage.setItem('osgo-demo-uid','%s');sessionStorage.setItem('osgo-demo-user','%s');const K='osgo-demo-db';const d=JSON.parse(localStorage.getItem(K)||'{}');%s;localStorage.setItem(K,JSON.stringify(d));localStorage.setItem('osgo-lang','%s');localStorage.setItem('osgo-tour','1');localStorage.setItem('osgo-first','1')}" % (uid, user, seed, lang))
        pg.goto(url); pg.wait_for_timeout(2400); return pg
    R = page('resX', '0990000003@t', "d.private=d.private||{};d.private.resX={role:'resto',resto:{fn:'Sami',ln:'A',ph:'0990000003',em:'s@s.s',rn:'مطعم الشام',ra:'soueida-centre'}};d.restos=d.restos||{};d.restos.resX={name:'مطعم الشام',phone:'0990000003',owner:'Sami A',status:'approved',open:true,at:'soueida-centre',cui:'shawarma',menu:[{id:'m1',n:'شاورما',p:2,av:true},{id:'m2',n:'فلافل',p:1,av:true}]}", 'http://localhost:8766/?app=store')
    R.click('#v-resto .tabs [data-t="r-me"]'); R.wait_for_timeout(600)
    assert R.query_selector('#rcovin') and 'صورة الغلاف' in R.inner_text('#v-resto'), 'section photo de couverture dans Speed Store'
    R.set_input_files('#rcovin', JPG); R.wait_for_timeout(2500)
    d = db(R); cov = d['restos']['resX'].get('cov'); print('cov', cov, R.inner_text('#rcovmsg'))
    assert cov and len(cov) == 64 and cov in d.get('mimg', {}), 'empreinte enregistrée dans la fiche et image dans mimg'
    im = d['mimg'][cov]['d']; print('size', len(im) // 1024, 'Ko', im[:22]); assert len(im) <= 195000 and im.startswith(('data:image/webp', 'data:image/jpeg')), 'image compressée (≤ 190 Ko)'
    R.wait_for_timeout(500); assert R.query_selector('#rcovv img[data-phk="%s"][src]' % cov), 'aperçu dans Speed Store'
    if SHOT: R.evaluate("document.querySelector('.rcovbox').scrollIntoView({block:'center'})"); R.wait_for_timeout(500); R.screenshot(path=SHOT + '/10-store-couverture.png')
    # la fiche du restaurant ne change rien d'autre (prix, menu, commission)
    assert d['restos']['resX']['menu'][0]['p'] == 2 and 'comm' not in d['restos']['resX']
    C = page('cliX', '0990000002@t', "d.private=d.private||{};d.private.cliX={role:'client',client:{fn:'لينا',ln:'م',ph:'0990000002',em:'l@l.l',vil:'soueida-centre'}}", 'http://localhost:8766/?app=go')
    C.wait_for_timeout(800); assert C.query_selector('#cgrid .grc[data-id="resX"] img.gcimg[data-phk="%s"][src]' % cov), 'couverture sur l’accueil Speed Go'
    C.click('#cgrid .grc[data-id="resX"]'); C.wait_for_timeout(900); assert C.query_selector('.gcov.hero img[data-phk="%s"][src]' % cov), 'couverture en haut du menu'
    if SHOT: C.screenshot(path=SHOT + '/10-go-couverture.png')
    # retirer la photo
    R.bring_to_front(); R.click('#rcovdel'); R.wait_for_timeout(800); assert not db(R)['restos']['resX'].get('cov'), 'photo retirée'
    C.reload(); C.wait_for_timeout(2400); assert not C.query_selector('#cgrid .grc[data-id="resX"] img.gcimg'), 'image de remplacement'
    print('errs', errs); assert not errs, errs; b.close(); print('OK tgocover')
