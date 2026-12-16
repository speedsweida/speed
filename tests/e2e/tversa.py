# Version A des accueils (maquette) : barre du bas Speed Driver, aucune erreur.
from playwright.sync_api import sync_playwright
import json, time
exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'te2e.py')).read().split('with sync_playwright() as p:')[0].split('from playwright.sync_api import sync_playwright')[1])
now=int(time.time()*1000)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844}, geolocation={'latitude':32.7089,'longitude':36.5694}, permissions=['geolocation']); errs=[]
    D=ctx.new_page(); D.on('pageerror',lambda e:errs.append(str(e))); route(D)
    D.add_init_script("""if(!sessionStorage.getItem('osgo-demo-uid')){sessionStorage.setItem('osgo-demo-uid','drvX');sessionStorage.setItem('osgo-demo-user','k@k.kk');const K='osgo-demo-db';const d={};d.private={drvX:{role:'pro',pro:{fn:'Kamal',ln:'K',ph:'099',em:'k@k.kk'}}};d.pros={drvX:{name:'Kamal K',status:'approved',skills:['food'],veh:1,at:'soueida-centre',rad:40,online:true,lat:32.7089,lon:36.5694,seen:%d}};
      d.orders={a1:{service:'food',cid:'c1',cname:'Lina',rid:'resX',rname:'Chez Sami',rstatus:'ready',prep:10,from:'soueida-centre',to:'salkhad',total:9,sub:4,fee:5,status:0,createdAt:%d,no:'020'},
                a2:{service:'food',cid:'c2',cname:'Rami',rid:'resY',rname:'Grill Nour',rstatus:'accepted',prep:15,prepAt:%d,from:'soueida-centre',fromPos:{lat:32.712,lon:36.572},to:'imtan',total:10,sub:4,fee:6,status:0,createdAt:%d,no:'021'}};
      localStorage.setItem(K,JSON.stringify(d));localStorage.setItem('osgo-lang','ar');localStorage.setItem('osgo-pro',JSON.stringify({name:'Kamal K',phone:'',skills:['food'],at:'soueida-centre',rad:40,veh:1,online:true}));}""" % (now,now,now,now))
    D.goto('http://localhost:8766/?app=driver'); D.wait_for_timeout(7000)
    # Speed Driver : barre du bas qui mène aux mêmes pages que le menu, menu complet toujours accessible
    assert len(D.query_selector_all('#pbn [data-pbn]'))==5, 'barre du bas chauffeur'
    D.click('#pbn [data-pbn="p-earn"]'); D.wait_for_timeout(900); assert D.is_visible('#p-earn'), 'onglet Gains'
    D.click('#pbn [data-pbn="p-map"]'); D.wait_for_timeout(900); assert D.is_visible('.drive'), 'retour carte'
    D.click('#pbn [data-pbn="more"]'); D.wait_for_timeout(600); assert D.is_visible('#pdrawer'), 'menu complet'
    print('erreurs', errs); assert not errs, errs; b.close()
