# Version A des accueils (maquette) : barre du bas Speed Driver, aucune erreur.
from playwright.sync_api import sync_playwright
import json, time
exec(open('/tmp/te2e.py').read().split('with sync_playwright() as p:')[0].split('from playwright.sync_api import sync_playwright')[1])
now=int(time.time()*1000)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844}, geolocation={'latitude':32.7089,'longitude':36.5694}, permissions=['geolocation']); errs=[]
    D=ctx.new_page(); D.on('pageerror',lambda e:errs.append(str(e))); route(D)
    D.add_init_script("""if(!sessionStorage.getItem('osgo-demo-uid')){sessionStorage.setItem('osgo-demo-uid','drvX');sessionStorage.setItem('osgo-demo-user','k@k.kk');const K='osgo-demo-db';const d={};d.private={drvX:{role:'pro',pro:{fn:'Kamal',ln:'K',ph:'099',em:'k@k.kk'}}};d.pros={drvX:{name:'Kamal K',status:'approved',skills:['food'],veh:1,at:'soueida-centre',rad:40,online:true,lat:32.7089,lon:36.5694,seen:%d}};
      d.orders={a1:{service:'food',cid:'c1',cname:'Lina',rid:'resX',rname:'Chez Sami',rstatus:'ready',prep:10,from:'soueida-centre',to:'salkhad',total:9,sub:4,fee:5,status:0,createdAt:%d,no:'020'},
                a2:{service:'food',cid:'c2',cname:'Rami',rid:'resY',rname:'Grill Nour',rstatus:'accepted',prep:15,prepAt:%d,from:'soueida-centre',fromPos:{lat:32.712,lon:36.572},to:'imtan',total:10,sub:4,fee:6,status:0,createdAt:%d,no:'021'}};
      localStorage.setItem(K,JSON.stringify(d));localStorage.setItem('osgo-lang','ar');localStorage.setItem('osgo-pro',JSON.stringify({name:'Kamal K',phone:'',skills:['food'],at:'soueida-centre',rad:40,veh:1,online:true}));}""" % (now,now,now,now))
    D.goto('http://localhost:8766/?app=driver'); D.wait_for_timeout(7000)
    # Speed Driver (nouveau design) : la barre du bas est remplacée par le menu ☰, qui mène à toutes les pages
    assert D.evaluate("document.documentElement.classList.contains('drvui')"), 'nouveau design actif'
    assert not D.is_visible('#pbn') and not D.is_visible('#pdem') and not D.is_visible('#gfab'), 'boutons déplacés dans le menu'
    for id in ['p-earn','p-jobs','p-stats','p-me','p-set','p-help','p-prof']:
        D.click('#phmb'); D.wait_for_timeout(400); assert D.is_visible('#pdrawer'), 'menu'
        D.click('#pdrawer [data-pd="%s"]'%id); D.wait_for_timeout(500); assert D.is_visible('#'+id), id
        D.click('#'+id+' [data-pback]') if D.query_selector('#'+id+' [data-pback]') else D.evaluate("document.querySelector('#v-pro .tabs [data-t=p-map]').click()"); D.wait_for_timeout(400); assert D.is_visible('.drive'), 'retour carte '+id
    # plus de demande de retrait : Speed verse le solde tous les 7 jours
    assert not D.query_selector('#wdamt') and not D.query_selector('[data-w="wd"]') and 'كل 7 أيام' in D.inner_html('#pwal') and 'شام كاش' not in D.inner_html('#pwal'), 'retrait supprimé'
    # outils du menu : chacun actionne le bouton d'origine
    tool=lambda k:(D.click('#phmb'),D.wait_for_timeout(400),D.click('#pdrawer [data-dtool="%s"]'%k),D.wait_for_timeout(700))
    s0=D.evaluate("document.querySelector('#pmap').dataset.sty"); tool('sat'); assert D.evaluate("document.querySelector('#pmap').dataset.sty")!=s0, 'satellite / plan'
    tool('dem'); assert D.evaluate("document.documentElement.classList.contains('showdem')"), 'demande'
    tool('diag'); assert D.is_visible('#dgp') if D.query_selector('#dgp') else D.evaluate("!!document.querySelector('.dgbox,.dgp,[data-dgx]')"), 'diagnostic'
    assert len(D.query_selector_all('#pdrawer .pdtools'))==1, 'outils en un seul exemplaire'
    # les autres applis gardent leur affichage
    D.goto('http://localhost:8766/?app=go'); D.wait_for_timeout(2500); assert not D.evaluate("document.documentElement.classList.contains('drvui')"), 'Speed Go non touché'
    print('erreurs', errs); assert not errs, errs; b.close()
