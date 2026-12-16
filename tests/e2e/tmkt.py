exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'ui.py')).read().split('W=int(')[0])
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1280,'height':900}, service_workers='block'); errs=[]
    seed['tickets']={'tk1':{'uid':'cliX','role':'client','name':'Lina','cat':'order','st':'open','at':now,'upd':now,'msgs':[{'by':'u','txt':'Problème','at':now}]}}
    seed['coupons']={'WELCOME':{'on':True,'until':now+9e9,'pct':20,'max':1,'min':0}}
    seed['orders']['o7']['cpn']='WELCOME'; seed['orders']['o7']['cdisc']=0.5
    s0=ctx.new_page(); route(s0); s0.goto('http://localhost:8766/legal.html'); s0.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr')}", json.dumps(seed)); s0.close()
    A=ctx.new_page(); A.on('pageerror',lambda e:errs.append(str(e)[:200])); route(A); A.add_init_script("sessionStorage.setItem('osgo-demo-admin','1')"); A.goto('http://localhost:8766/#gestion-be34863c'); A.wait_for_timeout(2500)
    A.click('[data-asec="growth"]'); A.wait_for_timeout(400); A.fill('#bnti','Ménage -20 %'); A.fill('#bntx','Code WELCOME cette semaine'); A.select_option('#bnsv','clean'); A.click('[data-aa="bn-add"]'); A.wait_for_timeout(600)
    print('banners', [ (v['title'], v['svc'], v['on']) for v in db(A).get('banners',{}).values()])
    print('campaign row', A.inner_text('#as-growth').split('WELCOME')[1][:80].replace('\n',' | ') if 'WELCOME' in A.inner_text('#as-growth') else None)
    A.screenshot(path='/tmp/a-growth.png', full_page=True)
    A.click('[data-asec="finance"]'); A.wait_for_timeout(500); print('books', A.inner_text('#as-finance')[:260].replace('\n',' | '))
    A.screenshot(path='/tmp/a-books.png')
    A.click('[data-asec="dash"]'); A.wait_for_timeout(500); assert 'Speed Support' in A.inner_text('#as-dash .supsum'), 'résumé Speed Support'; A.click('#as-dash .supsum [data-ago="support"]'); A.wait_for_timeout(600); A.click('#as-support [data-spt="inbox"]'); A.wait_for_timeout(500); A.click('details.tk summary'); A.select_option('[data-tkpri="tk1"]','h'); A.wait_for_timeout(500); A.select_option('[data-tkasg="tk1"]', index=1); A.wait_for_timeout(500)
    print('ticket', {k:v for k,v in db(A)['tickets']['tk1'].items() if k in ('asg','pri')})
    C=ctx.new_page(); route(C); C.add_init_script("sessionStorage.setItem('osgo-demo-uid','cliX');sessionStorage.setItem('osgo-demo-user','cliX@t');"); C.goto('http://localhost:8766/?app=go'); C.wait_for_timeout(2500)
    print('go banner', C.inner_text('.cban') if C.query_selector('.cban') else None); C.screenshot(path='/tmp/go-ban.png')
    print('go plumb tile', bool(C.query_selector('[data-s="plumb"]')))
    print('errs', errs)
