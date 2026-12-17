# Argent unifié (TEST, mode démo) : date de départ choisie par le propriétaire, ancien solde inchangé,
# puis même montant dans Speed Admin, Speed Driver, Speed Fleet et le relevé. Espèces, solde, groupées, annulée, remboursée, pourboire, code promo.
exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'tbon.py')).read().split('with sync_playwright')[0])
import json, time, re
from playwright.sync_api import sync_playwright
now = int(time.time() * 1000); C = 15
def od(i, **k):
    o = {'cid': 'cliX', 'cname': 'Lina', 'from': 'soueida-centre', 'to': 'shahba', 'status': 3, 'pid': 'drvX', 'pname': 'Kamal K', 'fleet': 'flX', 'createdAt': now - 3600e3 - i * 60e3, 'doneAt': now - 1200e3 - i * 1e3, 'no': '%03d' % (300 + i), 'km': 4}
    o.update(k); return o
F = dict(service='food', rid='resX', rname='Chez Sami', rstatus='picked')
OLD = {'seule': od(1, **F, sub=40, fee=20, total=60), 'groupee': od(2, **F, sub=50, fee=30, total=80, stack=True, stackPct=20), 'solde': od(3, **F, sub=50, fee=30, total=80, stack=True, stackPct=20, paid='wallet'),
       'annulee': od(4, service='taxi', total=50, status=-1), 'remboursee': od(5, service='taxi', total=20, refund={'amt': 20}), 'pourboire': od(6, service='taxi', total=22, tip=2), 'promo': od(7, service='taxi', total=15, cdisc=5)}
before = 20*.15 + 30*.15 + 20*.15 + 20*.15 + 15*.15   # code promo : ancien montant (sans la réduction) ; ancienne commande groupée : ancien montant (4,5), pas 24,9
beforeD = 20*.15 + 30*.15*.2 + 20*.15 + 20*.15 + 20*.15   # Speed Driver : ses anciens montants à lui, inchangés (jamais relevés : aucun blocage)
seed = {'private': {'drvX': {'role': 'pro', 'pro': {'fn': 'Kamal', 'ln': 'K', 'ph': '099', 'em': 'k@k.kk'}}}, 'pros': {'drvX': {'name': 'Kamal K', 'status': 'approved', 'skills': ['food', 'taxi'], 'veh': 1, 'at': 'soueida-centre', 'rad': 10, 'cashMax': 1, 'fleet': 'flX'}},
        'restos': {'resX': {'name': 'Chez Sami', 'status': 'approved', 'at': 'soueida-centre'}}, 'config': {'tarifs': {'comm': C, 'rcomm': 10}}, 'orders': OLD}
num = lambda s: [float(x.replace(',', '.')) for x in re.findall(r'\d+(?:[.,]\d+)?', re.sub(r'[\s \xa0]', '', s))]
DUEJS = """async ([ids, from]) => { const m = await import('/js/money.js'); const O = JSON.parse(localStorage.getItem('osgo-demo-db')).orders; return Object.values(O).filter(o => o.pid === 'drvX').reduce((a, o) => a + m.cashDue(o, 15, from), 0); }"""
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1280, 'height': 900}, service_workers='block'); errs = []
    s0 = ctx.new_page(); route(s0); s0.goto('http://localhost:8766/legal.html')
    s0.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr');localStorage.setItem('osgo-comm','15');localStorage.setItem('osgo-cur','USD')}", json.dumps(seed)); s0.close()
    def admin():
        A = ctx.new_page(); A.on('pageerror', lambda e: errs.append(str(e)[:200])); A.on('dialog', lambda d: d.accept()); route(A)
        A.add_init_script("sessionStorage.setItem('osgo-demo-admin','1')"); A.goto('http://localhost:8766/#gestion-be34863c'); A.wait_for_timeout(2500); A.click('[data-asec="cash"]'); A.wait_for_timeout(700); return A
    def cell(A): return [num(x.inner_text())[0] for x in [r for r in A.query_selector_all('#as-cash tr') if 'Kamal' in r.inner_text()][0].query_selector_all('td.n')[2:3]][0]
    def driver():
        D = ctx.new_page(); D.on('pageerror', lambda e: errs.append(str(e)[:200])); route(D)
        D.add_init_script("sessionStorage.setItem('osgo-demo-uid','drvX');sessionStorage.setItem('osgo-demo-user','k@k.kk');localStorage.setItem('osgo-pro',JSON.stringify({name:'Kamal K',phone:'',skills:['food','taxi'],at:'soueida-centre',rad:10,veh:1,online:false}))")
        D.goto('http://localhost:8766/?app=driver'); D.wait_for_timeout(2500)
        ban = [x.inner_text() for x in D.query_selector_all('.banner.no') if 'espèces' in x.inner_text()]; assert ban, D.inner_text('body')[:300]
        n = num(ban[0]); D.close(); return n[0] / n[1]   # limite = 1 $ : le rapport donne le montant dû en $
    A = admin(); a0 = cell(A); d0 = driver(); R = a0 / before
    assert abs(d0 - beforeD) < .02, (d0, beforeD); assert A.locator('#cgrp').is_visible(); A.locator('#cgrp').screenshot(path='/tmp/money_off.png')
    print('Avant activation : Admin', round(before, 2), '| Driver', round(d0, 2), '(anciens montants de chaque écran gardés)')
    A.click('[data-aa="c-grp"]'); A.wait_for_timeout(900)
    db = json.loads(A.evaluate("localStorage.getItem('osgo-demo-db')")); fr = db['config']['cash']['grpFrom']; assert fr >= now
    assert abs(cell(A) - a0) < 1e-6 * a0 + 1, 'l’ancien solde a changé'; assert not A.locator('[data-aa="c-grp"]').count(); A.screenshot(path='/tmp/money_on.png')
    # changer ensuite la limite d'espèces n'efface pas la date
    A.fill('#cglim', '500'); A.click('[data-aa="c-glim"]'); A.wait_for_timeout(500); assert json.loads(A.evaluate("localStorage.getItem('osgo-demo-db')"))['config']['cash']['grpFrom'] == fr; A.close()
    # une nouvelle commande groupée en espèces terminée après l'activation
    s = ctx.new_page(); route(s); s.goto('http://localhost:8766/legal.html'); db['orders']['nouvelle'] = od(9, **F, sub=50, fee=30, total=80, stack=True, stackPct=20, doneAt=fr + 1000, createdAt=fr + 500); s.evaluate("d=>localStorage.setItem('osgo-demo-db',d)", json.dumps(db))
    plus = 30 * (1 - .2 * .85); want = before + plus; wantD = beforeD + plus; calc = s.evaluate(DUEJS, [None, fr]); s.close()
    A = admin(); a1 = cell(A); d1 = driver(); print('Après une nouvelle commande groupée : attendu', round(want, 2), '| Admin', round(a1 / R, 2), '| Driver', round(d1, 2), '| formule (Fleet, relevé)', round(calc, 2))
    assert abs(a1 / R - want) < .02 and abs(d1 - wantD) < .02 and abs(calc - want) < .001
    A.screenshot(path='/tmp/money_admin.png'); w = json.loads(A.evaluate("localStorage.getItem('osgo-demo-db')")); assert not w.get('cashset') and not w.get('wallets') and all(w['orders'][k] == {**OLD[k]} for k in OLD), 'données modifiées'
    # écarts historiques : liste à part, pour vérification (groupée et code promo), jamais la nouvelle commande
    g = A.locator('#cgap'); assert '(2)' in g.locator('summary').inner_text(), g.inner_text(); g.locator('summary').click(); A.locator('#cgrp').screenshot(path='/tmp/money_gap.png')
    # suspension par le propriétaire : soldes inchangés ; une commande créée ensuite revient à l'ancien calcul, les autres gardent leur montant
    A.click('[data-aa="c-grpsw"]'); A.wait_for_timeout(700); db = json.loads(A.evaluate("localStorage.getItem('osgo-demo-db')")); c = db['config']['cash']; assert c['grpFrom'] == fr and len(c['grpSw']) == 1 and A.locator('#cgrpoff').is_visible(), c
    assert abs(cell(A) - a1) < 1, 'la suspension a changé un solde'; A.close()
    s = ctx.new_page(); route(s); s.goto('http://localhost:8766/legal.html'); sw = c['grpSw'][0]; db['orders']['apres'] = od(10, **F, sub=50, fee=30, total=80, stack=True, stackPct=20, doneAt=sw + 900, createdAt=sw + 500); s.evaluate("d=>localStorage.setItem('osgo-demo-db',d)", json.dumps(db)); s.close()
    A = admin(); a2 = cell(A); d2 = driver(); print('Suspendu, puis une commande : Admin', round(a2 / R, 2), '| Driver', round(d2, 2)); assert abs(a2 / R - want - 4.5) < .02 and abs(d2 - wantD - .9) < .02
    A.set_viewport_size({'width': 360, 'height': 740}); A.evaluate("localStorage.setItem('osgo-lang','ar')"); A.close()
    print('errs', errs); b.close(); assert not errs
print('Argent unifié OK')
