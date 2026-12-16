# GPS, suivi, statuts et demande réelle, de bout en bout entre plusieurs applis ouvertes en même temps (base de démonstration locale).
import os, sys, json, time
_h=os.path.dirname(os.path.abspath(__file__)); exec(open(os.path.join(_h,'taudit.py'),encoding='utf8').read().split("if __name__=='__main__'")[0])
bad=[]; 
def ok(n,c,x=''): print('✓' if c else '✗',n,'' if c else str(x)[:400]); c or bad.append(n)
DB="JSON.parse(localStorage.getItem('osgo-demo-db'))"
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    def world(sd,perm=True,geo=(32.7182,36.5711)):
        ctx=b.new_context(viewport={'width':390,'height':844},geolocation={'latitude':geo[0],'longitude':geo[1]},permissions=['geolocation'] if perm else [],service_workers='block')
        z=ctx.new_page(); z.goto(BASE+'legal.html'); d=seed(**sd); d.pop('pos',None); d['pros']['drvX']['seen']=now
        if 'tx' in d['orders'] and not sd.get('offer'): d['orders']['tx']['createdAt']=int(time.time()*1000)
        z.evaluate("([d,o])=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr');localStorage.setItem('osgo-sdlang','fr');localStorage.setItem('osgo-pro',o)}",[json.dumps(d),json.dumps({'name':'K','phone':'','skills':['taxi','food'],'at':C,'rad':10,'veh':0,'online':bool(sd.get('online'))})]); return ctx,z
    def page(ctx,uid,url):
        pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(uid+' '+str(e)[:200])); route(pg)
        pg.add_init_script("sessionStorage.setItem('osgo-demo-admin','1')" if uid=='adm' else f"sessionStorage.setItem('osgo-demo-uid','{uid}');sessionStorage.setItem('osgo-demo-user','{uid}@t')")
        pg.goto(BASE+url); pg.wait_for_timeout(2000); return pg
    car=lambda g,m: g.evaluate(f"document.querySelectorAll('#{m} .mk.veh').length")
    lst=lambda g: g.evaluate("document.querySelector('#v-client .tabs [data-t=\"c-list\"]').click()")
    # 1) aucune position : rien d'inventé
    ctx,z=world({'taxi':1,'online':1},perm=False); D=page(ctx,'drvX','?app=driver'); G=page(ctx,'cliX','?app=go'); lst(G); D.wait_for_timeout(7000); tx=D.inner_text('#psheet')
    ok('GPS refusé : pas de fausse voiture chez le chauffeur', car(D,'pmap')==0, car(D,'pmap')); ok('GPS refusé : le chauffeur est averti clairement','Localisation refusée' in tx or 'pas encore reçue' in tx,tx)
    ok('GPS refusé : le client lit que la position n’est pas reçue, sans voiture', car(G,'ctrack')==0 and 'pas encore reçue' in G.inner_text('#ctrackinfo'), G.inner_text('#ctrackinfo'))
    # la permission est accordée ensuite : tout repart sans redémarrer
    ctx.grant_permissions(['geolocation']); D.evaluate("(document.querySelector('[data-a=\"gpsTry\"]')||{click(){}}).click()"); D.wait_for_timeout(2500); G.bring_to_front(); G.wait_for_timeout(2500)
    ok('permission accordée après coup : la voiture apparaît chez le client', car(G,'ctrack')==1, z.evaluate(DB+".pos")); ctx.close()
    # 2) position valide
    ctx,z=world({'taxi':1,'online':1}); D=page(ctx,'drvX','?app=driver'); G=page(ctx,'cliX','?app=go'); lst(G); G.wait_for_timeout(3000); P=z.evaluate(DB+".pos.drvX")
    ok('position envoyée, lisible par ce client seulement', P and P['vis']==['cliX'] and abs(P['lat']-32.7182)<1e-4 and P['on'], P)
    st=G.evaluate("window.__speedTrk.state()"); ok('voiture chez le client, à la vraie position, sur l’itinéraire réel', car(G,'ctrack')==1 and abs(st['car']['lat']-32.7182)<2e-3 and st['route'] and st['pts']>2, st)
    ok('chauffeur : voiture affichée aussi', car(D,'pmap')==1)
    ctx.set_geolocation({'latitude':32.7300,'longitude':36.5740}); D.bring_to_front(); D.wait_for_timeout(5500); G.bring_to_front(); G.wait_for_timeout(6500); st2=G.evaluate("window.__speedTrk.state()"); ok('le chauffeur roule : la voiture se déplace chez le client', st2['car']['lat']>32.7285, st2)
    # 3) un refus passager du serveur ne coupe plus le suivi
    D.evaluate("(()=>{const s=Storage.prototype.setItem;window.__s=s;Storage.prototype.setItem=function(k,v){if(k==='osgo-demo-db'&&window.__deny)throw new Error('permission-denied');return s.call(this,k,v)};window.__deny=1;window.__speedPos(32.7400,36.5760,{speed:12})})()"); D.wait_for_timeout(1200)
    at0=z.evaluate(DB+".pos.drvX.at"); D.evaluate("window.__deny=0"); D.bring_to_front()
    for i in range(6): D.evaluate(f"window.__speedPos(32.74+{i}*.001,36.576,{{speed:12}})"); D.wait_for_timeout(4500)
    P=z.evaluate(DB+".pos.drvX"); ok('refus passager : l’envoi reprend tout seul', P['at']>at0 and P['lat']>32.7399, [at0,P])
    # 4) voiture arrêtée : nouvelle vraie position demandée, pas de « signal perdu »
    ctx.set_geolocation({'latitude':32.7450,'longitude':36.5760}); D.wait_for_timeout(500); a=z.evaluate(DB+".pos.drvX.at"); D.wait_for_timeout(42000); c2=z.evaluate(DB+".pos.drvX.at"); ok('voiture arrêtée : signe de vie régulier', c2-a>20000, [a,c2])
    G.bring_to_front(); G.wait_for_timeout(1500); ok('client : aucun « signal perdu »', 'perdu' not in G.inner_text('#ctrackinfo'), G.inner_text('#ctrackinfo')); ctx.close()
    # 5) hors de la zone : jamais de voiture à l'étranger
    ctx,z=world({'taxi':1,'online':1},geo=(49.61,6.13)); D=page(ctx,'drvX','?app=driver'); G=page(ctx,'cliX','?app=go'); lst(G); G.wait_for_timeout(2500)
    ok('GPS hors du gouvernorat : chauffeur averti, client sans fausse voiture', 'hors du gouvernorat' in D.inner_text('#psheet') and car(G,'ctrack')==0, D.inner_text('#psheet')[:200]); ctx.close()
    # 6) une seule commande de taxi : aucune « forte demande », aucun repas annoncé
    ctx,z=world({'taxi':0,'online':1}); z.evaluate("(()=>{const d="+DB+";d.orders.tx.createdAt=Date.now()-200000;d.orders.tx.disp={pid:'autre',until:Date.now()+170000};d.rush={now:{at:Date.now(),vil:'soueida-centre'}};localStorage.setItem('osgo-demo-db',JSON.stringify(d))})()")
    D=page(ctx,'drvX','?app=driver'); t=D.inner_text('#psheet').replace('\n',' ').replace(' ',' '); import re
    ok('1 taxi : « Taxi 1, Repas 0 », sans heure de pointe ni repas fictif', re.search(r'Taxi\s*1',t) and re.search(r'Repas\s*0',t) and not re.search('Forte demande|pointe|Beaucoup|livraison',t), t)
    G=page(ctx,'cliX','?app=go'); G.wait_for_timeout(2500); ok('le client sans chauffeur ne déclenche plus d’alerte générale', z.evaluate(DB+".rush.now.vil")=='soueida-centre' and z.evaluate("Date.now()-"+DB+".rush.now.at")>2000)
    z.evaluate("(()=>{const d="+DB+";for(let i=0;i<3;i++)d.orders['q'+i]={...d.orders.tx,cid:'c'+i,no:'9'+i,createdAt:Date.now()};localStorage.setItem('osgo-demo-db',JSON.stringify(d))})()"); D.bring_to_front(); D.wait_for_timeout(2500); t=D.inner_text('#psheet'); ok('4 taxis réellement en attente : forte demande Taxi, avec le vrai nombre','Forte demande' in t and '4 courses de taxi' in t,t); ctx.close()
    # 7) parcours taxi complet : mêmes statuts partout
    ctx,z=world({'taxi':0,'online':1}); D=page(ctx,'drvX','?app=driver'); G=page(ctx,'cliX','?app=go'); D.wait_for_selector('.ofacc',timeout=15000); r=D.evaluate("(()=>{const b=document.querySelector('.ofacc').getBoundingClientRect(),n=document.querySelector('#pbn').getBoundingClientRect();return [b.bottom,n.top]})()")
    ok('offre reçue sans administrateur ; « Accepter » au-dessus de la barre du bas', r[0]<=r[1], r); t=D.inner_text('.offer'); ok('offre taxi : mots d’une course, pas d’une livraison','livraison' not in t.lower() and 'retrait' not in t.lower(),t)
    D.click('.ofacc'); D.wait_for_timeout(1500); F=page(ctx,'flX','?app=fleet'); A=page(ctx,'adm','#gestion-be34863c'); A.evaluate("document.querySelector('[data-asec=\"orders\"]').click()")
    S2=page(ctx,'adm','support.html'); z.evaluate("(()=>{const d="+DB+";d.sup.s1.oid='tx';d.sup.s1.ono='0231';localStorage.setItem('osgo-demo-db',JSON.stringify(d))})()"); S2.reload(); S2.wait_for_timeout(1800); S2.evaluate("document.querySelector('[data-dkc=\"s1\"]').click()"); lst(G)
    for stt,go,ad,su in [(1,'Chauffeur en route','Chauffeur en route','Chauffeur en route'),(2,'En course','En course','En course'),(3,'Terminée','Terminée','Terminée')]:
        if stt>1: D.bring_to_front(); D.evaluate("document.querySelector('#psheet .slide.tmain [data-a]').click()"); D.wait_for_timeout(1200)
        o=z.evaluate(DB+".orders.tx"); G.bring_to_front(); G.wait_for_timeout(1500); g=G.inner_text('#cmine'); A.bring_to_front(); A.wait_for_timeout(1500); a=A.inner_text('#as-orders'); S2.bring_to_front(); S2.wait_for_timeout(1500); s=S2.evaluate("(document.querySelector('.dkside')||{}).textContent||''"); F.bring_to_front(); F.wait_for_timeout(1500); f=F.inner_text('#v-fleet')
        ok(f'statut {stt} : identique dans Go, Admin et Support', o['status']==stt and go in g and ad in a and su.lower() in s.lower() and (stt != 1 or '99 530 SYP' in s.replace('\u202f',' ').replace('\xa0',' ')), [o['status'],g[:160],s[:200]])
        if stt<3: ok(f'statut {stt} : Fleet voit la course en cours', 'ourse' in f, f[:200])
    ok('montant identique du début à la fin', z.evaluate(DB+".orders.tx.total")==7.4); D.bring_to_front(); D.wait_for_timeout(6000); ok('course finie : le client ne peut plus voir le chauffeur', z.evaluate(DB+".pos.drvX.vis")==[], z.evaluate(DB+".pos.drvX")); ctx.close()
    # 8) repas : chauffeur cherché 10 min avant, pas dès l'acceptation
    ctx,z=world({'food':0,'rst':'accepted','online':1}); z.evaluate("(()=>{const d="+DB+";Object.assign(d.orders.fd,{prep:25,prepAt:Date.now(),createdAt:Date.now()-60000});localStorage.setItem('osgo-demo-db',JSON.stringify(d))})()"); D=page(ctx,'drvX','?app=driver'); G=page(ctx,'cliX','?app=go'); G.wait_for_timeout(5000)
    ok('repas prêt dans 25 min : pas encore proposé', not z.evaluate(DB+".orders.fd.disp")); z.evaluate("(()=>{const d="+DB+";d.orders.fd.prepAt=Date.now()-15.2*60000;localStorage.setItem('osgo-demo-db',JSON.stringify(d))})()"); G.wait_for_timeout(5000); dd=z.evaluate(DB+".orders.fd.disp"); ok('10 min avant : proposé automatiquement', dd and dd['pid']=='drvX', dd); ctx.close()
    b.close()
if errs or bad: print('errs [',errs[:5],bad,']'); sys.exit(1)
print('OK tgps')
