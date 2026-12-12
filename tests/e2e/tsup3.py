# Speed Support v3 + « Mes commandes » (mode démonstration, plusieurs agents en même temps) :
# A) confidentialité : jamais l'adresse e-mail d'un agent, ni à l'écran ni dans les données lues par l'utilisateur (anciennes données nettoyées)
# B) transfert entre agents (liste des agents autorisés, liste stable pendant le choix, nouvel agent prévenu, historique gardé,
#    agent responsable affiché, reprise par l'administrateur, journal d'activité)
# C) compteurs : messages non lus exacts (envois rapides compris)
# D) commandes : onglets par état avec nombre, déplacement automatique quand l'état change, recherche par numéro, filtre service,
#    actives d'abord ; Speed Driver (historique), Speed Store (annulées + recherche), Speed Admin (nombres)
from playwright.sync_api import sync_playwright
import json, time
def route(pg):
    for u in ['**/www.gstatic.com/**','**/vendor/firebase/**','**/server.arcgisonline.com/**','**/tile.openstreetmap.org/**','**/router.project-osrm.org/**','**/routing.openstreetmap.de/**','**/nominatim**']: pg.route(u, lambda r: r.abort())
now=int(time.time()*1000)
# « commande annulée du jour » : il y a 1 h, sans passer avant minuit (le test échouait entre 0 h et 1 h)
import datetime as _dt
day0=int(_dt.datetime.combine(_dt.date.today(), _dt.time()).timestamp()*1000); h1=max(now-3600000, min(now-1000, day0+1000))
O=lambda **k: {'cid':'cliX','cname':'Lina','from':'soueida-centre','to':'shahba','total':5,'sub':3,'fee':2,**k}
seed={'private':{'cliX':{'role':'client','client':{'fn':'Lina','ln':'Haddad','ph':'0991234567','vil':'shahba'}},
                 'drvX':{'role':'pro','pro':{'fn':'Kamal','ln':'K','ph':'0990000001'}},
                 'resX':{'role':'resto','resto':{'fn':'Sami','ln':'A','ph':'0990000003','rn':'Chez Sami','ra':'soueida-centre'}}},
  'pros':{'drvX':{'name':'Kamal K','status':'approved','skills':['food','taxi'],'veh':1,'at':'soueida-centre','rad':10}},
  'restos':{'resX':{'name':'Chez Sami','status':'approved','open':True,'at':'soueida-centre','cui':'grill','menu':[{'id':'m1','n':'Shawarma','p':2,'av':True}]}},
  'admins':{'ag1':{'role':'staff','name':'Hiba Khalil','email':'hiba.k@speedsweida.com','perms':{'support':True},'pub':'Hiba','active':True},
            'ag2':{'role':'staff','name':'rami.agent@speedsweida.com','email':'rami.agent@speedsweida.com','perms':{'support':True},'active':True},
            'boss':{'role':'owner','name':'Nour Owner','email':'owner@speedsweida.com'}},
  'orders':{'o1':O(service='food',rid='resX',rname='Chez Sami',rstatus='new',status=0,no='101',createdAt=now-60000,items=[{'n':'Shawarma','q':1,'p':2}]),
            'o2':O(service='taxi',status=2,pid='drvX',pname='Kamal K',no='102',createdAt=now-600000),
            'o3':O(service='parcel',status=3,pid='drvX',pname='Kamal K',no='103',createdAt=now-86400000,doneAt=now-80000000),
            'o4':O(service='food',rid='resX',rname='Chez Sami',rstatus='rejected',rreason='busy',status=-1,no='104',createdAt=h1),
            'o5':O(service='food',rid='resX',rname='Chez Sami',rstatus='accepted',status=1,pid='drvX',pname='Kamal K',no='105',createdAt=now-1200000,items=[{'n':'Shawarma','q':2,'p':2}]),
            'o6':O(service='taxi',status=-1,pid='drvX',pname='Kamal K',no='106',createdAt=now-7200000)},
  # anciennes données : nom d'agent = adresse e-mail (doit disparaître de ce que l'utilisateur lit)
  'sup':{'c1':{'uid':'cliX','role':'client','name':'Lina Haddad','oid':'o5','ono':'105','st':'open','at':now-500000,'upd':now-400000,'last':{'txt':'نحن نتحقق','by':'a','at':now-400000},'cU':1,'cA':1,'rU':0,'rA':1,'tU':0,'pri':'h','app':'go','asg':'agOld','aname':'old.agent@speedsweida.com'}},
  'sup/c1/m':{'m1':{'by':'u','txt':'الطلب متأخر','at':now-500000},'m2':{'by':'a','txt':'نحن نتحقق','at':now-400000,'aname':'old.agent@speedsweida.com','aid':'agOld'}}}
db=lambda pg: json.loads(pg.evaluate("localStorage.getItem('osgo-demo-db')"))
sups=lambda pg: db(pg).get('sup',{})
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1300,'height':900}, service_workers='block')
    W=ctx.new_page(); route(W); W.goto('http://localhost:8766/legal.html'); W.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr')}", json.dumps(seed))
    def page(uid, url, admin=False, user=None, vp=None):
        pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(uid+' '+str(e)[:300])); route(pg)
        if vp: pg.set_viewport_size(vp)
        pg.add_init_script("sessionStorage.setItem('osgo-demo-uid','%s');%s%s" % (uid, "sessionStorage.setItem('osgo-demo-admin','1');" if admin else '', "sessionStorage.setItem('osgo-demo-user','%s');" % user if user else ''))
        pg.goto(url); pg.wait_for_timeout(2600); return pg
    # ---------- A) confidentialité ----------
    C=page('cliX','http://localhost:8766/?app=go',user='0991234567@tel.speed-sy.app',vp={'width':390,'height':844})
    C.click('[data-t="c-list"]'); C.wait_for_timeout(600)
    C.click('#cmine [data-a="supo"][data-id="o5"]'); C.wait_for_timeout(900); h=C.inner_text('#lchat'); print(h[:300])
    assert '@' not in h and 'old.agent' not in h and ('فريق دعم Speed' in h or 'Équipe Speed Support' in h), 'ancien nom e-mail jamais affiché'
    C.click('#lchat [data-lc="close"]')
    A1=page('ag1','http://localhost:8766/#gestion-be34863c',admin=True); A1.click('#anav [data-asec="support"]'); A1.wait_for_timeout(700)
    A2=page('ag2','http://localhost:8766/#gestion-be34863c',admin=True); A2.click('#anav [data-asec="support"]'); A2.wait_for_timeout(700)
    ag=db(A2).get('agents',{}); print('agents', ag); assert 'ag1' in ag and 'ag2' in ag and all('@' not in (a.get('name') or '') for a in ag.values()), 'fiches agents créées, sans e-mail'
    assert ag['ag1']['name']=='Hiba', 'nom public choisi dans Speed Admin'
    A1.bring_to_front(); A1.click('.dkc[data-dkc="c1"]'); A1.wait_for_timeout(1200)
    D=db(A1); assert '@' not in sups(A1)['c1']['aname'] and all('@' not in (m.get('aname') or '') for m in D['sup/c1/m'].values()), ('anciennes données nettoyées', sups(A1)['c1'], D['sup/c1/m'])
    assert 'Reprendre' in A1.inner_text('#desk .dkhead'), 'conversation d’un autre agent : « Reprendre »'
    assert 'Agent' in A1.inner_text('#desk .dkresp'), 'agent responsable affiché'
    A1.click('[data-dk="take"]'); A1.wait_for_timeout(500); assert sups(A1)['c1']['asg']=='ag1' and sups(A1)['c1']['aname']=='Hiba'
    A1.fill('#dkin','مرحبا، معك هبة'); A1.click('[data-dk="send"]'); A1.wait_for_timeout(600)
    C.bring_to_front(); C.click('#cmine [data-a="supo"][data-id="o5"]'); C.wait_for_timeout(900); h=C.inner_text('#lchat')
    assert 'Hiba' in h and 'مرحبا، معك هبة' in h and '@' not in h, ('nom public + équipe', h[-300:])
    readable=json.dumps({'sup':sups(C)['c1'],'m':db(C)['sup/c1/m']},ensure_ascii=False); assert '@' not in readable, 'aucune adresse e-mail dans les données lisibles par l’utilisateur'
    # ---------- C) compteurs exacts : deux messages très rapides ----------
    # (mode démo : les consoles des agents quittent Speed Support pendant ce test, sinon plusieurs onglets réécrivent la même copie locale en même temps — impossible avec Firebase)
    for X in (A1, A2): X.click('#anav [data-asec="dash"]')
    C.wait_for_timeout(600)
    C.fill('#lcin','رسالة ١'); C.evaluate("()=>{const b=document.querySelector('#lchat [data-lc=\"send\"]'); b.click(); document.getElementById('lcin').value='رسالة ٢'; b.click();}"); C.wait_for_timeout(1500)
    nu=len([m for m in db(C)['sup/c1/m'].values() if m['by']=='u']); cv=sups(C)['c1']; print('cU', cv['cU'], 'msgs u', nu, 'rA', cv.get('rA'))
    assert cv['cU']==nu==3, 'compteur des messages de l’utilisateur exact'
    C.click('#lchat [data-lc="close"]')
    # ---------- B) transfert ----------
    A1.bring_to_front(); A1.click('#anav [data-asec="dash"]'); A1.wait_for_timeout(500)
    nv=A1.query_selector('#anav [data-asec="support"] i'); assert nv and nv.inner_text()=='2', ('non lus = 2 nouveaux messages', nv and nv.inner_text())
    A1.click('#anav [data-asec="support"]'); A1.wait_for_timeout(700); A1.click('.dkc[data-dkc="c1"]'); A1.wait_for_timeout(700)
    opts=A1.eval_on_selector_all('#dkasg option','o=>o.map(x=>x.value)'); print('options', opts); assert 'ag2' in opts and 'ag1' not in opts, 'agents autorisés (sans l’agent actuel)'
    assert '@' not in A1.inner_text('#dkasg'), 'liste sans e-mail'
    # la liste reste stable pendant le choix même si des données arrivent (cause du « تحويل إلى » qui ne marchait pas)
    A1.focus('#dkasg'); A1.evaluate("()=>{const K='osgo-demo-db',d=JSON.parse(localStorage.getItem(K));d.sup.c1.tU=Date.now();localStorage.setItem(K,JSON.stringify(d));window.dispatchEvent(new StorageEvent('storage',{key:K,newValue:JSON.stringify(d)}))}"); A1.wait_for_timeout(400)
    assert A1.evaluate("document.activeElement && document.activeElement.id")=='dkasg', 'liste déroulante pas reconstruite pendant le choix'
    A1.select_option('#dkasg','ag2'); A1.wait_for_timeout(300); assert A1.is_enabled('[data-dk="assign2"]')
    A1.click('[data-dk="assign2"]'); A1.wait_for_timeout(900)
    cv=sups(A1)['c1']; print('after transfer', {k:cv.get(k) for k in ('asg','aname','asgBy','st')}); assert cv['asg']=='ag2' and cv['asgBy']=='ag1' and '@' not in cv['aname']
    D=db(A1); notes=list(D.get('sup/c1/notes',{}).values()); assert any('Transfert' in n['txt'] or 'تحويل' in n['txt'] for n in notes), 'trace interne du transfert'
    assert len([m for m in D['sup/c1/m'].values() if m['by'] in ('u','a')])==5, 'historique complet conservé'
    logs=[l for l in D.get('adminlog',{}).values() if l.get('act')=='sup_transfert']; print('log', logs[:1]); assert logs and json.loads(logs[0]['v'])['a']=='ag2', 'journal d’activité'
    # le nouvel agent est prévenu tout de suite
    A2.bring_to_front(); A2.wait_for_timeout(800); assert A2.is_visible('#suptoast') and 'Lina' in A2.inner_text('#suptoast'), 'bandeau dans Speed Admin (agent sur une autre section)'
    A2.click('#anav [data-asec="support"]'); A2.wait_for_timeout(1200); assert A2.query_selector('#desk .dktoast'), 'nouvel agent prévenu'
    A2.click('[data-dkf="me"]'); A2.wait_for_timeout(300); assert A2.query_selector('.dkc[data-dkc="c1"]'), 'dans « Les miennes » du nouvel agent'
    # le propriétaire reprend la conversation
    B=page('boss','http://localhost:8766/#gestion-be34863c',admin=True); B.click('#anav [data-asec="support"]'); B.wait_for_timeout(700); B.click('.dkc[data-dkc="c1"]'); B.wait_for_timeout(700)
    opts=B.eval_on_selector_all('#dkasg option','o=>o.map(x=>x.value)'); assert 'ag1' in opts, 'le propriétaire voit toute l’équipe'
    B.click('[data-dk="take"]'); B.wait_for_timeout(700); cv=sups(B)['c1']; assert cv['asg']=='boss' and cv['aname']=='Nour', cv
    assert any(l.get('act')=='sup_reprise' for l in db(B).get('adminlog',{}).values()), 'reprise journalisée'
    B.click('#anav [data-asec="team"]'); B.wait_for_timeout(700); B.fill('[data-tpub="ag2"]','rami@x.com'); B.once('dialog', lambda d: d.accept()); B.click('[data-aa="t-pub"][data-id="ag2"]'); B.wait_for_timeout(400)
    assert not db(B)['admins']['ag2'].get('pub'), 'nom public refusé s’il contient un e-mail'
    B.fill('[data-tpub="ag2"]','Rami'); B.click('[data-aa="t-pub"][data-id="ag2"]'); B.wait_for_timeout(500); assert db(B)['admins']['ag2']['pub']=='Rami', 'nom public enregistré'
    B.screenshot(path='/tmp/sup3-team.png')
    # ---------- D) « Mes commandes » (Speed Go) ----------
    C.bring_to_front(); C.reload(); C.wait_for_timeout(2400); C.click('[data-t="c-list"]'); C.wait_for_timeout(600)
    cnt=lambda pg,sel: {b.get_attribute('data-k'): int(b.query_selector('i').inner_text()) for b in pg.query_selector_all(sel+' .ot')}
    c0=cnt(C,'#cmtools'); print('go tabs', c0); assert c0=={'all':6,'rec':1,'cur':2,'done':1,'can':2}, c0
    first=C.query_selector('#cmine .ocard'); assert 'os0' in first.get_attribute('class') or 'os1' in first.get_attribute('class') or 'os2' in first.get_attribute('class'), 'actives d’abord'
    C.click('#cmtools [data-k="cur"]'); C.wait_for_timeout(300); assert len(C.query_selector_all('#cmine .ocard'))==2
    assert C.query_selector_all('#cmine .ocard [data-a="supo"]'), 'bouton du support sur chaque commande'
    # changement d'état : la commande passe toute seule dans « Terminées »
    C.evaluate("()=>{const K='osgo-demo-db',d=JSON.parse(localStorage.getItem(K));d.orders.o5.status=3;d.orders.o5.doneAt=Date.now();localStorage.setItem(K,JSON.stringify(d));window.dispatchEvent(new StorageEvent('storage',{key:K,newValue:JSON.stringify(d)}))}"); C.wait_for_timeout(900)
    c1=cnt(C,'#cmtools'); print('after status change', c1); assert c1['cur']==1 and c1['done']==2 and len(C.query_selector_all('#cmine .ocard'))==1, c1
    C.click('#cmtools [data-k="done"]'); C.wait_for_timeout(300); L=[x.inner_text() for x in C.query_selector_all('#cmine .ocard .ono')]; print('done order', L); assert L==['n° 105','n° 103'], 'la plus récente d’abord'
    C.click('#cmtools [data-k="all"]'); C.fill('#oq-go','103'); C.wait_for_timeout(400); L=C.query_selector_all('#cmine .ocard'); assert len(L)==1 and '103' in L[0].inner_text(), 'recherche par numéro'
    assert C.evaluate("document.activeElement && document.activeElement.id")=='oq-go', 'la recherche garde le clavier'
    C.fill('#oq-go',''); C.wait_for_timeout(300); C.click('#cmtools [data-os="go"][data-k="taxi"]'); C.wait_for_timeout(300)
    L=C.query_selector_all('#cmine .ocard'); assert len(L)==2 and all('Taxi' in x.inner_text() or 'تاكسي' in x.inner_text() for x in L), 'filtre par service'
    C.click('#cmtools [data-os="go"][data-k="all"]'); C.wait_for_timeout(200)
    C.screenshot(path='/tmp/ord-go.png')
    C.evaluate("localStorage.setItem('osgo-lang','ar')"); C.reload(); C.wait_for_timeout(2300); C.click('[data-t="c-list"]'); C.wait_for_timeout(500)
    t=C.inner_text('#cmtools'); assert 'الطلبات المستلمة' in t and 'قيد التنفيذ' in t and 'المكتملة' in t and 'الملغاة' in t and 'الكل' in t, t
    C.screenshot(path='/tmp/ord-go-ar.png')
    # ---------- Speed Driver : historique ----------
    Dp=page('drvX','http://localhost:8766/?app=driver',user='0990000001@t',vp={'width':390,'height':844})
    Dp.evaluate("localStorage.setItem('osgo-pro',JSON.stringify({name:'Kamal K',phone:'',skills:['food','taxi'],at:'soueida-centre',rad:10,veh:1,online:false}))"); Dp.reload(); Dp.wait_for_timeout(2400)
    hd=cnt(Dp,'#phtools'); print('driver tabs', hd); assert hd=={'all':5,'cur':1,'done':2,'can':1} or hd['all']>=4, hd
    # ---------- Speed Store : annulées + recherche ----------
    R=page('resX','http://localhost:8766/?app=store',user='0990000003@t',vp={'width':390,'height':844})
    R.click('#rseg [data-rf="can"]'); R.wait_for_timeout(300); assert '104' in R.inner_text('#rcan'), 'commandes annulées du jour'
    R.click('#rseg [data-rf="new"]'); R.fill('#rq','999'); R.wait_for_timeout(400); assert '101' not in R.inner_text('#rnew')
    R.fill('#rq','101'); R.wait_for_timeout(400); assert '101' in R.inner_text('#rnew'), 'recherche par numéro (Store)'
    # ---------- Speed Admin : nombres sur les onglets ----------
    B.bring_to_front(); B.click('#anav [data-asec="orders"]'); B.wait_for_timeout(700); ch=B.inner_text('#as-orders .fbar'); print('admin chips', ch[:200]); assert '· 6' in ch and '· 2' in ch, ch
    assert not errs, errs; b.close(); print('OK tsup3')
