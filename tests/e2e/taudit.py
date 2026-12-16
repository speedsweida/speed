# Audit d'affichage des sept applications : chaque écran est ouvert à plusieurs tailles, en arabe / anglais / français.
# Contrôles : débordement horizontal, bouton ou champ recouvert (barre du bas, bouton flottant) une fois la page déroulée jusqu'à lui,
# textes superposés, textes coupés, contraste trop faible. Données fictives locales (mode démonstration) : jamais la vraie base.
# Usage : python taudit.py fr   |   AUD_SIZES=320x568,390x844 AUD_LANGS=ar,fr AUD_OUT=/tmp/x AUD_PORT=8766 python taudit.py
from playwright.sync_api import sync_playwright
import json, os, sys, time
now=int(time.time()*1000); OUT=os.environ.get('AUD_OUT',''); PORT=os.environ.get('AUD_PORT','8766'); BASE=f'http://localhost:{PORT}/'
SIZES=[tuple(map(int,s.split('x'))) for s in os.environ.get('AUD_SIZES','320x568,390x844').split(',')]
LANGS=os.environ.get('AUD_LANGS','ar').split(','); THEMES=os.environ.get('AUD_THEMES','').split(','); ONLY=[x for x in os.environ.get('AUD_ONLY','').split(',') if x]; STRICT=os.environ.get('AUD_STRICT','1')=='1'
def osrm(r):
    import re
    m=re.search(r'/driving/([^?]+)',r.request.url); P=[tuple(map(float,c.split(','))) for c in m.group(1).split(';')]; L=[]
    for (x,y),(u,v) in zip(P,P[1:]):
        for i in range(21): k=i/20; L.append([x+(u-x)*k+(.004*k*(1-k)*4),y+(v-y)*k])
    km=sum((((b[0]-a[0])*93.6)**2+((b[1]-a[1])*111.2)**2)**.5 for a,b in zip(L,L[1:]))
    if '/table/' in r.request.url: return r.abort()
    leg={'distance':km*1000,'duration':km*120,'steps':[{'geometry':{'coordinates':L,'type':'LineString'},'distance':km*1000,'duration':km*120,'name':'','maneuver':{'type':'depart','location':L[0]}}]}
    r.fulfill(json={'code':'Ok','routes':[{'geometry':{'type':'LineString','coordinates':L},'distance':km*1000,'duration':km*120,'legs':[leg]}],'waypoints':[]},headers={'Access-Control-Allow-Origin':'*'})
def route(pg):
    for u in ['**/vendor/firebase/**','**/server.arcgisonline.com/**','**/tile.openstreetmap.org/**','**/nominatim**','**/www.gstatic.com/**']: pg.route(u, lambda r: r.abort())
    pg.route('**/router.project-osrm.org/**', osrm); pg.route('**/routing.openstreetmap.de/**', osrm)
C='soueida-centre'; day=time.strftime('%Y-%m-%d')
def seed(**k):
    O={}
    for i in range(8):
        food=i%2==0; o={'service':'food' if food else 'taxi','cid':'cliX','cname':'لينا حداد','from':C,'to':'shahba','status':3,'km':4+i,'createdAt':now-(i+1)*5*3600e3,'doneAt':now-(i+1)*5*3600e3+18e5,'no':f'{100+i:04d}','pay':'cash','pid':'drvX','pname':'كمال الحلبي','rating':5,'pveh':0,'total':6+i,'fleet':'flX'}
        if food: o.update({'rid':'resX','rname':'مطعم الشاورما الملكي','sub':5+i,'fee':1,'items':[{'mid':'m1','n':'شاورما دجاج عربي كبير','p':2,'q':2}],'rstatus':'picked'})
        o['createdAt']=int(o['createdAt']); o['doneAt']=int(o['doneAt']); O[f'h{i}']=o
    P={'name':'كمال الحلبي','status':'approved','skills':['taxi','food'],'veh':0,'at':C,'rad':10,'online':False,'fleet':'flX','fleetName':'Taxi Wissam','seen':now,'wk':{day:130}}
    d={'private':{'cliX':{'role':'client','client':{'fn':'لينا','ln':'حداد','ph':'0991234567','em':'lina@example.com','vil':C}},'drvX':{'role':'pro','pro':{'fn':'كمال','ln':'الحلبي','ph':'0990000001','em':'kamal@example.com'}},
         'resX':{'role':'resto','resto':{'fn':'سامي','ln':'ع','ph':'0990000003','rn':'مطعم الشاورما الملكي','ra':C}},'flX':{'role':'fleet','fleet':{'fn':'Wissam','co':'Taxi Wissam','ph':'0990'}},'spX':{'role':'pro','pro':{'fn':'Nabil','ln':'H','ph':'0991','kind':'spro'}}},
       'restos':{'resX':{'name':'مطعم الشاورما الملكي','phone':'0990000003','owner':'Sami','status':'approved','open':True,'at':C,'cui':'shawarma','menu':[{'id':'m1','n':'شاورما دجاج عربي كبير مع بطاطا','p':2,'av':True,'cat':'شاورما','stock':12},{'id':'m2','n':'Pepsi','p':1,'av':True,'cat':'مشروبات'}]}},
       'fleets':{'flX':{'name':'Taxi Wissam','owner':'Wissam K','phone':'0990','status':'approved','nv':4,'code':'ABC234','vehicles':[{'id':'v1','plate':'123456','model':'Kia Rio','type':0,'ins':'2027-01-02'}],'share':20}},
       'pros':{'drvX':P,'spX':{'name':'Nabil H','status':'approved','kind':'spro','skills':['plumb','elec'],'at':C,'rad':25,'online':False}},'orders':O,'wallets':{'resX':{'bal':42.5},'cliX':{'bal':12}},
       'sup':{'s1':{'uid':'cliX','role':'client','name':'لينا حداد','oid':'','ono':'','st':'open','at':now-9e5,'upd':now-6e4,'last':{'txt':'وين صار الطلب؟','by':'u','at':now-6e4},'cU':2,'cA':1,'rU':1,'rA':1,'tU':0,'pri':'n','app':'go','asg':'ag1','aname':'Rana'}},
       'sup/s1/m':{f'm{i}':{'by':'u' if i%2==0 else 'a','txt':['مرحبا، عندي سؤال عن الطلب الأخير','أهلاً لينا، تفضلي كيف فيني ساعدك؟','وين صار الطلب؟ السائق ما وصل لهلق وصار له أكثر من نصف ساعة'][i%3],'at':now-9e5+i*6e4,'aname':'Rana'} for i in range(9)}}
    for v in d['sup/s1/m'].values(): v['at']=int(v['at'])
    for kk in ('at','upd'): d['sup']['s1'][kk]=int(d['sup']['s1'][kk])
    d['sup']['s1']['last']['at']=int(now-6e4)
    if k.get('online'): P['online']=True
    if k.get('taxi') is not None:
        st=k['taxi']; o={'service':'taxi','cid':'cliX','cname':'لينا حداد','from':C,'to':'shahba','status':st,'km':18.2,'total':7.4,'createdAt':now-6e4,'no':'0231','pay':'cash'}; o['createdAt']=int(o['createdAt'])
        if st>=1: o.update({'pid':'drvX','pname':'كمال الحلبي','pveh':0,'fleet':'flX'})
        if k.get('offer'): o['disp']={'pid':'drvX','until':now+170000}; o['tried']=[]
        d['orders']['tx']=o
    if k.get('food') is not None:
        st=k['food']; o={'service':'food','cid':'cliX','cname':'لينا حداد','from':C,'to':'shahba','status':st,'km':6,'sub':5,'fee':1.4,'total':6.4,'createdAt':int(now-3e5),'no':'0107','rno':107,'pay':'cash','rid':'resX','rname':'مطعم الشاورما الملكي','items':[{'mid':'m1','n':'شاورما دجاج عربي كبير مع بطاطا','p':2,'q':2},{'mid':'m2','n':'Pepsi','p':1,'q':1}],'rstatus':k.get('rst','accepted'),'prep':15,'prepAt':int(now-24e4)}
        if st>=1: o.update({'pid':'drvX','pname':'كمال الحلبي','pveh':0,'fleet':'flX'})
        if k.get('offer'): o['disp']={'pid':'drvX','until':now+170000}; o['tried']=[]
        d['orders']['fd']=o
    if k.get('taxi') in (1,2) or k.get('food') in (1,2): d['pos']={'drvX':{'lat':32.7182,'lon':36.5711,'hd':40,'at':now,'on':True,'veh':0,'fleet':'flX','vis':['cliX','resX']}}
    return d
CHECK=r'''()=>{
 const W=innerWidth,H=innerHeight,out=[],vis=e=>{if(!e||!e.getClientRects().length)return false;const s=getComputedStyle(e);if(s.visibility!=='visible'||+s.opacity===0)return false;if(e.checkVisibility&&!e.checkVisibility())return false;const cd=e.closest('details:not([open])');if(cd&&!(e.closest('summary')&&e.closest('summary').parentElement===cd))return false;for(let p=e;p;p=p.parentElement){if(p.getAttribute&&p.getAttribute('aria-hidden')==='true'&&p.tagName!=='svg')return false}return true};
 const nm=e=>(e.id?'#'+e.id:e.tagName.toLowerCase()+(typeof e.className==='string'&&e.className?'.'+e.className.trim().split(/\s+/).slice(0,2).join('.'):''))+' « '+(e.innerText||e.placeholder||e.getAttribute('aria-label')||'').trim().replace(/\s+/g,' ').slice(0,34)+' »';
 const se=document.scrollingElement; if(se.scrollWidth>W+2){const b=[...document.body.querySelectorAll('*')].filter(e=>vis(e)&&!e.closest('.leaflet-container')&&getComputedStyle(e).position!=='fixed').find(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.right>W+2||r.left<-2)});out.push('déborde '+(se.scrollWidth-W)+'px '+(b?nm(b):''))}
 const inScroll=e=>{for(let p=e.parentElement;p;p=p.parentElement){const s=getComputedStyle(p);if(/(auto|scroll)/.test(s.overflowX)&&p.scrollWidth>p.clientWidth+2)return true}return false};
 const acts=[...document.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,[role=button]')].filter(e=>vis(e)&&!e.disabled&&!e.closest('.leaflet-container')&&!inScroll(e));
 const top0=se.scrollTop;
 for(const e of acts){let r=e.getBoundingClientRect();if(r.width<4||r.height<4)continue; e.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});r=e.getBoundingClientRect();
   const x=r.left+r.width/2,y=r.top+r.height/2; if(x<0||x>W||y<0||y>H){out.push('hors écran '+nm(e));continue}
   const t=document.elementFromPoint(x,y); if(!t||t===e||e.contains(t)||t.contains(e)||(t.closest('label')&&t.closest('label').contains(e)))continue;
   if(e.type==='file'||e.type==='checkbox'||e.type==='radio'||e.type==='range')continue;
   const m=t.closest('[role=dialog],.lchat,.chatm,.gxsheet,.gtourw,.pdrawer,#pdrawer,.psheet,.ctrov'); if(m&&!m.contains(e))continue;
   out.push('recouvert '+nm(e)+' par '+nm(t)); }
 se.scrollTop=top0;
 // textes superposés / coupés / contraste
 const tx=[];const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode()){if(!n.nodeValue.trim())continue;const e=n.parentElement;if(!e||/^(SCRIPT|STYLE|OPTION|TITLE|NOSCRIPT)$/.test(e.tagName)||e.closest('.leaflet-container')||!vis(e))continue;const g=document.createRange();g.selectNodeContents(n);const bx=e.getBoundingClientRect(),cl=getComputedStyle(e).overflowX!=='visible';for(const q of g.getClientRects()){const r=cl?{left:Math.max(q.left,bx.left),right:Math.min(q.right,bx.right),top:q.top,bottom:q.bottom,height:q.height}:q;if(cl)r.width=r.right-r.left;if(r.width<3||r.height<3||r.bottom<0||r.top>H||r.right<0||r.left>W)continue;const cx=r.left+r.width/2,cy=r.top+r.height/2,t=document.elementFromPoint(Math.min(W-1,Math.max(0,cx)),Math.min(H-1,Math.max(0,cy)));if(!t||!(t===e||e.contains(t)||t.contains(e)))continue;tx.push([e,r])}}
 for(let i=0;i<tx.length;i++)for(let j=i+1;j<tx.length;j++){const[a,p]=tx[i],[b,q]=tx[j];if(a===b||a.contains(b)||b.contains(a))continue;const ox=Math.min(p.right,q.right)-Math.max(p.left,q.left),oy=Math.min(p.bottom-p.height*.22,q.bottom-q.height*.22)-Math.max(p.top+p.height*.22,q.top+q.height*.22);if(ox>4&&oy>3)out.push('textes superposés '+nm(a)+' / '+nm(b))}
 const seen=new Set();for(const[e]of tx){if(seen.has(e))continue;seen.add(e);const s=getComputedStyle(e);if((s.overflowX==='hidden'||s.overflowX==='clip')&&e.scrollWidth>e.clientWidth+3&&s.textOverflow!=='ellipsis')out.push('texte coupé '+nm(e));
   if(s.textOverflow==='ellipsis'&&s.overflowX!=='visible'&&e.scrollWidth>e.clientWidth+2&&/\d[\d\s]*(ل\.س|\$|SYP|£)/.test(e.innerText||''))out.push('montant coupé '+nm(e));
   if(+s.fontSize.replace('px','')<10.5&&e.innerText&&e.innerText.trim().length>2)out.push('trop petit '+s.fontSize+' '+nm(e));
   const pc=c=>{const m=c.replace('srgb','').match(/[\d.]+/g);return m?(/^color\(/.test(c)?m.map((v,i)=>i<3?v*255:+v):m.map(Number)):[0,0,0,1]};let bg=null,bad=false;for(let p=e;p;p=p.parentElement){const z=getComputedStyle(p);if(z.backgroundImage!=='none'){bad=true;break}const c=pc(z.backgroundColor);if(c.length<4||c[3]===1){bg=c;break}if(c[3]>0){bad=true;break}}
   if(bad||!bg)continue;const L=c=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2])};const fc=pc(s.color);if(fc.length>3&&fc[3]<1)continue;const a=L(fc),b=L(bg),k=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);/* couleurs de marque sur gros titres et libellés gras : 2,6 au moins */if(k<(+s.fontWeight>=700?2.6:3)&&/[\p{L}\p{N}]/u.test(e.innerText||''))out.push('contraste '+k.toFixed(1)+' '+nm(e)+' '+s.color+' sur '+bg.slice(0,3)) }
 return [...new Set(out)] }'''
tab=lambda v,t: (lambda g: g.evaluate(f"(()=>{{const b=document.querySelector('{v} .tabs [data-t=\"{t}\"]');if(b)b.click()}})()"))
js=lambda s: (lambda g: g.evaluate(s))
clk=lambda s: (lambda g: g.evaluate(f"(()=>{{const b=document.querySelector({json.dumps(s)});if(b)b.click()}})()"))
GO='?app=go'; DR='?app=driver'; ST='?app=store'
S=[ # nom, compte, adresse, données, actions
 ('go-accueil','cliX',GO,{},[]),('go-taxi','cliX',GO,{},[clk('[data-s="taxi"]')]),('go-resto','cliX',GO,{},[clk('[data-s="food"]')]),('go-menu','cliX',GO,{},[clk('[data-s="food"]'),clk('[data-fr="resX"]')]),('go-menage','cliX',GO,{},[clk('[data-s="clean"]')]),
 ('go-offres','cliX',GO,{},[tab('#v-client','c-offers')]),('go-commandes','cliX',GO,{},[tab('#v-client','c-list')]),('go-compte','cliX',GO,{},[tab('#v-client','c-me')]),
 ('go-suivi-taxi','cliX',GO,{'taxi':1},[tab('#v-client','c-list')]),('go-suivi-taxi2','cliX',GO,{'taxi':2},[tab('#v-client','c-list')]),('go-recherche-taxi','cliX',GO,{'taxi':0},[tab('#v-client','c-list')]),('go-suivi-repas','cliX',GO,{'food':1},[tab('#v-client','c-list')]),
 ('go-message','cliX',GO,{'taxi':1},[tab('#v-client','c-list'),clk('[data-a="cxmsg"]')]),('go-support','cliX',GO,{},[clk('#v-client [data-g="help"]')]),
 ('driver-horsligne','drvX',DR,{},[]),('driver-enligne','drvX',DR,{'online':1},[]),('driver-1taxi','drvX',DR,{'online':1,'taxi':0},[]),('driver-offre-taxi','drvX',DR,{'online':1,'taxi':0,'offer':1},[]),('driver-offre-repas','drvX',DR,{'online':1,'food':0,'offer':1},[]),
 ('driver-taxi1','drvX',DR,{'online':1,'taxi':1},[]),('driver-taxi2','drvX',DR,{'online':1,'taxi':2},[]),('driver-repas1','drvX',DR,{'online':1,'food':1,'rst':'ready'},[]),('driver-repas2','drvX',DR,{'online':1,'food':2,'rst':'picked'},[]),
 *[(f'driver-{t}','drvX',DR,{},[tab('#v-pro',t)]) for t in ['p-jobs','p-earn','p-stats','p-me','p-prof','p-set','p-help']],('driver-menu','drvX',DR,{},[clk('#phmb')]),('driver-message','drvX',DR,{'online':1,'taxi':1},[clk('[data-a="cxmsg"]')]),
 *[(f'store-{t}','resX',ST,{'food':0,'rst':'new'},[tab('#v-resto',t)]) for t in ['r-home','r-orders','r-menu','r-stats','r-fin','r-revs','r-team','r-me']],
 *[(f'fleet-{i}','flX','?app=fleet',{'taxi':1},[clk(f'[data-ft="{i}"]')]) for i in range(8)],
 *[(f'pro-{i}','spX','?app=pro',{},[clk(f'[data-spt-tab="{i}"]')]) for i in range(7)],
 ('support-liste','adm','support.html',{'food':1},[]),('support-conv','adm','support.html',{'food':1},[clk('[data-dkc="s1"]')]),
 *[(f'admin-{s}','adm','#gestion-be34863c',{'taxi':0,'food':1},[clk(f'[data-asec="{s}"]')]) for s in ['dash','orders','drivers','restos','clients','fleets','finance','support','dispatch','settings','cash','treso','billing','cities','growth','contracts','connect','profit','help','tech','secu','team','map']]]
def run():
    tot=0; res={}
    with sync_playwright() as p:
        b=p.chromium.launch()
        for lang,th in [(l,t) for l in LANGS for t in THEMES]:
            for (w,h) in SIZES:
                for name,uid,url,sd,acts in S:
                    if ONLY and not any(name.startswith(o) for o in ONLY): continue
                    ctx=b.new_context(viewport={'width':w,'height':h},geolocation={'latitude':32.7182,'longitude':36.5711},permissions=['geolocation'],service_workers='block',has_touch=w<800,is_mobile=w<800); errs=[]
                    s0=ctx.new_page(); s0.goto(BASE+'legal.html'); d=seed(**sd); s0.evaluate("([d,l,o,t])=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang',l);localStorage.setItem('osgo-sdlang',l);localStorage.setItem('osgo-guide-seen','1');localStorage.setItem('osgo-pro',o);if(t){localStorage.setItem('osgo-theme',t);localStorage.setItem('osgo-sdtheme',t);localStorage.setItem('osgo-drvth',t)}}",[json.dumps(d),lang,json.dumps({'name':'كمال الحلبي','phone':'','skills':['taxi','food'],'at':C,'rad':10,'veh':0,'online':bool(sd.get('online'))}) if uid=='drvX' else 'null',th]); s0.close()
                    pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e)[:160])); route(pg)
                    pg.add_init_script("sessionStorage.setItem('osgo-demo-admin','1')" if uid=='adm' else f"sessionStorage.setItem('osgo-demo-uid','{uid}');sessionStorage.setItem('osgo-demo-user','{uid}@t')")
                    pg.goto(BASE+url); pg.wait_for_timeout(1500)
                    pg.evaluate("document.querySelectorAll('.gtourw [data-g],.gtour [data-g=\"skip\"]').forEach(b=>{if(/skip|close|x/.test(b.dataset.g))b.click()})")
                    for a in acts: a(pg); pg.wait_for_timeout(450)
                    pg.wait_for_timeout(500)
                    if OUT: os.makedirs(OUT,exist_ok=True); pg.screenshot(path=f'{OUT}/{name}-{lang}-{w}{th and '-'+th}.png')
                    r=pg.evaluate(CHECK.replace('W=innerWidth,H=innerHeight',f'W={w},H=innerHeight').replace('if(se.scrollWidth>W+2)','if(Math.max(se.scrollWidth,innerWidth)>W+2)'))+['erreur JS '+e for e in errs]
                    for x in r: res.setdefault(x,[]).append(f'{name} {lang} {w}x{h} {th}'); tot+=1
                    ctx.close()
        b.close()
    return tot,res
if __name__=='__main__':
    tot,res=run()
    for k,v in sorted(res.items(),key=lambda z:-len(z[1])): print(f'[{len(v)}] {k}  ←  {", ".join(v[:3])}')
    print('problèmes :',tot)
    if STRICT and tot: print('errs [',tot,']'); sys.exit(1)
    print('OK taudit')
