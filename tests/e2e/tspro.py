exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'ui.py')).read().split('W=int(')[0])
import sys
LANG=sys.argv[1] if len(sys.argv)>1 else 'fr'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']); ctx=b.new_context(viewport={'width':1280,'height':900}, service_workers='block', permissions=['camera']); errs=[]
    seed['private']['spX']={'role':'pro','pro':{'fn':'Nabil','ln':'H','ph':'0991','kind':'spro'}}
    seed['private']['spY']={'role':'pro'}
    seed['pros']['spX']={'name':'Nabil H','status':'approved','kind':'spro','skills':['plumb','elec'],'at':'soueida-centre','rad':25,'online':False}
    seed['orders']['j1']={'service':'plumb','cid':'cliX','cname':'Lina','from':'shahba','to':'shahba','status':0,'total':0.2,'title':'Fuite sous l’évier','desc':'Fuite depuis hier soir','date':'2026-12-12','createdAt':now-600e3,'no':'501','items':[]}
    s0=ctx.new_page(); route(s0); s0.goto('http://localhost:8766/legal.html'); s0.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','%s')}"%LANG, json.dumps(seed)); s0.close()
    def page(uid,url):
        pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(uid+' '+str(e)[:200])); route(pg); pg.on('dialog', lambda d: d.accept())
        pg.add_init_script("sessionStorage.setItem('osgo-demo-uid','%s');sessionStorage.setItem('osgo-demo-user','%s@t');"%(uid,uid)); pg.goto(url); pg.wait_for_timeout(2500); return pg
    # inscription d'un nouveau professionnel
    Y=page('spY','http://localhost:8766/?app=pro')
    Y.fill('[data-sp="fn"]','Samer'); Y.fill('[data-sp="ln"]','K'); Y.fill('[data-sp="ph"]','0992 111 222'); Y.check('[data-spt="elec"]'); Y.fill('[data-sp="exp"]','8'); Y.fill('[data-sp="bio"]','Électricien bâtiment')
    for k in ['id','selfie']:
        Y.click(f'[data-spshot="{k}"]'); Y.wait_for_timeout(1000); Y.click('#cam .camshot'); Y.wait_for_timeout(300); Y.click('#cam .camuse'); Y.wait_for_timeout(400)
    Y.screenshot(path='/tmp/sp-reg.png', full_page=True)
    Y.click('[data-spa="reg"]'); Y.wait_for_timeout(1500)
    d=db(Y); print('reg pros', {k:v for k,v in d['pros']['spY'].items() if k not in ('av',)}, 'photos', list((d.get('ids/spY/photos') or {}).keys()))
    print('pending screen', Y.inner_text('#sprobody')[:80].replace('\n',' | '))
    # professionnel validé : devis
    Y.evaluate("localStorage.removeItem('osgo-pro');localStorage.removeItem('osgo-prost')"); Y.close()
    X=page('spX','http://localhost:8766/?app=pro'); X.wait_for_timeout(1500); X.screenshot(path='/tmp/sp-dash.png', full_page=True)
    X.click('[data-spt-tab="1"]'); X.wait_for_timeout(500); print('requests', len(X.query_selector_all('#sppane .spcard')))
    X.click('#sppane .spqf summary'); X.fill('#spp-j1','3000'); X.fill('#spw-j1','2026-12-12T10:30'); X.fill('#spm-j1','Pièces comprises'); X.click('[data-spa="quote"][data-id="j1"]'); X.wait_for_timeout(800)
    f=[v for v in db(X).get('offers',{}).values()]; print('offer', f[0].get('price'), f[0].get('when'), f[0].get('pro'), f[0].get('msg'))
    X.screenshot(path='/tmp/sp-req.png', full_page=True)
    C=page('cliX','http://localhost:8766/?app=go'); C.click('#v-client .tabs [data-t="c-list"]'); C.wait_for_timeout(800)
    t=C.inner_text('#v-client'); print('client sees badge', 'Speed Pro ✓' in t, 'date' , ('Date proposée' in t) or ('الموعد المقترح' in t))
    C.click('[data-a="choose"][data-id="j1"]'); C.wait_for_timeout(800); o=db(C)['orders']['j1']; print('chosen', o['status'], o.get('pid'), o.get('appt'), o['total'])
    X.reload(); X.wait_for_timeout(2500); X.click('[data-spt-tab="2"]'); X.wait_for_timeout(500); print('appts', X.inner_text('#sppane')[:200].replace('\n',' | '))
    X.screenshot(path='/tmp/sp-appt.png', full_page=True)
    X.click('#sppane [data-a="next"][data-id="j1"]'); X.wait_for_timeout(600); X.click('#sppane [data-a="next"][data-id="j1"]'); X.wait_for_timeout(600)
    print('done status', db(X)['orders']['j1']['status'])
    X.click('[data-spt-tab="5"]'); X.wait_for_timeout(400); print('earn', X.inner_text('#sppane')[:200].replace('\n',' | '))
    X.screenshot(path='/tmp/sp-earn.png', full_page=True)
    print('errs', errs)
