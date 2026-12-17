from playwright.sync_api import sync_playwright
import json, time, sys
exec(open('/tmp/tbon.py').read().split('with sync_playwright')[0])
now=int(time.time()*1000)
O={}
import random; random.seed(3)
for i in range(40):
    st=3 if i>5 else [0,1,2,0,1,3][i]
    food=i%2==0
    o={'service':'food' if food else 'taxi','cid':'cliX','cname':'Lina','from':'soueida-centre','to':'shahba','status':st,'km':4+i%9,'createdAt':now-i*5*3600e3,'no':f'{100+i}','pay':'cash'}
    if food: o.update({'rid':'resX','rname':'Chez Sami','sub':6+i%5,'fee':1.5,'total':7.5+i%5,'items':[{'mid':'m1','n':'Shawarma','p':2,'q':2},{'mid':'m2','n':'Pepsi','p':1,'q':1}],'rstatus':['new','accepted','ready','new','picked','picked'][i] if i<6 else 'picked'})
    else: o.update({'total':3+i%6})
    if st>=1: o.update({'pid':'d%d'%(i%3),'pname':['Karim','Rami','Fadi'][i%3],'fleet':'flX'})
    if st==3: o['doneAt']=o['createdAt']+1800e3
    O['o%d'%i]=o
# Synthetic operational projections only; this does not implement a production writer.
OPS={oid:{**{k:int(o[k]) if k in ('createdAt','doneAt') else o[k] for k in ('fleet','pid','status','service','createdAt','doneAt','km') if k in o}, 'id':oid,
          **({k:o[k] for k in ('from','to') if k in o} if o['status'] in (1,2) else {})}
     for oid,o in O.items() if o.get('fleet')}
pros={f'd{i}':{'name':['Karim','Rami','Fadi'][i],'status':'approved','online':i<2,'seen':now,'skills':['taxi','food'],'fleet':'flX','fleetName':'Taxi Wissam','at':'soueida-centre','wk':{time.strftime('%Y-%m-%d'):90+i*30}} for i in range(3)}
seed={'private':{'resX':{'role':'resto','resto':{'fn':'Sami','ln':'A','ph':'0990000003','rn':'Chez Sami','ra':'soueida-centre'}},'flX':{'role':'fleet','fleet':{'fn':'Wissam','co':'Taxi Wissam','ph':'0990'}},'cliX':{'role':'client','client':{'fn':'Lina','ln':'L','ph':'0990000002','vil':'soueida-centre'}}},
 'restos':{'resX':{'name':'Chez Sami','phone':'0990000003','owner':'Sami A','status':'approved','open':True,'at':'soueida-centre','cui':'grill','menu':[{'id':'m1','n':'Shawarma','p':2,'av':True,'cat':'Grillades','stock':12},{'id':'m2','n':'Pepsi','p':1,'av':True,'cat':'Boissons'},{'id':'m3','n':'Menu Shawarma','p':4,'av':True,'cat':'Menus','combo':['Shawarma','Frites','Pepsi']}]}},
 'fleets':{'flX':{'name':'Taxi Wissam','owner':'Wissam K','phone':'0990','status':'approved','nv':4,'code':'ABC234','vehicles':[{'id':'v1','plate':'123456','model':'Kia Rio','type':0,'ins':'2027-01-02'},{'id':'v2','plate':'654321','model':'Hyundai','type':0}]}},
 'fleetaccounts':{'flX':{'share':20}},
 'pros':pros,'orders':O,'fleetorderops':OPS,'wallets':{'resX':{'bal':42.5}}}
W=int(sys.argv[1]) if len(sys.argv)>1 else 1280; H=int(sys.argv[2]) if len(sys.argv)>2 else 860
LANGS=sys.argv[3].split(',') if len(sys.argv)>3 else ['fr']
WHAT=sys.argv[4].split(',') if len(sys.argv)>4 else ['store','fleet','admin']
with sync_playwright() as p:
    b=p.chromium.launch()
    for lang in LANGS:
        ctx=b.new_context(viewport={'width':W,'height':H}, service_workers='block')
        errs=[]
        s0=ctx.new_page(); route(s0); s0.goto('http://localhost:8766/legal.html'); s0.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','%s')}"%lang, json.dumps(seed)); s0.close()
        def page(uid,url,adm=False):
            pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(uid+' '+str(e)[:200])); route(pg)
            pg.add_init_script(("sessionStorage.setItem('osgo-demo-admin','1');" if adm else "sessionStorage.setItem('osgo-demo-uid','%s');sessionStorage.setItem('osgo-demo-user','%s@t');"%(uid,uid)))
            pg.goto(url); pg.wait_for_timeout(2200); return pg
        tag=f'{W}-{lang}'
        if 'store' in WHAT:
            R=page('resX','http://localhost:8766/?app=store'); R.screenshot(path=f'/tmp/ui-store-{tag}.png')
            for t in ['r-menu','r-stats','r-me']:
                if R.query_selector(f'[data-t="{t}"]'): R.click(f'[data-t="{t}"]'); R.wait_for_timeout(500); R.screenshot(path=f'/tmp/ui-store-{t}-{tag}.png', full_page=True)
        if 'fleet' in WHAT:
            F=page('flX','http://localhost:8766/?app=fleet'); F.screenshot(path=f'/tmp/ui-fleet-{tag}.png', full_page=True)
            for i in [1,5,6]:
                if F.query_selector(f'[data-ft="{i}"]'): F.click(f'[data-ft="{i}"]'); F.wait_for_timeout(500); F.screenshot(path=f'/tmp/ui-fleet-{i}-{tag}.png', full_page=True)
        if 'admin' in WHAT:
            A=page('adm','http://localhost:8766/#gestion-be34863c',True); A.screenshot(path=f'/tmp/ui-admin-{tag}.png')
            for s in ['orders','drivers','finance']:
                if A.query_selector(f'[data-asec="{s}"]'): A.click(f'[data-asec="{s}"]'); A.wait_for_timeout(500); A.screenshot(path=f'/tmp/ui-admin-{s}-{tag}.png')
        print(lang,'errors',errs[:5]); ctx.close()
