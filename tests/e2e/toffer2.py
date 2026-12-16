# Speed Driver : offres de Smart Dispatch V2 (données fictives, mode démonstration, aucune vraie base).
# groupe de 3 commandes, ajout de 2 commandes à une tournée en cours, refus d'un ajout (les commandes acceptées restent), livraison avant retrait,
# commande du groupe annulée pendant l'offre (tout ou rien), et offres actuelles inchangées.
from playwright.sync_api import sync_playwright
import json, time, os
exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'te2e.py')).read().split('with sync_playwright() as p:')[0].split('from playwright.sync_api import sync_playwright')[1])
SHOT=os.environ.get('SHOT_DIR','/tmp')
def food(no,rid,rn,frm,to,fee,**k):
    now=int(time.time()*1000); o=dict(service='food',cid='c'+no,cname='Lina',rid=rid,rname=rn,rstatus='accepted',prep=12,prepAt=now,**{'from':'soueida-centre'},fromPos=frm,to='soueida-centre',toPos=to,sub=4,fee=fee,total=4+fee,status=0,createdAt=now,no=no); o.update(k); return o
R1={'lat':32.7115,'lon':36.5662}; R2={'lat':32.7040,'lon':36.5790}; R3={'lat':32.7160,'lon':36.5850}
A={'lat':32.7240,'lon':36.5900}; B={'lat':32.7300,'lon':36.6010}; C={'lat':32.7100,'lon':36.6000}; D={'lat':32.6960,'lon':36.5900}
def disp(grp,seq,**k):
    now=int(time.time()*1000); d=dict(pid='drvX',until=now+150000,at=now,srv=2,grp=grp,prim=grp,seq=seq,dkm=3.1,dmin=9,km=9.4,min=34); d.update(k); return d
def seed(orders,lang):
    now=int(time.time()*1000)
    return dict(private={'drvX':{'role':'pro','pro':{'fn':'Kamal','ln':'K','ph':'099','em':'k@k.kk'}}},pros={'drvX':{'name':'Kamal K','status':'approved','skills':['food','taxi'],'veh':0,'at':'soueida-centre','rad':40,'online':True,'lat':32.7089,'lon':36.5694,'seen':now}},
      config={'dispatch':{'mode':'live','liveOn':True,'engine':'v2'},'tarifs':{'fb':.5,'fk':.15,'cur':'SYP','rate':134.5,'comm':15}},orders=orders)
def db(g): return json.loads(g.evaluate("localStorage.getItem('osgo-demo-db')"))
def st(g): return {k:(v['status'],v.get('pid'),v.get('stackPct')) for k,v in db(g)['orders'].items()}
def visible(g): # tout le trajet (repères) est visible au-dessus du panneau de l'offre
    top=g.evaluate("document.querySelector('#psheet').getBoundingClientRect().top"); Y=g.evaluate("[...document.querySelectorAll('.mk.stp i')].map(e=>e.getBoundingClientRect().y)"); assert Y and all(0<y<top for y in Y),('trajet caché',Y,top)
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    def page(orders,lang='ar'):
        ctx=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,geolocation={'latitude':32.7089,'longitude':36.5694},permissions=['geolocation'],service_workers='block')
        g=ctx.new_page(); g.on('pageerror',lambda e:errs.append(str(e)[:200])); route(g); g.route('**/server.arcgisonline.com/**', lambda r: r.abort())
        g.goto('http://localhost:8766/legal.html'); g.evaluate("([d,l])=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang',l);localStorage.setItem('osgo-map','plan');localStorage.setItem('osgo-pro',JSON.stringify({name:'Kamal K',phone:'',skills:['food','taxi'],at:'soueida-centre',rad:40,veh:0,online:true}))}",[json.dumps(seed(orders,lang)),lang])
        g.add_init_script("sessionStorage.setItem('osgo-demo-uid','drvX');sessionStorage.setItem('osgo-demo-user','k@k.kk');")
        g.goto('http://localhost:8766/?app=driver'); g.wait_for_timeout(3500); return g
    seq=['p:o1','p:o2','p:o3','d:o2','d:o1','d:o3']
    three=lambda: {'o1':food('101','r1','مطعم الياسمين',R1,A,1.12,rstatus='ready',disp=disp('o1',seq,n=3)),'o2':food('102','r1','مطعم الياسمين',R1,C,1.0,rstatus='ready',disp=disp('o1',seq,n=3,stack=1,sp=27)),'o3':food('103','r2','مشاوي الجبل',R2,B,1.2,disp=disp('o1',seq,n=3,stack=1,sp=25))}
    # 1) groupe de 3 commandes, 2 restaurants
    G=page(three()); G.wait_for_selector('.of2'); tx=G.inner_text('.of2'); print(tx)
    for w in ['الأجرة الإجمالية لجميع الطلبات','مطعم الياسمين','مشاوي الجبل','جاهز','قبول 3 طلبات','34','9,4']: assert w in tx, w
    amt=round((1.12+1.0*.27+1.2*.25)*.85*13450); shown=int(''.join(c for c in G.inner_text('.of2 .ofamt') if c.isdigit())); assert abs(shown-amt)<=2,(shown,amt)
    mk=G.evaluate("[...document.querySelectorAll('.mk.stp')].map(e=>e.className.split(' ').find(c=>c==='r'||c==='c'))"); assert mk.count('r')==2 and mk.count('c')==3, mk
    col=G.evaluate("[getComputedStyle(document.querySelector('.mk.stp.r i')).backgroundColor,getComputedStyle(document.querySelector('.mk.stp.c i')).backgroundColor]"); assert col==['rgb(30, 136, 255)','rgb(34, 197, 94)'], col
    G.wait_for_timeout(800); visible(G); G.screenshot(path=f'{SHOT}/v2-group.png'); G.click('.ofacc'); G.wait_for_timeout(1200)
    s=st(G); assert all(s[k][0]==1 and s[k][1]=='drvX' for k in s) and s['o1'][2] is None and s['o2'][2]==27 and s['o3'][2]==25, s
    sq=G.inner_text('.stk.seq'); order=[l for l in sq.split('\n') if 'n°' in l]; assert [l.split('n° ')[1][:3] for l in order]==['101','102','103','102','101','103'], order
    G.screenshot(path=f'{SHOT}/v2-trip.png')
    # 2) ajout de DEUX commandes à une tournée en cours ; livraison d'abord (o1 déjà récupérée), puis nouveaux retraits
    sq2=['d:o1','p:o4','p:o5','d:o4','d:o5']
    def cur(): 
        x={'o1':food('101','r1','مطعم الياسمين',R1,A,1.12,status=2,pid='drvX',rstatus='picked'),'o4':food('104','r3','بيتزا الساحة',R3,B,1.1,rstatus='ready',disp=disp('o4',sq2,n=2,stack=1,sp=26)),'o5':food('105','r3','بيتزا الساحة',R3,C,1.15,disp=disp('o4',sq2,n=2,stack=1,sp=30))}; return x
    G=page(cur()); G.wait_for_selector('.of2.add'); tx=G.inner_text('.of2'); print(tx)
    for w in ['+','إضافة إلى الرحلة','بيتزا الساحة','+9 د','+3,1 كم','الرفض لا يلغي']: assert w in tx, w
    G.wait_for_timeout(800); visible(G); G.screenshot(path=f'{SHOT}/v2-add.png')
    # 3) refus de l'ajout : rien ne change pour la commande acceptée, aucune pénalité
    G.click('.ofno'); G.wait_for_timeout(1000); d=db(G); assert d['orders']['o1']['status']==2 and d['orders']['o1']['pid']=='drvX'
    for k in ['o4','o5']: assert d['orders'][k]['status']==0 and d['orders'][k]['disp'] is None and 'drvX' in d['orders'][k]['tried'], d['orders'][k]
    assert not d['pros']['drvX'].get('refAt'), 'pas de pénalité'; assert not G.query_selector('.of2')
    # … et acceptation : la livraison en cours reste la première étape, puis les nouveaux retraits
    G=page(cur()); G.wait_for_selector('.of2.add'); G.click('.ofacc'); G.wait_for_timeout(1200); s=st(G); assert s['o4'][0]==1 and s['o5'][0]==1 and s['o1'][0]==2, s
    o=[l.split('n° ')[1][:3] for l in G.inner_text('.stk.seq').split('\n') if 'n°' in l]; assert o==['101','104','105','104','105'], o
    G.screenshot(path=f'{SHOT}/v2-after-add.png')
    # 4) une commande du groupe est annulée pendant l'offre : tout ou rien, aucune commande prise à moitié
    G=page(three()); G.wait_for_selector('.of2'); G.evaluate("()=>{const g=document.querySelector('.ofacc');const d=JSON.parse(localStorage.getItem('osgo-demo-db'));d.orders.o2.status=-1;localStorage.setItem('osgo-demo-db',JSON.stringify(d));window.dispatchEvent(new StorageEvent('storage',{key:'osgo-demo-db'}));g.click()}"); G.wait_for_timeout(1500)
    s=st(G); print('annulation', s); assert not (s['o1'][0]==1 and s['o2'][0]==1 and s['o3'][0]==1) and s['o2'][0]==-1, s
    # 5) refus d'un groupe entier : avertissement habituel, puis les 3 commandes sont rendues
    G=page(three(),'fr'); G.wait_for_selector('.of2'); assert 'Accepter les 3 commandes' in G.inner_text('.of2'); G.click('.ofno'); G.wait_for_timeout(400); G.click('[data-a="refuse2"]'); G.wait_for_timeout(800); s=db(G)['orders']; assert all(s[k]['disp'] is None and s[k]['status']==0 for k in s), s
    # 6) anglais
    G=page(cur(),'en'); G.wait_for_selector('.of2.add'); assert 'Add to trip' in G.inner_text('.of2')
    print('errs',errs); assert not errs; b.close(); print('OK toffer2')
