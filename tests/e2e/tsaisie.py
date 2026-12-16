# Saisie dans toutes les messageries : lettre par lettre (arabe, français, anglais), pendant que la conversation s'actualise
# (message reçu, « écrit… »). Le texte doit rester dans l'ordre, le curseur à sa place, et le champ ne doit jamais être recréé.
import os, sys, json, time
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'taudit.py') if os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)),'taudit.py')) else '/tmp/taudit.py',encoding='utf8').read()
exec(src.split("if __name__=='__main__'")[0])
from playwright.sync_api import sync_playwright
TXT={'ar':'مرحبا وين صار طلبي','fr':'Où est ma commande ?','en':'Where is my driver'}
bad=[]; n=0
def typ(pg,sel,txt,label,poke):
    global n; n+=1
    pg.evaluate("s=>{const i=document.querySelector(s);i.focus();window.__el=i;window.__lost=0;i.addEventListener('blur',()=>window.__lost++)}",sel)
    for k,ch in enumerate(txt):
        pg.keyboard.type(ch) if ord(ch)<128 else pg.keyboard.insert_text(ch)
        pg.wait_for_timeout(60)
        if k in (0,5): poke(k); pg.wait_for_timeout(700)
    v,same,pos,lost=pg.evaluate("s=>{const i=document.querySelector(s);return [i.value,i===window.__el,i.selectionStart,window.__lost]}",sel)
    # insertion au milieu du texte, puis actualisation : le curseur reste où la personne l'a mis
    pg.evaluate("s=>document.querySelector(s).setSelectionRange(3,3)",sel); poke(99); pg.wait_for_timeout(700); pg.keyboard.insert_text('X'); mid=pg.evaluate("s=>document.querySelector(s).value",sel)
    d=pg.evaluate("s=>getComputedStyle(document.querySelector(s)).direction",sel)
    ok=v==txt and same and pos==len(txt) and not lost and mid==txt[:3]+'X'+txt[3:] and d==('rtl' if txt[0]>'֐' else 'ltr')
    print('✓' if ok else '✗',label,'' if ok else [v,same,pos,lost,mid,d]); ok or bad.append(label)
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    for lang in ['ar','fr','en']:
        def page(uid,url,sd,pre=''):
            ctx=b.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block',geolocation={'latitude':32.71,'longitude':36.57},permissions=['geolocation'])
            s0=ctx.new_page(); s0.goto(BASE+'legal.html'); d=seed(**sd)
            for u,r in [('drvX','pro'),('resX','resto'),('flX','fleet'),('spX','pro')]:
                d['sup']['c'+u]={**d['sup']['s1'],'uid':u,'role':r}; d['sup/c'+u+'/m']=d['sup/s1/m']
            s0.evaluate("([d,l])=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang',l);localStorage.setItem('osgo-sdlang',l)}",[json.dumps(d),lang])
            pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e)[:200])); route(pg)
            pg.add_init_script("sessionStorage.setItem('osgo-demo-admin','1')" if uid=='adm' else f"sessionStorage.setItem('osgo-demo-uid','{uid}');sessionStorage.setItem('osgo-demo-user','{uid}@t')")
            pg.goto(BASE+url); pg.wait_for_timeout(1800); return ctx,pg,s0
        # l'autre personne écrit et envoie un message pendant la frappe (autre onglet, même base de démonstration)
        def poker(s0,coll,cid,by): 
            def f(k): s0.evaluate("([c,id,by,k])=>{const K='osgo-demo-db',d=JSON.parse(localStorage.getItem(K)),now=Date.now();const mk=c==='sup'?c+'/'+id+'/m':c+'/'+id+'/msgs';d[mk]=d[mk]||{};d[mk]['z'+now]=c==='sup'?{by:by,txt:'رسالة جديدة '+k,at:now,aname:'Rana'}:{from:by,txt:'رسالة '+k,at:now};const o=d[c][id]||{};if(c==='sup'){if(by==='a'){o.tA=now;o.cA=(o.cA||0)+1}else{o.tU=now;o.cU=(o.cU||0)+1}o.last={txt:'x',by,at:now}}else{o.at=now;o.by=by;o.last='x';o.tp=now}o.upd=now;d[c][id]=o;const s=JSON.stringify(d);localStorage.setItem(K,s)}",[coll,cid,by,k])
            return f
        for app,uid,url in [('Go','cliX','?app=go'),('Driver','drvX','?app=driver'),('Store','resX','?app=store'),('Fleet','flX','?app=fleet'),('Pro','spX','?app=pro')]:
            ctx,pg,s0=page(uid,url,{}); pg.evaluate("(document.querySelector('#v-client:not([hidden]) [data-g=\"help\"]')||document.querySelector('#gfab')||document.querySelector('[data-g=\"help\"]')).click()"); pg.wait_for_timeout(500)
            pg.evaluate("(()=>{const b=[...document.querySelectorAll('[data-g]')].find(x=>/^(live|chat|lc|human|support)$/.test(x.dataset.g));if(b)b.click()})()"); pg.wait_for_timeout(1500)
            if not pg.query_selector('#lcin'): bad.append(f'{app} {lang} messagerie non ouverte'); print('✗',app,[x.get_attribute('data-g') for x in pg.query_selector_all('[data-g]')]); ctx.close(); continue
            typ(pg,'#lcin',TXT[lang],f'Speed {app} › support ({lang})',poker(s0,'sup','s1' if uid=='cliX' else 'c'+uid,'a')); ctx.close()
        for app,uid,url,tb in [('Go','cliX','?app=go','#v-client .tabs [data-t="c-list"]'),('Driver','drvX','?app=driver',None)]:
            ctx,pg,s0=page(uid,url,{'taxi':1,'online':1})
            if tb: pg.evaluate("s=>document.querySelector(s).click()",tb); pg.wait_for_timeout(500)
            pg.evaluate("document.querySelector('[data-a=\"cxmsg\"]').click()"); pg.wait_for_timeout(900)
            typ(pg,'.chatf input:not([type=file])',TXT[lang],f'Speed {app} › message de la course ({lang})',poker(s0,'chats','tx_drvX','drvX' if uid=='cliX' else 'cliX')); ctx.close()
        ctx,pg,s0=page('adm','support.html',{}); pg.evaluate("document.querySelector('[data-dkc=\"s1\"]').click()"); pg.wait_for_timeout(700)
        typ(pg,'#dkin',TXT[lang],f'Speed Support › réponse ({lang})',poker(s0,'sup','s1','u')); ctx.close()
        ctx,pg,s0=page('adm','#gestion-be34863c',{}); pg.evaluate("document.querySelector('[data-asec=\"support\"]').click()"); pg.wait_for_timeout(900); pg.evaluate("document.querySelector('[data-dkc=\"s1\"]').click()"); pg.wait_for_timeout(700)
        typ(pg,'#dkin',TXT[lang],f'Speed Admin › réponse ({lang})',poker(s0,'sup','s1','u')); ctx.close()
    b.close()
print(n,'messageries testées,',len(bad),'échec(s)'); 
if errs or bad: print('errs [',errs[:4],bad,']'); sys.exit(1)
print('OK tsaisie')
