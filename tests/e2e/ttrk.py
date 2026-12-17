from playwright.sync_api import sync_playwright
import json, time
def route(pg):
    pg.route('**/www.gstatic.com/**', lambda r: r.abort())
    pg.route('**/vendor/firebase/**', lambda r: r.abort())
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.js', content_type='application/javascript'))
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.css', content_type='text/css'))
    pg.route('**/tile.openstreetmap.org/**', lambda r: r.abort())
    pg.route('**/router.project-osrm.org/**', lambda r: r.abort()); pg.route('**/routing.openstreetmap.de/**', lambda r: r.abort())
    pg.route('**/nominatim**', lambda r: r.abort())
now=int(time.time()*1000)

def slide(pg, sel):
    k=pg.query_selector(sel+' .slk'); box=k.bounding_box(); w=pg.query_selector(sel).bounding_box()
    x,y=box['x']+box['width']/2, box['y']+box['height']/2
    sg=-1 if pg.evaluate("document.documentElement.dir")=='rtl' else 1
    pg.mouse.move(x,y); pg.mouse.down(); 
    for i in range(1,11): pg.mouse.move(x+sg*(w['width']-box['width'])*i/10, y)
    pg.mouse.up(); pg.wait_for_timeout(900)
with sync_playwright() as p:
    b=p.chromium.launch()
    ctx=b.new_context(viewport={'width':390,'height':844}, geolocation={'latitude':32.7089,'longitude':36.5694}, permissions=['geolocation'], has_touch=True, is_mobile=True)
    # driver session
    D=ctx.new_page(); errs=[]; D.on('pageerror',lambda e:errs.append('D '+str(e))); route(D)
    D.add_init_script("""if(!sessionStorage.getItem('osgo-demo-uid')){sessionStorage.setItem('osgo-demo-uid','drvX');sessionStorage.setItem('osgo-demo-user','0990000001@t');
      const K='osgo-demo-db';const d=JSON.parse(localStorage.getItem(K)||'{}');d.private=d.private||{};d.private.drvX={role:'pro',pro:{fn:'Kamal',ln:'K',ph:'0990000001',em:'k@k.k'}};d.pros=d.pros||{};d.pros.drvX={name:'Kamal K',status:'approved',skills:['taxi'],veh:0,at:'soueida-centre',rad:10};localStorage.setItem(K,JSON.stringify(d));
      localStorage.setItem('osgo-pro',JSON.stringify({name:'Kamal K',phone:'',skills:['taxi'],at:'soueida-centre',rad:10,veh:0,online:false}));}""")
    D.goto('http://localhost:8766/?app=driver'); D.wait_for_timeout(2500)
    D.evaluate("document.querySelector('#ptog').click()"); D.wait_for_timeout(1200)
    print('driver online:', D.evaluate("JSON.parse(localStorage.getItem('osgo-demo-db')).pros.drvX.online"))
    # client session in a new page (own sessionStorage)
    C=ctx.new_page(); C.on('pageerror',lambda e:errs.append('C '+str(e))); route(C)
    C.add_init_script("""if(!sessionStorage.getItem('osgo-demo-uid')){sessionStorage.setItem('osgo-demo-uid','cliX');sessionStorage.setItem('osgo-demo-user','0990000002@t');
      const K='osgo-demo-db';const d=JSON.parse(localStorage.getItem(K)||'{}');d.private=d.private||{};d.private.cliX={role:'client',client:{fn:'Lina',ln:'L',ph:'0990000002',em:'l@l.l',vil:'soueida-centre'}};localStorage.setItem(K,JSON.stringify(d));}""")
    C.goto('http://localhost:8766/?app=go'); C.wait_for_timeout(2500)
    C.screenshot(path='/tmp/e1.png')
    # pick taxi, destination
    el=C.query_selector('[data-s="taxi"]'); print('taxi btn', bool(el and el.is_visible()))
    if el: el.click(); C.wait_for_timeout(800)
    C.evaluate("document.querySelector('#to').value='shahba'; document.querySelector('#to').dispatchEvent(new Event('input'))"); C.wait_for_timeout(600)
    C.screenshot(path='/tmp/e2.png')
    btn=C.query_selector('#csend'); print('send visible', btn.is_visible(), 'disabled', btn.is_disabled())
    btn.scroll_into_view_if_needed(); C.wait_for_timeout(300); C.screenshot(path='/tmp/e2b.png')
    print(C.evaluate('''() => { const b = document.querySelector('#csend').getBoundingClientRect(); const x = b.left + b.width/2, y = b.top + b.height/2; const e = document.elementFromPoint(x, y); return [Math.round(b.top), Math.round(b.bottom), innerHeight, e && (e.id || e.className), getComputedStyle(document.querySelector('#csend')).position]; }'''))
    btn.click(force=True); C.wait_for_timeout(1500)
    db=json.loads(C.evaluate("localStorage.getItem('osgo-demo-db')")); orders=db.get('orders',{})
    print('orders', [(k,v['status'],v.get('disp')) for k,v in orders.items()])
    # let dispatch run
    D.wait_for_timeout(4000); D.screenshot(path='/tmp/e3.png')
    print('offer card', D.query_selector('[data-a="take"]') is not None)
    # refuse -> warning
    r=D.query_selector('[data-a="refuse"]:visible')
    if r: r.click(); D.wait_for_timeout(400); print('warn', D.query_selector('.refwarn') is not None); D.click('[data-a="refNo"]'); D.wait_for_timeout(300)
    if D.query_selector('.ofacc'): D.screenshot(path='/tmp/offer.png'); D.click('.ofacc')
    db=json.loads(D.evaluate("localStorage.getItem('osgo-demo-db')")); print('after take', [(v['status'],v.get('pid')) for v in db['orders'].values()])
    D.evaluate("window.__speedPos(32.712,36.571)"); D.wait_for_timeout(1500)
    C.click('[data-t="c-list"]') if C.query_selector('[data-t="c-list"]') else None; C.wait_for_timeout(1500)
    dbx=json.loads(C.evaluate("localStorage.getItem('osgo-demo-db')")); print('POS', dbx.get('pos',{}).get('drvX'), '| pros has lat:', 'lat' in dbx['pros']['drvX'], 'ogh', dbx['pros']['drvX'].get('ogh'))
    print('TRACK', C.inner_text('#ctrackinfo') if C.query_selector('#ctrackinfo') else None, '| car marker', C.query_selector('#ctrack .mk.veh') is not None)
    for i in range(2):
        el=D.query_selector('.slide.tmain'); print('slider', el is not None, el and el.inner_text()); 
        if el:
            k=D.query_selector('.slide.tmain .slk'); print('knob box', k.bounding_box(), 'slide box', el.bounding_box(), 'vh', D.viewport_size)
            slide(D, '.slide.tmain')
    db=json.loads(D.evaluate("localStorage.getItem('osgo-demo-db')")); print('final', [(v['status'],v.get('pid')) for v in db['orders'].values()])
    D.screenshot(path='/tmp/e4.png'); C.wait_for_timeout(1500); C.screenshot(path='/tmp/e5.png')
    print('errors', errs[:5]); b.close()
