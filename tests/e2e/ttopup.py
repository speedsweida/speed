# Recharge par code e-mail (mode démonstration, aucun e-mail réel) : le client déclare son paiement (son e-mail est joint),
# l'admin valide → code unique créé, demande « codée », carte liée au client ; « Créditer directement » n'est plus possible ;
# le client utilise le code une fois ; une seconde fois est refusée ; historique visible.
exec(open('/tmp/ui.py').read().split('W=int(')[0])
seed.setdefault('config', {})['support'] = {'sc': '0999 000 111', 'scn': 'Speed'}
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1280,'height':900}, service_workers='block'); errs=[]
    s0=ctx.new_page(); route(s0); s0.goto('http://localhost:8766/legal.html'); s0.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr')}", json.dumps(seed)); s0.close()
    C=ctx.new_page(); C.on('pageerror',lambda e:errs.append(str(e)[:200])); route(C)
    C.add_init_script("sessionStorage.setItem('osgo-demo-uid','cliX');sessionStorage.setItem('osgo-demo-user','lina@exemple.com')")
    C.goto('http://localhost:8766/?app=go'); C.wait_for_timeout(2500)
    C.click('#cgrid [data-gx="wal"]'); C.wait_for_timeout(300); C.click('#cwal [data-w="panel"][data-p="buy"]'); C.wait_for_timeout(300); C.click('#cwal [data-w="pick"][data-v="10"]'); C.wait_for_timeout(300)
    assert 'lina@exemple.com' in C.inner_text('#cwal'), 'e-mail annoncé au client'
    C.fill('#wref', 'SC-TEST-1'); C.click('#cwal [data-w="buy"]'); C.wait_for_timeout(800)
    R=[ (k,v) for k,v in db(C)['buyreq'].items()]; print('buyreq', R)
    assert len(R)==1 and R[0][1]['em']=='lina@exemple.com' and R[0][1]['status']=='pending', 'demande avec e-mail'
    rid=R[0][0]
    A=ctx.new_page(); A.on('pageerror',lambda e:errs.append(str(e)[:200])); route(A); A.add_init_script("sessionStorage.setItem('osgo-demo-admin','1')")
    A.goto('http://localhost:8766/#gestion-be34863c'); A.wait_for_timeout(2500); A.click('[data-asec="finance"]'); A.wait_for_timeout(600)
    txt=A.inner_text('#as-finance'); assert 'lina@exemple.com' in txt and 'SC-TEST-1' in txt, 'admin voit identité, e-mail, référence'
    A.once('dialog', lambda d: d.accept())
    A.click(f'[data-aa="b-code"][data-id="{rid}"]'); A.wait_for_timeout(1200)
    d=db(A); q=d['buyreq'][rid]; print('coded', {k:q.get(k) for k in ('status','vh','mail','mailN')})
    assert q['status']=='coded' and q['vh'] in d['vouchers'], 'demande codée'
    v=d['vouchers'][q['vh']]; assert v['uid']=='cliX' and v['amt']==1000 and v['req']==rid and not v['used'] and 'code' not in v, v
    code=A.inner_text('#as-finance .vcode b'); print('code', code); assert code.startswith('SPD-')
    assert not A.query_selector(f'[data-aa="b-ok"][data-id="{rid}"]'), 'plus de crédit direct après le code'
    t2=A.inner_text('#as-finance'); assert 'Codes de recharge envoyés' in t2 and 'Historique des recharges' in t2
    A.click(f'[data-aa="b-re"][data-id="{rid}"]'); A.wait_for_timeout(800); assert db(A)['buyreq'][rid]['mailN']==2, 'renvoi compté'
    C.bring_to_front(); C.reload(); C.wait_for_timeout(2500)
    assert 'code envoyé par e-mail' in C.inner_text('#cwal'), 'statut côté client'
    C.click('#cgrid [data-gx="wal"]'); C.wait_for_timeout(300)
    C.click('#cwal [data-w="panel"][data-p="code"]'); C.wait_for_timeout(300); C.fill('#wcode', code); C.click('#cwal [data-w="redeem"]'); C.wait_for_timeout(1200)
    w=db(C)['wallets'].get('cliX',{}); print('wallet', w); assert w.get('bal')==1000 and w.get('ref')==q['vh'], 'solde crédité'
    C.fill('#wcode', code); C.click('#cwal [data-w="redeem"]'); C.wait_for_timeout(1000)
    assert db(C)['wallets']['cliX']['bal']==1000 and 'déjà' in C.inner_text('#cwal'), 'pas de seconde utilisation'
    A.bring_to_front(); A.wait_for_timeout(800); assert 'utilis' in A.inner_text('#as-finance').lower()
    A.screenshot(path='/tmp/topup-admin.png', full_page=True)
    print('errors', errs); assert not errs, errs; b.close()
