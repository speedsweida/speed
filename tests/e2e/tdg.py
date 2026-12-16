exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'ui.py')).read().split('W=int(')[0])
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844}, service_workers='block', geolocation={'latitude':32.7089,'longitude':36.5694}, permissions=['geolocation']); errs=[]
    seed['private']['d0']={'role':'pro','pro':{'fn':'Karim','ph':'09'}}
    s0=ctx.new_page(); route(s0); s0.goto('http://localhost:8766/legal.html'); s0.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr')}", json.dumps(seed)); s0.close()
    D=ctx.new_page(); D.on('pageerror',lambda e:errs.append(str(e)[:200])); route(D); D.add_init_script("sessionStorage.setItem('osgo-demo-uid','d0');sessionStorage.setItem('osgo-demo-user','d0@t');"); D.goto('http://localhost:8766/?app=driver'); D.wait_for_timeout(3000)
    D.click('[data-dg]'); D.wait_for_timeout(400); print(D.inner_text('#dgm')[:700].replace('\n',' | ')); D.screenshot(path='/tmp/dg.png')
    R=ctx.new_page(); route(R); R.add_init_script("sessionStorage.setItem('osgo-demo-uid','resX');sessionStorage.setItem('osgo-demo-user','resX@t');"); R.goto('http://localhost:8766/?app=store'); R.wait_for_timeout(2500)
    print('store', [e.inner_text() for e in R.query_selector_all('.rnodrv')][:2]); print('errs', errs)
