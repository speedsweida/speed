# Fiche véhicule vérifiée : Speed Admin valide plaque / modèle / couleur / photo ; le chauffeur qui accepte la course la recopie ;
# le client de la course voit nom, photo, modèle, couleur et plaque avec « vérifié ». Véhicule de flotte changé ou fiche absente :
# aucune plaque affichée (jamais de plaque inventée). Le dossier privé n'est jamais lu par le client.
from playwright.sync_api import sync_playwright
import json
def route(pg):
    for pat in ['**/www.gstatic.com/**', '**/vendor/firebase/**', '**/tile.openstreetmap.org/**', '**/router.project-osrm.org/**', '**/routing.openstreetmap.de/**', '**/server.arcgisonline.com/**', '**/nominatim**']: pg.route(pat, lambda r: r.abort())
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.js', content_type='application/javascript'))
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.css', content_type='text/css'))
def db(pg): return json.loads(pg.evaluate("localStorage.getItem('osgo-demo-db')"))
AV = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    # 1) Speed Admin valide la fiche (pré-remplie depuis le dossier d'inscription)
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}, service_workers='block')
    s0 = ctx.new_page(); route(s0); s0.goto('http://localhost:8766/legal.html')
    s0.evaluate("(av)=>{localStorage.setItem('osgo-demo-db',JSON.stringify({private:{drvX:{role:'pro',pro:{fn:'Kamal',ln:'K',ph:'0990000001',em:'k@k.k',plate:'12-34567'}}},pros:{drvX:{name:'Kamal K',status:'approved',skills:['taxi'],veh:0,av:av}}}));localStorage.setItem('osgo-lang','fr');localStorage.setItem('osgo-first','1')}", AV); s0.close()
    A = ctx.new_page(); A.on('pageerror', lambda e: errs.append('A ' + str(e))); route(A); A.add_init_script("sessionStorage.setItem('osgo-demo-admin','1')")
    A.goto('http://localhost:8766/#gestion-be34863c'); A.wait_for_timeout(2500)
    A.click('[data-asec="drivers"]'); A.wait_for_timeout(500); A.click('#as-drivers [data-af="drivers"][data-v="all"]'); A.wait_for_timeout(300)
    A.click('#as-drivers [data-aa="d-file"]'); A.wait_for_timeout(900)
    assert A.query_selector('#as-drivers .vcbox'), 'fiche véhicule dans le dossier'
    assert A.input_value('.vcbox [data-vc="plate"]') == '12-34567', 'plaque pré-remplie depuis le dossier'
    A.fill('.vcbox [data-vc="model"]', 'Kia Rio'); A.fill('.vcbox [data-vc="color"]', 'Blanc')
    A.click('[data-aa="vc-save"]'); A.wait_for_timeout(700)
    V = db(A).get('vcard', {}).get('drvX'); print('fiche', V and {k: v for k, v in V['c'].items() if k != 'av'})
    assert V and V['c'] == {'uid': 'drvX', 'name': 'Kamal K', 'plate': '12-34567', 'veh': 0, 'fv': '', 'model': 'Kia Rio', 'color': 'Blanc', 'av': AV}, V
    assert 'ph' not in json.dumps(V['c']) and '0990000001' not in json.dumps(V), 'aucune donnée privée dans la fiche'
    seed = db(A); ctx.close()
    for case in ['ok', 'flotte-changee', 'sans-fiche']:
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, geolocation={'latitude': 32.7089, 'longitude': 36.5694}, permissions=['geolocation'], has_touch=True, is_mobile=True)
        s = dict(seed); s['pros'] = {'drvX': {**seed['pros']['drvX'], 'at': 'soueida-centre', 'rad': 10, **({'fleet': 'fl', 'fleetVeh': 'v9'} if case == 'flotte-changee' else {})}}
        if case == 'sans-fiche': s.pop('vcard', None)
        s['private']['cliX'] = {'role': 'client', 'client': {'fn': 'Lina', 'ln': 'L', 'ph': '0990000002', 'em': 'l@l.l', 'vil': 'soueida-centre'}}
        s0 = ctx.new_page(); route(s0); s0.goto('http://localhost:8766/legal.html'); s0.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','ar');localStorage.setItem('osgo-first','1');localStorage.setItem('osgo-tour','1')}", json.dumps(s)); s0.close()
        D = ctx.new_page(); D.on('pageerror', lambda e: errs.append('D ' + str(e))); route(D)
        D.add_init_script("""if(!sessionStorage.getItem('osgo-demo-uid')){sessionStorage.setItem('osgo-demo-uid','drvX');sessionStorage.setItem('osgo-demo-user','0990000001@t');
          localStorage.setItem('osgo-pro',JSON.stringify({name:'Kamal K',phone:'',skills:['taxi'],at:'soueida-centre',rad:10,veh:0,online:false}));}""")
        D.goto('http://localhost:8766/?app=driver'); D.wait_for_timeout(2500); D.evaluate("document.querySelector('#ptog').click()"); D.wait_for_timeout(1200)
        C = ctx.new_page(); C.on('pageerror', lambda e: errs.append('C ' + str(e))); route(C)
        C.add_init_script("if(!sessionStorage.getItem('osgo-demo-uid')){sessionStorage.setItem('osgo-demo-uid','cliX');sessionStorage.setItem('osgo-demo-user','0990000002@t')}")
        C.goto('http://localhost:8766/?app=go'); C.wait_for_timeout(2500)
        C.click('#cgrid .ghero.taxi [data-s="taxi"]'); C.wait_for_timeout(800)
        C.evaluate("(()=>{const s=document.querySelector('#to');s.value='shahba';s.dispatchEvent(new Event('change',{bubbles:true}))})()"); C.wait_for_timeout(800)
        C.click('#csend'); C.wait_for_timeout(1500)
        D.wait_for_timeout(4000)
        if D.query_selector('.ofacc'): D.click('.ofacc')
        D.wait_for_timeout(2000)
        d = db(D); oid = next(k for k, v in d['orders'].items() if v.get('cid') == 'cliX'); o = d['orders'][oid]
        assert o['status'] == 1 and o['pid'] == 'drvX', ('course acceptée', o.get('status'), o.get('pid'))
        oc = (d.get('ocard') or {}).get(oid)
        C.reload(); C.wait_for_timeout(2500); C.click('#v-client .tabs [data-t="c-list"]'); C.wait_for_timeout(9000)
        trk, card = C.inner_text('#ctrackw'), C.inner_text('#cmine .ocard')
        print(case, 'ocard', oc and oc['c'].get('plate'), '| suivi:', trk.replace('\n', ' ')[:120])
        if case == 'ok':
            assert oc and oc['c'] == seed['vcard']['drvX']['c'], 'copie exacte de la fiche validée'
            for x in ['12-34567', 'Kia Rio', 'Blanc', 'Kamal K']: assert x in trk and x in card, (x, trk, card)
            assert 'موثّق' in card, 'mention vérifié'
            assert C.query_selector('#ctrkdrv img.av'), 'photo validée'
        else:
            assert not oc, 'aucune copie (fiche absente ou véhicule de flotte changé)'
            assert '12-34567' not in trk and '12-34567' not in card and not C.query_selector('.plate'), 'aucune plaque affichée'
            assert 'Kamal K' in card, 'nom du chauffeur toujours affiché (comme avant)'
        assert 'PRIV' not in card and '0990000001' not in trk + card, 'rien du dossier privé'
        ctx.close()
    print('errs', errs); assert not errs, errs; b.close(); print('OK tvcard')
