# Règlement des chauffeurs, suite (données fictives) : paiement confirmé par erreur corrigé à DEUX personnes, course en retard et remise payée par Speed dans le
# calcul et le PDF, bénéficiaire selon le contrat (chauffeur ou flotte), rapport PDF de la semaine. Aucun virement réel.
src = open('/tmp/tdrvset.py', encoding='utf-8').read(); a = src.index('\nwith sync_playwright') + 1; z = src.index('    # ================= Speed Driver ================='); exec(src[:a])
body = src[a:z] + r'''
    c = world(390, 844, 2); F = '#as-drvpay '
    A = app(c, 'boss', '#gestion-be34863c', admin=True); dlg = []; A.on('dialog', lambda d: (dlg.append(d.message), d.accept())); A.set_viewport_size({'width': 1180, 'height': 900})
    edit = lambda js, arg=None: A.evaluate("([js,a])=>{const k='osgo-demo-db',d=JSON.parse(localStorage.getItem(k));new Function('d','a',js)(d,a);localStorage.setItem(k,JSON.stringify(d))}", [js, arg])
    ids = {v['uid']: k for k, v in db(A)['dset'].items()}; sel = lambda a, u: F + f'[data-ds="{a}"][data-id="{ids[u]}"]'; st = lambda u: db(A)['dset'][ids[u]]; tap = lambda g, a, u, w=700: (g.click(sel(a, u)), g.wait_for_timeout(w))
    # règlement avec une course arrivée en retard, une remise et un contrat « flotte »
    edit("const s=d.dset[a];s.crC=200;s.late={n:1,dueC:30,crC:0,walC:0,lines:[{oid:'zz',no:'77',at:s.wk-864e5,s:'taxi',pay:'cash',grossC:200,tipC:0,commC:30,netC:170}]};s.ctr={fleet:'fl1',name:'أسطول الجبل',ref:'CT-7'};s.mix=true;s.payU='drv1';s.payN=s.name;s.payC+=200;d.payacc.fl1={acc:'f1ee7acc0unt99',name:'أسطول الجبل ش.م',n:1,at:1}", ids['drv1'])
    def staff(uid, perms):
        edit("d.admins=d.admins||{};d.admins[a[0]]={role:'staff',active:true,name:a[0],perms:Object.fromEntries(a[1].map(x=>[x,true]))}", [uid, perms])
        g = app(c, uid, '#gestion-be34863c', admin=True, staff=True); g.on('dialog', lambda d: d.accept()); g.set_viewport_size({'width': 1180, 'height': 900}); g.click('[data-asec="drvpay"]'); g.wait_for_timeout(600); return g
    A.reload(); A.wait_for_timeout(2600); A.click('[data-asec="drvpay"]'); A.wait_for_timeout(700); tap(A, 'open', 'drv1'); T = A.inner_text(F)
    assert 'خصومات تتحملها Speed' in T and 'عمولات متأخرة' in T and 'تحقق من المستلم' in T and 'عقد CT-7' in T, T
    shot(A, 'x_open', True); tap(A, 'payee', 'drv1'); assert st('drv1')['payU'] == 'fl1'; T = A.inner_text(F); assert 'f1ee7acc0unt99' in T and 'الأسطول يحاسب السائق' in T, T
    tap(A, 'validated', 'drv1'); assert st('drv1')['payTo']['acc'] == 'f1ee7acc0unt99', st('drv1')['payTo']; tap(A, 'payf', 'drv1', 300); A.fill('#dsref', 'FL-4455'); tap(A, 'paid', 'drv1'); X = db(A); s1 = X['dset'][ids['drv1']]; q = X['dsfl'][ids['drv1'] + '_fl1']
    assert s1['status'] == 'paid' and q['to'] == 'fleet' and q['paidC'] == s1['paidC'] and q['payRef'] == 'FL-4455', q
    # paiement au chauffeur confirmé par erreur : « pay » demande, ne peut pas approuver ; « okk » approuve
    tap(A, 'open', 'drv2'); tap(A, 'validated', 'drv2'); tap(A, 'payf', 'drv2', 300); A.fill('#dsref', 'SC-1001'); tap(A, 'paid', 'drv2'); paid = st('drv2')['paidC']; assert paid > 0 and db(A)['wallets']['drv2']['bal'] == 0
    def hist(g): g.select_option(F + 'select[data-dsf="wk"]', index=1); g.wait_for_timeout(600)
    PY = staff('pay', ['setpay', 'setok']); hist(PY); tap(PY, 'open', 'drv2'); tap(PY, 'fixf', 'drv2', 300); tap(PY, 'fix', 'drv2'); assert 'مبلغاً مختلفاً' in PY.inner_text(F) and not db(A).get('dsfix'), 'montant obligatoire'
    PY.fill(F + '[data-dsf="fixAmt"]', '0'); PY.fill(F + '[data-dsf="fixWhy"]', 'الحوالة لم تصل للسائق'); shot(PY, 'x_fix', True); PY.evaluate("s=>{const b=document.querySelector(s);b.click();b.click()}", sel('fix', 'drv2')); PY.wait_for_timeout(700)
    X = db(A)['dsfix']; fid = ids['drv2'] + '_1'; assert list(X) == [fid] and X[fid]['st'] == 'asked' and X[fid]['diffC'] == paid and X[fid]['gotC'] == 0, X; assert db(A)['wallets']['drv2']['bal'] == 0, 'demander ne change aucun solde'
    assert not PY.query_selector(F + '[data-ds="fixok"]') and 'يجب أن يوافق شخص آخر' in PY.inner_text(F) and not PY.query_selector(sel('fixf', 'drv2')), 'jamais la même personne, jamais deux demandes'
    OK = staff('okk', ['setok']); assert OK.query_selector(F + '[data-ds="fixok"]'); shot(OK, 'x_wait', True); OK.evaluate("s=>{const b=document.querySelector(s);b.click();b.click()}", F + '[data-ds="fixok"]'); OK.wait_for_timeout(800); X = db(A)
    assert X['dsfix'][fid]['st'] == 'done' and X['dsfix'][fid]['okBy'] == 'okk' and X['wallets']['drv2']['bal'] == paid and X['wallets']['drv2']['op'] == 'dsfix' and X['dset'][ids['drv2']]['status'] == 'paid' and X['dset'][ids['drv2']]['paidC'] == paid, 'argent rendu une fois, relevé payé inchangé'
    # trop versé : la différence devient une dette
    tap(A, 'open', 'drv5'); tap(A, 'validated', 'drv5'); tap(A, 'payf', 'drv5', 300); A.fill('#dsref', 'SC-2002'); tap(A, 'paid', 'drv5'); p5 = st('drv5')['paidC']; hist(PY); tap(PY, 'open', 'drv5'); tap(PY, 'fixf', 'drv5', 300); PY.fill(F + '[data-dsf="fixAmt"]', '%.2f' % (p5 / 100 + 3)); PY.fill(F + '[data-dsf="fixWhy"]', 'أُرسل مبلغ زائد'); tap(PY, 'fix', 'drv5')
    OK.wait_for_timeout(500); OK.click(F + '[data-ds="fixok"]'); OK.wait_for_timeout(700); X = db(A); assert X['cashset']['dfx_' + ids['drv5'] + '_1']['amt'] == -3 and X['wallets']['drv5']['bal'] == 0, X['cashset']
    # le chauffeur voit la correction ; rapport PDF de la semaine
    D = app(c, 'drv2', '?app=driver'); D.evaluate("localStorage.setItem('osgo-pro',JSON.stringify({name:'رامي',phone:'',skills:['food','taxi'],at:'soueida-centre',rad:10,veh:2,online:false}))"); D.reload(); D.wait_for_timeout(2600)
    D.evaluate("document.querySelector('#v-pro .tabs [data-t=p-map]').click()"); D.wait_for_timeout(300); D.click('#phmb'); D.wait_for_timeout(400); D.click('#pdrawer [data-pd="p-earn"]'); D.wait_for_timeout(700); assert 'تم التصحيح' in D.inner_text('#pwal'), D.inner_text('#pwal'); shot(D, 'x_drv', True); D.close()
    hist(A); from_pdf = None
    with A.expect_download(timeout=40000) as dl: A.click(F + '[data-ds="rep"]')
    dl.value.save_as('/tmp/dsrep.pdf'); R = A.evaluate('window.__lastDsPdf'); assert os.path.getsize('/tmp/dsrep.pdf') > 20000 and 'تقرير تسويات السائقين' in R['text'] and 'SC-1001' in R['text'] and 'FL-4455' in R['text'] and 'الحوالة لم تصل' in R['text'] and 'باقٍ للدفع' in R['text'], R['text'][:600]
    with A.expect_download(timeout=40000) as dl: A.click(sel('pdf', 'drv1')) if A.query_selector(sel('pdf', 'drv1')) else (tap(A, 'open', 'drv1'), A.click(sel('pdf', 'drv1')))
    dl.value.save_as('/tmp/dsfl.pdf'); R = A.evaluate('window.__lastDsPdf'); assert 'متأخرة' in R['text'] and 'خصومات تتحملها Speed' in R['text'] and 'أسطول الجبل' in R['text'], R['text'][:600]
    # contrat : propriétaire seulement, n° obligatoire, à partir du lundi suivant
    assert A.query_selector('#dsctr') and not OK.query_selector('#dsctr'); A.click('#dsctr summary'); A.wait_for_timeout(300); A.select_option('[data-dct="drv4to"]', 'fleet'); A.click('#dsctr [data-ds="ctsave"][data-id="drv4"]'); A.wait_for_timeout(400); assert 'رقم العقد أولاً' in A.inner_text(F) and not db(A).get('dspay')
    A.fill('[data-dct="drv4ref"]', 'CT-44'); shot(A, 'x_ctr', True); A.click('#dsctr [data-ds="ctsave"][data-id="drv4"]'); A.wait_for_timeout(600); X = db(A); P = X['dspay']['drv4']; assert P['to'] == 'fleet' and P['fleet'] == 'fl1' and P['ref'] == 'CT-44' and P['n'] == 1 and P['from'] > A.evaluate('Date.now()') and X['dspaylog']['drv4_1']['ref'] == 'CT-44', P
    # flotte bénéficiaire : montant reçu, son propre compte
    G = app(c, 'fl1', '?app=fleet'); G.click('[data-ft="5"]'); G.wait_for_timeout(1200); T = G.inner_text('#dsfl'); assert 'دُفع لأسطولك' in T and 'FL-4455' in T and 'حساب شام كاش' in T and 'f1ee7acc0unt99' in T, T; shot(G, 'x_fleet', True)
    print('erreurs', errs); assert not errs; print('TOUT OK tdrvfix')
    b.close()
'''
exec(compile(body, 'tdrvfix', 'exec'))
