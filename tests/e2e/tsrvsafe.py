# Envoi automatique par le serveur (mode réel) : les téléphones laissent le serveur proposer les repas, et reprennent l'envoi
# seulement si le serveur ne s'est pas occupé d'un repas 4 min après l'heure d'envoi (panne). Données fictives, mode démonstration.
from playwright.sync_api import sync_playwright
import json, time
src=open('/tmp/tlistfood.py').read(); exec(src[src.index('def route'):src.index('with sync_playwright')])
M=60000; F=lambda no,**k: dict(service='food',cid='c1',rid='r1',rname='R',status=0,fromPos=P,toPos=P,**{'from':'soueida-centre'},to='soueida-centre',fee=1,sub=4,total=5,no=no,**k)
ORD={'neuf':F('401',rstatus='accepted',prep=10,prepAt=now,createdAt=now),'tard':F('402',rstatus='accepted',prep=20,prepAt=now-15*M,createdAt=now-16*M),'loin':F('403',rstatus='accepted',prep=40,prepAt=now-15*M,createdAt=now-16*M)}
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]; res={}
    for ids in (['neuf','loin'],['tard']):
        seed=dict(private={'drvX':{'role':'pro','pro':{'fn':'Kamal','ln':'K','ph':'099','em':'k@k.kk'}}},pros={'drvX':{'name':'Kamal K','status':'approved','skills':['food'],'veh':0,'at':'soueida-centre','rad':40,'online':True,'seen':now}},config={'dispatch':{'mode':'live','liveOn':True,'engine':'v2'},'tarifs':{'fb':.5,'fk':.15,'cur':'SYP','rate':134.5,'comm':15}},orders={i:ORD[i] for i in ids})
        ctx=b.new_context(viewport={'width':390,'height':844},geolocation={'latitude':32.7089,'longitude':36.5694},permissions=['geolocation'],service_workers='block'); g=ctx.new_page(); g.on('pageerror',lambda e:errs.append(str(e)[:200])); route(g)
        g.goto('http://localhost:8766/legal.html'); g.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr');localStorage.setItem('osgo-pro',JSON.stringify({name:'Kamal K',phone:'',skills:['food'],at:'soueida-centre',rad:40,veh:0,online:true}))}",json.dumps(seed))
        g.add_init_script("sessionStorage.setItem('osgo-demo-uid','drvX');sessionStorage.setItem('osgo-demo-user','k@k.kk');"); g.goto('http://localhost:8766/?app=driver'); g.wait_for_timeout(14000)
        O1=json.loads(g.evaluate("localStorage.getItem('osgo-demo-db')"))['orders']
        for i in ids: res[i]=(O1[i].get('disp') or {}).get('pid')
        ctx.close()
    print(res); assert res=={'neuf':None,'loin':None,'tard':'drvX'}, res
    print('errs',errs); assert not errs; b.close(); print('OK tsrvsafe')
