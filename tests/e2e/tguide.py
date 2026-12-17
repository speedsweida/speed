# Accompagnement des nouveaux clients (mode démonstration) : guide de première ouverture en arabe, restaurants visibles sans compte,
# conseils étape par étape, bouton « كيف أستخدم سبيد؟ », assistant en arabe simple, contact d'un employé, message à chaque changement
# d'état, mode léger, et modification des contenus dans Speed Admin (sans toucher au code).
from playwright.sync_api import sync_playwright
import json, time
def route(pg):
    pg.route('**/www.gstatic.com/**', lambda r: r.abort()); pg.route('**/vendor/firebase/**', lambda r: r.abort())
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.js', content_type='application/javascript'))
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.css', content_type='text/css'))
    pg.route('**/server.arcgisonline.com/**', lambda r: r.abort()); pg.route('**/tile.openstreetmap.org/**', lambda r: r.abort())
    pg.route('**/router.project-osrm.org/**', lambda r: r.abort()); pg.route('**/routing.openstreetmap.de/**', lambda r: r.abort()); pg.route('**/nominatim**', lambda r: r.abort())
now=int(time.time()*1000)
seed={'restos':{'r1':{'name':'Shawarma Nour','status':'approved','open':True,'at':'soueida-centre','cui':'shawarma','menu':[{'n':'Shawarma','p':2}]}},
      'config':{'support':{'ph':'0999 000 111','wa':'+963999000111'}}}
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844}, service_workers='block'); errs=[]
    W=ctx.new_page(); route(W); W.goto('http://localhost:8766/legal.html'); W.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','ar');localStorage.setItem('osgo-tour-test','1')}", json.dumps(seed))
    C=ctx.new_page(); C.on('pageerror',lambda e:errs.append(str(e)[:200])); route(C)
    C.goto('http://localhost:8766/?app=go'); C.wait_for_timeout(2500)
    # 1) guide de première ouverture
    g=C.inner_text('#gtour'); print(g[:120]); assert 'أهلا فيك بـ Speed' in g, 'guide en arabe à la première ouverture'
    assert C.query_selector('#gtour [dir="rtl"], #gtour') and C.evaluate("document.getElementById('gtour').dir")=='rtl'
    for i in range(4): C.click('#gtour [data-g="next"]'); C.wait_for_timeout(150)
    assert 'كاش' in C.inner_text('#gtour') or 'السائق' in C.inner_text('#gtour')
    C.click('#gtour [data-g="done"]'); C.wait_for_timeout(300); assert not C.query_selector('#gtour'), 'guide fermé'
    C.screenshot(path='/tmp/guide-home.png')
    C.reload(); C.wait_for_timeout(2500); assert not C.query_selector('#gtour'), 'guide montré une seule fois'
    # 2) conseils + restaurants sans compte
    assert 'اختار شو بدك' in C.inner_text('#gcoach'), 'conseil étape 1'
    # Speed Go : bouton d'aide dans la barre du haut (ne cache aucun contenu), plus de bouton flottant
    C.click('#v-client .gnav [data-t="c-me"]'); C.wait_for_timeout(300); fab=C.query_selector('#v-client .top [data-g="help"]'); assert fab and fab.is_visible() and C.query_selector('#c-me .gmenu [data-g="help"]').is_visible(), 'aide dans le compte et en haut des pages'
    C.click('#v-client .gnav [data-t="c-new"]'); C.wait_for_timeout(300)
    assert not (C.query_selector('.gfab') and C.query_selector('.gfab').is_visible()), 'plus de bouton flottant qui cache le contenu'
    C.click('[data-s="food"]'); C.wait_for_timeout(1500)
    assert 'Shawarma Nour' in C.inner_text('#v-client') and C.is_hidden('#reg-client'), 'restaurants visibles sans compte'
    t=C.inner_text('#gcoach'); print('coach', t); assert 'اختار مطعم' in t and 'الخطوة 2 من 5' in t, t
    # 3) aide permanente + assistant
    fab=C.query_selector('#v-client .top [data-g="help"]'); assert fab and fab.is_visible(), 'bouton d’aide toujours présent pendant la commande'
    fab.click(); C.wait_for_timeout(300)
    C.fill('#gq','كيف بدي ادفع؟'); C.click('#ghelp [data-g="ask"]'); C.wait_for_timeout(300)
    m=C.inner_text('#gmsgs'); print(m[-200:]); assert 'كاش' in m and 'شام كاش' in m, 'assistant : paiement'
    C.fill('#gq','بدي احكي مع موظف'); C.click('#ghelp [data-g="ask"]'); C.wait_for_timeout(300)
    assert C.query_selector('#gmsgs a[href^="tel:"]'), 'contact humain proposé'
    C.fill('#gq','قرنبيط فضائي'); C.click('#ghelp [data-g="ask"]'); C.wait_for_timeout(300)
    assert 'ما فهمت عليك' in C.inner_text('#gmsgs'), 'question incomprise : réponse honnête'
    C.screenshot(path='/tmp/guide-help.png')
    C.click('#ghelp [data-g="tour"]'); C.wait_for_timeout(300); assert C.query_selector('#gtour'), 'guide rejouable'; C.click('#gtour [data-g="skip"]')
    C.click('#v-client .top [data-g="help"]'); C.wait_for_timeout(200); C.fill('#gq','الطلب وصل ناقص'); C.click('#ghelp .ghum [data-g="write"]'); C.wait_for_timeout(1200)
    # « احكي مع موظف » : ouvre la messagerie interne Speed Support (plus de redirection) avec l'échange de l'assistant
    assert C.query_selector('#lchat') and 'الطلب وصل ناقص' in C.inner_text('#lchat'), 'messagerie interne ouverte'
    d=json.loads(W.evaluate("localStorage.getItem('osgo-demo-db')")); sv=list(d.get('sup',{}).items()); print('sup', sv)
    assert sv and sv[0][1]['st']=='wait', 'conversation transmise à un employé'
    ms=d['sup/'+sv[0][0]+'/m'].values(); assert any(m['txt']=='قرنبيط فضائي' for m in ms), 'échange avec l’assistant joint'
    C.click('#lchat [data-lc="close"]'); C.wait_for_timeout(300)
    # 4) message à chaque changement d'état
    uid=C.evaluate("sessionStorage.getItem('osgo-demo-uid')")
    W.evaluate("([u,n])=>{const d=JSON.parse(localStorage.getItem('osgo-demo-db'));d.orders={o1:{service:'taxi',cid:u,cname:'L',status:0,from:'soueida-centre',to:'shahba',total:3,createdAt:n,no:'012'}};localStorage.setItem('osgo-demo-db',JSON.stringify(d))}", [uid, now])
    C.wait_for_timeout(1200)
    W.evaluate("()=>{const d=JSON.parse(localStorage.getItem('osgo-demo-db'));Object.assign(d.orders.o1,{status:1,pid:'dX',pname:'Kamal'});localStorage.setItem('osgo-demo-db',JSON.stringify(d))}")
    C.wait_for_timeout(1200); tt=C.inner_text('#gtoast'); print('toast', tt); assert 'سائق قبل طلبك' in tt and '012' in tt, tt
    # 5) mode léger
    C.evaluate("localStorage.setItem('osgo-lite','1')"); C.reload(); C.wait_for_timeout(2000); assert C.evaluate("document.documentElement.classList.contains('lite')"), 'mode léger'
    # 6) Speed Admin : modifier une réponse sans toucher au code
    A=ctx.new_page(); A.on('pageerror',lambda e:errs.append('A '+str(e)[:200])); route(A); A.add_init_script("sessionStorage.setItem('osgo-demo-admin','1')")
    A.set_viewport_size({'width':1280,'height':900}); A.goto('http://localhost:8766/#gestion-be34863c'); A.wait_for_timeout(2500)
    A.click('[data-asec="help"]'); A.wait_for_timeout(600)
    A.click('#as-help details:nth-of-type(4) > summary'); A.wait_for_timeout(200)
    f=A.query_selector('#as-help [data-hp="faq.1.a.ar"]'); f.fill('ادفع كاش أو برصيد سبيد — نص جديد للتجربة'); f.dispatch_event('input')
    A.click('#as-help [data-hpa="save"]'); A.wait_for_timeout(800)
    h=json.loads(W.evaluate("localStorage.getItem('osgo-demo-db')"))['config']['help']; assert 'نص جديد للتجربة' in h['faq'][1]['a']['ar'], 'contenu enregistré'
    A.screenshot(path='/tmp/guide-admin.png', full_page=True)
    C.bring_to_front(); C.wait_for_timeout(1000); C.click('#v-client .gnav [data-t="c-me"]'); C.click('#c-me .gmenu [data-g="help"]'); C.fill('#gq','كيف بدفع'); C.click('#ghelp [data-g="ask"]'); C.wait_for_timeout(300)
    assert 'نص جديد للتجربة' in C.inner_text('#gmsgs'), 'assistant utilise le nouveau texte'
    assert not errs, errs; b.close(); print('OK tguide')
