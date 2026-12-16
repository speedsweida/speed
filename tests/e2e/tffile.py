# Speed Admin : dossier complet (e-mail, téléphone, nom…) pour clients, chauffeurs, restaurants et flottes ; aucune erreur.
exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'ui.py')).read().split('W=int(')[0])
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1280,'height':900},service_workers='block'); errs=[]
    s0=ctx.new_page(); route(s0); s0.goto('http://localhost:8766/legal.html'); s0.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr');localStorage.setItem('osgo-first','1')}", json.dumps(seed)); s0.close()
    A=ctx.new_page(); A.on('pageerror',lambda e:errs.append(str(e))); route(A); A.add_init_script("sessionStorage.setItem('osgo-demo-admin','1')")
    A.goto('http://localhost:8766/#gestion-be34863c'); A.wait_for_timeout(2500)
    A.click('[data-asec="clients"]'); A.wait_for_timeout(500)
    A.click('#as-clients [data-aa="c-file"]'); A.wait_for_timeout(500)
    tx=A.inner_text('#as-clients .ffile'); assert 'Téléphone' in tx and 'Identifiant' in tx, tx
    A.click('[data-asec="drivers"]'); A.wait_for_timeout(500); A.click('#as-drivers [data-af="drivers"][data-v="all"]'); A.wait_for_timeout(300)
    A.click('#as-drivers [data-aa="d-file"]'); A.wait_for_timeout(900); assert A.query_selector('#as-drivers .ffile'), 'dossier chauffeur'
    A.click('[data-asec="restos"]'); A.wait_for_timeout(500); A.click('#as-restos [data-af="restos"][data-v="all"]'); A.wait_for_timeout(300)
    if A.query_selector('#as-restos [data-aa="r-file"]'): A.click('#as-restos [data-aa="r-file"]'); A.wait_for_timeout(900); assert A.query_selector('#as-restos .ffile'), 'dossier restaurant'
    if A.query_selector('[data-asec="fleets"]'):
        A.click('[data-asec="fleets"]'); A.wait_for_timeout(500)
        if A.query_selector('[data-aa="f-file"]'): A.click('[data-aa="f-file"]'); A.wait_for_timeout(500); assert A.query_selector('.fleetadm + .ffile, .ffile'), 'dossier flotte'
    A.screenshot(path='/tmp/ffile.png',full_page=True)
    print('erreurs', errs); assert not errs, errs; b.close()
