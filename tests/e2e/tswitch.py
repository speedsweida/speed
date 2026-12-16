exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'ui.py')).read().split('W=int(')[0])
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1280,'height':900}, service_workers='block'); errs=[]
    seed['private']['resN']={'role':'resto'}
    s0=ctx.new_page(); route(s0); s0.goto('http://localhost:8766/legal.html'); s0.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr')}", json.dumps(seed)); s0.close()
    def page(uid,url):
        pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e)[:200])); route(pg)
        pg.add_init_script("sessionStorage.setItem('osgo-demo-uid','%s');sessionStorage.setItem('osgo-demo-user','%s@t');"%(uid,uid)); pg.goto(url); pg.wait_for_timeout(2500); return pg
    R=page('resX','http://localhost:8766/?app=store'); print('old local menu', len(json.loads(R.evaluate("localStorage.getItem('osgo-resto')") or '{}').get('menu',[]))); print('visibility', R.inner_text('#rgovis')); R.close()
    N=page('resN','http://localhost:8766/?app=store'); B='#reg-resto '; print('N', N.inner_text('#v-resto')[:300].replace(chr(10),' | ')); print('owner', N.evaluate('JSON.stringify([localStorage.getItem("osgo-owner"),localStorage.getItem("osgo-restost")])'))
    N.fill(B+'[data-r=rn]','Nouveau resto'); N.select_option(B+'[data-r=ra]','shahba'); N.fill(B+'[data-r=fn]','Ali'); N.fill(B+'[data-r=ln]','B'); N.fill(B+'[data-r=em]','ali@mail.com'); N.fill(B+'[data-r=ph]','0944 222 333'); N.click(B+'[data-r=go]'); N.wait_for_timeout(2500); print('after', N.inner_text('#v-resto')[:200].replace('\n',' | '))
    print('form err', N.inner_text(B+'[data-r=err]') if N.query_selector(B+'[data-r=err]') else '-'); print('fields', N.eval_on_selector_all(B+'[data-r]','e=>e.map(x=>x.dataset.r+":"+x.type)'))
    d=db(N); print('new resto menu', d['restos'].get('resN',{}).get('menu'), 'name', d['restos'].get('resN',{}).get('name')); print('visibility', N.inner_text('#rgovis')); print('errs', errs)
