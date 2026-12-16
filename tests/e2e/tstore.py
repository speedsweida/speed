from playwright.sync_api import sync_playwright
import time
exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'te2e.py')).read().split('with sync_playwright() as p:')[0].split('from playwright.sync_api import sync_playwright')[1])
now=int(time.time()*1000)
init="""if(!sessionStorage.getItem('osgo-demo-uid')){sessionStorage.setItem('osgo-demo-uid','resX');sessionStorage.setItem('osgo-demo-user','r@r.r');const d={};d.private={resX:{role:'resto',resto:{fn:'Sami',ln:'A',ph:'0933',em:'r@r.r'}}};
d.restos={resX:{name:'Chez Sami',status:'approved',open:true,at:'soueida-centre',cui:'shawarma',owner:'Sami A',menu:[{id:'m1',n:'Sandwich shawarma',p:2,av:true},{id:'m2',n:'Assiette',p:4.5,av:true},{id:'m3',n:'Jus frais',p:1,av:false}]}};
d.orders={o1:{service:'food',cid:'c1',cname:'Lina Haddad',rid:'resX',rname:'Chez Sami',rstatus:'new',from:'soueida-centre',to:'shahba',sub:6.5,fee:2,total:8.5,status:0,no:'014',createdAt:%d,items:[{n:'Sandwich shawarma',p:2,q:1},{n:'Assiette',p:4.5,q:1}],note:'Sans oignons'},
o2:{service:'food',cid:'c2',cname:'Rami K',rid:'resX',rname:'Chez Sami',rstatus:'accepted',prep:15,prepAt:%d,from:'soueida-centre',to:'qanawat',sub:4,fee:2,total:6,status:0,no:'013',createdAt:%d,items:[{n:'Sandwich shawarma',p:2,q:2}]},
o3:{service:'food',cid:'c3',cname:'Maya S',rid:'resX',rname:'Chez Sami',rstatus:'picked',prep:10,from:'soueida-centre',to:'shahba',sub:4.5,fee:2,total:6.5,status:3,pid:'d1',pname:'Kamal K',no:'012',createdAt:%d,items:[{n:'Assiette',p:4.5,q:1}]}};
localStorage.setItem('osgo-demo-db',JSON.stringify(d));localStorage.setItem('osgo-resto',JSON.stringify({name:'Chez Sami',phone:'0933',at:'soueida-centre',cui:'shawarma',open:true,menu:d.restos.resX.menu}));localStorage.setItem('osgo-lang','fr');}""" % (now-180000, now-600000, now-900000, now-3600000)
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    for vw,vh,nm in [(390,844,'m'),(1280,800,'d')]:
        ctx=b.new_context(viewport={'width':vw,'height':vh}); R=ctx.new_page(); R.on('pageerror',lambda e:errs.append(str(e))); route(R); R.add_init_script(init)
        R.goto('http://localhost:8766/?app=store'); R.wait_for_timeout(3500); R.screenshot(path=f'/tmp/s_{nm}1.png')
        if nm=='m':
            R.click('[data-t="r-stats"]'); R.wait_for_timeout(500); R.screenshot(path='/tmp/s_m2.png')
            R.click('[data-t="r-menu"]'); R.wait_for_timeout(500); R.evaluate("window.scrollTo(0,600)"); R.screenshot(path='/tmp/s_m3.png')
            R.click('[data-t="r-orders"]'); R.wait_for_timeout(300); R.click('[data-a="racc"][data-m="15"]'); R.wait_for_timeout(800)
            print('accepted', R.evaluate("JSON.parse(localStorage.getItem('osgo-demo-db')).orders.o1.rstatus"))
        ctx.close()
    print(errs[:4]); b.close()
