# Données privées des chauffeurs et des flottes : anciennes fiches rangées par le propriétaire, mêmes valeurs, écrans inchangés.
exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'ui.py')).read().split('W=int(')[0])
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1280,'height':900}, service_workers='block'); errs=[]
    wk=time.strftime('%Y-%m-%d'); seed['pros']['d0'].update({'exp':{'lic':'2020-01-01'},'cashMax':77,'home':'shahba','fleetCode':'ABC234','wk':{wk:125}}); seed['fleets']['flX'].update({'share':33,'exp':[{'id':'e1','k':0,'amt':12.5,'at':int(time.time()*1000)}]})
    s0=ctx.new_page(); route(s0); s0.goto('http://localhost:8766/legal.html'); s0.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr')}", json.dumps(seed)); s0.close()
    db=lambda g: json.loads(g.evaluate("localStorage.getItem('osgo-demo-db')"))
    A=ctx.new_page(); A.on('pageerror',lambda e:errs.append(str(e)[:200])); route(A); A.add_init_script("sessionStorage.setItem('osgo-demo-admin','1')"); A.goto('http://localhost:8766/#gestion-be34863c'); A.wait_for_timeout(3500); assert db(A)['pros']['d0']['cashMax']==77, 'rien ne bouge sans le propriétaire'
    A.on('dialog',lambda d:d.accept()); A.click('[data-aa="tidy"]'); A.wait_for_timeout(900); d=db(A); assert not A.locator('#atidy').count()
    P0=d['pros']['d0']; assert not {'exp','cashMax','home','fleetCode','wk'} & set(P0), P0; X=d['prosx']['d0']; assert X['cashMax']==77 and X['exp']['lic']=='2020-01-01' and X['home']=='shahba', X; assert d['proswk']['d0']['wk'][wk]==125
    assert 'share' not in d['fleets']['flX'] and d['fleetx']['flX']['share']==33 and d['fleetx']['flX']['exp'][0]['amt']==12.5, d['fleets']['flX']
    A.click('[data-asec="drivers"]'); A.wait_for_timeout(500); A.click('[data-af="drivers"][data-v="approved"]'); A.wait_for_timeout(500); assert '2020-01-01' in A.text_content('#v-admin'), 'alerte de document expiré toujours affichée à l’équipe'
    F=ctx.new_page(); F.on('pageerror',lambda e:errs.append(str(e)[:200])); route(F); F.add_init_script("sessionStorage.setItem('osgo-demo-uid','flX');sessionStorage.setItem('osgo-demo-user','flX@t')"); F.goto('http://localhost:8766/?app=fleet'); F.wait_for_timeout(2500); F.click('[data-ft="5"]'); F.wait_for_timeout(500)
    assert F.input_value('#fshare')=='33', F.input_value('#fshare'); assert '2:05' in F.inner_text('#fpane'), 'heures de travail conservées'; F.fill('#fshare','35'); F.click('[data-fac="share"]'); F.wait_for_timeout(600); d=db(F); assert d['fleetx']['flX']['share']==35 and 'share' not in d['fleets']['flX']
    # retour arrière (Centre technique) : comptes ACTUELS recopiés, puis suppression de la flotte avec archives
    A.bring_to_front(); A.click('[data-asec="tech"]'); A.wait_for_timeout(500); A.click('#auntidy summary'); A.click('[data-aa="untidy"]'); A.wait_for_timeout(900); d=db(A); assert d['fleets']['flX']['share']==35 and d['fleetx']['flX']['share']==35 and d['privstate']['fleets']['done'] is False and 'cashMax' not in d['pros']['d0'], d['fleets']['flX']
    assert d['migr']['fleets_flX']['hist'][0]['from']['share']==33, 'valeurs d’origine archivées'
    A.click('[data-asec="fleets"]'); A.wait_for_timeout(400); A.click('[data-aa="ask"][data-id="flX"]'); A.wait_for_timeout(300); A.click('[data-aa="f-del"][data-id="flX"]'); A.wait_for_timeout(900); d=db(A); assert 'flX' not in d['fleets'] and d['fleetx']['flX']['exp'][0]['amt']==12.5 and d['fleetarch']['flX']['f']['name'] and d['deleted']['flX']['fleetRetired'] is True
    print('errs',errs); b.close(); assert not errs
print('OK tprive')
