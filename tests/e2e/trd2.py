from playwright.sync_api import sync_playwright
import json, time
def route(pg):
    pg.route('**/www.gstatic.com/**', lambda r: r.abort())
    pg.route('**/vendor/firebase/**', lambda r: r.abort())
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.js', content_type='application/javascript'))
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.css', content_type='text/css'))
    pg.route('**/tile.openstreetmap.org/**', lambda r: r.abort())
    pg.route('**/router.project-osrm.org/**', lambda r: r.abort()); pg.route('**/routing.openstreetmap.de/**', lambda r: r.abort())
def db(pg): return json.loads(pg.evaluate("localStorage.getItem('osgo-demo-db')"))

def slide(pg, sel):
    k=pg.query_selector(sel+' .slk'); box=k.bounding_box(); w=pg.query_selector(sel).bounding_box()
    x,y=box['x']+box['width']/2, box['y']+box['height']/2
    sg=-1 if pg.evaluate("document.documentElement.dir")=='rtl' else 1
    pg.mouse.move(x,y); pg.mouse.down(); 
    for i in range(1,11): pg.mouse.move(x+sg*(w['width']-box['width'])*i/10, y)
    pg.mouse.up(); pg.wait_for_timeout(900)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844}, geolocation={'latitude':32.7089,'longitude':36.5694}, permissions=['geolocation'])
    errs=[]
    def page(uid, email, seed, url):
        pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(uid+' '+str(e))); route(pg)
        pg.add_init_script("if(!sessionStorage.getItem('osgo-demo-uid')){sessionStorage.setItem('osgo-demo-uid','%s');sessionStorage.setItem('osgo-demo-user','%s');const K='osgo-demo-db';const d=JSON.parse(localStorage.getItem(K)||'{}');%s;localStorage.setItem(K,JSON.stringify(d));}" % (uid,email,seed))
        pg.goto(url); pg.wait_for_timeout(2300); return pg
    rlog=[]
    R=page('resX','0990000003@t',"d.private=d.private||{};d.private.resX={role:'resto',resto:{fn:'Sami',ln:'A',ph:'0990000003',em:'s@s.s',rn:'Chez Sami',ra:'soueida-centre'}};d.restos=d.restos||{};d.restos.resX={name:'Chez Sami',phone:'0990000003',owner:'Sami A',status:'approved',open:true,at:'soueida-centre',cui:'grill',menu:[{id:'m1',n:'Shawarma',p:2,av:true},{id:'m2',n:'Falafel',p:1,av:true}]}","http://localhost:8766/?app=store"); R.on('console', lambda m: rlog.append(m.text))
    D=page('drvX','0990000001@t',"d.private=d.private||{};d.private.drvX={role:'pro',pro:{fn:'Kamal',ln:'K',ph:'0990000001',em:'k@k.k'}};d.pros=d.pros||{};d.pros.drvX={name:'Kamal K',status:'approved',skills:['food','taxi'],veh:1,at:'soueida-centre',rad:10}","http://localhost:8766/?app=driver")
    D.wait_for_timeout(1500)
    # driver online
    D.evaluate("localStorage.setItem('osgo-pro',JSON.stringify({name:'Kamal K',phone:'',skills:['food','taxi'],at:'soueida-centre',rad:10,veh:1,online:false}))"); D.reload(); D.wait_for_timeout(2000)
    D.evaluate("document.querySelector('#ptog').click()")
    D.wait_for_timeout(1500)
    R.bring_to_front(); R.wait_for_timeout(1500); R.click('[data-sh="dlv"]') if R.is_visible('#r-home') else R.click('[data-a="rd-open"]'); R.wait_for_timeout(400)
    R.fill('#rdnm','Ahmad'); R.fill('#rdph','0933111222'); R.select_option('#rdto','qanawat'); R.fill('#rdval','1500'); R.wait_for_timeout(800); R.click('[data-a="rd-send"]'); R.wait_for_timeout(1500)
    oid=[k for k,v in db(R)['orders'].items() if v.get('src')=='store'][0]; print('created', oid)
    for i in range(20):
        D.wait_for_timeout(1000)
        if D.query_selector('.ofacc'): break
    D.bring_to_front(); print('offer', D.query_selector('.ofacc') is not None); D.click('.ofdet summary'); D.wait_for_timeout(300); print('det', D.inner_text('.ofdet').replace(chr(10),' | ')); D.screenshot(path='/tmp/rd3.png')
    D.click('.ofacc'); D.wait_for_timeout(1500); R.bring_to_front(); R.wait_for_timeout(2500)
    code=R.evaluate("(document.querySelector('.hqc')||{}).textContent"); print('qr code', code)
    D.bring_to_front(); D.wait_for_timeout(1000)
    # restaurant marks ready first if needed
    if not D.query_selector('[data-a="scanqr"]'):
        R.bring_to_front(); 
        try: R.click('[data-a="rready"][data-id="%s"]'%oid, timeout=3000)
        except Exception as e: print('rready?', e)
        R.wait_for_timeout(1500); D.bring_to_front(); D.wait_for_timeout(1500)
    D.click('[data-a="scanqr"]'); D.wait_for_timeout(600); D.fill('.qrman input', code); D.click('.qrman [data-k="ok"]'); D.wait_for_timeout(1500)
    D.screenshot(path='/tmp/rd4.png'); print('note', [e.inner_text() for e in D.query_selector_all('.task .note b')][:3])
    for i in range(3):
        sl=D.query_selector('.slide.tmain:not(.acc)')
        if not sl: break
        slide(D,'.slide.tmain:not(.acc)')
    o=db(D)['orders'][oid]; print('final', o['status'], o.get('rstatus'), o.get('pid')); print(errs[:4]); b.close()
