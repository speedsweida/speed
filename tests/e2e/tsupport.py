# Speed Support (mode démonstration) : disponibilité de l'employé, recherche centralisée d'une commande (par téléphone),
# fiche complète, conversation ouverte avec le client, commande accompagnée préparée par l'employé puis CONFIRMÉE par le client.
from playwright.sync_api import sync_playwright
import json, time
def route(pg):
    pg.route('**/www.gstatic.com/**', lambda r: r.abort()); pg.route('**/vendor/firebase/**', lambda r: r.abort())
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.js', content_type='application/javascript'))
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.css', content_type='text/css'))
    pg.route('**/server.arcgisonline.com/**', lambda r: r.abort()); pg.route('**/tile.openstreetmap.org/**', lambda r: r.abort())
    pg.route('**/router.project-osrm.org/**', lambda r: r.abort()); pg.route('**/routing.openstreetmap.de/**', lambda r: r.abort()); pg.route('**/nominatim**', lambda r: r.abort())
now=int(time.time()*1000)
seed={'private':{'cliX':{'role':'client','client':{'fn':'Lina','ln':'Haddad','ph':'0991234567','em':'lina@exemple.com','vil':'shahba'}}},
  'restos':{'r1':{'name':'Shawarma Nour','status':'approved','open':True,'at':'soueida-centre','cui':'shawarma','menu':[{'id':'m1','n':'Shawarma','p':2},{'id':'m2','n':'Falafel','p':1}]}},
  'orders':{'o1':{'service':'taxi','cid':'cliX','cname':'Lina','status':3,'from':'soueida-centre','to':'shahba','total':3,'createdAt':now-86400000,'no':'041','hist':[{'at':now-86400000,'act':'created'}]}}}
db=lambda pg: json.loads(pg.evaluate("localStorage.getItem('osgo-demo-db')"))
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1280,'height':900}, service_workers='block'); errs=[]
    W=ctx.new_page(); route(W); W.goto('http://localhost:8766/legal.html'); W.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr')}", json.dumps(seed))
    A=ctx.new_page(); A.on('pageerror',lambda e:errs.append('A '+str(e)[:200])); route(A); A.add_init_script("sessionStorage.setItem('osgo-demo-admin','1')")
    A.goto('http://localhost:8766/#gestion-be34863c'); A.wait_for_timeout(2500); A.click('[data-asec="support"]'); A.wait_for_timeout(600)
    A.click('#as-support [data-dk="avail"]'); A.wait_for_timeout(600); ag=db(A).get('agents',{}); print('agents', ag); assert any(x.get('on') for x in ag.values()), 'employé disponible'
    # recherche centralisée par téléphone
    A.click('#as-support [data-spt="find"]'); A.fill('#as-support [data-spq]','99 123'); A.wait_for_timeout(600)
    tx=A.inner_text('#as-support'); assert 'n° 041' in tx and 'Lina' in tx and '0991234567' in tx, tx[:300]
    A.click('#as-support [data-spa="talk"]'); A.wait_for_timeout(600)
    sv=list(db(A).get('sup',{}).items()); print('sup', sv); assert len(sv)==1 and sv[0][1]['uid']=='cliX' and sv[0][1]['st']=='open' and sv[0][1]['oid']=='o1' and sv[0][1]['asg'], 'conversation Speed Support ouverte avec le client'
    assert any(m['by']=='a' for m in db(A)['sup/'+sv[0][0]+'/m'].values()) and not db(A).get('tickets'), 'premier message de l’équipe, aucune ancienne réclamation créée'
    A.wait_for_timeout(500); assert 'Lina' in A.inner_text('#as-support #desk .dkchat'), 'conversation affichée dans la console'
    # pas de doublon : « Écrire au client » une 2e fois reprend la même conversation
    A.click('#as-support [data-spt="find"]'); A.fill('#as-support [data-spq]','99 123'); A.wait_for_timeout(500); A.click('#as-support [data-spa="talk"]'); A.wait_for_timeout(600)
    assert len(db(A).get('sup',{}))==1, 'pas de doublon'
    # commande accompagnée
    A.click('#as-support [data-spt="assist"]'); A.wait_for_timeout(300); A.fill('#as-support [data-spf="cq"]','Lina'); A.wait_for_timeout(400)
    A.click('#as-support [data-spa="cli"]'); A.select_option('#as-support [data-spf="rid"]','r1'); A.wait_for_timeout(400)
    A.fill('#as-support [data-spi="m1"]','2'); A.dispatch_event('#as-support [data-spi="m1"]','change'); A.select_option('#as-support [data-spf="to"]','shahba'); A.wait_for_timeout(200)
    A.fill('#as-support [data-spf="note"]','جنب الفرن'); A.click('#as-support [data-spa="send"]'); A.wait_for_timeout(800)
    asd=list(db(A).get('assist',{}).items()); print('assist', asd); assert asd and asd[0][1]['st']=='sent' and asd[0][1]['items'][0]['q']==2, 'proposition envoyée'
    assert not db(A).get('orders',{}).get(asd[0][0]), 'aucune commande créée par l’employé'
    A.screenshot(path='/tmp/support-admin.png', full_page=True)
    # le client voit la proposition, vérifie le prix et confirme lui-même
    C=ctx.new_page(); C.set_viewport_size({'width':390,'height':844}); C.on('pageerror',lambda e:errs.append('C '+str(e)[:200])); route(C)
    C.add_init_script("sessionStorage.setItem('osgo-demo-uid','cliX');sessionStorage.setItem('osgo-demo-user','0991234567@tel.speed-sy.app')")
    C.goto('http://localhost:8766/?app=go'); C.wait_for_timeout(2500)
    t=C.inner_text('#cassist'); print('card', t); assert 'a préparé une commande' in t and 'Shawarma' in t
    C.click('#cassist [data-a="asopen"]'); C.wait_for_timeout(1200)
    assert db(C)['assist'][asd[0][0]]['st']=='opened'
    C.screenshot(path='/tmp/support-client.png', full_page=True)
    n0=len(db(C).get('orders',{}))
    C.click('#csend', force=True); C.wait_for_timeout(2500)
    d=db(C); new=[o for k,o in d['orders'].items() if k!='o1']; print('orders', len(d['orders']), new[:1])
    assert len(d['orders'])==n0+1 and new[0].get('asst') and new[0]['rid']=='r1' and new[0]['items'][0]['q']==2 and new[0].get('note')=='جنب الفرن', 'commande confirmée par le client'
    assert d['assist'][asd[0][0]]['st']=='accepted', 'proposition marquée confirmée'
    A.bring_to_front(); A.wait_for_timeout(800); assert 'confirmée par le client' in A.inner_text('#as-support')
    assert not errs, errs; b.close(); print('OK tsupport')
