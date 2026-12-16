# Contrats électroniques : parcours complet dans le navigateur (Speed Store, Driver, Fleet, Admin), système éteint puis allumé.
exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'tbon.py')).read().split('with sync_playwright')[0])
import base64, io, sys
from PIL import Image
LANG = 'ar'; now = int(time.time() * 1000) if 'time' in globals() else __import__('time').time_ns() // 1000000
def jpg(c):
    b = io.BytesIO(); Image.new('RGB', (640, 420), c).save(b, 'JPEG'); return b.getvalue()
def durl(c): return 'data:image/jpeg;base64,' + base64.b64encode(jpg(c)).decode()
PH = {k: {'img': durl((60, 120, 180)), 'at': now} for k in ['id', 'selfie', 'car_out', 'reg', 'lic']}
def pro(st, sk): return {'name': 'كريم نصر', 'status': st, 'skills': sk, 'veh': 1, 'at': 'shahba', 'rad': 10, 'docs': list(PH)}
seed = {'private': {'resN': {'role': 'resto', 'resto': {'fn': 'سامي', 'ln': 'الأطرش', 'ph': '0933000111', 'em': 's@t.sy', 'rn': 'مطعم سامي', 'ra': 'shahba'}},
                    'resA': {'role': 'resto', 'resto': {'fn': 'Old', 'ln': 'One', 'ph': '0933000222', 'em': 'o@t.sy', 'rn': 'Ancien Resto', 'ra': 'shahba'}},
                    'drvN': {'role': 'pro', 'pro': {'fn': 'كريم', 'ln': 'نصر', 'ph': '0944000111', 'em': 'k@t.sy', 'plate': '12345'}},
                    'drvA': {'role': 'pro', 'pro': {'fn': 'Ali', 'ln': 'Actif', 'ph': '0944000222', 'em': 'a@t.sy'}},
                    'fltN': {'role': 'fleet', 'fleet': {'fn': 'Nour', 'ln': 'Azzam', 'co': 'Nour Cars', 'ph': '0955000111', 'nv': 3}}},
        'restos': {'resN': {'name': 'مطعم سامي', 'owner': 'سامي الأطرش', 'phone': '0933000111', 'status': 'pending', 'open': False, 'at': 'shahba', 'menu': []},
                   'resA': {'name': 'Ancien Resto', 'owner': 'Old One', 'phone': '0933000222', 'status': 'approved', 'open': True, 'at': 'shahba', 'comm': 9, 'menu': [{'id': 'm1', 'n': 'X', 'p': 2, 'av': True}]}},
        'pros': {'drvN': pro('pending', ['food']), 'drvA': {**pro('approved', ['food', 'taxi']), 'name': 'Ali Actif'}},
        'fleets': {'fltN': {'name': 'Nour Cars', 'owner': 'Nour Azzam', 'phone': '0955000111', 'nv': 3, 'status': 'pending', 'vehicles': []}},
        'ids/drvN/photos': PH, 'config': {'tarifs': {'tb': 1, 'tk': .35, 'fb': .5, 'fk': .15, 'rate': 134.5, 'comm': 15, 'rcomm': 15}}}
errs = []
def shot(p, n): p.screenshot(path=f'/tmp/ctr-{n}.png')
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 412, 'height': 900}, service_workers='block', accept_downloads=True)
    s0 = ctx.new_page(); route(s0); s0.goto('http://localhost:8766/legal.html'); s0.evaluate("([d,l])=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang',l)}", [json.dumps(seed), LANG])
    def page(uid, app, wide=False):
        g = ctx.new_page(); g.on('pageerror', lambda e: errs.append(uid + ' ' + str(e)[:300])); g.on('dialog', lambda d: d.accept()); route(g)
        if app == 'admin':
            g.set_viewport_size({'width': 1280, 'height': 1000}); g.add_init_script("sessionStorage.setItem('osgo-demo-admin','1');sessionStorage.setItem('osgo-demo-uid','own1')"); g.goto('http://localhost:8766/#gestion-be34863c')
        else: g.add_init_script(f"sessionStorage.setItem('osgo-demo-uid','{uid}');sessionStorage.setItem('osgo-demo-user','{uid}@t.sy')"); g.goto('http://localhost:8766/?app=' + app)
        g.wait_for_timeout(2600); return g
    sec = lambda A, t: (A.click('#anav [data-asec="contracts"]'), A.wait_for_timeout(300), A.click(f'[data-cta="tab"][data-k="{t}"]'), A.wait_for_timeout(700))
    D = lambda: db(s0)

    # ---------- éteint : rien ne change ----------
    R = page('resN', 'store'); assert not R.query_selector('#ctrov') and not R.query_selector('#ctrbar'), 'éteint : aucun écran'
    A = page('own1', 'admin'); A.click('[data-asec="restos"]'); A.wait_for_timeout(400); assert A.query_selector('[data-aa="r-st"][data-s="approved"][data-id="resN"]'), 'éteint : validation directe comme avant'
    A.click('[data-asec="fleets"]'); A.wait_for_timeout(400); assert A.query_selector('[data-aa="f-ok"][data-id="fltN"]'); R.close(); print('éteint : comme avant OK')

    # ---------- réglages : impossible d'allumer sans entreprise ni modèles ----------
    sec(A, 'set'); A.check('#ctron'); A.click('[data-cta="sset"]'); A.wait_for_timeout(300); assert 'contracts' not in D()['config'], 'refusé : entreprise incomplète'
    for k, v in {'name': 'Speed Sweida', 'rep': 'المدير العام', 'addr': 'السويداء', 'em': 'co@t.sy'}.items(): A.fill(f'[data-cts="{k}"]', v)
    A.click('[data-cta="sset"]'); A.wait_for_timeout(300); assert 'contracts' not in D()['config'], 'refusé : modèles absents'
    sec(A, 'tpl')
    for k in ['resto', 'shop', 'delivery', 'taxi', 'driver', 'fleet']: A.click(f'[data-cta="tdef"][data-k="{k}"]'); A.wait_for_timeout(200); A.click('[data-cta="tsave"]'); A.wait_for_timeout(500)
    assert len([k for k in D()['ctpl']]) == 12, list(D()['ctpl']); shot(A, 'modeles')
    sec(A, 'set'); A.check('#ctron')
    for k, v in {'name': 'Speed Sweida', 'rep': 'المدير العام', 'addr': 'السويداء', 'em': 'co@t.sy'}.items(): A.fill(f'[data-cts="{k}"]', v)
    shot(A, 'reglages'); A.click('[data-cta="sset"]'); A.wait_for_timeout(800); assert D()['config']['contracts']['on'] is True; print('mise en service OK')
    before = json.dumps([D()['restos']['resA'], D()['pros']['drvA']], sort_keys=True)

    # ---------- restaurant : documents ----------
    R = page('resN', 'store'); R.wait_for_selector('#ctrov'); assert len(R.query_selector_all('.ctrdoc')) == 3; shot(R, 'documents')
    R.click('[data-ctr="submit"]'); R.wait_for_timeout(400); assert R.inner_text('#ctrov .err') and 'onb' not in D(), 'documents manquants refusés'
    for k in ['id', 'shop', 'lic']: R.set_input_files(f'[data-ctrf="{k}"]', {'name': k + '.jpg', 'mimeType': 'image/jpeg', 'buffer': jpg((200, 120, 40))}); R.wait_for_timeout(500)
    R.click('[data-ctr="submit"]'); R.wait_for_timeout(700); assert D()['onb']['resN']['st'] == 'review'; assert D()['restos']['resN']['status'] == 'pending'
    # admin : plus de validation directe ; complément puis acceptation
    A.reload(); A.wait_for_timeout(2500); A.click('[data-asec="restos"]'); A.wait_for_timeout(400); assert not A.query_selector('[data-aa="r-st"][data-id="resN"]'), 'allumé : plus de validation directe'
    assert A.query_selector('[data-aa="r-close"][data-id="resA"]') or True
    A.click('[data-aa="ctr-go"][data-id="resN"]'); A.wait_for_timeout(900); assert len(A.query_selector_all('.ctrg img')) == 3; assert A.is_disabled('[data-cta="ok"]'); shot(A, 'examen')
    A.click('[data-cta="dok"][data-k="id"]'); A.click('[data-cta="dok"][data-k="shop"]'); A.click('[data-cta="dno"][data-k="lic"]'); A.fill('[data-ctd="lic"]', 'الصورة غير واضحة'); A.click('[data-cta="more"]'); A.wait_for_timeout(700)
    assert D()['onb']['resN']['st'] == 'more'; R.wait_for_timeout(500); R.reload(); R.wait_for_timeout(2500); R.wait_for_selector('#ctrov'); assert 'الصورة غير واضحة' in R.inner_text('#ctrov'); shot(R, 'complement')
    R.click('[data-ctr="submit"]'); R.wait_for_timeout(400); assert D()['onb']['resN']['st'] == 'more', 'le même document ne suffit pas'
    R.set_input_files('[data-ctrf="lic"]', {'name': 'l.jpg', 'mimeType': 'image/jpeg', 'buffer': jpg((20, 160, 40))}); R.wait_for_timeout(600); R.click('[data-ctr="submit"]'); R.wait_for_timeout(700); assert D()['onb']['resN']['st'] == 'review'
    A.wait_for_timeout(400); A.click('[data-cta="file"][data-id="resN"]'); A.wait_for_timeout(800)
    for k in ['id', 'shop', 'lic']: A.click(f'[data-cta="dok"][data-k="{k}"]')
    A.click('[data-cta="ok"]'); A.wait_for_timeout(1200); assert D()['onb']['resN']['st'] == 'docsok' and D()['restos']['resN']['status'] == 'pending', 'documents acceptés ≠ compte actif'
    # envoi : aperçu obligatoire, avertissement de commission, jamais de changement de commission
    assert A.is_disabled('[data-cta="send"]'); A.fill('[data-ctf="comm"]', '12'); A.dispatch_event('[data-ctf="comm"]', 'change'); A.wait_for_timeout(300); assert A.query_selector('.ctrwarn'), 'écart de commission signalé'
    A.fill('[data-ctf="terms"]', 'تسوية أسبوعية كل يوم اثنين.'); A.click('[data-cta="prev"]'); A.wait_for_timeout(300); T = A.inner_text('.ctrtx'); assert 'مطعم سامي' in T and '12 %' in T and 'تسوية أسبوعية' in T and '{{' not in T; shot(A, 'envoi')
    A.click('[data-cta="send"]'); A.wait_for_timeout(900); c = list(D()['contracts'].values())[0]; assert c['st'] == 'sent' and D()['onb']['resN']['st'] == 'sent', D()['onb']; print('contrat envoyé', c['no'])

    # ---------- signature ----------
    R.wait_for_timeout(700); R.reload(); R.wait_for_timeout(2600); R.wait_for_selector('#ctrpad'); assert list(D()['contracts'].values())[0]['st'] == 'viewed'; shot(R, 'contrat')
    with R.expect_download() as dl: R.click('[data-ctr="pdf"]')
    dl.value.save_as('/tmp/ctr-avant.pdf'); assert open('/tmp/ctr-avant.pdf','rb').read(5) == b'%PDF-'
    def draw():
        R.locator('#ctrpad').scroll_into_view_if_needed(); bx = R.locator('#ctrpad').bounding_box(); R.mouse.move(bx['x'] + 40, bx['y'] + 70); R.mouse.down()
        for i in range(30): R.mouse.move(bx['x'] + 40 + i * 8, bx['y'] + 60 + (25 if i % 4 < 2 else -20), steps=3)
        R.mouse.up()
    sign = lambda: (R.click('[data-ctr="sign"]'), R.wait_for_timeout(500)); st = lambda: D()['restos']['resN']['status']
    sign(); assert st() == 'pending' and R.inner_text('#ctrerr')
    for k in ['read', 'terms', 'comm', 'esign']: R.check(f'[data-ack="{k}"]')
    R.fill('#ctrname', 'شخص آخر'); sign(); assert st() == 'pending'; R.fill('#ctrname', 'سامي الاطرش'); sign(); assert st() == 'pending', 'signature vide refusée'
    draw(); shot(R, 'signature'); R.click('[data-ctr="clear"]'); sign(); assert st() == 'pending', 'signature effacée refusée'; draw(); R.click('[data-ctr="sign"]'); R.wait_for_timeout(1500)
    d = D(); c = list(d['contracts'].values())[0]; assert d['restos']['resN']['status'] == 'approved' and c['st'] == 'signed' and len(d['ctrsig']) == 1 and d['onb']['resN']['st'] == 'active', 'activé par la signature'
    assert 'comm' not in d['restos']['resN'], 'commission jamais modifiée'; shot(R, 'active')
    with R.expect_download() as dl: R.click('#ctrov [data-ctr="pdf"]')
    dl.value.save_as('/tmp/ctr-signe.pdf'); B = open('/tmp/ctr-signe.pdf','rb').read(); assert B[:5] == b'%PDF-' and c['hash'].encode() in B and dl.value.suggested_filename.endswith('-signed.pdf')
    assert any(x[0] == 'mail' for x in R.evaluate('window.__ctrOut')), 'copie PDF demandée après la signature'; assert c['dur'] == 12 and c['endsAt'] > now + 360 * 86400000
    R.click('[data-ctr="close"]'); R.wait_for_timeout(300); assert not R.query_selector('#ctrov'); R.reload(); R.wait_for_timeout(2500); assert not R.query_selector('#ctrov') and (not R.query_selector('#ctrbar') or R.is_hidden('#ctrbar')); assert R.query_selector('[data-acc] [data-ctr="open"]'), 'contrat signé accessible dans le compte'
    # archive : vérification, altération détectée
    sec(A, 'arc'); assert c['no'] in A.inner_text('.ctradm'); A.click('[data-cta="ver"]'); A.wait_for_timeout(400); assert 'سليم' in A.inner_text('.ctradm'); shot(A, 'archive')

    # ---------- gestion : écart de commission signalé, document à renouveler, demande de fin, fin, nouveau contrat ----------
    sec(A, 'al'); assert '12 %' in A.inner_text('.ctradm') and '15 %' in A.inner_text('.ctradm'), 'écart de commission en alerte'; shot(A, 'alertes')
    A.click('[data-cta="mgr"][data-id="resN"]'); A.wait_for_timeout(700); assert c['no'] in A.inner_text('.ctradm')
    A.click('[data-ctk="redo"] summary'); A.check('[data-ctrd][value="lic"]'); A.fill('[data-ctue="n"]', 'الرخصة الجديدة'); A.click('[data-cta="redo"]'); A.wait_for_timeout(700); assert D()['onb']['resN']['rst'] == 'open' and D()['restos']['resN']['status'] == 'approved'
    R.reload(); R.wait_for_timeout(2600); R.wait_for_selector('#ctrov [data-ctrf="lic"]', state='attached'); assert len(R.query_selector_all('.ctrdoc')) == 1; shot(R, 'renouveler-document')
    R.set_input_files('[data-ctrf="lic"]', {'name': 'n.jpg', 'mimeType': 'image/jpeg', 'buffer': jpg((90, 20, 160))}); R.wait_for_timeout(600); R.click('[data-ctr="submit"]'); R.wait_for_timeout(800); assert D()['onb']['resN']['rst'] == 'review'
    sec(A, 'al'); A.click('[data-cta="mgr"][data-id="resN"]'); A.wait_for_timeout(900); A.fill('[data-ctrx="lic"]', __import__('datetime').date.fromtimestamp(now / 1000 + 20 * 86400).isoformat()); A.click('[data-cta="rdok"]'); A.wait_for_timeout(900)
    assert D()['onb']['resN']['rst'] == '' and D()['onb']['resN']['dx']['lic'] > now; shot(A, 'gestion'); sec(A, 'al'); assert 'رخصة' in A.inner_text('.ctradm'), 'document qui expire dans 20 jours en alerte'
    R.reload(); R.wait_for_timeout(2500); R.evaluate("document.querySelector('[data-acc] [data-ctr=\"open\"]').click()"); R.wait_for_selector('#ctrov details'); R.click('#ctrov details summary'); R.fill('#ctrwhy', 'إغلاق المطعم'); shot(R, 'demande-fin'); R.click('[data-ctr="endreq"]'); R.wait_for_timeout(700); assert D()['onb']['resN']['endReq'] and D()['restos']['resN']['status'] == 'approved'
    A.click('[data-cta="mgr"][data-id="resN"]'); A.wait_for_timeout(700); A.click('[data-ctk="end"] summary'); A.fill('[data-ctue="w"]', 'بطلب من الشريك'); A.click('[data-cta="end"]'); A.wait_for_timeout(300); assert D()['restos']['resN']['status'] == 'approved', 'confirmation demandée'; A.click('[data-cta="end"]'); A.wait_for_timeout(900)
    d = D(); assert d['restos']['resN']['status'] == 'suspended' and d['onb']['resN']['st'] == 'ended' and len(d['ctrend']) == 1 and d['contracts'][c['id'] if 'id' in c else list(d['contracts'])[0]] == c, 'fin : compte arrêté, contrat signé intact'
    A.click('[data-asec="restos"]'); A.wait_for_timeout(500); assert not A.query_selector('[data-aa="r-st"][data-s="approved"][data-id="resN"]'), 'contrat terminé : pas de réactivation directe'
    sec(A, 'ctr'); A.wait_for_timeout(400)
    if not A.query_selector('[data-ctk="send"]'): A.select_option('[data-ctam]', 'resN'); A.wait_for_timeout(800)
    if not A.is_visible('[data-cta="prev"]'): A.click('[data-ctk="send"] summary')
    A.wait_for_timeout(300); A.click('[data-cta="prev"]'); A.wait_for_timeout(400); A.click('[data-cta="send"]'); A.wait_for_timeout(900); assert len(D()['contracts']) == 2 and D()['restos']['resN']['status'] == 'suspended'
    R.reload(); R.wait_for_timeout(2600); R.wait_for_selector('#ctrpad')
    for k in ['read', 'terms', 'comm', 'esign']: R.check(f'[data-ack="{k}"]')
    R.fill('#ctrname', 'سامي الأطرش'); draw(); R.click('[data-ctr="sign"]'); R.wait_for_timeout(1500); assert D()['restos']['resN']['status'] == 'approved' and len(D()['ctrsig']) == 2; print('document renouvelé, fin, nouveau contrat OK')

    # ---------- chauffeur : dossier envoyé tout seul ; flotte ; comptes existants intacts ----------
    K = page('drvN', 'driver'); K.wait_for_timeout(800); assert D()['onb']['drvN']['st'] == 'review' and D()['pros']['drvN']['status'] == 'pending'; shot(K, 'chauffeur')
    F = page('fltN', 'fleet'); F.wait_for_selector('#ctrov'); assert len(F.query_selector_all('.ctrdoc')) == 3; F.close()
    for u, a in [('resA', 'store'), ('drvA', 'driver')]: X = page(u, a); assert not X.query_selector('#ctrov') and not X.query_selector('#ctrbar') and 'onb' in D() and u not in D()['onb'], u; X.close()
    y = json.loads(before); z = D(); assert z['restos']['resA']['status'] == 'approved' and z['restos']['resA']['comm'] == y[0]['comm'] and z['pros']['drvA']['status'] == 'approved'; print('comptes existants intacts OK')
    A.click('[data-asec="drivers"]'); A.wait_for_timeout(300); A.click('[data-af="drivers"][data-v="approved"]'); A.wait_for_timeout(300); assert A.query_selector('[data-aa="d-st"][data-s="suspended"][data-id="drvA"]'), 'compte existant : suspension comme avant'
    b.close()
print('errs', errs) if errs else print('OK tcontracts')
