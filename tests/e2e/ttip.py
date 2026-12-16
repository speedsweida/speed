from playwright.sync_api import sync_playwright
import json
exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'tsur.py')).read().split('with sync_playwright')[0].split('now=int')[0])
def rt(pg):
    pg.route('**/www.gstatic.com/**', lambda r: r.abort()); pg.route('**/vendor/firebase/**', lambda r: r.abort())
    pg.route('**/tile.openstreetmap.org/**', lambda r: r.abort()); pg.route('**/router.project-osrm.org/**', lambda r: r.abort()); pg.route('**/routing.openstreetmap.de/**', lambda r: r.abort())
with sync_playwright() as p:
    b=p.chromium.launch(); cx=b.new_context(viewport={'width':390,'height':844}); errs=[]
    G=cx.new_page(); rt(G); G.on('pageerror',lambda e:errs.append('G '+str(e)))
    G.add_init_script("sessionStorage.setItem('osgo-demo-uid','cx');sessionStorage.setItem('osgo-demo-user','0990000009@t');const K='osgo-demo-db';const d=JSON.parse(localStorage.getItem(K)||'{}');d.private=d.private||{};d.private.cx={role:'client',client:{fn:'A',ln:'B',ph:'0990000009',em:'a@a.a',vil:'soueida-centre'}};localStorage.setItem(K,JSON.stringify(d));")
    G.goto('http://localhost:8766/?app=go'); G.wait_for_timeout(2300); G.click('[data-s="taxi"]'); G.wait_for_timeout(500)
    G.evaluate("(()=>{const s=document.querySelector('#to'); s.value='shahba'; s.dispatchEvent(new Event('input',{bubbles:true})); s.dispatchEvent(new Event('change',{bubbles:true}));})()"); G.wait_for_timeout(700)
    G.evaluate("(()=>{const b=document.querySelector('#txmore');if(b&&!b.hidden&&!document.querySelector('#cform').classList.contains('more'))b.click()})()"); print('tip visible', G.is_visible('#xtip'), G.inner_text('#xtip').replace('\n',' '))
    a=G.inner_text('#ptot').replace('\n',' '); G.click('#xtip [data-tip="10"]'); G.wait_for_timeout(300); print('before', a, '| after', G.inner_text('#ptot').replace('\n',' '))
    G.screenshot(path='/tmp/tip.png')
    G.click('#csend'); G.wait_for_timeout(1500)
    o=[v for v in json.loads(G.evaluate("localStorage.getItem('osgo-demo-db')"))['orders'].values() if v.get('cid')=='cx'][0]; print('order total', o['total'], 'tip', o.get('tip'))
    G.click('[data-s="food"]') if G.query_selector('[data-t="c-new"]') is None else None
    print(errs[:3]); b.close()
