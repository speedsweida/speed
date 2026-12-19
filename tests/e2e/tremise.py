# Remise par QR et caisse Admin :
#  1) trois onglets qui écrivent au même instant ne perdent plus rien (le code QR s'affichait au restaurant sans rester enregistré) ;
#  2) remise complète sans aucun redessin de hasard, code tapé en chiffres arabes, mauvais code refusé, deux téléphones du restaurant = même code ;
#  3) caisse : montant et référence tapés mais pas validés gardés après une actualisation et après un changement de limite ; montant proposé,
#     montant enregistré et calculs inchangés ; après validation ou fermeture, rien n'est repris.
from playwright.sync_api import sync_playwright
import json, os, time
B = os.environ.get('E2E_BASE', 'http://localhost:8766/'); K = 'osgo-demo-db'
now = int(time.time() * 1000)
def route(pg):
    pg.route('**/*', lambda r: r.continue_() if 'localhost' in r.request.url and '/vendor/firebase/' not in r.request.url else r.abort())
db = lambda g: json.loads(g.evaluate(f"localStorage.getItem('{K}')"))
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    # ---- 1) collisions ----
    c = b.new_context(service_workers='block'); P = []
    for u in 'ABC':
        g = c.new_page(); route(g); g.goto(B + 'legal.html')
        g.evaluate("async k=>{if(!localStorage.getItem(k))localStorage.setItem(k,'{\"orders\":{\"o\":{\"x\":1}}}');window.__s=await (await import('./js/store.js')).createStore()}", K); P.append(g)
    lost = 0
    for i in range(25):
        t = P[0].evaluate('Date.now()+60')
        for u, g in zip('ABC', P): g.evaluate("([u,i,t])=>{setTimeout(()=>{window.__s.put('hcodes',u+i,{c:'1'});window.__s.put('orders','o',{['f'+u]:i},true)},t-Date.now())}", [u, i, t])
        P[0].wait_for_timeout(300); d = db(P[0]); lost += sum(u + str(i) not in d['hcodes'] for u in 'ABC') + sum(d['orders']['o'].get('f' + u) != i for u in 'ABC')
    assert lost == 0, f'{lost} écritures perdues'
    P[0].evaluate("()=>window.__s.del('hcodes','A0')"); P[1].wait_for_timeout(300); P[1].evaluate("()=>window.__s.put('orders','o',{z:1},true)"); P[1].wait_for_timeout(300); assert 'A0' not in db(P[0])['hcodes'], 'un document supprimé ne revient pas'
    P[2].evaluate("k=>localStorage.setItem(k,'{}')", K); P[0].wait_for_timeout(400); assert db(P[0]) == {}, 'base vidée : rien ne revient'; print('collisions : 0 perdue'); c.close()
    # ---- 2) remise ----
    V = {'soueida': 1}; U = {'fn': 'S', 'ln': 'A', 'ph': '0990000003', 'em': 's@s.s'}
    seed = {'private': {'resX': {'role': 'resto', 'resto': {**U, 'rn': 'Chez Sami', 'ra': 'soueida-centre'}}, 'drvX': {'role': 'pro', 'pro': U}},
            'restos': {'resX': {'name': 'Chez Sami', 'phone': '1', 'owner': 'Sami', 'status': 'approved', 'open': True, 'at': 'soueida-centre', 'cui': 'grill', 'menu': [{'id': 'm1', 'n': 'S', 'p': 2, 'av': True}]}},
            'pros': {'drvX': {'name': 'Kamal K', 'status': 'approved', 'skills': ['food', 'taxi'], 'veh': 1, 'at': 'soueida-centre', 'rad': 10, 'online': True}},
            'orders': {'o1': {'service': 'food', 'cid': 'cliX', 'cname': 'Lina', 'rid': 'resX', 'rname': 'Chez Sami', 'from': 'soueida-centre', 'to': 'soueida-centre', 'status': 1, 'rstatus': 'ready', 'pid': 'drvX', 'pname': 'Kamal K', 'total': 4.5, 'sub': 4, 'fee': .5,
                              'items': [{'mid': 'm1', 'n': 'S', 'p': 2, 'q': 2}], 'createdAt': now - 600000, 'acceptedAt': now - 300000, 'prep': 10, 'prepAt': now - 500000, 'no': '0007', 'pay': 'cash', 'ts': {'acc': now - 300000, 'rdy': now - 60000}}}}
    c = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', geolocation={'latitude': 32.7089, 'longitude': 36.5694}, permissions=['geolocation'])
    s = c.new_page(); route(s); s.goto(B + 'legal.html'); s.evaluate("([k,d])=>{localStorage.setItem(k,d);localStorage.setItem('osgo-lang','ar');localStorage.setItem('osgo-guide-seen','1');localStorage.setItem('osgo-pro',JSON.stringify({name:'Kamal K',phone:'',skills:['food','taxi'],at:'soueida-centre',rad:10,veh:1,online:true}))}", [K, json.dumps(seed)])
    def app(uid, a):
        g = c.new_page(); route(g); g.on('pageerror', lambda e: errs.append(uid + ' ' + str(e)[:200])); g.add_init_script(f"sessionStorage.setItem('osgo-demo-uid','{uid}');sessionStorage.setItem('osgo-demo-user','{uid}@t')"); g.goto(B + '?app=' + a); g.wait_for_timeout(2300); return g
    R = app('resX', 'store'); R2 = app('resX', 'store'); D = app('drvX', 'driver')
    code = lambda g: (g.evaluate("(()=>{const t=[...document.querySelectorAll('#v-resto .tabs [data-t]')].find(x=>x.dataset.t==='r-orders');if(t)t.click()})()"), g.wait_for_timeout(300), g.wait_for_selector('.hqc', state='attached', timeout=12000), g.evaluate("document.querySelector('.hqc').textContent"))[-1]
    a1, a2 = code(R), code(R2); h = db(s)['hcodes']['o1']['c']; assert a1 == a2 == h, f'codes différents {a1} {a2} {h}'
    D.bring_to_front(); D.wait_for_selector('[data-a="scanqr"]', state='attached'); D.evaluate("document.querySelector('[data-a=\"scanqr\"]').click()"); D.wait_for_timeout(700)
    D.fill('.qrman input', '000000' if h != '000000' else '111111'); D.click('.qrman [data-k="ok"]'); D.wait_for_timeout(500); assert D.inner_text('.qrerr') and db(s)['orders']['o1']['rstatus'] == 'ready', 'mauvais code refusé'
    D.fill('.qrman input', ''.join('٠١٢٣٤٥٦٧٨٩'[int(x)] for x in h)); D.click('.qrman [data-k="ok"]'); D.wait_for_timeout(1200); o = db(s)['orders']['o1']; assert o['rstatus'] == 'picked' and o['hc'] == h and not D.query_selector('.qrscan'), o; print('remise par QR : OK'); c.close()
    # ---- 3) caisse ----
    O = lambda i, t: {'service': 'food', 'cid': 'cliX', 'cname': 'L', 'rid': 'resX', 'rname': 'Chez Sami', 'from': 'soueida-centre', 'to': 'soueida-centre', 'status': 3, 'rstatus': 'picked', 'pid': 'drvX', 'pname': 'Kamal K', 'total': t, 'sub': t - 1, 'fee': 1, 'comm': 15, 'rcomm': 15, 'createdAt': now - 7200000, 'doneAt': now - 3600000, 'no': '00' + i, 'pay': 'cash', 'items': []}
    seed['orders'] = {'a1': O('11', 10), 'a2': O('12', 20)}; seed['config'] = {'tarifs': {'comm': 15, 'rcomm': 15}}
    c = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block'); s = c.new_page(); route(s); s.goto(B + 'legal.html'); s.evaluate("([k,d])=>{localStorage.setItem(k,d);localStorage.setItem('osgo-lang','ar')}", [K, json.dumps(seed)])
    A = c.new_page(); route(A); A.on('pageerror', lambda e: errs.append('adm ' + str(e)[:200])); A.add_init_script("sessionStorage.setItem('osgo-demo-admin','1')"); A.goto(B + '#gestion-be34863c'); A.wait_for_timeout(2300)
    A.evaluate("document.querySelector('[data-asec=\"cash\"]').click()"); A.wait_for_timeout(600); op = "document.querySelector('#as-cash [data-aa=\"c-open\"][data-k=\"d\"]')"
    poke = lambda: (s.evaluate(f"()=>{{const d=JSON.parse(localStorage.getItem('{K}'));d.orders.a1.zz=Date.now();localStorage.setItem('{K}',JSON.stringify(d))}}"), A.wait_for_timeout(600))
    A.evaluate(op + '.click()'); A.wait_for_timeout(400); due = A.evaluate(op + '.dataset.e'); assert float(due) > 0 and A.input_value('#camt') == due, 'montant proposé = solde dû, comme avant'
    A.fill('#camt', '0.10'); A.fill('#cref', 'وصل 7'); A.evaluate('document.activeElement.blur()'); poke(); assert (A.input_value('#camt'), A.input_value('#cref')) == ('0.10', 'وصل 7'), 'saisie perdue après une actualisation'
    A.fill('[data-clim]', '30'); A.evaluate('document.activeElement.blur()'); A.wait_for_timeout(700); poke(); assert (A.input_value('#camt'), A.input_value('#cref')) == ('0.10', 'وصل 7'), 'saisie perdue après la limite'; assert 30 in [v.get('cashMax') for C in db(s).values() if isinstance(C, dict) for v in C.values() if isinstance(v, dict)], 'limite enregistrée'
    assert 'cashset' not in db(s) or not db(s)['cashset'], 'rien n’est enregistré avant la validation'; assert A.evaluate(op + '.dataset.e') == due, 'solde inchangé'
    A.evaluate(op + '.click()'); A.wait_for_timeout(300); A.evaluate(op + '.click()'); A.wait_for_timeout(300); assert (A.input_value('#camt'), A.input_value('#cref')) == (due, ''), 'fermé puis rouvert : montant proposé d’origine'
    A.fill('#camt', '0.10'); A.fill('#cref', 'وصل 7'); A.evaluate("document.querySelector('[data-aa=\"c-save\"]').click()"); A.wait_for_timeout(700); L = list(db(s)['cashset'].values()); assert len(L) == 1 and L[0]['amt'] == 0.1 and L[0]['ref'] == 'وصل 7' and L[0]['exp'] == float(due), L
    assert abs(float(A.evaluate(op + '.dataset.e')) - (float(due) - 0.1)) < .011, 'solde = dû − versé'
    A.evaluate(op + '.click()'); A.wait_for_timeout(300); assert A.input_value('#camt') == A.evaluate(op + '.dataset.e') and A.input_value('#cref') == '', 'après validation : aucune reprise (pas de double versement)'; print('caisse : OK')
    assert not errs, errs; b.close(); print('OK tremise')
