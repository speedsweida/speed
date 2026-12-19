# Affichage et données vraies (mode démonstration, aucune donnée réelle) : curseur en arabe, boutons jamais cachés, statuts cohérents,
# demande sans fausses statistiques, position du chauffeur visible par le client même quand le chauffeur est à l'arrêt, termes Taxi / Repas.
from playwright.sync_api import sync_playwright
import json, time
U='http://localhost:8766/'; now=int(time.time()*1000); M=60000; P={'lat':32.7089,'lon':36.5694}; Q={'lat':32.73,'lon':36.59}; H=time.localtime().tm_hour
def route(g):
    for pat in ['**/www.gstatic.com/**','**/vendor/firebase/**','**/tile.openstreetmap.org/**','**/router.project-osrm.org/**','**/routing.openstreetmap.de/**','**/server.arcgisonline.com/**','**/accounts.google.com/**']: g.route(pat, lambda r: r.abort())
def F(no,**k): return {**dict(service='food',cid='cliX',cname='لينا',rid='resX',rname='مطعم الجبل',fromPos=P,toPos=Q,to='shahba',km=4,fee=1.1,sub=5.5,total=6.6,no=no,createdAt=now-12*M),'from':'soueida-centre',**k}
def X(no,**k): return {**dict(service='taxi',cid='cliX',cname='لينا',fromPos=P,toPos=Q,to='shahba',km=4,total=2.4,no=no,createdAt=now-5*M),'from':'soueida-centre',**k}
D=dict(pid='drvX',pname='كمال',pveh=0)
def seed(orders,dem=1,**pro): return dict(private={'drvX':{'role':'pro','pro':{'fn':'كمال','ln':'ا','ph':'099','em':'k@k.kk'}},'cliX':{'role':'client','client':{'fn':'لينا','ln':'ن','ph':'098','em':'l@l.ll'}},'resX':{'role':'resto','resto':{'rn':'مطعم الجبل','fn':'س','ln':'ح','ph':'097','em':'r@r.rr'}}},
  pros={'drvX':{**{'name':'كمال','status':'approved','skills':['food','taxi'],'veh':0,'at':'soueida-centre','rad':40,'online':True,'seen':now},**pro}},restos={'resX':{'name':'مطعم الجبل','status':'approved','open':True,'at':'soueida-centre'}},
  config={'tarifs':{'fb':.5,'fk':.15,'tb':1,'tk':.35,'cur':'SYP','rate':134.5,'comm':15}},demand={('h%d'%h):{'n':(dem if dem>1 else 1 if h==H else 0)} for h in range(24)},orders=orders)
WHO={'driver':('drvX','k@k.kk'),'go':('cliX','l@l.ll'),'store':('resX','r@r.rr')}
# bouton entièrement visible : dans l'écran et rien d'autre posé dessus
VIS="""q=>{const e=document.querySelector(q);if(!e)return 'absent '+q;const r=e.getBoundingClientRect();if(r.left<-1||r.right>innerWidth+1||r.width<5)return q+' hors écran '+Math.round(r.left)+'..'+Math.round(r.right);
 for(const [a,b] of [[.15,.5],[.85,.5],[.5,.25],[.5,.75]]){const t=document.elementFromPoint(r.left+r.width*a,r.top+r.height*b);if(t&&!e.contains(t)&&!t.contains(e))return q+' caché par '+(t.id||t.className)}return ''}"""
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    def page(app,sd,lang='ar',online=True,w=360):
        uid,em=WHO[app]; ctx=b.new_context(viewport={'width':w,'height':740},geolocation={'latitude':P['lat'],'longitude':P['lon']},permissions=['geolocation'],service_workers='block'); g=ctx.new_page(); g.on('pageerror',lambda e:errs.append(str(e)[:200])); route(g)
        g.goto(U+'legal.html'); g.evaluate("([d,l,o])=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang',l);localStorage.setItem('osgo-pro',JSON.stringify({name:'كمال',phone:'',skills:['food','taxi'],at:'soueida-centre',rad:40,veh:0,online:o}))}",[json.dumps(sd),lang,online])
        g.add_init_script(f"sessionStorage.setItem('osgo-demo-uid','{uid}');sessionStorage.setItem('osgo-demo-user','{em}');"); g.goto(U+'?app='+app); g.wait_for_timeout(3500); return ctx,g
    db=lambda g: json.loads(g.evaluate("localStorage.getItem('osgo-demo-db')"))
    # 1) chauffeur en ligne, une seule commande comptée dans l'histoire : pas de « demande moyenne », pas de graphique
    ctx,g=page('driver',seed({})); s=g.inner_text('#psheet'); assert 'ما في طلبات بانتظار سائق قربك' in s and 'متوسط' not in s and not g.query_selector('.dchart') and not g.query_selector('.drush'), s[:300]
    for q in ['#precenter','#ppref','#phmb','#v-pro .drive>.pill']: x=g.evaluate(VIS,q); assert not x, x
    # curseur : le bouton part de la droite en arabe et la flèche montre la gauche (sens du geste)
    k=g.evaluate("""()=>{const s=document.querySelector('#psheet .slide').getBoundingClientRect(),e=document.querySelector('#psheet .slide .slk'),r=e.getBoundingClientRect();return [r.left+r.width/2>s.left+s.width/2,getComputedStyle(e.querySelector('bdi')).direction,new DOMMatrix(getComputedStyle(e).transform).a]}"""); assert k==[True,'ltr',-1], k
    g.evaluate("document.querySelector('#v-pro [data-t=\"p-stats\"],[data-ql=\"p-stats\"]').click()"); g.wait_for_timeout(800); assert not g.is_visible('.dgbtn'); ctx.close()
    # un seul client qui attend n'est pas une heure de pointe ; assez de commandes : le graphique revient
    sd=seed({'a':X('T1')},dem=20); sd['rush']={'now':{'at':now,'vil':'soueida-centre'}}; sd['demand']={**{f't{h}':{'n':3} for h in range(8,22)},'t19':{'n':9}}; ctx,g=page('driver',sd,online=False); s=g.inner_text('#psheet'); assert 'ساعة الذروة' not in s and g.query_selector('.dchart'), s[:300]; ctx.close()
    # 2) termes : offre de taxi ≠ livraison
    for o,yes,no in [(X('T1',disp={'pid':'drvX','until':now+900000}),['الوصول للزبون','ربحك من هذه الرحلة','تكسي'],['التوصيل','الاستلام']),(F('1',status=0,rstatus='accepted',prep=10,prepAt=now,disp={'pid':'drvX','until':now+900000}),['الاستلام','التوصيل','طعام'],[])]:
        o.setdefault('status',0); ctx,g=page('driver',seed({'a':o})); s=g.inner_text('.offer'); assert all(w in s for w in yes) and not any(w in s for w in no), s; assert not g.is_visible('.dgbtn'); ctx.close()
    # 3) statuts : le badge dit la même chose que les étapes, pour chaque état
    for st,rs,lab in [(0,'new','استُلم'),(0,'accepted','تحضير'),(1,'accepted','تحضير'),(1,'ready','جاهز'),(2,'picked','في الطريق'),(3,'picked','تم التوصيل')]:
        ctx,g=page('go',seed({'a':F('401',status=st,rstatus=rs,prep=20,prepAt=now,**(D if st else {}),**({'doneAt':now} if st==3 else {}))})); g.evaluate("document.querySelector('[data-t=\"c-list\"]').click()"); g.wait_for_timeout(700)
        x=g.inner_text('#cmine .st'); y=g.inner_text('#cmine .stepl .on'); assert x==y==lab, (st,rs,x,y); assert 'رقم 401' in g.inner_text('#cmine .ono'), g.inner_text('#cmine .ono'); ctx.close()
    ctx,g=page('go',seed({'a':X('T9',status=2,**D)})); g.evaluate("document.querySelector('[data-t=\"c-list\"]').click()"); g.wait_for_timeout(900); assert g.inner_text('#cmine .st')=='في الرحلة' and 'الوجهة' in g.inner_text('#ctrackinfo')
    for q in ['.otabs .ot-can','#ctrackw .mapsw']: x=g.evaluate(VIS,q); assert not x, x
    r=g.evaluate("(()=>{const r=document.querySelector('#ctrackw').getBoundingClientRect();return [Math.round(r.left),Math.round(r.right)]})()"); assert abs(r[0])<=1 and abs(r[1]-360)<=1, r; ctx.close()
    # 4) GPS : le chauffeur accepte à l'arrêt → sa position est partagée avec le client en quelques secondes, sans bouger
    sd=seed({'a':X('T1',status=0,disp={'pid':'drvX','until':now+900000})}); ctx,g=page('driver',sd); g.click('.ofacc'); g.wait_for_timeout(5000); d=db(g); assert d['orders']['a']['status']==1 and 'cliX' in d['pos']['drvX']['vis'] and d['pos']['drvX']['lat'], d.get('pos'); ctx.close()
    # position précise absente : aucune voiture inventée, et le client lit pourquoi
    ctx,g=page('go',seed({'a':X('T1',status=1,**D)},cl={'lat':32.712,'lon':36.572})); g.evaluate("document.querySelector('[data-t=\"c-list\"]').click()"); g.wait_for_timeout(2500); s=g.inner_text('#ctrackinfo'); print('position absente :',s); assert s.strip() and not g.query_selector('#ctrack .mk.veh'), s; ctx.close()
    # 5) Speed Store : aide dans la barre du haut, rien de caché, nom lu « Speed Store »
    ctx,g=page('store',seed({'a':F('401',status=0,rstatus='new')}))
    for q in ['#gfab','#v-resto .top .lang']: x=g.evaluate(VIS,q); assert not x, x
    L=g.evaluate("[...document.querySelectorAll('#v-resto .top .bname>*')].map(e=>e.getBoundingClientRect().left)"); assert L[0]<L[1], L; assert g.evaluate("document.documentElement.scrollWidth<=innerWidth+1"); ctx.close()
    print('errs',errs); assert not errs; b.close(); print('OK taffich')
