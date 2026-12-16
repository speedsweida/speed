# Smart Dispatch V2, mode réel : réglage « les téléphones suivent les repas ouverts » (Speed Admin). Par défaut : oui, comme aujourd'hui
# (carte de la demande) ; désactivé : le téléphone ne lit plus les repas ouverts (le serveur les propose), les restaurants restent sur la carte. Données fictives.
from playwright.sync_api import sync_playwright
import json, time
def route(g):
    for pat in ['**/www.gstatic.com/**','**/vendor/firebase/**','**/tile.openstreetmap.org/**','**/router.project-osrm.org/**','**/routing.openstreetmap.de/**','**/server.arcgisonline.com/**']: g.route(pat, lambda r: r.abort())
    g.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.js', content_type='application/javascript'))
    g.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.css', content_type='text/css'))
now=int(time.time()*1000); P={'lat':32.7089,'lon':36.5694}
O={'f1':dict(service='food',cid='c1',rid='r1',rname='مطعم',rstatus='ready',status=0,fromPos=P,toPos=P,**{'from':'soueida-centre'},to='soueida-centre',fee=1,sub=4,total=5,createdAt=now,no='301'),
   't1':dict(service='taxi',cid='c2',status=0,fromPos=P,toPos={'lat':32.72,'lon':36.58},**{'from':'soueida-centre'},to='shahba',total=3,createdAt=now,no='302')}
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]; res={}
    for lf in [None, False]:
        cfg={'mode':'live','liveOn':True,'engine':'v2'}; 
        if lf is not None: cfg['v2']={'listFood':lf}
        seed=dict(private={'drvX':{'role':'pro','pro':{'fn':'Kamal','ln':'K','ph':'099','em':'k@k.kk'}}},pros={'drvX':{'name':'Kamal K','status':'approved','skills':['food','taxi'],'veh':0,'at':'soueida-centre','rad':40,'online':True,'seen':now}},restos={'r1':{'name':'مطعم الاختبار','status':'approved','open':True,'pos':P,'at':'soueida-centre'}},config={'dispatch':cfg,'tarifs':{'fb':.5,'fk':.15,'cur':'SYP','rate':134.5,'comm':15}},orders=O)
        ctx=b.new_context(viewport={'width':390,'height':844},geolocation={'latitude':32.7089,'longitude':36.5694},permissions=['geolocation'],service_workers='block'); g=ctx.new_page(); g.on('pageerror',lambda e:errs.append(str(e)[:200])); route(g)
        g.goto('http://localhost:8766/legal.html'); g.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr');localStorage.setItem('osgo-pro',JSON.stringify({name:'Kamal K',phone:'',skills:['food','taxi'],at:'soueida-centre',rad:40,veh:0,online:true}))}",json.dumps(seed))
        g.add_init_script("sessionStorage.setItem('osgo-demo-uid','drvX');sessionStorage.setItem('osgo-demo-user','k@k.kk');"); g.goto('http://localhost:8766/?app=driver'); g.wait_for_timeout(3500)
        res[str(lf)]=g.evaluate("[document.querySelectorAll('.mk.rst.l1, .mk.rst.l2').length, document.querySelectorAll('.mk.rst').length]"); print(lf, res[str(lf)]); ctx.close()
    assert res['None'][0]==1 and res['None'][1]>=1, ('par défaut : le téléphone suit les repas ouverts (carte de la demande), comme aujourd’hui', res)
    assert res['False'][0]==0 and res['False'][1]>=1, ('suivi des repas masqué : plus aucune lecture des repas ouverts, restaurants toujours sur la carte', res)
    print('errs',errs); assert not errs; b.close(); print('OK tlistfood')
