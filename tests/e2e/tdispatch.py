# Speed Admin › Smart Dispatch et Rentabilité (mode démonstration) : réglages enregistrés (mode réel : voir tdisp2adm),
# décisions de simulation comparées à l'ancien système et au choix réel, indicateurs calculés sur des données de test.
from playwright.sync_api import sync_playwright
import json, time
now=int(time.time()*1000)
seed={'private':{'d1':{'role':'pro','pro':{'fn':'Kamal','ln':'K'}},'d2':{'role':'pro','pro':{'fn':'Rami','ln':'R'}}},
  'orders':{'o1':{'service':'food','status':0,'rid':'R1','rstatus':'accepted','from':'soueida-centre','to':'shahba','no':'201','createdAt':now},
            'o2':{'service':'food','status':3,'pid':'d1','fee':1,'sub':5,'total':6,'from':'soueida-centre','to':'shahba','no':'202','createdAt':now-3600e3,'doneAt':now-3000e3},
            'o3':{'service':'food','status':3,'pid':'d1','fee':1,'sub':4,'total':5,'stack':True,'grp':'o2','from':'soueida-centre','to':'shahba','no':'203','createdAt':now-3500e3,'doneAt':now-2900e3}},
  'dsim':{'o1':{'oid':'o1','no':'201','at':now,'action':'wait','lead':7.5,'startAt':now+600e3,'best':{'pid':'d1','kind':'single','reachKm':1.2,'reachMin':2.9},'old':{'pid':'d2','km':0.8},'reasons':['d2: regroupement refusé (destinations opposées)']},
          'o3':{'oid':'o3','no':'203','at':now-3500e3,'action':'offer','lead':5,'best':{'pid':'d1','kind':'batch','with':'o2','extraDelayMin':3,'totalKm':6.1,'saveKm':4.2},'old':{'pid':'d2','km':2},'actual':'d1'}}}
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1280,'height':900}, service_workers='block'); errs=[]
    A=ctx.new_page(); A.on('pageerror',lambda e:errs.append(str(e)[:200])); A.route('**/vendor/firebase/**', lambda r: r.abort()); A.route('**/server.arcgisonline.com/**', lambda r: r.abort())
    A.goto('http://localhost:8766/legal.html'); A.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr')}", json.dumps(seed))
    A.add_init_script("sessionStorage.setItem('osgo-demo-admin','1')"); A.goto('http://localhost:8766/#gestion-be34863c'); A.wait_for_timeout(2500)
    A.click('[data-asec="dispatch"]'); A.wait_for_timeout(600); tx=A.inner_text('#as-dispatch'); print(tx[:600])
    for w in ['Simulation (sans effet sur la production)','Kamal K','Rami R','groupée avec n° 202','destinations opposées','recherche 7.5 min avant']: assert w in tx, w
    assert not A.evaluate("document.querySelector('#as-dispatch option[value=live]').disabled"), 'mode réel proposé (confirmation : voir tdisp2adm)'
    A.select_option('#as-dispatch [data-dpf="mode"]','sim'); A.fill('#as-dispatch [data-dpf="lead"]','12'); A.dispatch_event('#as-dispatch [data-dpf="lead"]','change')
    A.click('#as-dispatch [data-dpa="save"]'); A.wait_for_timeout(600)
    c=json.loads(A.evaluate("localStorage.getItem('osgo-demo-db')"))['config']['dispatch']; print(c); assert c['mode']=='sim' and c['lead']==12, c
    A.screenshot(path='/tmp/dispatch-admin.png', full_page=True)
    A.click('[data-asec="profit"]'); A.wait_for_timeout(600); tp=A.inner_text('#as-profit'); print(tp[:500])
    assert 'Commandes groupées' in tp and 'Marge brute par commande' in tp and 'donnée pas encore enregistrée' in tp
    A.screenshot(path='/tmp/profit-admin.png', full_page=True)
    assert not errs, errs; b.close(); print('OK tdispatch')
