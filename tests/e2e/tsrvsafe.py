# Envoi automatique par le serveur (mode réel) : le serveur attribue les repas ET les taxis ; les téléphones reprennent l'envoi
# seulement si le serveur ne s'en est pas occupé (panne) : taxi 90 s, repas 4 min après l'heure d'envoi. Données fictives, mode démonstration.
from playwright.sync_api import sync_playwright
import json, time
def route(g):
    for pat in ['**/www.gstatic.com/**','**/vendor/firebase/**','**/tile.openstreetmap.org/**','**/router.project-osrm.org/**','**/routing.openstreetmap.de/**','**/server.arcgisonline.com/**']: g.route(pat, lambda r: r.abort())
now=int(time.time()*1000); P={'lat':32.7089,'lon':36.5694}
M=60000; F=lambda no,**k: dict(service='food',cid='c1',rid='r1',rname='R',status=0,fromPos=P,toPos=P,**{'from':'soueida-centre'},to='soueida-centre',fee=1,sub=4,total=5,no=no,**k)
ORD={'neuf':F('401',rstatus='accepted',prep=10,prepAt=now,createdAt=now),'tard':F('402',rstatus='accepted',prep=20,prepAt=now-15*M,createdAt=now-16*M),'loin':F('403',rstatus='accepted',prep=40,prepAt=now-15*M,createdAt=now-16*M),
 'txNeuf':dict(service='taxi',cid='c2',status=0,fromPos=P,toPos={'lat':32.72,'lon':36.58},**{'from':'soueida-centre'},to='shahba',total=3,createdAt=now,no='T1'),'txTard':dict(service='taxi',cid='c2',status=0,fromPos=P,toPos={'lat':32.72,'lon':36.58},**{'from':'soueida-centre'},to='shahba',total=3,createdAt=now-3*M,no='T2')}
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]; res={}
    for ids in (['neuf','loin','txNeuf'],['tard'],['txTard']):
        seed=dict(private={'drvX':{'role':'pro','pro':{'fn':'Kamal','ln':'K','ph':'099','em':'k@k.kk'}}},pros={'drvX':{'name':'Kamal K','status':'approved','skills':['food','taxi'],'veh':0,'at':'soueida-centre','rad':40,'online':True,'seen':now,'ogh':'svf404'}},config={'dispatch':{'mode':'live','liveOn':True,'engine':'v1'},'tarifs':{'fb':.5,'fk':.15,'cur':'SYP','rate':134.5,'comm':15}},orders={i:ORD[i] for i in ids})
        ctx=b.new_context(viewport={'width':390,'height':844},geolocation={'latitude':32.7089,'longitude':36.5694},permissions=['geolocation'],service_workers='block'); g=ctx.new_page(); g.on('pageerror',lambda e:errs.append(str(e)[:200])); route(g)
        g.goto('http://localhost:8766/legal.html'); g.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr');localStorage.setItem('osgo-pro',JSON.stringify({name:'Kamal K',phone:'',skills:['food','taxi'],at:'soueida-centre',rad:40,veh:0,online:true}))}",json.dumps(seed))
        g.add_init_script("sessionStorage.setItem('osgo-demo-uid','drvX');sessionStorage.setItem('osgo-demo-user','k@k.kk');"); g.goto('http://localhost:8766/?app=driver'); g.wait_for_timeout(16000)
        O1=json.loads(g.evaluate("localStorage.getItem('osgo-demo-db')"))['orders']
        for i in ids: res[i]=(O1[i].get('disp') or {}).get('pid')
        ctx.close()
    print(res); assert res=={'neuf':None,'loin':None,'txNeuf':None,'tard':'drvX','txTard':'drvX'}, res
    print('errs',errs); assert not errs; b.close(); print('OK tsrvsafe')
