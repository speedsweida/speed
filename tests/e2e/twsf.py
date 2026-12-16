# Taxi / Repas : Speed Admin (services autorisés pour une flotte) et Speed Fleet (services par chauffeur, filtres Taxi · Repas · Tous) ; aucune erreur.
exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'ui.py')).read().split('W=int(')[0])
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    ctx=b.new_context(viewport={'width':1280,'height':900},service_workers='block')
    s0=ctx.new_page(); route(s0); s0.goto('http://localhost:8766/legal.html'); s0.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr');localStorage.setItem('osgo-first','1')}", json.dumps(seed)); s0.close()
    db=lambda X: json.loads(X.evaluate("localStorage.getItem('osgo-demo-db')"))
    # Speed Admin : la flotte n'a pas encore de choix (rien de nouveau n'est accordé) ; on choisit « Taxi uniquement »
    A=ctx.new_page(); A.on('pageerror',lambda e:errs.append(str(e))); route(A); A.add_init_script("sessionStorage.setItem('osgo-demo-admin','1')")
    A.goto('http://localhost:8766/#gestion-be34863c'); A.wait_for_timeout(2500)
    A.click('[data-asec="fleets"]'); A.wait_for_timeout(600)
    assert A.input_value('[data-fperm="flX"]')=='', 'pas de choix par défaut'
    A.select_option('[data-fperm="flX"]','taxi'); A.wait_for_timeout(800)
    assert db(A).get('fleetperm',{}).get('flX',{}).get('svc')==['taxi'], db(A).get('fleetperm')
    A.screenshot(path='/tmp/twsf-admin.png',full_page=False)
    A.click('[data-asec="drivers"]'); A.wait_for_timeout(500); A.click('#as-drivers [data-af="drivers"][data-v="all"]'); A.wait_for_timeout(400)
    assert 'Services' in A.inner_text('#as-drivers'), 'services du chauffeur affichés'
    A.close()
    # Speed Fleet : repas impossible (Speed a choisi taxi uniquement), choix « Taxi uniquement » enregistré, filtres
    F=ctx.new_page(); F.on('pageerror',lambda e:errs.append(str(e))); route(F); F.add_init_script("sessionStorage.setItem('osgo-demo-uid','flX');sessionStorage.setItem('osgo-demo-user','flX@t')")
    F.set_viewport_size({'width':390,'height':844}); F.goto('http://localhost:8766/?app=fleet'); F.wait_for_timeout(2500)
    F.click('[data-ft="1"]'); F.wait_for_timeout(600)
    sel=F.query_selector('[data-fsv]'); assert sel, 'choix des services du chauffeur'
    did=sel.get_attribute('data-fsv')
    assert F.evaluate("s=>[...document.querySelector(s).options].find(o=>o.value==='food').disabled", f'[data-fsv="{did}"]'), 'repas bloqué par Speed'
    F.select_option(f'[data-fsv="{did}"]','taxi'); F.wait_for_timeout(800)
    fd=db(F).get('fdsvc',{}).get(did,{}); assert fd.get('svc')==['taxi'] and fd.get('fleet')=='flX', fd
    F.click('[data-fl="sf"][data-v="food"]'); F.wait_for_timeout(400)
    assert F.get_attribute('[data-fl="sf"][data-v="food"]','aria-pressed')=='true'
    assert not F.query_selector('[data-fsv]'), 'aucun chauffeur repas'
    F.click('[data-fl="sf"][data-v="all"]'); F.wait_for_timeout(400); assert F.query_selector('[data-fsv]')
    F.screenshot(path='/tmp/twsf-fleet.png')
    F.click('[data-ft="0"]'); F.wait_for_timeout(400); assert F.query_selector('.fsvcbar'), 'filtre sur l’accueil'
    print('erreurs', errs); assert not errs, errs; b.close()
