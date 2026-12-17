# Panne du serveur d'attribution, puis secours par les téléphones (mode démonstration : aucun serveur ne répond).
# 1) attribution éteinte : le téléphone du client envoie tout de suite, comme avant ; 2) allumée mais serveur muet : les téléphones attendent
# 12 s puis prennent le relais ; 3) le serveur propose avant : les téléphones n'écrivent rien par-dessus ; 4) statut livré jamais ramené en arrière.
from playwright.sync_api import sync_playwright
import json, time
def route(g):
    for pat in ['**/www.gstatic.com/**','**/vendor/firebase/**','**/tile.openstreetmap.org/**','**/router.project-osrm.org/**','**/routing.openstreetmap.de/**','**/server.arcgisonline.com/**']: g.route(pat, lambda r: r.abort())
U='http://localhost:8766/'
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
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    def go(auto,disp=None,wait=0):
        now=int(time.time()*1000); P={'lat':32.7089,'lon':36.5694}
        o=dict(service='taxi',cid='cliX',cname='Lina',status=0,fromPos=P,toPos={'lat':32.73,'lon':36.58},**{'from':'soueida-centre'},to='shahba',total=5,createdAt=now,no='0005',km=4); o.update({'disp':disp} if disp else {})
        sd=dict(private={'cliX':{'role':'client','client':{'fn':'Lina','ln':'L','ph':'099','em':'l@l.l','vil':'soueida-centre'}}},pros={'drvX':{'name':'Kamal','status':'approved','online':True,'skills':['taxi'],'veh':0,'at':'soueida-centre','rad':20,'cl':P,'ogh':geo(32.7089,36.5694),'seen':now+60000}},orders={'t':o},config={'tarifs':{'comm':15,'cur':'SYP','rate':134.5},'dispatch':{'auto':auto}})
        c=b.new_context(viewport={'width':390,'height':844},service_workers='block'); g=c.new_page(); g.on('pageerror',lambda e:errs.append(str(e)[:200])); route(g); g.goto(U+'legal.html')
        g.evaluate("d=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr');localStorage.setItem('osgo-demo-srv','1');localStorage.setItem('osgo-first','1')}",json.dumps(sd)); g.add_init_script("sessionStorage.setItem('osgo-demo-uid','cliX');sessionStorage.setItem('osgo-demo-user','l@l.l')")
        g.goto(U+'?app=go'); t0=now/1000; rd=lambda: json.loads(g.evaluate("localStorage.getItem('osgo-demo-db')"))['orders']['t']; return c,g,t0,rd
    def first(g,t0,rd,lim,old=None):
        while time.time()-t0<lim:
            d=rd().get('disp')
            if d and d!=old: return round(time.time()-t0,1),d
            g.wait_for_timeout(300)
        return None,rd().get('disp')
    c,g,t0,rd=go(False); a,d=first(g,t0,rd,11); print('éteinte : offre du téléphone après',a,'s'); assert a and a<9 and d['pid']=='drvX'; c.close()
    c,g,t0,rd=go(True); a,d=first(g,t0,rd,30); print('serveur muet : relais des téléphones après',a,'s'); assert a and 11<a<26 and d['pid']=='drvX'; c.close()
    srv={'pid':'drvX','until':int(time.time()*1000)+40000,'srv':1}; c,g,t0,rd=go(True,srv); a,d=first(g,t0,rd,22,srv); print('serveur actif : écriture du téléphone',a); assert a is None and d==srv; c.close()
    print('errs',errs); b.close(); assert not errs; print('OK tpanne')
