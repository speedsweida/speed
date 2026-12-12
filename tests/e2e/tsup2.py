# Speed Support v2 (mode démonstration, « téléphones » réels dans un navigateur) : échanges entre Speed Go, Driver, Store et Speed Admin.
# 1) « التواصل مع الدعم » ouvre une vraie conversation, liée à la commande, avec l'en-tête de la commande — RIEN n'est enregistré ni notifié
#    tant que l'utilisateur n'a pas écrit (clics accidentels, retour, Échap) ; 2) double appui = une seule conversation ; reprise sans doublon ;
# 3) Speed Admin › Speed Support : menu avec compteur, boîte de réception, non lues, recherche (nom, téléphone, n° de commande),
#    application d'origine, attribution, fiche de la commande, réponse en temps réel, « lu », « écrit… », pièces jointes,
#    résolue / fermée / rouverte ; tableau de bord = résumé seulement ; 4) anciennes réclamations conservées ; 5) arabe RTL, anglais, sombre.
from playwright.sync_api import sync_playwright
import json, time, zlib, struct
def png(w,h):
    raw=b''.join(b'\x00'+b'\x00\x80\xff'*w for _ in range(h))
    def ch(t,d): return struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d)&0xffffffff)
    return b'\x89PNG\r\n\x1a\n'+ch(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+ch(b'IDAT',zlib.compress(raw))+ch(b'IEND',b'')
open('/tmp/photo2.png','wb').write(png(60,40)); open('/tmp/facture.pdf','wb').write(b'%PDF-1.4\n% test Speed\n')
def route(pg):
    for u in ['**/www.gstatic.com/**','**/vendor/firebase/**','**/server.arcgisonline.com/**','**/tile.openstreetmap.org/**','**/router.project-osrm.org/**','**/routing.openstreetmap.de/**','**/nominatim**']: pg.route(u, lambda r: r.abort())
now=int(time.time()*1000)
seed={'private':{'cliX':{'role':'client','client':{'fn':'Lina','ln':'Haddad','ph':'0991234567','vil':'shahba'}},
                 'drvX':{'role':'pro','pro':{'fn':'Kamal','ln':'K','ph':'0990000001','em':'k@k.k'}},
                 'resX':{'role':'resto','resto':{'fn':'Sami','ln':'A','ph':'0990000003','em':'s@s.s','rn':'Chez Sami','ra':'soueida-centre'}}},
  'pros':{'drvX':{'name':'Kamal K','status':'approved','skills':['food','taxi'],'veh':1,'at':'soueida-centre','rad':10,'online':True}},
  'restos':{'resX':{'name':'Chez Sami','phone':'0990000003','owner':'Sami A','status':'approved','open':True,'at':'soueida-centre','cui':'grill','menu':[{'id':'m1','n':'Shawarma','p':2,'av':True}]}},
  'orders':{'o1':{'service':'food','cid':'cliX','cname':'Lina','pid':'drvX','pname':'Kamal K','rid':'resX','rname':'Chez Sami','rstatus':'ready','status':2,'from':'soueida-centre','to':'shahba','sub':4,'fee':2,'total':6,'createdAt':now-900000,'no':'041','items':[{'n':'Shawarma','q':2,'p':2}],'hist':[{'at':now-900000,'act':'created'}]},
            'o2':{'service':'food','cid':'cliY','cname':'Rami','rid':'resX','rname':'Chez Sami','rstatus':'new','status':0,'from':'soueida-centre','to':'qanawat','sub':2,'fee':1.5,'total':3.5,'createdAt':now-300000,'no':'052','items':[{'n':'Shawarma','q':1,'p':2}]}},
  # ancienne réclamation (ancien système) : doit rester visible et traitable
  'tickets':{'kold1':{'uid':'cliX','role':'client','name':'Lina','cat':'pay','oid':'','st':'open','at':now-86400000*3,'upd':now-86400000*3,'msgs':[{'by':'u','txt':'ancienne réclamation de paiement','at':now-86400000*3}]}}}
db=lambda pg: json.loads(pg.evaluate("localStorage.getItem('osgo-demo-db')"))
sups=lambda pg: {k:v for k,v in db(pg).get('sup',{}).items()}
msgs=lambda pg,sid: sorted(db(pg).get('sup/'+sid+'/m',{}).values(), key=lambda m:m['at'])
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844}, service_workers='block')
    W=ctx.new_page(); route(W); W.goto('http://localhost:8766/legal.html'); W.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','ar')}", json.dumps(seed))
    def phone(uid, user, app):
        pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(uid+' '+str(e)[:300])); route(pg)
        pg.add_init_script("sessionStorage.setItem('osgo-demo-uid','%s');sessionStorage.setItem('osgo-demo-user','%s')" % (uid, user)); pg.goto('http://localhost:8766/?app='+app); pg.wait_for_timeout(2300); return pg
    # ---------- 1) Speed Go : ouvrir le support depuis la commande, sans écrire ----------
    C=phone('cliX','0991234567@tel.speed-sy.app','go'); C.click('[data-t="c-list"]'); C.wait_for_timeout(700)
    bt=C.query_selector('#cmine [data-a="supo"]'); assert bt and 'التواصل مع الدعم' in bt.inner_text()
    for close in ['back','escape','back']:   # clics accidentels : ouvrir puis quitter sans écrire
        C.click('#cmine [data-a="supo"]'); C.wait_for_timeout(700)
        h=C.inner_text('#lchat'); assert 'طلب رقم 041' in h and 'Shawarma' in h and 'في الطريق' in h, 'en-tête de la commande : numéro, contenu, état'
        assert not C.query_selector('#lchat .lchuman'), 'pas de choix de sujet / de bouton à toucher avant de parler'
        if close=='back': C.click('#lchat [data-lc="close"]')
        else: C.keyboard.press('Escape')
        C.wait_for_timeout(400); assert not C.query_selector('#lchat'), 'fermée'
    assert not sups(C), 'aucune conversation enregistrée sans message (aucune notification possible)'
    # ---------- 2) premier message : double appui très rapide = une seule conversation ----------
    C.click('#cmine [data-a="supo"]'); C.wait_for_timeout(600)
    C.fill('#lcin','الأكل وصل بارد'); C.evaluate("()=>{const b=document.querySelector('#lchat [data-lc=\"send\"]'); b.click(); document.getElementById('lcin').value='والطلب ناقص'; b.click();}"); C.wait_for_timeout(1500)
    S=sups(C); print('conv', S); assert len(S)==1, 'une seule conversation malgré le double appui'
    sid,cv=list(S.items())[0]; assert cv['oid']=='o1' and cv['ono']=='041' and cv['st']=='wait' and cv['app']=='go' and cv['last']['txt'], cv
    M=msgs(C,sid); assert [m['txt'] for m in M if m['by']=='u']==['الأكل وصل بارد','والطلب ناقص'], M
    C.set_input_files('#lchat [data-lcf="img"]','/tmp/photo2.png'); C.wait_for_timeout(1500)
    assert any(m.get('att',{}).get('kind')=='img' for m in msgs(C,sid)), 'photo envoyée'
    C.screenshot(path='/tmp/sup2-go-ar.png')
    # reprise : rouvrir depuis la commande reprend la même conversation (pas de doublon)
    C.click('#lchat [data-lc="close"]'); C.wait_for_timeout(300); C.click('#cmine [data-a="supo"]'); C.wait_for_timeout(900)
    assert 'والطلب ناقص' in C.inner_text('#lchat') and len(sups(C))==1, 'conversation reprise'
    C.click('#lchat [data-lc="close"]'); C.wait_for_timeout(300)
    # ---------- Speed Driver : support depuis la course ----------
    D=phone('drvX','0990000001@t','driver'); D.wait_for_timeout(500)
    db_=db(D); D.evaluate("localStorage.setItem('osgo-pro',JSON.stringify({name:'Kamal K',phone:'',skills:['food','taxi'],at:'soueida-centre',rad:10,veh:1,online:false}))"); D.reload(); D.wait_for_timeout(2300)
    D.click('[data-a="supo"][data-id="o1"]'); D.wait_for_timeout(800); assert 'طلب رقم 041' in D.inner_text('#lchat')
    assert len(sups(D))==1, 'ouvrir côté chauffeur n’écrit rien'
    D.fill('#lcin','الزبون ما عم يرد'); D.click('#lchat [data-lc="send"]'); D.wait_for_timeout(1000)
    dv=[v for v in sups(D).values() if v['uid']=='drvX']; assert len(dv)==1 and dv[0]['app']=='driver' and dv[0]['role']=='pro', dv
    D.click('#lchat [data-lc="close"]')
    # ---------- Speed Store : support depuis une commande du restaurant ----------
    R=phone('resX','0990000003@t','store'); R.wait_for_timeout(500)
    R.click('[data-a="supo"][data-id="o2"]'); R.wait_for_timeout(800); assert 'طلب رقم 052' in R.inner_text('#lchat')
    R.fill('#lcin','الزبون طلب تغيير العنوان'); R.keyboard.press('Enter'); R.wait_for_timeout(1000)
    rv=[v for v in sups(R).values() if v['uid']=='resX']; assert len(rv)==1 and rv[0]['app']=='store' and rv[0]['oid']=='o2', rv
    R.click('#lchat [data-lc="close"]')
    # ---------- 3) Speed Admin › Speed Support ----------
    A=b.new_context(viewport={'width':1400,'height':900}, service_workers='block').new_page(); A.on('pageerror',lambda e:errs.append('A '+str(e)[:300])); route(A)
    A.goto('http://localhost:8766/legal.html'); A.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr')}", json.dumps(db(C)))
    A.add_init_script("sessionStorage.setItem('osgo-demo-admin','1')"); A.goto('http://localhost:8766/#gestion-be34863c'); A.wait_for_timeout(3000)
    nav=A.query_selector('#anav [data-asec="support"]'); assert nav, 'section Speed Support dans le menu principal'
    assert 'Assistance' in A.evaluate("document.getElementById('anav').textContent"), 'groupe du menu'
    unr=lambda pg: sum(max(0,c.get('cU',0)-c.get('rA',0)) for c in sups(pg).values() if c.get('st')!='bot')
    assert unr(A)==5 and nav.query_selector('i') and nav.query_selector('i').inner_text()==str(unr(A)), ('compteur = vrais messages non lus', nav.inner_text(), unr(A))
    dsh=A.inner_text('#as-dash'); assert 'Speed Support' in dsh and 'message(s) non lu(s)' in dsh, 'résumé du tableau de bord'
    assert 'ancienne réclamation de paiement' not in dsh, 'le tableau de bord ne contient plus la boîte de réception'
    A.click('#as-dash .supsum [data-ago="support"]'); A.wait_for_timeout(800)
    t=A.inner_text('#as-support'); print(t[:500]); assert 'Boîte de réception' in t and 'Non lues' in t and 'Résolues' in t and 'Fermées' in t
    assert 'Lina' in t and 'Kamal' in t and 'Chez Sami' in t and 'n° 041' in t and 'n° 052' in t
    for app in ['Go','Driver','Store']: assert A.query_selector(f'.dkc .dkapp:text-is("{app}")'), 'application d’origine '+app
    # recherche : téléphone, numéro de commande, nom
    A.fill('#dkq','0991234567'); A.wait_for_timeout(300); L=A.query_selector_all('.dkc'); assert len(L)==1 and 'Lina' in L[0].inner_text(), 'recherche par téléphone'
    A.fill('#dkq','052'); A.wait_for_timeout(300); L=A.query_selector_all('.dkc'); assert len(L)==1 and 'Chez Sami' in L[0].inner_text(), 'recherche par n° de commande'
    A.fill('#dkq','kamal'); A.wait_for_timeout(300); L=A.query_selector_all('.dkc'); assert len(L)==1 and 'Driver' in L[0].inner_text(), 'recherche par nom'
    A.fill('#dkq',''); A.click('[data-dka="store"]'); A.wait_for_timeout(300); assert len(A.query_selector_all('.dkc'))==1, 'filtre par application'
    A.click('[data-dka="all"]'); A.wait_for_timeout(200)
    A.click('[data-dkf="unread"]'); A.wait_for_timeout(200); assert len(A.query_selector_all('.dkc'))==3
    A.click(f'.dkc[data-dkc="{sid}"]'); A.wait_for_timeout(1200)
    t=A.inner_text('#desk'); assert 'والطلب ناقص' in t and 'Chez Sami' in t and '2× Shawarma' in t and '0991234567' in t and 'Kamal K' in t, 'fiche de la commande et de l’utilisateur'
    assert A.query_selector('#desk .dkimg'), 'photo du client'
    A.click('[data-dk="take"]'); A.wait_for_timeout(400)
    A.type('#dkin','نعتذر'); A.wait_for_timeout(300)
    C.wait_for_timeout(300)
    A.fill('#dkin','نعتذر منك، رح نبعتلك طلب جديد'); A.click('[data-dk="send"]'); A.wait_for_timeout(500)
    A.set_input_files('#desk [data-dk="file"]','/tmp/facture.pdf'); A.wait_for_timeout(1000)
    A.screenshot(path='/tmp/sup2-admin.png')
    # synchronisation des « téléphones » (deux navigateurs séparés en mode démo)
    sync=lambda src,dst: dst.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);window.dispatchEvent(new StorageEvent('storage',{key:'osgo-demo-db',newValue:d}))}", src.evaluate("localStorage.getItem('osgo-demo-db')"))
    sync(A,C); C.wait_for_timeout(900)
    nb=C.inner_text('#cmine [data-a="supo"]'); print('badge', nb); assert '2' in nb, 'pastille non lu sur la commande'
    C.click('#cmine [data-a="supo"]'); C.wait_for_timeout(1000); h=C.inner_text('#lchat')
    assert 'نعتذر منك، رح نبعتلك طلب جديد' in h and 'facture.pdf' in h, 'réponse et document reçus dans Speed Go'
    assert C.query_selector('#lchat .lcm.a'), 'bulle du support distincte'
    sync(C,A); A.wait_for_timeout(900); assert '✓✓' in A.inner_text('#dkmsgs'), 'indicateur « lu » côté employé'
    # « écrit… » dans les deux sens
    A.evaluate("()=>{}"); A.type('#dkin','x'); A.wait_for_timeout(200); sync(A,C); C.wait_for_timeout(1200); assert C.query_selector('#lchat .lctyping'), 'l’employé écrit…'
    A.fill('#dkin','')
    C.type('#lcin','y'); C.wait_for_timeout(200); sync(C,A); A.wait_for_timeout(1200); assert A.query_selector('#desk .dktyping'), 'le client écrit…'
    C.fill('#lcin','')
    # résolue : le client le voit ; il écrit -> la conversation revient en attente
    A.click('[data-dk="res"]'); A.wait_for_timeout(600); assert sups(A)[sid]['st']=='res'
    A.click('[data-dkf="res"]'); A.wait_for_timeout(200); assert A.query_selector(f'.dkc[data-dkc="{sid}"]'), 'liste des résolues'
    sync(A,C); C.wait_for_timeout(900); assert 'تم حل المشكلة' in C.inner_text('#lchat')
    C.fill('#lcin','شكراً، بس لسا ما وصل'); C.click('#lchat [data-lc="send"]'); C.wait_for_timeout(900)
    assert sups(C)[sid]['st']=='wait' and len(sups(C))==3, 'rouverte par le message, sans nouvelle conversation'
    A.click('#anav [data-asec="dash"]'); A.wait_for_timeout(400)   # l'employé est ailleurs dans Speed Admin
    sync(C,A); A.wait_for_timeout(900)
    nv=A.query_selector('#anav [data-asec="support"] i'); assert nv and nv.inner_text()==str(unr(A)), ('compteur du menu mis à jour', nv and nv.inner_text(), unr(A))
    A.click('#anav [data-asec="support"]'); A.wait_for_timeout(500)
    A.click('[data-dkf="inbox"]'); A.wait_for_timeout(200); assert A.query_selector(f'.dkc[data-dkc="{sid}"]'), 'de nouveau dans la boîte de réception'
    # fermer puis rouvrir (employé)
    A.click(f'.dkc[data-dkc="{sid}"]'); A.wait_for_timeout(500); A.click('[data-dk="close"]'); A.wait_for_timeout(500); assert sups(A)[sid]['st']=='closed'
    A.click('[data-dkf="closed"]'); A.wait_for_timeout(200); A.click(f'.dkc[data-dkc="{sid}"]'); A.wait_for_timeout(400); A.click('[data-dk="reopen"]'); A.wait_for_timeout(500); assert sups(A)[sid]['st']=='open'
    # attribution à un autre employé
    A.evaluate("()=>{const K='osgo-demo-db',d=JSON.parse(localStorage.getItem(K));d.agents=d.agents||{};d.agents.ag2={name:'Hiba',on:true,seen:Date.now()};localStorage.setItem(K,JSON.stringify(d));window.dispatchEvent(new StorageEvent('storage',{key:K,newValue:JSON.stringify(d)}))}"); A.wait_for_timeout(800)
    A.select_option('#desk [data-dk="assign"]','ag2'); A.wait_for_timeout(300); A.click('#desk [data-dk="assign2"]'); A.wait_for_timeout(600); assert sups(A)[sid]['asg']=='ag2' and sups(A)[sid]['aname']=='Hiba', 'attribuée'
    # anciennes réclamations conservées et traitables
    A.click('#as-support [data-spt="inbox"]'); A.wait_for_timeout(500); assert 'ancienne réclamation de paiement' in A.evaluate("document.getElementById('as-support').textContent"), 'ancienne réclamation dans Speed Support'
    A.click('#as-support [data-spt="conv"]'); A.wait_for_timeout(500); assert A.query_selector('#as-support #desk .dklist'), 'console remise en place'; A.click('[data-dkf="inbox"]'); A.wait_for_timeout(200)
    # la console n'est pas reconstruite pendant la saisie (le texte tapé reste)
    A.click(f'.dkc[data-dkc="{sid}"]') if A.query_selector(f'.dkc[data-dkc="{sid}"]') else None; A.wait_for_timeout(300)
    if A.query_selector('#dkin'):
        A.fill('#dkin','brouillon'); A.evaluate("()=>{const K='osgo-demo-db',d=JSON.parse(localStorage.getItem(K));d.orders.o2.rstatus='ready';localStorage.setItem(K,JSON.stringify(d));window.dispatchEvent(new StorageEvent('storage',{key:K,newValue:JSON.stringify(d)}))}"); A.wait_for_timeout(800)
        assert A.input_value('#dkin')=='brouillon', 'saisie gardée'
    # ---------- 4) l'utilisateur termine la conversation ; anciennes réclamations visibles côté client ----------
    C.click('#lchat [data-lc="menu"]'); C.wait_for_timeout(200); C.once('dialog', lambda d: d.accept()); C.click('#lchat [data-lc="end"]'); C.wait_for_timeout(800)
    assert sups(C)[sid]['st']=='closed' and not C.query_selector('#lchat'), 'terminée par l’utilisateur'
    C.click('#cmine [data-a="supo"]'); C.wait_for_timeout(800); assert 'الأكل وصل بارد' not in C.inner_text('#lchat'), 'nouvelle conversation (brouillon) après une conversation terminée'
    C.click('#lchat [data-lc="close"]'); C.wait_for_timeout(300); assert len(sups(C))==3, 'toujours rien de créé sans message'
    C.click('[data-t="c-me"]'); C.wait_for_timeout(500)
    tk=C.query_selector('#v-client [data-tk]'); assert tk and 'شكاوى سابقة' in tk.text_content() and 'ancienne réclamation de paiement' in tk.text_content(), 'anciennes réclamations conservées'
    assert not C.query_selector('#v-client [data-tk] select.tkcat'), 'ancien formulaire remplacé'
    assert 'support@speedsweida.com' in tk.text_content(), 'e-mail du support : contact secondaire'
    tk.query_selector('[data-a="supnew"]').click(); C.wait_for_timeout(700); assert C.query_selector('#lchat') and len(sups(C))==3
    C.click('#lchat [data-lc="hist"]'); C.wait_for_timeout(300); assert 'طلب رقم 041' in C.inner_text('#lchat'), 'historique'
    C.click('#lchat [data-lc="close"]'); C.click('#lchat [data-lc="close"]'); C.wait_for_timeout(300)
    # ---------- 5) anglais, mode sombre, téléphone (console de l'employé) ----------
    C.evaluate("localStorage.setItem('osgo-lang','en')"); C.reload(); C.wait_for_timeout(2200); C.click('[data-t="c-list"]'); C.wait_for_timeout(500)
    C.click('#cmine [data-a="supo"]'); C.wait_for_timeout(800); assert C.evaluate("document.getElementById('lchat').dir")=='ltr' and 'Order #041' in C.inner_text('#lchat')
    C.emulate_media(color_scheme='dark'); C.evaluate("document.documentElement.dataset.theme='dark'"); C.wait_for_timeout(300); C.screenshot(path='/tmp/sup2-go-en-dark.png')
    M2=b.new_context(viewport={'width':390,'height':844}, service_workers='block').new_page(); M2.on('pageerror',lambda e:errs.append('M '+str(e)[:300])); route(M2)
    M2.goto('http://localhost:8766/legal.html'); M2.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','ar')}", A.evaluate("localStorage.getItem('osgo-demo-db')"))
    M2.add_init_script("sessionStorage.setItem('osgo-demo-admin','1')"); M2.goto('http://localhost:8766/#gestion-be34863c'); M2.wait_for_timeout(2800)
    M2.evaluate("document.querySelector('#anav [data-asec=\"support\"]').click()"); M2.wait_for_timeout(800)
    assert M2.is_visible('.dklist') and not M2.is_visible('.dkchat'), 'téléphone : la liste d’abord'
    M2.click('[data-dkf="closed"]') ; M2.wait_for_timeout(200); M2.click('[data-dkf="inbox"]'); M2.wait_for_timeout(200)
    M2.click('.dkc'); M2.wait_for_timeout(700); assert M2.is_visible('.dkchat') and not M2.is_visible('.dklist') and M2.is_visible('.dkback'), 'téléphone : la conversation en plein écran'
    w=M2.evaluate("document.documentElement.scrollWidth"); assert w<=392, ('pas de défilement horizontal', w)
    M2.screenshot(path='/tmp/sup2-admin-phone-ar.png')
    M2.click('.dkback'); M2.wait_for_timeout(300); assert M2.is_visible('.dklist')
    assert not errs, errs; b.close(); print('OK tsup2')
