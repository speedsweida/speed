# Tarifs, commissions et réglages sensibles : un membre de l'équipe qui a TOUS les droits les consulte sans pouvoir les modifier ; le propriétaire modifie.
import os; exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'tbon.py')).read().split('with sync_playwright')[0])
P = {k: True for k in ['orders', 'drivers', 'restos', 'clients', 'finance', 'settings', 'marketing', 'support', 'audit', 'tech']}
now = int(time.time() * 1000)
seed = {'admins': {'emp': {'role': 'staff', 'name': 'Employé', 'active': True, 'perms': P}, 'owner1': {'role': 'owner', 'name': 'Propriétaire', 'active': True}}, 'config': {'tarifs': {'comm': 15, 'rcomm': 12, 'tb': 1, 'cur': 'SYP', 'rate': 134.5}, 'cash': {'cashMax': 30}},
  'restos': {'r1': {'name': 'Chez Sami', 'status': 'approved', 'open': True, 'at': 'soueida-centre', 'comm': 9}}, 'pros': {'d1': {'name': 'Kamal K', 'status': 'approved', 'skills': ['taxi'], 'at': 'soueida-centre'}},
  'orders': {'o1': {'service': 'taxi', 'status': 3, 'pid': 'd1', 'pname': 'Kamal K', 'cid': 'c', 'total': 4, 'from': 'soueida-centre', 'to': 'shahba', 'createdAt': now - 9e6, 'doneAt': now - 8e6, 'no': '1'}}}
errs = []
with sync_playwright() as p:
    b = p.chromium.launch()
    for uid, own in (('emp', False), ('owner1', True)):
        c = b.new_context(viewport={'width': 1280, 'height': 900}, service_workers='block'); s = c.new_page(); s.goto('http://localhost:8766/legal.html'); s.evaluate("d=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','ar')}", json.dumps(seed)); s.close()
        A = c.new_page(); A.on('pageerror', lambda e: errs.append(str(e)[:200])); A.on('dialog', lambda d: d.accept()); route(A); A.add_init_script(f"sessionStorage.setItem('osgo-demo-admin','1');sessionStorage.setItem('osgo-demo-uid','{uid}');window.__demoOwner='owner1'")
        A.goto('http://localhost:8766/#gestion-be34863c'); A.wait_for_timeout(2300); go = lambda s: (A.click(f'#anav [data-asec="{s}"]'), A.wait_for_timeout(500)); cfg = lambda: db(A)['config']
        go('settings'); sens = '#comm,#rcomm,#stackp,#cur,#rate,[data-c],#wfree,#snp,#szn,#ssave,#bonTi,#bonSave,[data-sc],#scqr,#blk'
        st = A.eval_on_selector_all(f'#as-settings :is({sens})', 'l=>l.map(x=>x.disabled)'); assert len(st) > 15 and all(x == (not own) for x in st), (uid, st)
        assert A.input_value('#comm') == '15', 'valeur toujours visible'
        assert not A.is_disabled('#acgo') and not A.is_disabled('#ango'), 'codes promo et annonces : inchangés pour l’équipe'
        if own: A.fill('#comm', '16'); A.wait_for_timeout(400); assert cfg()['tarifs']['comm'] == 16 and [x['v'] for x in cfg()['tarifs']['commH']] == [15, 16], cfg()['tarifs'].get('commH')
        go('cities'); st = A.eval_on_selector_all('#as-cities input[data-cty]', 'l=>l.map(x=>x.disabled)'); assert st and all(x == (not own) for x in st), uid
        go('cash'); assert (A.query_selector('[data-aa="c-glim"]') is not None) == own and (A.query_selector('[data-clim]') is not None) == own and (A.query_selector('[data-aa="c-grp"]') is not None) == own, uid
        go('restos'); A.click('[data-af="restos"][data-v="approved"]'); A.wait_for_timeout(400); x = A.query_selector('[data-rcm="r1"]'); assert x and x.is_disabled() == (not own) and x.input_value() == '9', uid
        if own: A.fill('[data-rcm="r1"]', '8'); A.press('[data-rcm="r1"]', 'Tab'); A.wait_for_timeout(400); x1 = db(A)['restos']['r1']; assert x1['comm'] == 8 and [h['v'] for h in x1['commH']] == [9, 8], x1
        go('dispatch'); m = A.query_selector('#as-dispatch [data-dpf="mode"]'); assert m and m.is_disabled() == (not own), 'Smart Dispatch'; assert A.is_checked('[data-dpf="auto"]') and A.is_disabled('[data-dpf="auto"]') == (not own), 'attribution automatique cochée sans réglage enregistré'
        if not own: assert cfg()['tarifs'] == seed['config']['tarifs'] and cfg()['cash'] == seed['config']['cash']
        c.close()
    b.close()
print('errs', errs); assert not errs; print('OK tprix')
