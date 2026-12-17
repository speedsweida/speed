# Version d'essai en ligne : code exigé, bandeau sur les sept applis, aucune adresse de production contactée, et refus du navigateur si on essaie.
from playwright.sync_api import sync_playwright
import sys
import os
B=sys.argv[1]; C=os.environ['ESSAI_CODE'];  # jamais affiché
APPS=[('Go','/?app=go'),('Driver','/?app=driver'),('Store','/?app=store'),('Fleet','/?app=fleet'),('Pro','/?app=pro'),('Support','/support.html'),('Admin','/#gestion-be34863c')]
BAD=('speedsweida','osgo-soueida','463208514442')
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(viewport={'width':360,'height':740},locale='ar'); g=c.new_page(); g.goto(B+'/#gestion-be34863c'); assert 'رمز الدخول' in g.inner_text('body'); g.fill('#c',C.lower()); g.click('button'); g.wait_for_timeout(3000); assert g.url.endswith('#gestion-be34863c'),g.url; g.close(); ok=True; hosts=set()
    for n,u in APPS:
        g=c.new_page(); er=[]; rq=[]; csp=[]
        g.on('pageerror',lambda e:er.append(str(e)[:150])); g.on('request',lambda r:rq.append(r.url+' '+(r.post_data or '')[:400] if 'data:' not in r.url[:5] else '')); g.on('console',lambda m:csp.append(m.text[:260]) if 'Content Security' in m.text or 'content security' in m.text else None)
        g.goto(B+u,wait_until='domcontentloaded'); g.wait_for_timeout(3500)
        bad=[x[:120] for x in rq if any(k in x for k in BAD)]; hosts|={x.split('/')[2] for x in rq if x.startswith('http')}
        ban=g.evaluate("[...document.querySelectorAll('div')].some(d=>d.textContent.startsWith('ESSAI')&&getComputedStyle(d).position==='fixed'&&d.getBoundingClientRect().height>0)")
        # tentative volontaire d'atteindre la production : le navigateur doit refuser
        blk=g.evaluate("async()=>{const r=[];for(const u of ['https://api.speedsweida.com/health','https://topup.speedsweida.com/','https://speedsweida.com/v.json']){try{await fetch(u,{mode:'no-cors'});r.push('PASSÉ '+u)}catch(e){r.push('refusé')}}return r}")
        good=ban and not er and not bad and all(x=='refusé' for x in blk) and sum('speedsweida' in x for x in csp)>=3; ok&=good; print('OK' if good else 'ÉCHEC',n,'bandeau',ban,er,bad,blk,[x for x in csp if 'speedsweida' not in x][:3],len(g.inner_text('body')),g.evaluate('document.documentElement.scrollWidth')); g.close()
    print('hôtes',sorted(hosts)); b.close(); assert ok
