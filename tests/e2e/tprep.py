# Speed Store : temps de préparation modifiable après acceptation, « prête plus tôt », temps réel appris (3 commandes passées),
# compte à rebours avant l'arrivée du chauffeur ; heures réelles enregistrées dans la commande.
from playwright.sync_api import sync_playwright
import json, time
now=int(time.time()*1000)
past={f'p{i}':{'service':'food','cid':'c','rid':'resX','rname':'Chez Sami','rstatus':'picked','status':3,'prep':15,'prepAt':now-(i+2)*86400e3,'ts':{'rdy':now-(i+2)*86400e3+22*60e3,'arr':1,'pk':2},'from':'soueida-centre','to':'shahba','total':5,'no':f'9{i}','createdAt':now-(i+2)*86400e3} for i in range(4)}
seed={'private':{'resX':{'role':'resto','resto':{'fn':'Sami','ln':'A','ph':'0933','rn':'Chez Sami'}}},
  'restos':{'resX':{'name':'Chez Sami','status':'approved','open':True,'at':'soueida-centre','cui':'shawarma','owner':'Sami A','menu':[{'id':'m1','n':'Shawarma','p':2,'av':True}]}},
  'orders':{**past,'o1':{'service':'food','cid':'c1','cname':'Lina','rid':'resX','rname':'Chez Sami','rstatus':'new','status':0,'from':'soueida-centre','to':'shahba','sub':4,'fee':2,'total':6,'no':'014','createdAt':now,'items':[{'n':'Shawarma','p':2,'q':2}]},
     'o2':{'service':'food','cid':'c2','cname':'Rami','rid':'resX','rname':'Chez Sami','rstatus':'accepted','prep':15,'prepAt':now-120000,'status':1,'pid':'dX','pname':'Kamal','from':'soueida-centre','to':'qanawat','sub':4,'fee':2,'total':6,'no':'013','createdAt':now-200000,'items':[{'n':'Shawarma','p':2,'q':2}],'ts':{'s1':now-60000}}},
  'pos':{'dX':{'lat':32.73,'lon':36.58,'hd':0,'at':now,'on':True,'veh':0,'vis':['resX']}}}
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844}, service_workers='block'); errs=[]
    R=ctx.new_page(); R.on('pageerror',lambda e:errs.append(str(e)[:200]))
    for u in ['**/vendor/firebase/**','**/server.arcgisonline.com/**','**/router.project-osrm.org/**','**/routing.openstreetmap.de/**']: R.route(u, lambda r: r.abort())
    R.goto('http://localhost:8766/legal.html'); R.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr')}", json.dumps(seed))
    R.add_init_script("sessionStorage.setItem('osgo-demo-uid','resX');sessionStorage.setItem('osgo-demo-user','r@r.r')")
    R.goto('http://localhost:8766/?app=store'); R.wait_for_timeout(3000)
    db=lambda: json.loads(R.evaluate("localStorage.getItem('osgo-demo-db')"))
    t=R.inner_text('#rnew'); print(t[:300]); assert 'Votre temps réel moyen : 22 min' in t, 'temps réel appris'
    assert R.query_selector('#rnew .prep .sugg[data-m="20"]'), 'durée suggérée'
    assert db()['restos']['resX'].get('pLate')==7, 'retard habituel enregistré pour Smart Dispatch'
    R.click('#rboard [data-rf="cur"], [data-rf="cur"]') if R.query_selector('[data-rf="cur"]') else None; R.wait_for_timeout(400)
    R.click('[data-a="rprep"][data-id="o2"][data-d="10"]'); R.wait_for_timeout(600)
    o=db()['orders']['o2']; print(o.get('prep'), o.get('ts')); assert o['prep']>=24 and o['ts'].get('pc') and o['ts'].get('pc0')==15, 'temps modifié après acceptation'
    R.wait_for_timeout(1200); cd=R.query_selector('#rcur .cdn'); assert cd and ':' in cd.inner_text(), 'compte à rebours du chauffeur'
    R.screenshot(path='/tmp/prep-store.png')
    R.click('[data-a="rready"][data-id="o2"]'); R.wait_for_timeout(600)
    o=db()['orders']['o2']; assert o['rstatus']=='ready' and o['ts'].get('rdy'), 'prête plus tôt (heure enregistrée)'
    assert not errs, errs; b.close(); print('OK tprep')
