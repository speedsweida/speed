# Montants dus en espèces pour les commandes groupées (TEST, mode démo, aucune donnée réelle).
# Une commande groupée (stack, stackPct %) ne laisse au chauffeur que stackPct % de sa part : ce qu'il reverse à Speed
# augmente d'autant. Speed Driver (limite d'espèces), Speed Admin (espèces à récupérer, tableau de bord Dispatch),
# Speed Fleet (commission en espèces), relevés hebdomadaires et portefeuille doivent donner le même montant.
# Aucun solde, versement ou portefeuille n'est écrit par ces écrans : la base démo doit rester identique.
exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'tbon.py')).read().split('with sync_playwright')[0])
import json, time, re
from playwright.sync_api import sync_playwright
now = int(time.time() * 1000)
C = 20  # commission chauffeur (%) de ce test
def od(i, **k):
    o = {'cid': 'cliX', 'cname': 'Lina', 'from': 'soueida-centre', 'to': 'shahba', 'status': 3, 'pid': 'drvX', 'pname': 'Kamal K',
         'createdAt': now - 3600e3 - i * 60e3, 'doneAt': now - 1800e3 - i * 60e3, 'no': '%03d' % (200 + i), 'km': 4}
    o.update(k); return o
O = {
    'a': od(1, service='food', rid='resX', rname='Chez Sami', rstatus='picked', sub=4, fee=2, total=6),                       # seule, espèces
    'b': od(2, service='food', rid='resX', rname='Chez Sami', rstatus='picked', sub=5, fee=3, total=8, stack=True, stackPct=60, grp='g1'),  # groupée 60 %, espèces
    'b2': od(3, service='food', rid='resX', rname='Chez Sami', rstatus='picked', sub=5, fee=2.5, total=7.5, grp='g1'),       # commande principale du groupe
    'c': od(4, service='food', rid='resX', rname='Chez Sami', rstatus='picked', sub=5, fee=4, total=9, stack=True, stackPct=50, paid='wallet'),  # groupée, payée par solde
    'd': od(5, service='taxi', total=10, tip=1),                                                                              # taxi, pourboire
}
def share(o):  # ce que le chauffeur reverse à Speed (formule des relevés hebdomadaires)
    base = o['fee'] if o['service'] == 'food' else o['total'] - o.get('tip', 0)
    f = min(1, o.get('stackPct', 50) / 100) if o.get('stack') else 1
    return base * (1 - f * (1 - C / 100))
DUE = round(sum(share(o) for o in O.values() if o.get('paid') != 'wallet'), 2)
OLD_DRV = round(sum((o['fee'] if o['service'] == 'food' else o['total'] - o.get('tip', 0)) * C / 100 * (o.get('stackPct', 100) / 100 if o.get('stack') else 1) for o in O.values() if o.get('paid') != 'wallet'), 2)
assert abs(DUE - 4.26) < 1e-9 and DUE > OLD_DRV, (DUE, OLD_DRV)
seed = {'private': {'drvX': {'role': 'pro', 'pro': {'fn': 'Kamal', 'ln': 'K', 'ph': '099', 'em': 'k@k.kk'}}},
        'pros': {'drvX': {'name': 'Kamal K', 'status': 'approved', 'skills': ['food', 'taxi'], 'veh': 1, 'at': 'soueida-centre', 'rad': 10, 'cashMax': 4}},
        'restos': {'resX': {'name': 'Chez Sami', 'status': 'approved', 'at': 'soueida-centre'}},
        'config': {'tarifs': {'comm': C, 'rcomm': 10}, 'cash': {'grpFrom': 1}}, 'orders': O}
num = lambda s: [float(x.replace(',', '.')) for x in re.findall(r'\d+(?:[.,]\d+)?', s.replace(' ', '').replace('\xa0', ''))]
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1280, 'height': 900}, service_workers='block'); errs = []
    s0 = ctx.new_page(); route(s0); s0.goto('http://localhost:8766/legal.html')
    s0.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr');localStorage.setItem('osgo-comm','%d');localStorage.setItem('osgo-cur','USD')}" % C, json.dumps(seed)); s0.close()
    # --- Speed Driver : limite d'espèces (4) dépassée avec le bon montant (4,26) ; l'ancien calcul (3,06) ne la dépassait pas
    D = ctx.new_page(); D.on('pageerror', lambda e: errs.append(str(e)[:200])); route(D)
    D.add_init_script("sessionStorage.setItem('osgo-demo-uid','drvX');sessionStorage.setItem('osgo-demo-user','k@k.kk');localStorage.setItem('osgo-pro',JSON.stringify({name:'Kamal K',phone:'',skills:['food','taxi'],at:'soueida-centre',rad:10,veh:1,online:false}))")
    D.goto('http://localhost:8766/?app=driver'); D.wait_for_timeout(2500)
    db0 = D.evaluate("localStorage.getItem('osgo-demo-db')")
    ban = [x for x in D.query_selector_all('.banner.no') if 'espèces' in x.inner_text()]
    assert ban, ('limite d’espèces non signalée', D.inner_text('body')[:400])
    bt = ban[0].inner_text(); print('Driver :', bt)
    n = num(bt); R = n[1] / 4  # affichage en livres : taux = limite affichée / limite (4)
    assert abs(n[0] - DUE * R) <= 1, (bt, DUE)
    # relevé hebdomadaire du chauffeur : même montant à reverser
    st = D.evaluate("""async () => { const m = await import('/js/statements.js'); const s = m.initStatements({ comm: () => %d, rcomm: () => 10, lang: () => 'fr', orders: () => JSON.parse(localStorage.getItem('osgo-demo-db')).orders ? Object.entries(JSON.parse(localStorage.getItem('osgo-demo-db')).orders).map(([id, o]) => ({ id, ...o })) : [], money: n => String(n), svName: s => s, store: () => null, uid: () => 'drvX' });
      return s.compute('drvX', 'pro', m.weekStart(Date.now() - 1800e3), JSON.parse(localStorage.getItem('osgo-demo-db')).orders ? Object.entries(JSON.parse(localStorage.getItem('osgo-demo-db')).orders).map(([id, o]) => ({ id, ...o })) : []); }""" % C)
    print('Relevé : à reverser', st['cashComm'], '| commission totale', st['comm'])
    assert abs(st['cashComm'] - DUE) < 0.011, (st['cashComm'], DUE)
    D.screenshot(path='/tmp/cashgrp_driver.png'); D.close()
    # --- Speed Admin : espèces à récupérer auprès du chauffeur
    A = ctx.new_page(); A.on('pageerror', lambda e: errs.append(str(e)[:200])); route(A)
    A.add_init_script("sessionStorage.setItem('osgo-demo-admin','1')"); A.goto('http://localhost:8766/#gestion-be34863c'); A.wait_for_timeout(2500)
    A.click('[data-asec="cash"]'); A.wait_for_timeout(700)
    row = [r for r in A.query_selector_all('#as-cash tr') if 'Kamal' in r.inner_text()]
    assert row, A.inner_text('#as-cash')[:400]
    rt = row[0].inner_text(); print('Admin :', ' | '.join(rt.split('\t')))
    cells = [c.inner_text() for c in row[0].query_selector_all('td.n')]
    assert abs(num(cells[2])[0] - DUE * R) <= 1 and abs(num(cells[4])[0] - DUE * R) <= 1, (cells, DUE * R)  # dû, solde (aucun versement)
    assert 'bloqu' in rt.lower() or row[0].query_selector('.st.s9'), ('chauffeur non signalé au-dessus de sa limite', rt)
    A.screenshot(path='/tmp/cashgrp_admin.png')
    db1 = A.evaluate("localStorage.getItem('osgo-demo-db')")
    assert json.loads(db1).get('orders') == json.loads(db0).get('orders') and json.loads(db1).get('wallets') == json.loads(db0).get('wallets') and json.loads(db1).get('cash') == json.loads(db0).get('cash'), 'données modifiées par l’affichage'
    print('erreurs JS :', errs[:3]); assert not errs, errs
    b.close()
print('OK montants dus en espèces des commandes groupées identiques (Driver, Admin, relevé) :', DUE)
