# Mise à jour (rechargement de l'appli par le contrôle de version) PENDANT une course taxi et une livraison en cours :
# après la mise à jour, le chauffeur retrouve sa mission, son GPS repart, le client retrouve le suivi ;
# aucune écriture financière, aucun changement d'état de la commande.
from playwright.sync_api import sync_playwright
import json, time
def route(pg):
    for pat in ['**/www.gstatic.com/**', '**/vendor/firebase/**', '**/tile.openstreetmap.org/**', '**/router.project-osrm.org/**', '**/routing.openstreetmap.de/**', '**/server.arcgisonline.com/**', '**/nominatim**']: pg.route(pat, lambda r: r.abort())
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.js', content_type='application/javascript'))
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.css', content_type='text/css'))
def db(pg): return json.loads(pg.evaluate("localStorage.getItem('osgo-demo-db')"))
now = int(time.time() * 1000)
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    for svc in ['taxi', 'food']:
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, geolocation={'latitude': 32.7089, 'longitude': 36.5694}, permissions=['geolocation'], has_touch=True, is_mobile=True)
        o = {'cid': 'cliX', 'pid': 'drvX', 'pname': 'Kamal K', 'pveh': 0, 'status': 2, 'service': svc, 'from': 'soueida-centre', 'to': 'shahba', 'total': 8.87, 'km': 22, 'createdAt': now - 600000, 'ts': {'s1': now - 500000, 's2': now - 300000}, 'no': '0001'}
        if svc == 'food': o.update({'rid': 'r1', 'rname': 'Test', 'rstatus': 'picked', 'sub': 6, 'fee': 2.87, 'items': [{'n': 'X', 'q': 1, 'p': 6}]})
        seed = {'orders': {'o1': o}, 'wallets': {'cliX': {'bal': 25}, 'drvX': {'bal': 10}},
                'private': {'drvX': {'role': 'pro', 'pro': {'fn': 'Kamal', 'ln': 'K', 'ph': '0990000001', 'em': 'k@k.k'}}, 'cliX': {'role': 'client', 'client': {'fn': 'Lina', 'ln': 'L', 'ph': '0990000002', 'em': 'l@l.l', 'vil': 'soueida-centre'}}},
                'pros': {'drvX': {'name': 'Kamal K', 'status': 'approved', 'skills': ['taxi', 'food'], 'veh': 0, 'online': True, 'at': 'soueida-centre', 'rad': 10}}}
        s0 = ctx.new_page(); route(s0); s0.goto('http://localhost:8766/legal.html'); s0.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','ar');localStorage.setItem('osgo-first','1');localStorage.setItem('osgo-tour','1')}", json.dumps(seed)); s0.close()
        D = ctx.new_page(); D.on('pageerror', lambda e: errs.append('D ' + str(e))); route(D)
        D.add_init_script("""if(!sessionStorage.getItem('osgo-demo-uid')){sessionStorage.setItem('osgo-demo-uid','drvX');sessionStorage.setItem('osgo-demo-user','0990000001@t');
          localStorage.setItem('osgo-pro',JSON.stringify({name:'Kamal K',phone:'',skills:['taxi','food'],at:'soueida-centre',rad:10,veh:0,online:true}));}""")
        D.goto('http://localhost:8766/?app=driver'); D.wait_for_timeout(3500)
        C = ctx.new_page(); C.on('pageerror', lambda e: errs.append('C ' + str(e))); route(C)
        C.add_init_script("if(!sessionStorage.getItem('osgo-demo-uid')){sessionStorage.setItem('osgo-demo-uid','cliX');sessionStorage.setItem('osgo-demo-user','0990000002@t')}")
        C.goto('http://localhost:8766/?app=go'); C.wait_for_timeout(2500); C.click('#v-client .tabs [data-t="c-list"]'); C.wait_for_timeout(2000)
        mission = lambda: D.evaluate("!!document.querySelector('.slide.tmain, [data-a=\"done\"], .tmain')")
        before = db(D); m0, t0 = mission(), C.evaluate("!document.querySelector('#ctrackw').hidden")
        pos0 = (before.get('pos') or {}).get('drvX', {}).get('at', 0)
        # mise à jour publiée pendant la course : l'appli se recharge (même fonction que le contrôle de version)
        D.evaluate("window.speedForceUpdate()"); C.evaluate("window.speedForceUpdate()"); D.wait_for_timeout(5000); C.wait_for_timeout(2500)
        C.click('#v-client .tabs [data-t="c-list"]'); C.wait_for_timeout(2500); D.wait_for_timeout(6000)
        after = db(D); m1, t1 = mission(), C.evaluate("!document.querySelector('#ctrackw').hidden")
        pos1 = (after.get('pos') or {}).get('drvX', {}).get('at', 0)
        oa = after['orders']['o1']
        print(svc, '| mission avant/après', m0, m1, '| suivi client', t0, t1, '| GPS', pos0, '→', pos1, '| état', oa['status'], '| soldes', after.get('wallets'))
        assert m0 and m1, 'mission du chauffeur retrouvée après la mise à jour'
        assert t0 and t1, 'suivi du client retrouvé'
        assert pos1 > pos0 and pos1 > now, 'GPS reparti après la mise à jour'
        assert oa['status'] == 2 and oa['pid'] == 'drvX' and oa['total'] == 8.87, 'course inchangée'
        assert after.get('wallets') == seed['wallets'], 'aucune écriture financière'
        ctx.close()
    print('errs', errs); assert not errs, errs; b.close(); print('OK tupdride')
