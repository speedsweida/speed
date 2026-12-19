# Règlement hebdomadaire des chauffeurs (données fictives, mode démonstration ; calcul fait par le VRAI code du serveur, tests/sim/drvseed.mjs) :
# Speed Driver (montant dû, date, compte Sham Cash, relevé PDF), Speed Admin (droits séparés, approbation, virement, double appui, deux écrans,
# n° déjà utilisé, versement d'espèces entre-temps, coupure, compensation, ancienne demande de retrait), Speed Fleet. Aucun virement réel.
exec(open('/tmp/tbon.py').read().split('with sync_playwright')[0])
import os, json, subprocess
SH = os.environ.get('SHOTS')
seed = subprocess.run(['node', 'tests/sim/drvseed.mjs'], capture_output=True, text=True, check=True, cwd=os.environ.get('REPO') or os.getcwd()).stdout
errs = []
with sync_playwright() as p:
    b = p.chromium.launch()
    def world(w, h, s=1):
        c = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=s, service_workers='block', accept_downloads=True)
        g = c.new_page(); route(g); g.goto('http://localhost:8766/legal.html'); g.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','ar')}", seed); g.close(); return c
    def app(c, uid, url, admin=False, staff=None, lang=None):
        g = c.new_page(); g.on('pageerror', lambda e: errs.append(uid + ' ' + str(e)[:200])); route(g)
        g.add_init_script("sessionStorage.setItem('osgo-demo-uid','%s');sessionStorage.setItem('osgo-demo-user','%s@t');%s" % (uid, uid, "sessionStorage.setItem('osgo-demo-admin','1');" if admin else ''))
        if staff: g.add_init_script("window.__demoOwner='boss'")
        g.goto('http://localhost:8766/' + url); g.wait_for_timeout(2600); return g
    def shot(g, n, full=False):
        if SH: g.screenshot(path=f'{SH}/{n}.png', full_page=full)
    # ================= Speed Driver =================
    c = world(390, 844, 2); D = app(c, 'drv1', '?app=driver')
    D.evaluate("localStorage.setItem('osgo-pro',JSON.stringify({name:'كمال نصر',phone:'',skills:['food','taxi'],at:'soueida-centre',rad:10,veh:2,online:false}))"); D.reload(); D.wait_for_timeout(2600)
    page = lambda g, i: (g.evaluate("document.querySelector('#v-pro .tabs [data-t=p-map]').click()"), g.wait_for_timeout(300), g.click('#phmb'), g.wait_for_timeout(400), g.click('#pdrawer [data-pd="%s"]' % i), g.wait_for_timeout(700))
    page(D, 'p-earn'); T = D.inner_text('#pwal'); SD = db(D)['dset']; S1 = next(x for x in SD.values() if x['uid'] == 'drv1')
    assert 'المستحق لك' in T and 'الدفعة القادمة' in T and 'تكسي' in T and 'توصيل الطعام' in T and 'قيد المراجعة' in T, T
    assert D.query_selector('#pwal .dsdue small').inner_text().strip() == '$%.2f' % (S1['payC'] / 100), 'montant dû'
    assert not D.query_selector('#wdamt') and 'طلبات السحب القديمة' in T; shot(D, 'd_earn', True)
    # compte Sham Cash dans le profil
    page(D, 'p-prof'); assert 'a7f39c21e5b84d60' in D.inner_text('#ppay'); shot(D, 'd_prof')
    D.on('dialog', lambda d: d.accept())
    D.click('#ppay [data-ds="accedit"]'); D.fill('#dsan', '12'); D.click('#ppay [data-ds="accsave"]'); D.wait_for_timeout(300); assert 'رقم حساب صحيحاً' in D.inner_text('#dsam')
    D.fill('#dsan', 'b8e1 77c0 4d2a'); D.fill('#dsah', 'كمال نصر'); D.click('#ppay [data-ds="accsave"]'); D.wait_for_timeout(500)
    X = db(D); assert X['payacc']['drv1']['acc'] == 'b8e177c04d2a' and X['payacc']['drv1']['n'] == 2 and X['payacclog']['drv1_2']['acc'] == 'b8e177c04d2a', 'compte enregistré avec son historique'
    # ================= Speed Admin : droits séparés =================
    A = app(c, 'boss', '#gestion-be34863c', admin=True); dlg = []; ans = {'ok': True, 'txt': 'motif test'}
    A.on('dialog', lambda d: (dlg.append(d.message), d.accept(ans['txt']) if d.type == 'prompt' and ans['ok'] else d.accept() if ans['ok'] else d.dismiss()))
    A.set_viewport_size({'width': 1180, 'height': 900}); A.click('[data-asec="drvpay"]'); A.wait_for_timeout(700); F = '#as-drvpay '
    assert len(A.query_selector_all(F + '.dsad')) == 5, A.inner_text(F); shot(A, 'a_list')
    ids = {v['uid']: k for k, v in db(A)['dset'].items()}; sel = lambda a, u: F + f'[data-ds="{a}"][data-id="{ids[u]}"]'; st = lambda u: db(A)['dset'][ids[u]]
    tap = lambda g, a, u, w=700: (g.click(sel(a, u)), g.wait_for_timeout(w))
    def staff(uid, perms):
        A.evaluate("([u,p])=>{const k='osgo-demo-db',d=JSON.parse(localStorage.getItem(k));d.admins=d.admins||{};d.admins[u]={role:'staff',active:true,name:u,perms:Object.fromEntries(p.map(x=>[x,true]))};localStorage.setItem(k,JSON.stringify(d))}", [uid, perms])
        g = app(c, uid, '#gestion-be34863c', admin=True, staff=True); g.on('dialog', lambda d: d.accept()); g.set_viewport_size({'width': 1180, 'height': 900}); return g
    OK = staff('okk', ['setok']); OK.click('[data-asec="drvpay"]'); OK.wait_for_timeout(500); tap(OK, 'open', 'drv1'); assert OK.query_selector(sel('validated', 'drv1')), 'approbateur'
    assert not OK.query_selector(F + '[data-ds="sw"]'), 'interrupteur : propriétaire seulement'
    FN = staff('fin', ['finance']); FN.click('[data-asec="drvpay"]'); FN.wait_for_timeout(500); tap(FN, 'open', 'drv1'); assert not FN.query_selector(sel('validated', 'drv1')) and FN.query_selector(sel('pdf', 'drv1')), 'finance : lecture seulement'; FN.close()
    NO = staff('non', ['orders']); assert not NO.query_selector('[data-asec="drvpay"]'), 'sans droit : rubrique absente'; NO.close()
    # prime avec motif, puis approbation
    tap(A, 'open', 'drv1'); shot(A, 'a_open', True); p0 = st('drv1')['payC']; tap(A, 'adjf', 'drv1', 300); A.fill(F + '[data-dsf="adjAmt"]', '-999'); A.fill(F + '[data-dsf="adjWhy"]', 'خصم'); tap(A, 'adj', 'drv1'); assert st('drv1')['payC'] == p0, 'jamais négatif'
    A.fill(F + '[data-dsf="adjAmt"]', '1,50'); A.fill(F + '[data-dsf="adjWhy"]', 'مكافأة الأسبوع'); tap(A, 'adj', 'drv1'); assert st('drv1')['payC'] == p0 + 150 and st('drv1')['adj'][0]['why'] == 'مكافأة الأسبوع', st('drv1')
    tap(OK, 'validated', 'drv1'); z = st('drv1'); assert z['status'] == 'validated' and z['payTo']['acc'] == 'b8e177c04d2a' and z['okBy'] == 'okk', z; assert not OK.query_selector(sel('payf', 'drv1')), 'l’approbateur ne paie pas'
    # payeur : deux écrans ouverts sur le même règlement
    PY = staff('pay', ['setpay']); PY.click('[data-asec="drvpay"]'); PY.wait_for_timeout(500); tap(PY, 'open', 'drv1'); assert not PY.query_selector(sel('pending', 'drv1')); tap(PY, 'payf', 'drv1', 300)
    tap(PY, 'paid', 'drv1'); assert 'رقم الحوالة (4' in PY.inner_text(F) and st('drv1')['status'] == 'validated', 'n° de virement obligatoire'
    # coupure d'internet : rien n'est enregistré, message clair
    PY.fill('#dsref', 'SC-556677'); c.set_offline(True); tap(PY, 'paid', 'drv1'); assert 'لا يوجد إنترنت' in PY.inner_text(F) and st('drv1')['status'] == 'validated'; c.set_offline(False); PY.wait_for_timeout(300)
    W0 = db(A)['wallets']['drv1']['bal']; z = st('drv1'); shot(PY, 'a_pay', True)
    PY.evaluate("s=>{const b=document.querySelector(s);b.click();b.click();b.click()}", sel('paid', 'drv1')); PY.wait_for_timeout(1200); X = db(A); z = X['dset'][ids['drv1']]
    assert z['status'] == 'paid' and z['payRef'] == 'SC-556677' and z['paidC'] == p0 + 150 and z['payBy'] == 'pay' and len(z['fp']) == 64 and z['ouid'] == '', z
    assert X['wallets']['drv1']['bal'] == W0 - z['shareC'], 'le solde baisse du montant payé, la semaine en cours reste'
    assert X['cashset']['dst_' + ids['drv1']]['amt'] == z['offC'] / 100 and X['dsref']['sc556677']['set'] == ids['drv1'] and X['dsfl'][ids['drv1'] + '_fl1']['st'] == 'paid'
    L = [v for v in X['dsetlog'].values() if v['set'] == ids['drv1']]; assert len(L) == 4 and [v['act'] for v in sorted(L, key=lambda v: v['rev'])] == ['gen', 'adj', 'validated', 'paid'], L
    # même n° de virement pour un autre chauffeur
    tap(A, 'open', 'drv2'); assert 'غيّر السائق حسابه' in A.inner_text(F); tap(A, 'validated', 'drv2'); tap(A, 'payf', 'drv2', 300); A.fill('#dsref', 'sc 556677'); tap(A, 'paid', 'drv2'); assert 'مسجّل مسبقاً' in A.inner_text(F) and st('drv2')['status'] == 'validated'
    ans['ok'] = False; A.fill('#dsref', 'SC-900100'); tap(A, 'paid', 'drv2'); assert st('drv2')['status'] == 'validated', 'annuler = rien'; ans['ok'] = True; tap(A, 'paid', 'drv2'); assert st('drv2')['status'] == 'paid' and db(A)['wallets']['drv2']['bal'] == 0
    # chauffeur avec plus de dette que de solde : compensation sans virement
    tap(A, 'open', 'drv3'); tap(A, 'validated', 'drv3'); tap(A, 'payf', 'drv3', 300); tap(A, 'paid', 'drv3'); z = st('drv3'); assert z['status'] == 'paid' and z['payMode'] == 'none' and z['paidC'] == 0 and db(A)['cashset']['dst_' + ids['drv3']]['amt'] == 1.28, z
    # le chauffeur a versé des espèces entre le calcul et l'approbation : déduction revue, nouvelle vérification
    z = st('drv4'); A.evaluate("()=>{const k='osgo-demo-db',d=JSON.parse(localStorage.getItem(k));d.cashset.v9={who:'drv4',kind:'d',amt:0.1,at:Date.now(),by:'x'};localStorage.setItem(k,JSON.stringify(d))}")
    tap(A, 'open', 'drv4'); tap(A, 'validated', 'drv4'); z2 = st('drv4'); assert z2['status'] == 'pending' and z2['offC'] == z['offC'] - 10 and z2['payC'] == z['payC'] + 10 and 'حُدّث الخصم' in A.inner_text(F), z2
    assert 'لم يضف السائق حساب' in A.inner_text(F); tap(A, 'validated', 'drv4'); assert st('drv4')['payTo'] is None; tap(A, 'dispute', 'drv4'); assert st('drv4')['status'] == 'dispute' and st('drv4')['why'] == 'motif test'; tap(A, 'pending', 'drv4'); assert st('drv4')['status'] == 'pending'
    # ancienne demande de retrait : reprise dans le règlement, plus de bouton à part, payée une seule fois
    A.click('[data-asec="finance"]'); A.wait_for_timeout(600); assert not A.query_selector('#as-finance [data-aa="wd-done"]') and 'ضمن تسوية السائق' in A.inner_text('#as-finance'); A.click('[data-asec="drvpay"]'); A.wait_for_timeout(500)
    tap(A, 'open', 'drv5'); tap(A, 'validated', 'drv5'); tap(A, 'payf', 'drv5', 300); A.fill('#dsref', 'SC-31337'); tap(A, 'paid', 'drv5'); X = db(A); assert st('drv5')['paidC'] == 2050 and X['wd']['wOld']['status'] == 'done' and X['wallets']['drv5']['bal'] == 0, X['wd']
    A.select_option(F + 'select[data-dsf="wk"]', index=1); A.wait_for_timeout(500); assert len(A.query_selector_all(F + '.ds-paid')) == 4, A.inner_text(F); shot(A, 'a_hist')
    # ================= le chauffeur voit le paiement ; PDF =================
    D.reload(); D.wait_for_timeout(2600); page(D, 'p-earn'); T = D.inner_text('#pwal'); assert 'مدفوع' in T and 'SC-556677' in T and 'لا يوجد مبلغ بانتظار الدفع' in T, T; shot(D, 'd_paid', True)
    with D.expect_download(timeout=40000) as dl: D.click('#pwal [data-ds="pdf"]')
    f = '/tmp/dset.pdf'; dl.value.save_as(f); P0 = D.evaluate("window.__lastDsPdf"); assert os.path.getsize(f) > 20000 and P0['real'] == P0['pages'] == 2 and 'SC-556677' in P0['text'] and 'مدفوع' in P0['text'] and 'b8e177c04d2a' in P0['text'], P0['pages']
    # ================= flotte =================
    G = app(c, 'fl1', '?app=fleet'); G.evaluate("()=>{const k='osgo-demo-db',d=JSON.parse(localStorage.getItem(k));localStorage.setItem(k,JSON.stringify(d))}"); G.wait_for_timeout(500)
    G.evaluate("()=>{const b=[...document.querySelectorAll('[data-fl=\"tab\"],[data-ftab],[data-flt]')];return b.length}")
    bt = G.query_selector('[data-ft="5"]') or G.query_selector('[data-fl="tab"][data-v="5"]') or G.query_selector('[data-v="5"]'); assert bt, G.inner_html('#v-fleet')[:1500]; bt.click(); G.wait_for_timeout(1200)
    T = G.inner_text('#dsfl'); assert 'كمال نصر' in T and 'مدفوع' in T and 'b8e177c04d2a' not in G.inner_text('body') and 'رامي' not in T, T; shot(G, 'f_fleet', True)
    # ================= bénéficiaire : la flotte demande, le chauffeur accepte, puis arrête =================
    G.on('dialog', lambda d: d.accept()); G.click('#dsfl [data-ds="pye"][data-u="drv1"]'); G.wait_for_timeout(700); assert db(G)['dpayee']['drv1']['st'] == 'ask' and 'بانتظار موافقة السائق' in G.inner_text('#dsfl'); shot(G, 'f_payee', True)
    D.reload(); D.wait_for_timeout(2600); page(D, 'p-earn'); D.click('#pwal [data-ds="pye"][data-k="ok"]'); D.wait_for_timeout(700); assert db(D)['dpayee']['drv1']['st'] == 'ok' and 'تُحوَّل إلى الأسطول' in D.inner_text('#pwal'); shot(D, 'd_payee', True)
    D.click('#pwal [data-ds="pye"][data-k="no"]'); D.wait_for_timeout(600); X = db(D); assert X['dpayee']['drv1']['st'] == 'no' and len(X['dpayeelog']) == 3, 'arrêt possible à tout moment, historique gardé'
    # ================= paiement confirmé par erreur : deux personnes, original intact, nouveau relevé =================
    wk = str(db(A)['dset'][ids['drv1']]['wk']); orig = json.dumps(db(A)['dset'][ids['drv1']], sort_keys=True)
    def hist(g):
        g.bring_to_front(); g.select_option(F + 'select[data-dsf="wk"]', wk); g.wait_for_timeout(600)
        if not g.query_selector(sel('pdf', 'drv1')): tap(g, 'open', 'drv1')
    hist(PY); tap(PY, 'revf', 'drv1', 300); PY.fill(F + '[data-dsf="rvWhy"]', 'x'); tap(PY, 'rev', 'drv1'); assert not db(A).get('dsrev'), 'motif obligatoire'
    W0 = db(A)['wallets']['drv1']['bal']; PY.fill(F + '[data-dsf="rvWhy"]', 'لم تُرسل الحوالة فعلياً'); tap(PY, 'rev', 'drv1'); Q = list(db(A)['dsrev'].values()); assert len(Q) == 1 and Q[0]['st'] == 'ask' and db(A)['wallets']['drv1']['bal'] == W0, Q; shot(PY, 'a_rev_ask', True)
    assert not PY.query_selector(F + '[data-ds="revok"]') and 'شخص آخر' in PY.inner_text(F), 'le demandeur ne peut pas accepter'
    OK.bring_to_front(); OK.wait_for_timeout(500); shot(OK, 'a_rev_ok', True); OK.click(F + '[data-ds="revok"]'); OK.wait_for_timeout(1000); X = db(A); R = X['dset'][ids['drv1'] + '_r1']; z = X['dset'][ids['drv1']]
    assert json.dumps(z, sort_keys=True) == orig, 'le paiement d’origine ne change jamais'; assert R['status'] == 'pending' and R['payC'] == z['paidC'] and R['no'] == z['no'] + '-R1' and X['wallets']['drv1']['bal'] == W0 + z['shareC'], R
    assert X['dsrev'][ids['drv1'] + '_1']['okBy'] == 'okk' and (not z['offC'] or X['cashset']['rv_dst_' + ids['drv1']]['amt'] == -z['offC'] / 100)
    ids['drv1'] += '_r1'; OK.select_option(F + 'select[data-dsf="wk"]', ''); OK.wait_for_timeout(500); tap(OK, 'open', 'drv1'); shot(OK, 'a_rev_new', True); tap(OK, 'validated', 'drv1'); assert st('drv1')['status'] == 'validated'
    PY.bring_to_front(); PY.select_option(F + 'select[data-dsf="wk"]', ''); PY.wait_for_timeout(500); tap(PY, 'open', 'drv1'); tap(PY, 'payf', 'drv1', 300); PY.fill('#dsref', 'SC-556677'); tap(PY, 'paid', 'drv1', 1200); z = st('drv1'); assert z['status'] == 'paid' and z['payRef'] == 'SC-556677' and db(A)['wallets']['drv1']['bal'] == W0, 'payé une seule fois, même n° réutilisable après correction'
    D.bring_to_front(); D.reload(); D.wait_for_timeout(2600); page(D, 'p-earn'); T = D.inner_text('#pwal'); assert '-R1' in T, T; shot(D, 'd_rev', True)
    # ================= trop versé : la différence devient une dette, après l'accord d'une 2e personne =================
    tap_ = ids['drv5']; hist(OK); OK.click(F + f'[data-ds="open"][data-id="{tap_}"]'); OK.wait_for_timeout(500); z = st('drv5'); tap(OK, 'revf', 'drv5', 300); OK.fill(F + '[data-dsf="rvWhy"]', 'حوّلنا مبلغاً أكبر'); OK.fill(F + '[data-dsf="rvAmt"]', '%.2f' % (z['paidC'] / 100)); tap(OK, 'rev', 'drv5'); assert len(db(A)['dsrev']) == 1, 'même montant refusé'
    OK.fill(F + '[data-dsf="rvAmt"]', '%.2f' % (z['paidC'] / 100 + 3)); tap(OK, 'rev', 'drv5'); assert len(db(A)['dsrev']) == 2; W0 = db(A)['wallets']['drv5']['bal']; PY.bring_to_front(); PY.wait_for_timeout(500); shot(PY, 'a_over_ok', True); PY.click(F + '[data-ds="revok"]'); PY.wait_for_timeout(900); X = db(A)
    assert X['cashset']['dsx_' + tap_]['amt'] == -3 and X['wallets']['drv5']['bal'] == W0 and len(X['dset']) == 6 and st('drv5') == z, X['cashset']
    # ================= relevé financier de la direction : écran, PDF, tableur =================
    A.bring_to_front(); A.click(F + '[data-ds="rep"]'); A.wait_for_timeout(700); T = A.inner_text(F); shot(A, 'a_rep', True); assert 'الكشف المالي الأسبوعي' in T and 'المجاميع غير متطابقة' not in T and 'ديون متبقية على السائقين' in T and 'ليث غانم' in T and 'زيادة مدفوعة صارت ديناً' in T, T
    with A.expect_download(timeout=40000) as dl: A.click(F + '[data-ds="reppdf"]')
    dl.value.save_as('/tmp/rep.pdf'); assert os.path.getsize('/tmp/rep.pdf') > 20000 and A.evaluate("window.__lastDsPdf.real") == 2
    with A.expect_download() as dl: A.click(F + '[data-ds="repcsv"]')
    dl.value.save_as('/tmp/rep.csv'); V = open('/tmp/rep.csv', encoding='utf-8-sig').read(); assert 'ليث غانم' in V and '"USD"' in V, V
    # ================= éteint par le propriétaire : l'ancien affichage revient, rien n'est perdu =================
    A.click(F + '[data-ds="sw"]'); A.wait_for_timeout(500); assert db(A)['config']['dset']['on'] is False and len(db(A)['dset']) == 6; D.reload(); D.wait_for_timeout(2600); page(D, 'p-earn'); assert D.query_selector('#pwal .wcard') and not D.query_selector('#pwal .dsdue')
    print('erreurs', errs); assert not errs; print('TOUT OK tdrvset')
    b.close()
