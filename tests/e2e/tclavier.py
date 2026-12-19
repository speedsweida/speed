# Clavier du téléphone, sur tous les écrans des sept applications (Go, Driver, Store, Fleet, Pro, Admin, Support) et leurs inscriptions.
# Pour CHAQUE champ de saisie visible : on le touche, le clavier s'ouvre, on tape lettre par lettre pendant que l'écran s'actualise. Contrôles :
#  - formulaire : le champ reste visible. Sur iPhone, c'est le téléphone qui glisse la vue jusqu'au champ ; l'appli ne doit pas la ramener en haut ;
#  - messagerie : le champ du message est placé juste au-dessus du clavier ;
#  - le champ n'est jamais recréé, garde le curseur, et toutes les lettres arrivent (première lettre comprise) ;
#  - un champ déjà rempli garde son texte quand on passe au suivant.
# Deux claviers simulés : « ios » (iPhone et Chrome Android : la page garde sa taille, visualViewport rétrécit) et « android » (appli Android :
# la fenêtre elle-même rétrécit ; lettres arabes en composition, comme Gboard). Ce ne sont pas de vrais téléphones.
# Usage : python tclavier.py (court)   |   KB_FULL=1 python tclavier.py (tout, environ 30 min)   |   KB_MODES=ios KB_ONLY=fleet,store KB_V=1 python tclavier.py
import os, sys, json
_d=os.path.dirname(os.path.abspath(__file__)); src=open(os.path.join(_d,'taudit.py'),encoding='utf8').read()
exec(src.split("if __name__=='__main__'")[0])
MODES=os.environ.get('KB_MODES','ios,android').split(','); KONLY=[x for x in os.environ.get('KB_ONLY','').split(',') if x]; FULL=os.environ.get('KB_FULL')=='1'
# essai court (avant chaque publication) : inscriptions et écrans à formulaires ; KB_FULL=1 : tous les écrans
COURT='admin-billing admin-help admin-cash admin-caisse admin-growth go-commandes driver-compte-flotte driver-vehicule pro-demande-0 driver-code-qr support-fiche go-colis go-panier go-compte go-chat-support driver-changement driver-message store-r-menu store-r-team store-livraison store-message fleet-3 fleet-5 pro-6 support-conv support-connexion admin-settings admin-support'.split(); VERB=os.environ.get('KB_V')=='1'
W,H,KB=390,844,336
am=lambda m: clk(f'[data-am="{m}"]')
REG=[]
for n,u,first in [('go','?app=go',[clk('[data-a="login"]')]),('driver','?app=driver',[]),('store','?app=store',[]),('fleet','?app=fleet',[]),('pro','?app=pro',[])]:
    REG+=[(f'{n}-creer-compte','',u,{},first+[am('up')]),(f'{n}-connexion','',u,{},first+[am('in')]),(f'{n}-mdp-oublie','',u,{},first+[am('in'),clk('[data-au="forgot"]')]),(f'{n}-inscription','newX',u,{},first)]
X=lambda n,u,url,sd,*c: (n,u,url,sd,[clk(x) if isinstance(x,str) else x for x in c])
HELP='[data-g="help"]'; LIVE='[data-a="supo"],[data-a="supnew"]'
EXTRA=[X('go-colis','cliX',GO,{},'[data-s="parcel"]'),X('go-entreprise','cliX',GO,{},'[data-s="biz"]'),X('go-carte','cliX',GO,{},'[data-where=""]'),X('go-recherche','cliX',GO,{},'[data-gx="search"]'),
 X('go-panier','cliX',GO,{},'[data-gx="again"][data-id="h0"]'),X('go-taxi-ami','cliX',GO,{},'[data-s="taxi"]','#txmore'),X('go-aide','cliX',GO,{},'[data-s="taxi"]',HELP),X('go-chat-support','cliX',GO,{},tab('#v-client','c-list'),LIVE),
 X('driver-aide','drvX',DR,{},tab('#v-pro','p-help'),HELP),X('driver-chat-support','drvX',DR,{},tab('#v-pro','p-help'),LIVE),X('driver-changement','drvX',DR,{},tab('#v-pro','p-me'),'[data-chopen]'),X('driver-code-qr','drvX',DR,{'online':1,'food':1,'rst':'ready'},'[data-a="scanqr"]'),
 X('store-aide','resX',ST,{},HELP),X('store-livraison','resX',ST,{},'[data-sh="dlv"]'),X('store-ingredients','resX',ST,{},tab('#v-resto','r-menu'),'[data-a="mingr"]'),X('store-changement','resX',ST,{},tab('#v-resto','r-me'),'[data-chopen]'),
 X('store-palier','resX',ST,{},tab('#v-resto','r-me'),'[data-a="rs-badd"]'),X('store-message','resX',ST,{'food':1},tab('#v-resto','r-orders'),'[data-a="cxmsg"]'),X('store-chat-support','resX',ST,{'food':1},tab('#v-resto','r-orders'),LIVE),
 X('fleet-aide','flX','?app=fleet',{},HELP),X('pro-aide','spX','?app=pro',{},HELP),X('pro-chat-support','spX','?app=pro',{},'[data-spt-tab="6"]',LIVE),X('support-fiche','adm','support.html',{'food':1},'[data-dkc="s1"]','[data-dk="info"]'),
 X('support-connexion','','support.html',{}),X('fleet-chat-support','flX','?app=fleet',{},HELP,'[data-g="chat"]'),
 X('driver-compte-flotte','','?app=driver',{},'[data-am="up"]','[data-au="infl"]'),X('driver-vehicule','newX','?app=driver',{},'[data-r="sk"][value="taxi"]','[data-r="infl"]'),
 *[X(f'pro-demande-{i}','spX','?app=pro',{'job':1},f'[data-spt-tab="{i}"]') for i in (0,1)],
 *[X('admin-'+n,'adm','#gestion-be34863c',{'taxi':0,'food':1},f'[data-asec="{s}"]',c) for n,s,c in [('recherche-support','support','[data-spt="find"]'),('reponses','support','[data-spt="assist"]'),('caisse','cash','[data-aa="c-open"]'),('contrats-archives','contracts','[data-k="arc"]'),('contrats-societe','contracts','[data-k="set"]'),('restos-actifs','restos','[data-af="restos"][data-v="approved"]')]]]
FIELDS=r'''()=>{const T='input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([type=button]):not([type=submit]):not([type=range]):not([type=color]):not([type=date]):not([type=time]):not([type=datetime-local]):not([type=month]),textarea';
 return [...document.querySelectorAll(T)].filter(e=>!e.disabled&&!e.readOnly&&e.getClientRects().length&&e.getBoundingClientRect().width>8&&getComputedStyle(e).visibility==='visible'&&(!e.checkVisibility||e.checkVisibility({opacityProperty:true})))}'''
NAME="e=>e.id?'#'+e.id:([...e.attributes].filter(a=>a.name.startsWith('data-')&&a.name!=='data-typed').map(a=>'['+a.name+'='+a.value+']').join('')||e.className||e.placeholder||e.type)"
FOCUS=r'''([i,ios,KB])=>{document.activeElement&&document.activeElement.blur();const e=('''+FIELDS+''')()[i];if(!e)return null;if(e.id==='agq')return {skip:1};
 if(ios&&window.__kb){window.__kb=0;visualViewport.dispatchEvent(new Event('resize'))}
 e.scrollIntoView({block:'center',behavior:'instant'});e.focus({preventScroll:true});{const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.left+r.width/2,r.top+Math.min(r.height/2,24)),m=(()=>{for(let p=t;p;p=p.parentElement)if(/fixed|absolute/.test(getComputedStyle(p).position))return p})();if(m&&!m.contains(e)){e.blur();return {skip:1}}}window.__f=e;window.__lost=0;window.__st=0;e.addEventListener('blur',()=>window.__lost++);
 return {n:('''+NAME+''')(e),num:/number|tel/.test(e.type)||/numeric|decimal|tel/.test(e.inputMode),lat:/email|password|url/.test(e.type)||/email/.test(e.inputMode)||/off|characters/.test(e.autocapitalize)||e.dir==='ltr'&&e.maxLength>0,max:e.maxLength,v:e.value,foc:document.activeElement===e,fix:!!(()=>{for(let p=e;p;p=p.parentElement)if(getComputedStyle(p).position==='fixed')return 1;return 0})()}}'''
SEEN=r'''([ios,KB])=>{const e=window.__f,a=document.activeElement;if(!e.isConnected)return {rec:1,foc:a===e,v:''};const r=e.getBoundingClientRect(),H=innerHeight,msg=!!e.closest('.lchat,.chatm')||e.id==='dkin'&&!!e.closest('body.sdesk'),x=r.left+r.width/2,y=r.top+Math.min(r.height/2,24),t=document.elementFromPoint(x,y);
 return {rec:0,foc:a===e,v:e.value,lost:window.__lost,top:Math.round(r.top),bot:Math.round(r.bottom),H,msg,st:window.__st,vis:r.top>=-2&&r.top+Math.min(r.height,40)<=(msg&&ios?H-KB:H)+2,cov:t&&t!==e&&!e.contains(t)&&!t.contains(e)?(t.id?'#'+t.id:t.className||t.tagName):'',y:scrollY}}'''
INIT='''(()=>{const vv=window.visualViewport,h=Object.getOwnPropertyDescriptor(VisualViewport.prototype,'height').get;window.__kb=0;window.__st=0;const sc=window.scrollTo;window.scrollTo=function(...a){window.__st++;return sc.apply(window,a)};Object.defineProperty(vv,'height',{configurable:true,get(){return h.call(vv)-window.__kb}})})();'''
def run_kb():
    bad={}; nf=0; ns=0; empty=[]; allf=set()
    def ko(k,where): bad.setdefault(k,[]).append(where)
    with sync_playwright() as p:
        b=p.chromium.launch()
        for mode in MODES:
            ios=mode=='ios'
            for name,uid,url,sd,acts in REG+S+EXTRA:
                if KONLY and not any(name.startswith(o) for o in KONLY): continue
                if not KONLY and not FULL and name not in COURT and (name,uid,url,sd,acts) not in REG: continue
                ctx=b.new_context(viewport={'width':W,'height':H},geolocation={'latitude':32.7182,'longitude':36.5711},permissions=['geolocation'],service_workers='block',has_touch=True,is_mobile=True); errs=[]
                s0=ctx.new_page(); s0.goto(BASE+'legal.html'); d=seed(**sd); d.setdefault('config',{}).setdefault('tarifs',{'tb':1,'tk':.35,'fb':.5,'fk':.15,'rate':134.5,'comm':15,'rcomm':15})  # comme en vrai : sans tarifs, une partie des actualisations n'était pas jouée
                if sd.get('job'): d['orders']['j1']={'service':'plumb','cid':'cliX','cname':'Lina','from':C,'to':C,'status':0,'total':20,'title':'تسريب ماء','desc':'تحت المغسلة','createdAt':now-600000,'no':'0501','pay':'cash'}; d['pros']['spX']['online']=True
                s0.evaluate("([d,o])=>{localStorage.setItem('osgo-demo-db',d);for(const k of ['osgo-lang','osgo-sdlang'])localStorage.setItem(k,'ar');localStorage.setItem('osgo-guide-seen','1');localStorage.setItem('osgo-pro',o)}",[json.dumps(d),json.dumps({'name':'كمال الحلبي','phone':'','skills':['taxi','food'],'at':C,'rad':10,'veh':0,'online':bool(sd.get('online'))}) if uid=='drvX' else 'null'])
                pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e)[:160])); pg.on('dialog',lambda x:x.dismiss()); route(pg)
                pg.add_init_script(INIT+("sessionStorage.setItem('osgo-demo-admin','1')" if uid=='adm' else f"if(!sessionStorage.getItem('osgo-demo-uid')){{sessionStorage.setItem('osgo-demo-uid','{uid}');sessionStorage.setItem('osgo-demo-user','{uid}@t.com')}}" if uid else ''))
                pg.goto(BASE+url); pg.wait_for_timeout(1300)
                pg.evaluate("document.querySelectorAll('.gtourw [data-g],.gtour [data-g=\"skip\"]').forEach(b=>{if(/skip|close|x/.test(b.dataset.g))b.click()})")
                for a in acts: a(pg); pg.wait_for_timeout(350)
                pg.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)"); pg.wait_for_timeout(250)
                cdp=ctx.new_cdp_session(pg); n=pg.evaluate('()=>('+FIELDS+')().length'); ns+=1; filled=[]
                if not n: empty.append(name)
                # du dernier au premier : un champ de recherche, en haut, vide la liste et cacherait les suivants
                for i in reversed(range(min(n,60))):
                    f=pg.evaluate(FOCUS,[i,ios,KB])
                    if not f: continue
                    if f.get('skip'): continue
                    lab=f"{name} {f['n']}"; w=f'{mode} {name}'; nf+=1; allf.add(name.split('-')[0]+' '+f['n'])
                    if not f['foc']: ko('ne prend pas le curseur '+f['n'],w); continue
                    y0=pg.evaluate('scrollY')
                    # le clavier s'ouvre
                    if ios: pg.evaluate(f"()=>{{window.__kb={KB};visualViewport.dispatchEvent(new Event('resize'))}}")
                    else: pg.set_viewport_size({'width':W,'height':H-KB}); pg.evaluate("()=>window.__f.scrollIntoView({block:'center',behavior:'instant'})")
                    pg.wait_for_timeout(230); r=pg.evaluate(SEEN,[ios,KB])
                    if r['rec']: ko('recréé à l’ouverture du clavier '+f['n'],w)
                    elif not r['foc']: ko('curseur perdu à l’ouverture du clavier '+f['n'],w)
                    elif ios and not r['msg'] and (r['st'] or r['y']!=y0): ko('page ramenée en haut par l’appli '+f['n']+f" ({y0}→{r['y']})",w)
                    elif not r['vis']: ko('caché par le clavier '+f['n']+f" ({r['top']}→{r['bot']} / {r['H']}, défilement {y0}→{r['y']})",w)
                    elif r['cov'] and not ios: ko(f"recouvert {f['n']} par {r['cov']}",w)
                    # lettre par lettre, l'écran s'actualise entre les lettres (changement venu d'un autre téléphone)
                    txt='1234' if f['num'] else 'abcd' if f['lat'] else 'مرحب'
                    if 0<f['max']<4: txt=txt[:f['max']]
                    pg.evaluate("()=>{try{window.__f.select()}catch(e){}}")
                    for k,ch in enumerate(txt):
                        if not ios and not f['num'] and not f['lat']: cdp.send('Input.imeSetComposition',{'text':txt[:k+1],'selectionStart':k+1,'selectionEnd':k+1})
                        elif ord(ch)<128: pg.keyboard.type(ch)
                        else: pg.keyboard.insert_text(ch)
                        if k in (0,2):
                            s0.evaluate("()=>{const K='osgo-demo-db',d=JSON.parse(localStorage.getItem(K));d.config=d.config||{};d.config.zz={id:'zz',n:Date.now()};for(const o of Object.values(d.orders||{}))o.zz=Date.now();for(const o of Object.values(d.pros||{}))o.zz=Date.now();for(const o of Object.values(d.restos||{}))o.zz=Date.now();localStorage.setItem(K,JSON.stringify(d))}")
                            pg.wait_for_timeout(210)
                        else: pg.wait_for_timeout(30)
                    if not ios and not f['num'] and not f['lat']: cdp.send('Input.insertText',{'text':txt})
                    pg.wait_for_timeout(40); r=pg.evaluate(SEEN,[ios,KB]); norm=lambda s:''.join(c for c in str(s).lower() if c.isalnum())
                    if r['rec']: ko('recréé pendant la saisie '+f['n'],w)
                    elif not r['foc'] or r['lost']: ko('curseur perdu pendant la saisie '+f['n'],w)
                    elif norm(r['v'])!=norm(txt): ko(f"lettres perdues {f['n']} : « {r['v']} » au lieu de « {txt} »",w)
                    elif not r['vis']: ko('champ parti hors de vue pendant la saisie '+f['n'],w)
                    else: filled.append((f['n'],r['v']))
                    if not ios: pg.set_viewport_size({'width':W,'height':H}); pg.wait_for_timeout(190)
                # les champs remplis gardent leur texte après les actualisations
                now_=pg.evaluate('()=>('+FIELDS+')().map(e=>[('+NAME+')(e),e.value])'); dn={}
                for k,v in now_: dn.setdefault(k,[]).append(v)
                if name not in ('admin-settings','admin-cash','admin-caisse'):  # enregistrés dès la saisie ou en quittant le champ : réglages bornés par l'appli, limite d'espèces vidée une fois enregistrée
                  for k,v in filled:
                      if k in dn and v not in dn[k]: ko(f'texte effacé ensuite {k}',f'{mode} {name}')
                for e in errs: ko('erreur JS '+e,f'{mode} {name}')
                if VERB: print('·',mode,name,n,'champs',[k for k,v in bad.items() if any(x==f'{mode} {name}' for x in v)],flush=True)
                ctx.close()
        # messagerie plein écran : la page reste calée en haut (c'est le rôle de --vvh)
        if not KONLY:
            pg=b.new_page(viewport={'width':W,'height':H}); route(pg); pg.add_init_script(INIT); pg.goto(BASE+'?app=fleet'); pg.wait_for_timeout(1300)
            pg.evaluate(f"()=>{{const d=document.createElement('div');d.className='lchat';d.innerHTML='<input>';document.body.append(d);d.firstChild.focus({{preventScroll:true}});scrollTo(0,300);window.__kb={KB};visualViewport.dispatchEvent(new Event('resize'))}}"); pg.wait_for_timeout(200)
            if pg.evaluate('scrollY')!=0: ko('messagerie : page pas calée en haut','ios')
        b.close()
    if os.environ.get('KB_LIST'): open(os.environ['KB_LIST'],'w').write('\n'.join(sorted(allf)))
    return bad,nf,ns,empty,allf
if __name__=='__main__':
    bad,nf,ns,empty,allf=run_kb()
    for k,v in sorted(bad.items(),key=lambda z:-len(z[1])): print(f'[{len(v)}] {k}  ←  {", ".join(v[:4])}')
    print('écrans',ns,'· saisies testées',nf,'· champs différents',len(allf)); print('écrans sans champ :',' '.join(sorted(set(empty))))
    if bad: print('errs [',len(bad),']'); sys.exit(1)
    print('OK tclavier')
