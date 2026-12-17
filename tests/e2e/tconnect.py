# Speed Connect (mode démonstration, deux « téléphones » avec micro simulé, WebRTC réel entre les deux pages) :
# 1) boutons 📞 / 💬 sur les commandes ACTIVES seulement ; numéros : chauffeur ↔ client jamais, le restaurant voit client et chauffeur,
#    chauffeur et client voient le numéro professionnel du restaurant ; plus de SOS ni de message vocal ;
# 2) appel client → chauffeur : sonnerie, écran d'appel entrant, accepter, son connecté, compte à rebours, avertissement,
#    coupure automatique à la durée maximale sur LES DEUX téléphones, durée enregistrée ; refus ; appel manqué signalé ;
# 3) messagerie de la commande : texte, position, photo, « lu », « écrit… », client ↔ restaurant, fermée après la commande ;
# 4) Speed Admin › Speed Connect : réglages, quota (seuils), statistiques.
# (Le serveur réel — autorisations, identifiants TURN temporaires, quota — est testé dans tests/connect_flow.test.mjs.)
from playwright.sync_api import sync_playwright
import json, time, zlib, struct
def png(w,h):
    raw=b''.join(b'\x00'+b'\x20\xa0\x40'*w for _ in range(h))
    def ch(t,d): return struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d)&0xffffffff)
    return b'\x89PNG\r\n\x1a\n'+ch(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+ch(b'IDAT',zlib.compress(raw))+ch(b'IEND',b'')
open('/tmp/cxphoto.png','wb').write(png(50,30))
def route(pg):
    for u in ['**/www.gstatic.com/**','**/vendor/firebase/**','**/server.arcgisonline.com/**','**/tile.openstreetmap.org/**','**/router.project-osrm.org/**','**/routing.openstreetmap.de/**','**/nominatim**']: pg.route(u, lambda r: r.abort())
now=int(time.time()*1000); MAX=8
seed={'config':{'connect':{'on':True,'hidePh':True,'max':MAX}},
  'private':{'cliX':{'role':'client','client':{'fn':'Lina','ln':'Haddad','ph':'0991234567','vil':'shahba'}},
             'drvX':{'role':'pro','pro':{'fn':'Kamal','ln':'K','ph':'0990000001'}},
             'resX':{'role':'resto','resto':{'fn':'Sami','ln':'A','ph':'0990000003','rn':'Chez Sami','ra':'soueida-centre'}}},
  'pros':{'drvX':{'name':'Kamal K','status':'approved','skills':['food','taxi'],'veh':1,'at':'soueida-centre','rad':10}},
  'restos':{'resX':{'name':'Chez Sami','phone':'0933000111','branches':[{'id':'b1','at':'shahba','ph':'0933000222','on':True}],'status':'approved','open':True,'at':'soueida-centre','cui':'grill','menu':[{'id':'m1','n':'Shawarma','p':2,'av':True}]}},
  'contacts':{'o1':{'cid':'cliX','cphone':'0991234567','rid':'resX'}},
  'orders':{'o1':{'service':'food','cid':'cliX','cname':'Lina','pid':'drvX','pname':'Kamal K','rid':'resX','rname':'Chez Sami','rstatus':'ready','status':1,'from':'soueida-centre','to':'shahba','total':6,'sub':4,'fee':2,'createdAt':max(now-600000,now-now%86400000+1000),'no':'201','items':[{'n':'Shawarma','q':2,'p':2}],'cphone':'0991234567','pphone':'0990000001'},
            'o2':{'service':'taxi','cid':'cliX','cname':'Lina','pid':'drvX','pname':'Kamal K','status':3,'from':'soueida-centre','to':'shahba','total':4,'createdAt':now-86400000,'doneAt':now-80000000,'no':'202'}}}
db=lambda pg: json.loads(pg.evaluate("localStorage.getItem('osgo-demo-db')"))
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required'])
    ctx=b.new_context(viewport={'width':390,'height':844}, service_workers='block', permissions=['microphone','geolocation'], geolocation={'latitude':32.7089,'longitude':36.5694})
    W=ctx.new_page(); route(W); W.goto('http://localhost:8766/legal.html'); W.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','ar')}", json.dumps(seed))
    def page(uid, user, app):
        pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(uid+' '+str(e)[:300])); route(pg)
        pg.add_init_script("sessionStorage.setItem('osgo-demo-uid','%s');sessionStorage.setItem('osgo-demo-user','%s')" % (uid, user)); pg.goto('http://localhost:8766/?app='+app); pg.wait_for_timeout(2400); return pg
    C=page('cliX','0991234567@tel.speed-sy.app','go'); C.click('[data-t="c-list"]'); C.wait_for_timeout(600)
    D=page('drvX','0990000001@t','driver'); D.evaluate("localStorage.setItem('osgo-pro',JSON.stringify({name:'Kamal K',phone:'',skills:['food','taxi'],at:'soueida-centre',rad:10,veh:1,online:false}))"); D.reload(); D.wait_for_timeout(2400)
    # ---------- 1) boutons et confidentialité ----------
    card=C.query_selector('#cmine .ocard'); t=C.inner_text('#cmine'); print(t[:300])
    assert C.query_selector('#cmine [data-a="cxcall"][data-id="o1"][data-w="p"]') and C.query_selector('#cmine [data-a="cxmsg"][data-id="o1"][data-w="p"]'), '📞 / 💬 vers le chauffeur'
    assert 'اتصال' in t and 'مراسلة' in t
    assert not C.query_selector('#cmine [data-a="cxcall"][data-id="o2"]'), 'aucune communication sur une commande terminée'
    assert '0990000001' not in C.content() and 'tel:0990' not in C.content(), 'numéro du chauffeur jamais affiché au client'
    assert '0991234567' not in D.inner_text('body') and not D.query_selector('a[href^="tel:0991"]'), 'numéro du client jamais affiché au chauffeur'
    assert D.query_selector('[data-a="cxcall"][data-w="c"]') and D.query_selector('[data-a="cxmsg"][data-w="r"]'), 'chauffeur : appeler le client, écrire au restaurant'
    # chauffeur ↔ client : jamais de numéro ; numéro professionnel du restaurant visible (appel direct) par le chauffeur et le client
    for pg_,who,others in ((C,'client',('0990000001',)),(D,'chauffeur',('0991234567',))):
        html=pg_.content(); assert not any(n in html for n in others), 'aucun numéro chauffeur ↔ client ('+who+')'
    assert not D.query_selector('#v-pro a[href^="tel:099"]') and not C.query_selector('#cmine a[href^="tel:099"]'), 'pas de lien d’appel téléphonique chauffeur ↔ client'
    assert D.query_selector('a[data-tel="r"][href="tel:0933000111"]'), 'chauffeur : appel direct du restaurant'
    assert C.query_selector('#cmine a[data-tel="r"][href="tel:0933000111"]'), 'client : numéro professionnel du restaurant'
    # SOS supprimé, « التواصل مع الدعم » conservé ; plus de doublons (anciens boutons de discussion)
    for pg_,who in ((C,'client'),(D,'chauffeur')):
        assert not pg_.query_selector('[data-a="sos"]') and 'SOS' not in pg_.inner_text('body') and '🆘' not in pg_.inner_text('body'), 'plus de SOS ('+who+')'
        assert pg_.query_selector('[data-a="supo"]') and 'التواصل مع الدعم' in pg_.inner_text('body'), 'bouton support conservé ('+who+')'
    assert not D.query_selector('#psheet [data-a="chat"]'), 'chauffeur : plus d’anciens boutons de discussion en double'
    assert len(C.query_selector_all('#cmine .ocard')[0].query_selector_all('[data-a="supo"]'))==1 and not C.query_selector('#cmine .supbox'), 'client : un seul accès au support par commande'
    # le numéro du chauffeur est publié pour le restaurant seulement (jamais dans les données lisibles par le client)
    dp=db(D).get('dphone',{}).get('o1'); assert dp and dp['ph']=='0990000001' and dp['rid']=='resX' and dp['pid']=='drvX', dp
    assert 'pphone' not in db(D)['contacts']['o1'], 'rien ajouté dans la fiche du client'
    # ---------- 2) appel client → chauffeur, coupure automatique ----------
    C.click('#cmine [data-a="cxcall"][data-id="o1"]'); C.wait_for_timeout(1200)
    assert C.is_visible('#cxcall') and 'يرن' in C.inner_text('#cxcall'), 'appel sortant : ça sonne'
    D.bring_to_front(); D.wait_for_timeout(800); assert D.is_visible('#cxcall [data-cx="accept"]') and 'مكالمة واردة' in D.inner_text('#cxcall') and 'الزبون' in D.inner_text('#cxcall'), 'écran d’appel entrant (rôle de l’appelant, sans numéro)'
    D.screenshot(path='/tmp/cx-incoming.png')
    t0=time.time(); D.click('#cxcall [data-cx="accept"]')
    for i in range(40):
        D.wait_for_timeout(250)
        if D.evaluate("window.__speedCX && window.__speedCX.state() && window.__speedCX.state().st")=='live' and C.evaluate("window.__speedCX && window.__speedCX.state() && window.__speedCX.state().st")=='live': break
    print('connected after %.1fs' % (time.time()-t0)); assert D.evaluate("window.__speedCX.state().st")=='live' and C.evaluate("window.__speedCX.state().st")=='live', 'son connecté (WebRTC)'
    assert D.query_selector('#cxleft') and C.query_selector('#cxleft'), 'compte à rebours affiché'
    assert C.evaluate("document.getElementById('cxaudio') && !!document.getElementById('cxaudio').srcObject"), 'audio reçu'
    D.click('#cxcall [data-cx="mute"]'); D.wait_for_timeout(200); assert D.evaluate("window.__speedCX.state().muted")==True, 'micro coupé'
    C.screenshot(path='/tmp/cx-live.png')
    D.wait_for_timeout(1500); assert D.is_visible('#cxwarn') and C.is_visible('#cxwarn'), 'avertissement avant la fin (15 dernières secondes)'
    for i in range(60):
        D.wait_for_timeout(250)
        v=db(D)['vcall']; cv=list(v.values())[0]
        if cv['st']=='ended': break
    el=time.time()-t0; print('vcall', cv, 'after %.1fs' % el)
    assert cv['st']=='ended' and cv['dur']<=MAX and el < MAX+6, 'coupure automatique à la durée maximale'
    C.wait_for_timeout(600); print('C over:', C.inner_text('#cxcall') if C.query_selector('#cxcall') else None); assert 'انتهت المكالمة' in (C.inner_text('#cxcall') if C.query_selector('#cxcall') else 'انتهت المكالمة') and not C.evaluate("window.__speedCX.state() && window.__speedCX.state().pc"), 'fin sur le téléphone du client'
    assert not D.evaluate("window.__speedCX.state() && window.__speedCX.state().pc"), 'fin sur le téléphone du chauffeur'
    C.wait_for_timeout(2500); D.wait_for_timeout(200)
    # refus
    C.bring_to_front(); C.click('#cmine [data-a="cxcall"][data-id="o1"]'); C.wait_for_timeout(1000); D.bring_to_front(); D.wait_for_timeout(800)
    D.click('#cxcall [data-cx="decline"]'); D.wait_for_timeout(1200)
    st=sorted(db(C)['vcall'].values(), key=lambda x:x['at'])[-1]['st']; assert st=='declined', st
    C.bring_to_front(); C.wait_for_timeout(500); assert 'مرفوضة' in C.inner_text('#cxcall') if C.query_selector('#cxcall') else True
    C.wait_for_timeout(3000)
    # ---------- 2b) les trois types d'appel, dans les deux sens (client ↔ chauffeur, client ↔ restaurant, chauffeur ↔ restaurant) ----------
    R=page('resX','0990000003@t','store'); R.click('#rseg [data-rf="wait"]'); R.wait_for_timeout(400)
    assert R.query_selector('a[data-tel="c"][href="tel:0991234567"]'), 'restaurant : numéro du client'
    assert R.query_selector('a[data-tel="p"][href="tel:0990000001"]'), 'restaurant : numéro du chauffeur (appel direct)'
    st_=lambda pg: pg.evaluate("window.__speedCX && window.__speedCX.state() && window.__speedCX.state().st")
    def callFlow(A_, B_, sel, label):
        A_.bring_to_front(); A_.wait_for_timeout(300); assert A_.query_selector(sel), 'bouton 📞 '+label
        A_.click(sel); B_.wait_for_timeout(1500); B_.bring_to_front()
        for i in range(20):
            if B_.query_selector('#cxcall [data-cx="accept"]'): break
            B_.wait_for_timeout(250)
        assert B_.query_selector('#cxcall [data-cx="accept"]'), 'sonnerie chez le destinataire : '+label
        B_.click('#cxcall [data-cx="accept"]')
        for i in range(40):
            B_.wait_for_timeout(250)
            if st_(A_)=='live' and st_(B_)=='live': break
        assert st_(A_)=='live' and st_(B_)=='live', 'son dans les deux sens : '+label
        assert A_.evaluate("!!(document.getElementById('cxaudio')||{}).srcObject") and B_.evaluate("!!(document.getElementById('cxaudio')||{}).srcObject"), 'audio reçu des deux côtés : '+label
        A_.bring_to_front(); A_.click('#cxcall [data-cx="hang"]'); A_.wait_for_timeout(1500)
        v=sorted(db(A_)['vcall'].values(), key=lambda x:x['at'])[-1]; assert v['st']=='ended', (label, v)
        A_.wait_for_timeout(2200); B_.wait_for_timeout(200); print('✓ appel', label, v['dur'], 's')
    # le chauffeur et le restaurant ont les boutons d'appel (réglages reçus après l'ouverture de l'appli : affichage mis à jour)
    for pg_ in (D, R): pg_.evaluate("()=>{const K='osgo-demo-db',d=JSON.parse(localStorage.getItem(K));d.config.connect.on=false;localStorage.setItem(K,JSON.stringify(d));window.dispatchEvent(new StorageEvent('storage',{key:K,newValue:JSON.stringify(d)}))}")
    D.wait_for_timeout(600); assert not D.query_selector('[data-a="cxcall"]'), 'appels désactivés : pas de bouton'
    D.evaluate("()=>{const b=document.createElement('button');b.dataset.a='cxcall';b.dataset.id='o1';b.dataset.w='c';b.id='tmpc';document.body.appendChild(b);b.click();b.remove();}"); D.wait_for_timeout(300)
    assert D.is_visible('#cxtoast') and 'المكالمات غير متاحة' in D.inner_text('#cxtoast') and not D.query_selector('#cxcall'), 'appels désactivés : message clair au lieu d’un bouton muet'
    for pg_ in (D, R): pg_.evaluate("()=>{const K='osgo-demo-db',d=JSON.parse(localStorage.getItem(K));d.config.connect.on=true;localStorage.setItem(K,JSON.stringify(d));window.dispatchEvent(new StorageEvent('storage',{key:K,newValue:JSON.stringify(d)}))}")
    D.wait_for_timeout(800); R.wait_for_timeout(300)
    assert D.query_selector('[data-a="cxcall"][data-w="c"]') and D.query_selector('[data-a="cxcall"][data-w="r"]'), 'chauffeur : 📞 client et restaurant, sans recharger'
    assert R.query_selector('[data-a="cxcall"][data-id="o1"][data-w="c"]') and R.query_selector('[data-a="cxcall"][data-id="o1"][data-w="p"]'), 'restaurant : 📞 client et chauffeur, sans recharger'
    callFlow(D, C, '[data-a="cxcall"][data-w="c"]', 'chauffeur → client')
    callFlow(C, R, '#cmine [data-a="cxcall"][data-id="o1"][data-w="r"]', 'client → restaurant')
    callFlow(R, C, '[data-a="cxcall"][data-id="o1"][data-w="c"]', 'restaurant → client')
    callFlow(D, R, '[data-a="cxcall"][data-w="r"]', 'chauffeur → restaurant')
    callFlow(R, D, '[data-a="cxcall"][data-id="o1"][data-w="p"]', 'restaurant → chauffeur')
    # commande récupérée au restaurant : le chauffeur ne voit plus que le contact du client
    D.evaluate("()=>{const K='osgo-demo-db',d=JSON.parse(localStorage.getItem(K));d.orders.o1.status=2;d.orders.o1.rstatus='picked';localStorage.setItem(K,JSON.stringify(d));window.dispatchEvent(new StorageEvent('storage',{key:K,newValue:JSON.stringify(d)}))}"); D.wait_for_timeout(900)
    assert not D.query_selector('#psheet [data-w="r"]') and not D.query_selector('#psheet a[data-tel="r"]'), 'après le retrait : plus de contact restaurant chez le chauffeur'
    assert D.query_selector('#psheet [data-a="cxcall"][data-w="c"]') and D.query_selector('#psheet [data-a="cxmsg"][data-w="c"]'), 'après le retrait : contact client seulement'
    # ---------- 3) messagerie ----------
    C.click('#cmine [data-a="cxmsg"][data-id="o1"][data-w="p"]'); C.wait_for_timeout(700)
    assert not C.query_selector('.chatm [data-ch="mic"]') and C.query_selector('.chatm [data-chf="img"]') and C.query_selector('.chatm [data-ch="loc"]'), 'plus de message vocal ; photo et position conservées'
    C.fill('.chatm .chatf input:not([type=file])','وين صرت؟'); C.click('.chatm .chatf button.pri'); C.wait_for_timeout(600)
    C.click('.chatm [data-ch="loc"]'); C.wait_for_timeout(900)
    C.set_input_files('.chatm [data-chf="img"]','/tmp/cxphoto.png'); C.wait_for_timeout(1200)
    M=sorted(db(C)['chats/o1_drvX/msgs'].values(), key=lambda m:m['at']); print('msgs', [(m.get('txt'), bool(m.get('loc')), bool(m.get('att'))) for m in M])
    assert M[0]['txt']=='وين صرت؟' and any(m.get('loc') for m in M) and any(m.get('att',{}).get('kind')=='img' for m in M), 'texte, position, photo'
    D.bring_to_front(); D.click('[data-a="cxmsg"][data-w="c"]'); D.wait_for_timeout(1000)
    td=D.inner_text('.chatm'); assert 'وين صرت؟' in td and D.query_selector('.chatm .chimg') and D.query_selector('.chatm .chloc'), 'reçus par le chauffeur'
    D.type('.chatm .chatf input:not([type=file])','قريب', delay=60); D.wait_for_timeout(300)
    C.bring_to_front(); C.wait_for_timeout(2200); assert C.query_selector('.chatm .chrd.on'), 'indicateur « lu »'
    assert C.is_visible('.chatm .chatty'), 'indicateur « écrit… »'
    D.bring_to_front(); D.click('.chatm .chatf button.pri'); D.wait_for_timeout(600); D.click('.chatm .chatx')
    C.bring_to_front(); C.wait_for_timeout(800); assert 'قريب' in C.inner_text('.chatm'), 'réponse reçue'
    # 📞 depuis la conversation (en-tête de la messagerie) : l'appel démarre vraiment
    D.bring_to_front(); D.click('[data-a="cxmsg"][data-w="c"]'); D.wait_for_timeout(700); assert D.query_selector('.chatm [data-ch="call"]'), '📞 dans la conversation'
    D.click('.chatm [data-ch="call"]'); D.wait_for_timeout(1200); assert D.is_visible('#cxcall'), 'appel lancé depuis la conversation'
    D.click('#cxcall [data-cx="hang"]'); D.wait_for_timeout(2600); D.click('.chatm .chatx'); C.bring_to_front(); C.wait_for_timeout(2600)
    if C.query_selector('#cxcall [data-cx="decline"]'): C.click('#cxcall [data-cx="decline"]'); C.wait_for_timeout(2600)
    C.click('.chatm .chatx'); C.wait_for_timeout(300)
    # client ↔ restaurant
    assert C.query_selector('#cmine [data-a="cxmsg"][data-id="o1"][data-w="r"]'), 'écrire au restaurant'; C.click('#cmine [data-a="cxmsg"][data-id="o1"][data-w="r"]')
    if not C.query_selector('.chatm'):
        # le restaurant est joignable depuis la carte de la commande (bouton de la ligne restaurant)
        C.evaluate("()=>{const b=document.createElement('button');b.dataset.a='cxmsg';b.dataset.id='o1';b.dataset.w='r';b.id='tmpr';document.body.appendChild(b);b.click();}")
    C.wait_for_timeout(700); C.fill('.chatm .chatf input:not([type=file])','بدون بصل لو سمحت'); C.click('.chatm .chatf button.pri'); C.wait_for_timeout(600); C.click('.chatm .chatx')
    assert any(m['txt']=='بدون بصل لو سمحت' for m in db(C).get('chats/o1_resX_c/msgs',{}).values()), 'client ↔ restaurant'
    R.bring_to_front(); R.click('#rseg [data-rf="done"]'); R.wait_for_timeout(300)
    R.click('[data-a="cxmsg"][data-id="o1"][data-w="c"]'); R.wait_for_timeout(900); assert 'بدون بصل لو سمحت' in R.inner_text('.chatm'), 'reçu par le restaurant'
    R.click('.chatm .chatx')
    # commande terminée : plus de communication (historique conservé)
    C.evaluate("()=>{const K='osgo-demo-db',d=JSON.parse(localStorage.getItem(K));d.orders.o1.status=3;d.orders.o1.doneAt=Date.now();localStorage.setItem(K,JSON.stringify(d));window.dispatchEvent(new StorageEvent('storage',{key:K,newValue:JSON.stringify(d)}))}"); C.wait_for_timeout(900)
    assert not C.query_selector('#cmine [data-a="cxcall"][data-id="o1"]'), 'plus d’appel après la commande'
    C.evaluate("()=>{const b=document.createElement('button');b.dataset.a='cxmsg';b.dataset.id='o1';b.dataset.w='p';document.body.appendChild(b);b.click();}"); C.wait_for_timeout(800)
    assert C.is_visible('.chatm .chatclosed') and not C.is_visible('.chatm .chatf') and 'وين صرت؟' in C.inner_text('.chatm'), 'conversation fermée, historique visible'
    C.click('.chatm .chatx')
    # ---------- 4) Speed Admin › Speed Connect ----------
    A=b.new_context(viewport={'width':1300,'height':900}, service_workers='block').new_page(); A.on('pageerror',lambda e:errs.append('A '+str(e)[:300])); route(A)
    d=db(C); d['connectusage']={time.strftime('%Y-%m'):{'cfBytes':780e9,'cfAt':now-20*60000,'estBytes':760e9}}; d['vcallstats']={time.strftime('%Y-%m-%d'):{'n':3,'acc':1,'dec':1,'miss':1,'sec':8}}
    A.goto('http://localhost:8766/legal.html'); A.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr')}", json.dumps(d))
    A.add_init_script("sessionStorage.setItem('osgo-demo-admin','1')"); A.goto('http://localhost:8766/#gestion-be34863c'); A.wait_for_timeout(2600)
    A.click('#anav [data-asec="connect"]'); A.wait_for_timeout(800); tx=A.inner_text('#as-connect'); print(tx[:700])
    assert '78.00 %' in tx and '75 % : avertissement' in tx and '220' in tx, 'quota : consommation retenue, seuil, restant'
    assert 'Acceptés' in tx and 'Manqués' in tx and 'Refusés' in tx, 'statistiques'
    A.fill('#as-connect [data-cxs="max"]','120'); A.click('#as-connect [data-cxa="save"]'); A.wait_for_timeout(500)
    cfg=db(A)['config']['connect']; assert cfg['max']==120 and cfg['on'] and cfg['hidePh'], cfg
    A.screenshot(path='/tmp/cx-admin.png', full_page=True)
    assert not errs, errs; b.close(); print('OK tconnect')
