# UN SEUL taxi, aucune commande repas : la course arrive toute seule chez le chauffeur (aucune action de l'équipe).
#  1) parcours complet : commande → offre → acceptation → suivi GPS (véhicule à l'arrêt) → en route → terminée, statuts identiques chez client, chauffeur et admin
#  2) le client ferme son appli et le téléphone du chauffeur le plus proche dort : le suivant reçoit la course
#  3) téléphone du chauffeur avec une horloge en avance de 2 minutes : il voit quand même l'offre
#  4) aucune fausse « heure de pointe », aucune vieille commande affichée comme une demande réelle
from playwright.sync_api import sync_playwright
import json, time, os, sys
SHOT=os.environ.get('SHOT_DIR','/tmp'); ONLY=os.environ.get('ONLY','1234')
def route(pg):
    for pat in ['**/www.gstatic.com/**','**/vendor/firebase/**','**/tile.openstreetmap.org/**','**/router.project-osrm.org/**','**/routing.openstreetmap.de/**','**/server.arcgisonline.com/**']: pg.route(pat, lambda r: r.abort())
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.js', content_type='application/javascript'))
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.css', content_type='text/css'))
GH='sy3'  # la case exacte est publiée par l'appli du chauffeur
def pro(name,lat,seen,**k): return dict(dict(name=name,status='approved',online=True,skills=['taxi','food'],veh=0,at='soueida-centre',rad=20,cl={'lat':lat,'lon':36.568},seen=seen,updatedAt=seen),**k)
def geo(lat,lon,n=6):
    B='0123456789bcdefghjkmnpqrstuvwxyz'; a=[-90,90]; o=[-180,180]; h='';bit=0;ch=0;ev=True
    while len(h)<n:
        r=o if ev else a; v=lon if ev else lat; m=sum(r)/2
        if v>=m: ch|=16>>bit; r[0]=m
        else: r[1]=m
        ev=not ev
        if bit<4: bit+=1
        else: h+=B[ch];bit=0;ch=0
    return h
def seed(now,ghost=False,extra=None):
    d=dict(private={'cliX':{'role':'client','client':{'fn':'Lina','ln':'L','ph':'0990000002','em':'l@l.l','vil':'soueida-centre'}},'drvA':{'role':'pro','pro':{'fn':'Kamal','ln':'K','ph':'099','em':'k@k.kk'}}},
      pros={'drvA':pro('Kamal K',32.712,now,ogh=geo(32.712,36.568))},config={'tarifs':{'cur':'SYP','rate':134.5,'comm':15}})
    if ghost: d['pros']['ghost']=pro('Ghost',32.709,now+60000,ogh=geo(32.709,36.568))  # en ligne pour la base, mais téléphone endormi
    d.update(extra or {}); return d
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]; rep={}
    def ctx(seedv,lang='ar',perm=True):
        c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,geolocation={'latitude':32.712,'longitude':36.568},permissions=['geolocation'] if perm else [],service_workers='block')
        g=c.new_page(); g.goto('http://localhost:8766/legal.html'); g.evaluate("([d,l])=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang',l);localStorage.setItem('osgo-tour','1');localStorage.setItem('osgo-first','1');localStorage.setItem('osgo-pro',JSON.stringify({name:'Kamal K',phone:'',skills:['taxi','food'],at:'soueida-centre',rad:20,veh:0,online:true}))}",[json.dumps(seedv),lang]); g.close(); return c
    def page(c,uid,user,url,pre=''):
        g=c.new_page(); g.on('pageerror',lambda e:errs.append(str(e)[:200])); route(g); g.add_init_script(pre+f"if(!sessionStorage.getItem('osgo-demo-uid')){{sessionStorage.setItem('osgo-demo-uid','{uid}');sessionStorage.setItem('osgo-demo-user','{user}')}}"); g.goto('http://localhost:8766/'+url); return g
    db=lambda g: json.loads(g.evaluate("localStorage.getItem('osgo-demo-db')"))
    def order(C):
        C.wait_for_timeout(2600); C.click('#cgrid .ghero.taxi [data-s="taxi"]'); C.wait_for_timeout(700)
        C.evaluate("(()=>{const s=document.querySelector('#to');s.value='shahba';s.dispatchEvent(new Event('change',{bubbles:true}))})()"); C.wait_for_timeout(700); C.click('#csend'); C.wait_for_timeout(800)
        O={k:v for k,v in db(C)['orders'].items() if v.get('status')==0}; assert len(O)==1 and list(O.values())[0]['service']=='taxi'; return list(O)[0]
    def step(n,f):
        if str(n) not in ONLY: return
        try: f(); rep[n]='OK'
        except Exception as e: rep[n]='ECHEC '+str(e)[:160].replace('\n',' ')
    def s1():
        now=int(time.time()*1000); c=ctx(seed(now)); D=page(c,'drvA','k@k.kk','?app=driver'); D.wait_for_timeout(2500); C=page(c,'cliX','0990000002@t','?app=go'); t0=time.time(); oid=order(C)
        D.bring_to_front(); D.wait_for_selector('.offer .ofacc',timeout=15000); print('offre reçue', round(time.time()-t0,1),'s'); o=db(D)['orders'][oid]; assert not o['disp'].get('adm') and o['disp']['pid']=='drvA'
        assert all(v['service']=='taxi' for v in db(D)['orders'].values()), 'aucun repas'; D.wait_for_timeout(900); D.screenshot(path=f'{SHOT}/taxi-offer.png')
        tot=o['total']; D.click('.ofacc'); D.wait_for_timeout(2500); d=db(D); o=d['orders'][oid]; assert o['status']==1 and o['pid']=='drvA'
        P=(d.get('pos') or {}).get('drvA') or {}; assert 'cliX' in P.get('vis',[]), ('position partagée avec le client dès l’acceptation, sans bouger',P)
        C.bring_to_front(); C.wait_for_timeout(1800); tc=C.inner_text('#v-client'); assert 'Kamal' in tc, 'le client voit son chauffeur'; C.screenshot(path=f'{SHOT}/taxi-client.png')
        A=c.new_page(); route(A); A.add_init_script("sessionStorage.setItem('osgo-demo-admin','1')"); A.goto('http://localhost:8766/#gestion-be34863c'); A.wait_for_timeout(2500); A.evaluate("document.querySelector('[data-asec=\"orders\"]').click()"); A.wait_for_timeout(900); assert 'Kamal' in A.inner_text('#adminbody'), 'admin voit le chauffeur'
        D.bring_to_front()
        for st in (2,3):
            D.wait_for_timeout(600); D.evaluate("id=>{const d=document.querySelector(`[data-a=\"next\"][data-id=\"${id}\"]`);if(d)d.click()}",oid); D.wait_for_timeout(900)
            if db(D)['orders'][oid]['status']!=st: # bouton à glisser
                s=D.query_selector('.slide .slk'); bx=s.bounding_box(); w=D.query_selector('.slide').bounding_box(); D.mouse.move(bx['x']+bx['width']/2,bx['y']+bx['height']/2); D.mouse.down(); D.mouse.move(w['x']+4,bx['y']+10,steps=12); D.mouse.up(); D.wait_for_timeout(1200)
            assert db(D)['orders'][oid]['status']==st, st
        d=db(D); assert d['orders'][oid]['total']==tot, 'prix inchangé'; D.wait_for_timeout(1500); assert 'cliX' not in db(D)['pos']['drvA'].get('vis',[]), 'course finie : le client ne voit plus la position'
        C.bring_to_front(); C.wait_for_timeout(1200); A.bring_to_front(); A.wait_for_timeout(800); c.close()
    def s2():
        now=int(time.time()*1000); c=ctx(seed(now,ghost=True)); D=page(c,'drvA','k@k.kk','?app=driver'); D.wait_for_timeout(2500); C=page(c,'cliX','0990000002@t','?app=go'); oid=order(C); C.wait_for_timeout(1500); print('1re offre', db(C)['orders'][oid].get('disp')); C.close(); D.bring_to_front()
        t0=time.time(); D.wait_for_selector('.offer .ofacc',timeout=150000); print('client parti : offre reçue après', round(time.time()-t0),'s'); assert db(D)['orders'][oid]['disp']['pid']=='drvA'; c.close()
    def s3():
        now=int(time.time()*1000); c=ctx(seed(now)); D=page(c,'drvA','k@k.kk','?app=driver',"(()=>{const n=Date.now.bind(Date);Date.now=()=>n()+120000})();"); D.wait_for_timeout(3000); C=page(c,'cliX','0990000002@t','?app=go'); order(C); D.bring_to_front(); D.wait_for_selector('.offer .ofacc',timeout=12000); c.close()
    def s4():
        now=int(time.time()*1000); old={'old1':dict(service='taxi',cid='z',status=0,**{'from':'soueida-centre'},to='shahba',total=3,createdAt=now-9*3600000,no='0009')}
        for i in range(3): old[f'old{i+2}']=dict(old['old1'],no=str(i))
        c=ctx(seed(now,extra=dict(orders=old,rush={'now':{'at':now-60000,'vil':'shahba'}},demand={'h%d'%h:{'n':1} for h in range(0,24,5)}))); D=page(c,'drvA','k@k.kk','?app=driver'); D.wait_for_timeout(3500); D.screenshot(path=f'{SHOT}/driver-idle.png'); tx=D.inner_text('#psheet')
        assert not D.query_selector('.drush') and not D.query_selector('.dlv.l3') and not D.query_selector('.dchart'), ('fausse pointe',tx[:200]); assert not D.query_selector('.offer'), 'vieille commande proposée'; c.close()
        c=ctx(seed(now,extra=dict(rush={'now':{'at':int(time.time()*1000),'vil':'admin'}}))); D=page(c,'drvA','k@k.kk','?app=driver'); D.wait_for_timeout(3000); assert not D.query_selector('.drush'), 'aucune commande en attente : aucune alerte, même signalée'; c.close()
    for n,f in ((1,s1),(2,s2),(3,s3),(4,s4)): step(n,f)
    print(rep); print('errs',errs); b.close(); assert not errs and all(v=='OK' for v in rep.values()), rep; print('OK ttaxiauto')
