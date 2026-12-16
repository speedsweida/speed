# Accueils façon maquettes (Fleet, Admin, Go) : éléments présents, raccourcis qui mènent au bon endroit, aucune erreur.
exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'ui.py')).read().split('W=int(')[0])
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844}, service_workers='block'); errs=[]
    s0=ctx.new_page(); route(s0); s0.goto('http://localhost:8766/legal.html'); s0.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr');localStorage.setItem('osgo-first','1')}", json.dumps(seed)); s0.close()
    def page(init,url):
        pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e)[:200])); route(pg); pg.add_init_script(init); pg.goto(url); pg.wait_for_timeout(2500); return pg
    F=page("sessionStorage.setItem('osgo-demo-uid','flX');sessionStorage.setItem('osgo-demo-user','flX@t')",'http://localhost:8766/?app=fleet')
    assert F.query_selector('.fhero strong') and int(F.inner_text('.fhero strong'))>=0, 'carte des courses'
    assert len(F.query_selector_all('.fbars > span'))==7 and len(F.query_selector_all('.ftri .ftile'))==3, 'barres et compteurs'
    assert F.query_selector('.ftiles') and F.query_selector('.fcodep'), 'anciens éléments toujours là'
    A=page("sessionStorage.setItem('osgo-demo-admin','1')",'http://localhost:8766/#gestion-be34863c')
    tiles=A.query_selector_all('#as-dash .dgrid button'); print('raccourcis', len(tiles)); assert len(tiles)>=6
    assert A.query_selector('#as-dash .dsum'), 'résumé du jour'
    A.click('#as-dash .dgrid [data-asec="finance"]'); A.wait_for_timeout(600); assert A.is_visible('#as-finance'), 'raccourci Finance'
    C=page("sessionStorage.setItem('osgo-demo-uid','cliX');sessionStorage.setItem('osgo-demo-user','cliX@t')",'http://localhost:8766/?app=go')
    assert C.query_selector('.glist .grc'), 'restaurants ouverts sur l’accueil'
    assert len(C.query_selector_all('.gsvs .gsv'))>=6 and C.query_selector('#ghead .gchi'), 'accueil Go : tous les services'
    C.click('.glist .grc'); C.wait_for_timeout(900); assert C.query_selector('[data-q^="resX:"]'), 'menu du restaurant ouvert'
    print('erreurs', errs); assert not errs, errs; b.close()
