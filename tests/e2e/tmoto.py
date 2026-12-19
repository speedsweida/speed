# Speed Moto Taxi dans les vraies applis (navigateur, données fictives) :
#  1) éteint par défaut : rien dans Speed Go ; le propriétaire fixe prix et commission puis allume dans Speed Admin (2 écritures en tout)
#  2) client → offre à la MOTO, jamais à la voiture plus proche → course complète ; commission moto, prix envoyé = prix affiché
#  3) taxi à côté : prix, écran et accueil inchangés  4) Admin (attribution manuelle, filtre), Fleet, Support
#  5) arrêt : disparaît chez le client, refusé même formulaire ouvert, la course en cours se termine  6) arabe, français, anglais
from playwright.sync_api import sync_playwright
import json, time, os
SHOT=os.environ.get('SHOT_DIR','/tmp'); U='http://localhost:8766/'
src=open('/tmp/ttaxiauto.py',encoding='utf8').read(); exec(src[src.index('def route(pg)'):src.index("GH='sy3'")]); exec(src[src.index('def geo('):src.index('def seed(')])
now=int(time.time()*1000)
def pro(n,lat,veh,**k): return dict(dict(name=n,status='approved',online=True,skills=['taxi','food'],veh=veh,at='soueida-centre',rad=20,cl={'lat':lat,'lon':36.568},ogh=geo(lat,36.568),seen=now+60000,updatedAt=now),**k)
TAR={'tb':1,'tk':0.35,'pb':1.5,'pk':0.3,'fb':0.5,'fk':0.15,'cur':'SYP','rate':134.5,'wm':0,'wf':3,'comm':15}
def seed(): return dict(private={'cliX':{'role':'client','client':{'fn':'Lina','ln':'L','ph':'0990000002','em':'l@l.l','vil':'soueida-centre'}},'drvM':{'role':'pro','pro':{'fn':'Majd','ln':'M','ph':'099','em':'m@m.mm'}},'flX':{'role':'fleet','fleet':{'fn':'W','co':'Flotte W','ph':'0990'}}},
  pros={'drvM':pro('Majd M',32.715,1,fleet='flX',fleetName='Flotte W'),'car':pro('Voiture V',32.7095,0)},fleets={'flX':{'name':'Flotte W','owner':'W','phone':'0990','status':'approved','nv':2,'code':'ABC234','vehicles':[],'share':20}},config={'tarifs':TAR},restos={})
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,geolocation={'latitude':32.715,'longitude':36.568},permissions=['geolocation'],service_workers='block')
    g=c.new_page(); g.goto(U+'legal.html'); g.evaluate("d=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','ar');localStorage.setItem('osgo-tour','1');localStorage.setItem('osgo-first','1');localStorage.setItem('osgo-pro',JSON.stringify({name:'Majd M',phone:'',skills:['taxi','food'],at:'soueida-centre',rad:20,veh:1,online:true}))}",json.dumps(seed())); g.close()
    def page(uid,user,url,adm=False,w=None):
        g=c.new_page(); g.on('pageerror',lambda e:errs.append((uid+' '+str(e))[:200])); g.on('dialog',lambda d:d.accept()); route(g)
        if w: g.set_viewport_size(w)
        g.add_init_script("sessionStorage.setItem('osgo-demo-admin','1')" if adm else f"if(!sessionStorage.getItem('osgo-demo-uid')){{sessionStorage.setItem('osgo-demo-uid','{uid}');sessionStorage.setItem('osgo-demo-user','{user}')}}"); g.goto(U+url); g.wait_for_timeout(2600); return g
    db=lambda g: json.loads(g.evaluate("localStorage.getItem('osgo-demo-db')"))
    last=lambda g: max(((k,v) for k,v in db(g)['orders'].items()),key=lambda x:x[1]['createdAt'])
    to=lambda g,v: (g.evaluate("v=>{const s=document.querySelector('#to');s.value=v;s.dispatchEvent(new Event('input',{bubbles:true}))}",v),g.wait_for_timeout(800))
    usd=lambda g: float(''.join(x for x in g.inner_text('#ptot').split('\n')[1] if x.isdigit() or x=='.'))
    # ----- 1) éteint, puis réglé et allumé par le propriétaire
    C=page('cliX','0990000002@t','?app=go'); assert not C.query_selector('.gmoto') and C.query_selector('.ghero.taxi'), 'éteint par défaut : rien chez le client'
    duo=lambda g: __import__('re').sub(r' aria-pressed="\w+"','',g.inner_html('#cgrid .gduo2')); home0=duo(C); C.evaluate("document.querySelector('[data-s=\"taxi\"]').click()"); C.wait_for_timeout(500); to(C,'shahba'); taxi0=usd(C); lbl0=(C.inner_text('#ptname'),C.inner_text('#csend')); C.click('#cfback'); C.wait_for_timeout(300)
    A=page('adm','','#gestion-be34863c',True); A.evaluate("document.querySelector('[data-asec=\"settings\"]').click()"); A.wait_for_timeout(700)
    assert A.query_selector('#amoto #mtsw') and A.get_attribute('#mtsw','aria-checked')=='false'
    A.click('#mtsw'); A.wait_for_timeout(400); assert not (db(A)['config']['tarifs'].get('moto') or {}).get('on'), 'impossible à allumer sans prix'; assert A.inner_text('#mtmsg').strip(), 'explication affichée'
    for k,v in (('tb','6700'),('tk','2700'),('min','9000'),('wm','300'),('comm','12')): A.fill(f'#amoto [data-mt="{k}"]',v)
    A.click('#mtsw'); A.wait_for_timeout(300); assert not (db(A)['config']['tarifs'].get('moto') or {}).get('on'), 'changements non enregistrés : pas d’allumage'
    A.click('#mtsave'); A.wait_for_timeout(900); m=db(A)['config']['tarifs']['moto']; assert m['on'] is False and m['comm']==12 and abs(m['tb']-6700/13450)<1e-6, m
    A.click('#mtsw'); A.wait_for_timeout(900); T=db(A)['config']['tarifs']; assert T['moto']['on'] is True and T['moto']['comm']==12, T
    assert {k:T[k] for k in TAR}==TAR, ('tarifs et commission du taxi et des repas intacts',T); A.evaluate("document.querySelector('#amoto').scrollIntoView()"); A.wait_for_timeout(300); A.screenshot(path=f'{SHOT}/moto-admin.png')
    # ----- 2) commande
    C.bring_to_front(); C.wait_for_timeout(1200); assert C.query_selector('.gmoto'), 'apparaît tout seul chez le client'; assert duo(C)==home0, 'cartes Repas et Taxi inchangées'; C.screenshot(path=f'{SHOT}/moto-home.png')
    C.click('.gmoto'); C.wait_for_timeout(700); to(C,'qanawat'); shown=usd(C); assert C.is_visible('#cform .mtveh') and not C.is_visible('#cform .txveh:not(.mtveh)'); assert '🏍️' in C.inner_text('#txmeta') and '👤 4' not in C.inner_text('#txmeta'); C.screenshot(path=f'{SHOT}/moto-form.png')
    km=float(''.join(x for x in C.inner_text('#txmeta span').replace('٫','.').replace(',','.') if x.isdigit() or x=='.')); 
    # téléphone du chauffeur vidé (réglages locaux effacés), encore « en ligne » dans la base : la moto et les activités validées sont gardées
    D=page('drvM','m@m.mm','?app=driver'); P0=db(D)['pros']['drvM']; assert P0['veh']==1 and P0['skills']==['taxi','food'], ('fiche validée effacée',P0)
    if not P0['online']: D.click('#ptog'); D.wait_for_timeout(1500)
    assert db(D)['pros']['drvM']['online'] and db(D)['pros']['drvM']['veh']==1; C.bring_to_front()
    C.click('#csend'); C.wait_for_timeout(1500); oid,o=last(C); print('course',o['service'],o['km'],'km',o['total'],'$'); assert o['service']=='moto' and abs(o['total']-shown)<0.01 and abs(o['total']-max(m['min'],m['tb']+m['tk']*o['km']))<0.02, (o,shown)
    D.bring_to_front(); D.wait_for_selector('.offer .ofacc',timeout=20000); d=db(D)['orders'][oid]; assert d['disp']['pid']=='drvM' and 'car' not in (d.get('tried') or []), ('jamais la voiture, pourtant plus proche',d['disp'],d.get('tried'))
    D.wait_for_timeout(900); D.evaluate("document.querySelectorAll('.ofdet').forEach(x=>x.open=true)"); tx=D.inner_text('.offer'); assert '🏍️' in tx and '12' in D.inner_text('.ofgrid'), tx; D.screenshot(path=f'{SHOT}/moto-offer.png')
    D.click('.ofacc'); D.wait_for_timeout(2300); o=db(D)['orders'][oid]; assert o['status']==1 and o['pid']=='drvM' and o['pveh']==1
    C.bring_to_front(); C.wait_for_timeout(1500); assert 'Majd' in C.inner_text('#v-client') and C.query_selector('.txcar .mtveh'); C.screenshot(path=f'{SHOT}/moto-track.png')
    # ----- 5a) service arrêté pendant la course : elle se termine
    A.bring_to_front(); A.click('#mtsw'); A.wait_for_timeout(900); assert db(A)['config']['tarifs']['moto']['on'] is False; C.bring_to_front(); C.wait_for_timeout(900); assert not C.query_selector('.gmoto'), 'arrêté : disparaît chez le client'
    D.bring_to_front()
    for st in (2,3):
        S=D.locator('.slide:has(.slk):visible').first; S.wait_for(timeout=9000); D.wait_for_timeout(700); S.scroll_into_view_if_needed(); w=S.bounding_box(); bx=S.locator('.slk').bounding_box(); D.mouse.move(bx['x']+bx['width']/2,bx['y']+bx['height']/2); D.mouse.down(); D.mouse.move(w['x']+4,bx['y']+10,steps=12); D.mouse.up(); D.wait_for_timeout(1300); assert db(D)['orders'][oid]['status']==st, st
    assert db(D)['orders'][oid]['total']==o['total'], 'prix inchangé'
    # ----- 5b) formulaire déjà ouvert quand le service s'arrête
    A.bring_to_front(); A.click('#mtsw'); A.wait_for_timeout(800); C.bring_to_front(); C.evaluate("document.querySelectorAll('#v-client .tabs button')[0].click()"); C.wait_for_timeout(800); C.click('.gmoto'); C.wait_for_timeout(500); to(C,'qanawat'); n=len(db(C)['orders'])
    A.bring_to_front(); A.click('#mtsw'); A.wait_for_timeout(700); C.bring_to_front(); C.wait_for_timeout(900); assert len(db(C)['orders'])==n and C.is_hidden('#cform'), 'arrêté formulaire ouvert : aucune commande'
    # ----- 3) taxi identique
    C.evaluate("document.querySelector('[data-s=\"taxi\"]').click()"); C.wait_for_timeout(500); to(C,'shahba'); assert usd(C)==taxi0 and (C.inner_text('#ptname'),C.inner_text('#csend'))==lbl0 and not C.is_visible('#cform .mtveh'), 'taxi : prix et écran identiques à avant'; C.click('#cfback')
    # ----- 4) Admin, Fleet, Support
    A.bring_to_front(); A.click('#mtsw'); A.wait_for_timeout(700); d=db(A); d['orders']['mw']={'service':'moto','cid':'cliX','cname':'Lina','from':'soueida-centre','to':'qanawat','status':0,'km':5,'total':1.6,'createdAt':int(time.time()*1000),'no':'0099','tried':['drvM'],'sched':int(time.time()*1000)+3600000}
    A.evaluate("d=>{localStorage.setItem('osgo-demo-db',d);window.dispatchEvent(new StorageEvent('storage',{key:'osgo-demo-db'}))}",json.dumps(d)); A.reload(); A.wait_for_timeout(2600); A.evaluate("document.querySelector('[data-asec=\"orders\"]').click()"); A.wait_for_timeout(900)
    opt=A.query_selector('[data-asg="mw"] option[value="car"]'); assert opt and opt.get_attribute('disabled') is not None, 'attribution manuelle : la voiture est bloquée'
    A.select_option('[data-afs="svc"]','moto'); A.wait_for_timeout(700); t=A.inner_text('#as-orders'); assert 'موتو تاكسي' in t and 'Majd' in t, t[:300]; A.screenshot(path=f'{SHOT}/moto-admin-orders.png')
    F=page('flX','flX@t','?app=fleet'); F.evaluate("(document.querySelector('[data-ft=\"1\"]')||{click(){}}).click()"); F.wait_for_timeout(700); assert F.query_selector('[data-fl="sf"][data-v="moto"]'), 'Fleet : filtre Moto Taxi'; F.evaluate("document.querySelector('[data-fl=\"sf\"][data-v=\"moto\"]').click()"); F.wait_for_timeout(600); assert 'Majd' in F.inner_text('#v-fleet'); F.screenshot(path=f'{SHOT}/moto-fleet.png')
    A.bring_to_front(); A.evaluate("document.querySelector('[data-asec=\"support\"]').click()"); A.wait_for_timeout(900); A.evaluate("document.querySelector('[data-spt=\"assist\"]').click()"); A.wait_for_timeout(700); assert A.query_selector('[data-spf="svc"] option[value="moto"]'), 'Support : commande accompagnée Moto Taxi'
    # ----- 6) langues
    for l,w in (('ar','موتو تاكسي'),('fr','Moto Taxi'),('en','Moto Taxi')):
        L=c.new_page(); route(L); L.on('pageerror',lambda e:errs.append(str(e)[:200])); L.add_init_script("sessionStorage.setItem('osgo-demo-uid','cliX');sessionStorage.setItem('osgo-demo-user','0990000002@t')"); L.goto(U+'?app=go'); L.evaluate("l=>localStorage.setItem('osgo-lang',l)",l); L.reload(); L.wait_for_timeout(2400); L.click('.gmoto'); L.wait_for_timeout(500); to(L,'qanawat'); s=L.inner_text('#cform'); assert w in s and 'undefined' not in s and L.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), (l,s[:300]); L.screenshot(path=f'{SHOT}/moto-form-{l}.png'); L.close()
    print('errs',errs); b.close(); assert not errs, errs; print('OK tmoto')
