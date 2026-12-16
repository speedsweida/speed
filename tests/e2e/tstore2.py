from playwright.sync_api import sync_playwright
import json, time
exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'tbon.py')).read().split('with sync_playwright')[0])
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1280,'height':900}, service_workers='block', geolocation={'latitude':32.7089,'longitude':36.5694}, permissions=['geolocation'])
    errs=[]
    seed=("d.private={resX:{role:'resto',resto:{fn:'Sami',ln:'A',ph:'0990000003',em:'s@s.s',rn:'Chez Sami',ra:'soueida-centre'}},cliX:{role:'client',client:{fn:'Lina',ln:'L',ph:'0990000002',em:'l@l.l',vil:'soueida-centre'}}};"
          "d.restos={resX:{name:'Chez Sami',phone:'0990000003',owner:'Sami A',status:'approved',open:true,at:'soueida-centre',cui:'grill',menu:[{id:'m1',n:'Shawarma',p:2,av:true,cat:'Grillades',stock:3},{id:'m2',n:'Pepsi',p:1,av:true,cat:'Boissons'}]}}")
    s0=ctx.new_page(); route(s0); s0.goto('http://localhost:8766/legal.html'); s0.evaluate("(()=>{const d={};"+seed+";localStorage.setItem('osgo-demo-db',JSON.stringify(d));})()"); s0.close()
    def page(uid, email, url):
        pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(uid+' '+str(e)[:200])); route(pg)
        pg.add_init_script("sessionStorage.setItem('osgo-demo-uid','%s');sessionStorage.setItem('osgo-demo-user','%s');" % (uid,email)); pg.goto(url); pg.wait_for_timeout(2500); return pg
    R=page('resX','0990000003@t','http://localhost:8766/?app=store')
    R.evaluate("window.__prints=[]; window.print=()=>{}; HTMLIFrameElement.prototype.__p=1;")
    C=page('cliX','0990000002@t','http://localhost:8766/?app=go')
    C.click('[data-s="food"]'); C.wait_for_timeout(800)
    C.click('[data-fr="resX"]')
    C.wait_for_timeout(800); print('client cats', [e.inner_text() for e in C.query_selector_all('h3.mcat')])
    def order(n=1):
        for _ in range(n): C.click('[data-q="resX:m1"][data-d="1"]'); C.wait_for_timeout(200)
        C.click('[data-q="resX:m2"][data-d="1"]') if n>1 else None; C.wait_for_timeout(300); C.click('[data-fc]'); C.wait_for_timeout(800)
        C.click('#csend', force=True); C.wait_for_timeout(2500)
    order()
    R.wait_for_timeout(1500); print('new cards', len(R.query_selector_all('#rnew .rord')))
    R.click('#rnew [data-a="rrej"]'); R.wait_for_timeout(300); print('reasons', [e.inner_text() for e in R.query_selector_all('.rrejw button')])
    R.click('.rrejw [data-k="out"]'); R.wait_for_timeout(1500)
    d=json.loads(R.evaluate("localStorage.getItem('osgo-demo-db')")); o=[v for v in d['orders'].values()][0]; print('rejected', o['rstatus'], o.get('rreason'))
    C.click('[data-t="c-list"]'); C.wait_for_timeout(800); print('client sees', [e.inner_text() for e in C.query_selector_all('.note.err')][:1])
    # second order, accept with auto-print on
    R.click('[data-t="r-me"]'); R.wait_for_timeout(400); R.select_option('#prnmm','80'); R.check('#prnauto'); R.wait_for_timeout(300); print('prn cfg', R.evaluate("localStorage.getItem('osgo-prn')"))
    R.click('[data-a="prntest"]'); R.wait_for_timeout(800); print('test msg', R.inner_text('#prnmsg'), 'iframes', len(R.query_selector_all('iframe')))
    R.click('[data-t="r-orders"]')
    C.click('[data-t="c-new"]'); C.wait_for_timeout(300); C.click('[data-s="food"]'); C.wait_for_timeout(600); C.click('[data-fr="resX"]'); C.wait_for_timeout(600); order(2)
    R.wait_for_timeout(1500); R.click('#rnew [data-a="racc"]'); R.wait_for_timeout(1500)
    d=json.loads(R.evaluate("localStorage.getItem('osgo-demo-db')")); print('stock after accept', [ (m['n'], m.get('stock'), m.get('av')) for m in d['restos']['resX']['menu']], 'iframes', len(R.query_selector_all('iframe')))
    R.click('#rcur [data-a="rprint"]'); R.wait_for_timeout(500); print('reprint iframes', len(R.query_selector_all('iframe')))
    R.screenshot(path='/tmp/store_desk.png')
    print(errs[:4]); b.close()
