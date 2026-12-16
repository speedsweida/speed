# Arabe sur petits écrans : 1) écrire au milieu d'un texte pendant que l'écran se met à jour : le curseur ne bouge pas, rien n'est perdu ;
# 2) aucun bouton caché derrière un autre, aucun texte coupé, aucun débordement horizontal — 7 applis, 320 et 390 px (administration : 360).
from playwright.sync_api import sync_playwright
import json, time, os, sys
SHOT=os.environ.get('SHOT_DIR','/tmp'); AUDIT=os.environ.get('AUDIT'); now=int(time.time()*1000)
def route(pg):
    for pat in ['**/www.gstatic.com/**','**/vendor/firebase/**','**/tile.openstreetmap.org/**','**/router.project-osrm.org/**','**/routing.openstreetmap.de/**','**/server.arcgisonline.com/**']: pg.route(pat, lambda r: r.abort())
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.js', content_type='application/javascript'))
    pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', lambda r: r.fulfill(path='/tmp/lf/node_modules/leaflet/dist/leaflet.css', content_type='text/css'))
food=lambda no,**k: dict(dict(service='food',cid='cliX',cname='لينا الأطرش',rid='R1',rname='مطعم الياسمين الشامي للمأكولات',rstatus='accepted',prep=15,prepAt=now,**{'from':'soueida-centre'},to='shahba',sub=12,fee=1.1,total=13.1,status=0,createdAt=now,no=no,items=[{'n':'شاورما دجاج عربي مع بطاطا','q':2,'p':6}]),**k)
DB=dict(private={'cliX':{'role':'client','client':{'fn':'لينا','ln':'الأطرش','ph':'0990000002','em':'l@l.l','vil':'soueida-centre'}},'drvA':{'role':'pro','pro':{'fn':'كمال','ln':'ك','ph':'099','em':'k@k.kk'}},'R1':{'role':'resto','resto':{'fn':'سامر','ln':'س','ph':'098','em':'r@r.rr'}},'F1':{'role':'fleet','fleet':{'fn':'نادر','ln':'ن','ph':'097','em':'f@f.ff'}},'sp1':{'role':'spro','spro':{'fn':'وائل','ln':'و','ph':'096','em':'s@s.ss'}}},
  pros={'drvA':dict(name='كمال الشوفي',status='approved',online=True,skills=['taxi','food'],veh=0,at='soueida-centre',rad=20,seen=now,updatedAt=now,fleet='F1',fleetName='أسطول الجبل')},
  restos={'R1':dict(name='مطعم الياسمين الشامي للمأكولات',status='approved',open=True,at='soueida-centre',cui='shawarma',phone='098',updatedAt=now,menu=[dict(id='m1',n='شاورما دجاج عربي مع بطاطا وصلصة الثوم',p=6),dict(id='m2',n='فتة',p=3)])},
  fleets={'F1':dict(name='أسطول الجبل',status='approved',owner='F1',vehicles=[])},config={'tarifs':{'cur':'SYP','rate':134.5,'comm':15}},
  orders={'a1':food('0101',rstatus='new'),'a2':food('0102'),'a3':food('0103',status=3,pid='drvA',pname='كمال الشوفي',doneAt=now-3600e3,fleet='F1'),'a4':food('0104',status=1,pid='drvA',pname='كمال الشوفي',rstatus='ready',fleet='F1')},chats={})
APPS={'go':('cliX','l@l.l','?app=go'),'driver':('drvA','k@k.kk','?app=driver'),'store':('R1','r@r.rr','?app=store'),'fleet':('F1','f@f.ff','?app=fleet'),'pro':('sp1','s@s.ss','?app=pro'),'admin':('adm','','#gestion-be34863c'),'support':('adm','','support.html')}
JS=r"""()=>{const out=[],W=innerWidth,H=innerHeight,vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>4&&r.height>4&&s.visibility!=='hidden'&&s.display!=='none'&&+s.opacity>.1&&!e.closest('[hidden]')&&!e.closest('[inert]')&&!(e.closest('details:not([open])')&&!e.closest('summary'))};
 const nm=e=>(e.id?'#'+e.id:'')+(e.className&&e.className.baseVal==null?'.'+String(e.className).trim().split(/\s+/).slice(0,2).join('.'):'')+' «'+(e.innerText||e.value||e.placeholder||e.getAttribute('aria-label')||'').trim().replace(/\s+/g,' ').slice(0,28)+'»';
 if(document.documentElement.scrollWidth>W+1)out.push('DEBORDE '+document.documentElement.scrollWidth);
 const scr=e=>{for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement){const s=getComputedStyle(p);if(/(auto|scroll|hidden|clip)/.test(s.overflowX+s.overflowY)){const r=p.getBoundingClientRect(),q=e.getBoundingClientRect();const cx=q.x+q.width/2,cy=q.y+q.height/2;if(cx<r.left||cx>r.right||cy<r.top||cy>r.bottom)return false}}return true};
 for(const e of document.querySelectorAll('button,a[href],input,select,textarea,[role=button]')){if(!vis(e)||e.type==='hidden'||!scr(e))continue;const r=e.getBoundingClientRect();const cx=r.x+r.width/2,cy=r.y+r.height/2;if(cx<0||cx>W||cy<0||cy>H)continue;
  if(r.left<-2||r.right>W+2){let sc=false;for(let p=e.parentElement;p;p=p.parentElement){const s=getComputedStyle(p);if(/(auto|scroll)/.test(s.overflowX)&&p.scrollWidth>p.clientWidth+2){sc=true;break}}if(!sc)out.push('HORS-ECRAN '+nm(e))}
  const t=document.elementFromPoint(cx,cy);const fixedTop=t&&t.closest('nav,.top,.tabs,.abar,header,#toast,.toast,[role=dialog],.gnav,.modal');
  if(t&&t!==e&&!e.contains(t)&&!t.contains(e)&&!(t.closest('label')&&t.closest('label').contains(e))&&!fixedTop&&!(t.closest('#gfab')&&cy>H/2&&document.documentElement.scrollHeight>H+60))out.push('CACHE '+nm(e)+' PAR '+nm(t));
  if(e.matches('button,a')&&e.scrollWidth>e.clientWidth+3&&getComputedStyle(e).overflowX!=='visible'&&getComputedStyle(e).textOverflow!=='ellipsis')out.push('COUPE '+nm(e));}
 return [...new Set(out)]}"""
CONTRAST=r"""()=>{const P=c=>{const m=c.match(/[\d.]+(e-\d+)?/g),n=m?m.map(Number):[0,0,0,0];return c.startsWith('color(')?[n[0]*255,n[1]*255,n[2]*255,n[3]??1]:n},L=c=>{const f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2])};const out=[];
for(const e of document.querySelectorAll('body *')){if(!e.childNodes.length||e.closest('[hidden],svg,option')||![...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim().length>1))continue;const r=e.getBoundingClientRect(),s=getComputedStyle(e);if(r.width<4||r.height<4||s.visibility==='hidden'||!e.offsetParent||+s.opacity<.3||parseFloat(s.fontSize)<5)continue;
let bg=null;for(let p=e;p;p=p.parentElement){const q=getComputedStyle(p);if(q.backgroundImage!=='none'){bg='img';break}const b=P(q.backgroundColor);if((b[3]??1)>.6){bg=b;break}}if(bg==='img'||!bg)continue;const c=P(s.color);if((c[3]??1)<.5)continue;const a=L(c),b=L(bg),k=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);if(k<1.7){let q='';for(let p=e,i=0;p&&i<3;p=p.parentElement,i++)q=(p.id?'#'+p.id:p.tagName.toLowerCase()+(typeof p.className==='string'&&p.className?'.'+p.className.trim().split(/\s+/).join('.'):''))+' '+q;out.push(k.toFixed(1)+' '+q+'«'+e.textContent.trim().slice(0,24)+'»')}}return [...new Set(out)]}"""
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]; bad=[]; typ=[]
    def openp(app,w,h=780):
        uid,user,url=APPS[app]; c=b.new_context(viewport={'width':w,'height':h},device_scale_factor=2 if not AUDIT else 1,geolocation={'latitude':32.712,'longitude':36.568},permissions=['geolocation'],service_workers='block')
        g=c.new_page(); g.on('pageerror',lambda e:errs.append(app+' '+str(e)[:160])); route(g); g.goto('http://localhost:8766/legal.html')
        g.evaluate("([d])=>{localStorage.setItem('osgo-demo-db',d);for(const k of ['osgo-tour','osgo-first','osgo-gtour'])localStorage.setItem(k,'1');localStorage.setItem('osgo-lang','ar');localStorage.setItem('osgo-pro',JSON.stringify({name:'كمال الشوفي',phone:'',skills:['taxi','food'],at:'soueida-centre',rad:20,veh:0,online:true}));localStorage.setItem('osgo-resto',JSON.stringify({name:'مطعم الياسمين الشامي للمأكولات',at:'soueida-centre',open:true,cui:'shawarma',menu:[{id:'m1',n:'شاورما دجاج عربي مع بطاطا وصلصة الثوم',p:6}]}))}",[json.dumps(DB)])
        g.add_init_script(f"sessionStorage.setItem('osgo-demo-uid','{uid}');"+(f"sessionStorage.setItem('osgo-demo-user','{user}');" if user else "sessionStorage.setItem('osgo-demo-admin','1');"))
        g.goto('http://localhost:8766/'+url); g.wait_for_timeout(2600); return c,g
    VIEWS="()=>{const L=[];const T=[...document.querySelectorAll('nav button[data-t],.tabs button[data-t]')].filter(x=>x.offsetParent);T.forEach(x=>L.push(`[data-t=\"${x.dataset.t}\"]`));[...document.querySelectorAll('[data-asec]')].forEach(x=>L.push(`[data-asec=\"${x.dataset.asec}\"]`));return [...new Set(L)]}"
    TOUCH="""()=>{const K='osgo-demo-db',d=JSON.parse(localStorage.getItem(K));d.orders.a2.prepAt=Date.now();d.orders.a2.tick=Math.random();d.config.tarifs.x=Math.random();(d.pros.drvA||{}).seen=Date.now();localStorage.setItem(K,JSON.stringify(d));window.dispatchEvent(new StorageEvent('storage',{key:K,newValue:JSON.stringify(d)}))}"""
    for app in (os.environ.get('APPS') or 'go,driver,store,fleet,pro,admin,support').split(','):
        for w in ((320,390) if app!='admin' else (360,)):
            c,g=openp(app,w); V=[None]+g.evaluate(VIEWS)
            for v in V:
                try:
                    if v: g.evaluate("v=>{const x=[...document.querySelectorAll(v)].find(e=>e.offsetParent)||document.querySelector(v);x&&x.click()}",v); g.wait_for_timeout(450)
                    for x in g.evaluate(CONTRAST): bad.append(f'{app} {w} {v or "accueil"} · ILLISIBLE {x}')
                    for y in (0,600): # haut puis suite de la page
                        if y: g.evaluate("y=>window.scrollTo(0,y)",y); g.wait_for_timeout(120)
                        for x in g.evaluate(JS): bad.append(f'{app} {w} {v or "accueil"} · {x}')
                    if w==(360 if app=='admin' else 390):
                        for i in g.evaluate("()=>{window.__T=[...document.querySelectorAll('input:not([type]),input[type=text],input[type=search],textarea')].filter(e=>e.offsetParent&&!e.disabled&&!e.readOnly&&e.inputMode!=='numeric'&&e.maxLength!==4&&!e.closest('[hidden]'));return window.__T.map((e,i)=>i).slice(0,6)}"):
                            k=g.evaluate("i=>{const e=window.__T[i];if(!e||!e.isConnected)return null;e.scrollIntoView({block:'center'});e.focus();if(document.activeElement!==e)return null;e.select&&e.select();return (e.id||e.name||JSON.stringify(e.dataset)).slice(0,50)+' '+(e.placeholder||'').slice(0,24)}",i)
                            if not k: continue
                            g.keyboard.insert_text('مرحبا بكم'); g.evaluate(TOUCH); g.wait_for_timeout(150)
                            g.evaluate("()=>{const e=document.activeElement;try{e.setSelectionRange(5,5)}catch(x){}}")
                            for ch in ' جداً': g.keyboard.insert_text(ch); g.evaluate(TOUCH); g.wait_for_timeout(70)
                            r=g.evaluate("()=>{const e=document.activeElement;return [e.value==null?'(focus perdu : '+e.tagName+')':e.value,e.selectionStart]}")
                            if r!=['مرحبا جداً بكم',10]: typ.append(f'{app} {v or "accueil"} · {k} → {r}')
                        g.evaluate("()=>document.activeElement&&document.activeElement.blur()")
                except Exception as e: errs.append(f'{app} {v} {str(e)[:120]}')
            c.close()
    DEEP=[('go',["[data-s=\"taxi\"]"],'go: formulaire taxi'),('go',["[data-s=\"food\"]","[data-fr=\"R1\"]"],'go: menu'),('driver',['[data-ql=\"p-me\"]','[data-t=\"p-me\"]'],'driver: profil')]+[('admin',[f'[data-asec=\"{x}\"]'],'admin: '+x) for x in ('cash','clients','restos','drivers','support','tech','growth','dispatch','cities','treso','help')]
    for app,cl,name in DEEP:
        if app not in (os.environ.get('APPS') or 'go,driver,admin'): continue
        c,g=openp(app,390)
        for q in cl: g.evaluate("q=>{const x=[...document.querySelectorAll(q)].find(e=>e.offsetParent)||document.querySelector(q);x&&x.click()}",q); g.wait_for_timeout(700)
        for x in g.evaluate(JS): bad.append(f'{name} 390 · {x}')
        for x in g.evaluate(CONTRAST): bad.append(f'{name} · ILLISIBLE {x}')
        if os.environ.get('SHOTS'): g.screenshot(path=f"{SHOT}/a-{name.replace(': ','-').replace(' ','')}.png")
        for i in g.evaluate("()=>{window.__T=[...document.querySelectorAll('input:not([type]),input[type=text],input[type=search],textarea')].filter(e=>e.offsetParent&&!e.disabled&&!e.readOnly&&e.inputMode!=='numeric'&&e.maxLength!==4&&!(e.maxLength>0&&e.maxLength<15)&&e.dir!=='ltr');return window.__T.map((e,i)=>i).slice(0,8)}"):
            k=g.evaluate("i=>{const e=window.__T[i];if(!e||!e.isConnected)return null;e.scrollIntoView({block:'center'});e.focus();if(document.activeElement!==e)return null;e.select();return (e.id||JSON.stringify(e.dataset)).slice(0,50)}",i)
            if not k: continue
            g.keyboard.insert_text('مرحبا بكم'); g.evaluate(TOUCH); g.wait_for_timeout(150); g.evaluate("()=>{try{document.activeElement.setSelectionRange(5,5)}catch(x){}}")
            for ch in ' جداً': g.keyboard.insert_text(ch); g.evaluate(TOUCH); g.wait_for_timeout(70)
            r=g.evaluate("()=>{const e=document.activeElement;return [e.value==null?'(focus perdu : '+e.tagName+')':e.value,e.selectionStart]}")
            if r!=['مرحبا جداً بكم',10]: typ.append(f'{name} · {k} → {r}')
        c.close()
    print('--- saisie'); [print(x) for x in dict.fromkeys(typ)]; print('--- affichage'); [print(x) for x in dict.fromkeys(bad)]; print('errs',errs); b.close()
    if not AUDIT: assert not errs and not typ and not bad; print('OK tarabic')
