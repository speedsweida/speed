exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'ui.py')).read().split('W=int(')[0])
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844}, service_workers='block'); errs=[]
    seed['private']['d0']={'role':'pro','pro':{'fn':'Karim','ph':'09'}}
    seed['pros']['d0'].update({'online':True,'ogh':None})
    s0=ctx.new_page(); route(s0); s0.goto('http://localhost:8766/legal.html'); s0.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr');localStorage.setItem('osgo-pro',JSON.stringify({name:'Karim',phone:'09',skills:['taxi','food'],at:'soueida-centre',rad:10,veh:0,online:true}));localStorage.setItem('osgo-prost','approved')}", json.dumps(seed)); s0.close()
    D=ctx.new_page(); D.on('pageerror',lambda e:errs.append(str(e)[:200])); route(D); D.add_init_script("sessionStorage.setItem('osgo-demo-uid','d0');sessionStorage.setItem('osgo-demo-user','d0@t');"); D.goto('http://localhost:8766/?app=driver'); D.wait_for_timeout(32000)
    print('pros d0', {k:v for k,v in db(D)['pros']['d0'].items() if k in ('ogh','cl','approx','online')})
    D.click('[data-dg]'); D.wait_for_timeout(300); print(D.inner_text('#dgm')[:500].replace('\n',' | ')); print(errs)
