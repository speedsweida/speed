# Test d'envoi de l'e-mail des recharges : carte en haut de Comptabilité (lien direct ?asec=finance), aucun changement de données
exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'ui.py')).read().split('W=int(')[0])
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844}, service_workers='block'); errs=[]
    s0=ctx.new_page(); route(s0); s0.goto('http://localhost:8766/legal.html'); s0.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr')}", json.dumps(seed)); s0.close()
    A=ctx.new_page(); A.on('pageerror',lambda e:errs.append(str(e)[:200])); route(A); A.add_init_script("sessionStorage.setItem('osgo-demo-admin','1')")
    A.goto('http://localhost:8766/?asec=finance#gestion-be34863c'); A.wait_for_timeout(2500)
    assert A.is_visible('#as-finance'), 'lien direct vers la Comptabilité'
    first=A.query_selector('#as-finance > *'); assert first and first.get_attribute('id')=='tptest', 'carte de test en haut de la page'
    txt=A.inner_text('#tptest'); print(txt.replace('\n',' | ')); assert 'Tester l’e-mail des recharges' in txt and 'topup@speedsweida.com' in txt and 'Aucune recharge' in txt
    before=db(A); keys=['buyreq','vouchers','wallets','topuplog','ledger','tx']; snap={k:json.dumps(before.get(k,{}),sort_keys=True) for k in keys}
    A.click('#tptest [data-aa="tp-test"]'); A.wait_for_timeout(800)
    after=db(A); assert all(json.dumps(after.get(k,{}),sort_keys=True)==snap[k] for k in keys), 'aucune donnée de recharge ni de solde modifiée'
    assert A.query_selector('#tptest .err') or A.query_selector('#tptest .note'), 'résultat affiché'
    assert A.query_selector_all('[data-aa="tp-test"]').__len__()==1, 'un seul bouton de test'
    A.goto('http://localhost:8766/?asec=inconnue#gestion-be34863c'); A.wait_for_timeout(2000); assert A.is_visible('#as-dash'), 'section inconnue → tableau de bord'
    print('errors', errs); assert not errs, errs; b.close()
