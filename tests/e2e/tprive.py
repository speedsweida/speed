# Données privées des chauffeurs et des flottes : anciennes fiches rangées par le propriétaire, mêmes valeurs, écrans inchangés.
exec(open('/tmp/ui.py').read().split('W=int(')[0])
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1280,'height':900}, service_workers='block'); errs=[]
    wk=time.strftime('%Y-%m-%d'); seed['prosx']={'d0':{'exp':{'lic':'2020-01-01'},'cashMax':77,'home':'shahba'}}; seed['proswk']={'d0':{'fleet':'flX','wk':{wk:125}}}; seed['fleetx']={'flX':{'share':33,'exp':[{'id':'e1','k':0,'amt':12.5,'at':int(time.time()*1000)}]}}; seed.setdefault('wallets',{}).update({'d0':{'bal':4250,'op':'claim','ref':'x','at':1}})
    s0=ctx.new_page(); route(s0); s0.goto('http://localhost:8766/legal.html'); s0.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr')}", json.dumps(seed)); s0.close()
    db=lambda g: json.loads(g.evaluate("localStorage.getItem('osgo-demo-db')"))
    A=ctx.new_page(); A.on('pageerror',lambda e:errs.append(str(e)[:200])); route(A); A.add_init_script("sessionStorage.setItem('osgo-demo-admin','1')"); A.goto('http://localhost:8766/#gestion-be34863c'); A.wait_for_timeout(3500); assert not A.locator('#atidy').count()
    # versement hebdomadaire : payé, enregistré une seule fois, annulable par le propriétaire
    A.on('dialog',lambda d:d.accept('erreur de saisie')); A.click('[data-asec="finance"]'); A.wait_for_timeout(700); assert A.locator('[data-aa="pv-ok"][data-id="d0"]').count()==1; A.click('[data-aa="pv-ok"][data-id="d0"]'); A.wait_for_timeout(800); d=db(A)
    P=[(k,v) for k,v in d['wd'].items() if k.startswith('pv_d0_')]; assert len(P)==1 and P[0][1]['amt']==4250 and P[0][1]['status']=='done' and d['wallets']['d0']['bal']==0, (P,d['wallets']['d0'])
    assert A.locator('[data-aa="pv-ok"][data-id="d0"]').count()==0, 'déjà versé cette semaine'
    d['wallets']['d0']['bal']=300; A.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d)}", json.dumps(d)); A.wait_for_timeout(300); assert A.locator('[data-aa="pv-ok"][data-id="d0"]').count()==0, 'un nouveau gain attend la semaine suivante'
    d['wallets']['d0']['bal']=0; A.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d)}", json.dumps(d)); A.evaluate("document.querySelector('#pvs').open=true"); A.click('[data-aa="pv-no"]'); A.wait_for_timeout(800); d=db(A); assert d['wd'][P[0][0]]['status']=='rejected' and d['wallets']['d0']['bal']==4250, d['wallets']['d0']
    A.click('[data-asec="drivers"]'); A.wait_for_timeout(500); A.click('[data-af="drivers"][data-v="approved"]'); A.wait_for_timeout(500); assert '2020-01-01' in A.text_content('#v-admin'), 'alerte de document expiré toujours affichée à l’équipe'
    F=ctx.new_page(); F.on('pageerror',lambda e:errs.append(str(e)[:200])); route(F); F.add_init_script("sessionStorage.setItem('osgo-demo-uid','flX');sessionStorage.setItem('osgo-demo-user','flX@t')"); F.goto('http://localhost:8766/?app=fleet'); F.wait_for_timeout(2500); F.click('[data-ft="5"]'); F.wait_for_timeout(500)
    assert F.input_value('#fshare')=='33', F.input_value('#fshare'); assert '2:05' in F.inner_text('#fpane'), 'heures de travail conservées'; F.fill('#fshare','35'); F.click('[data-fac="share"]'); F.wait_for_timeout(600); d=db(F); assert d['fleetx']['flX']['share']==35 and d['fleets']['flX']['share']==20, (d['fleetx'], d['fleets']['flX'], F.inner_text('#famsg'))
    print('errs',errs); b.close(); assert not errs
print('OK tprive')
