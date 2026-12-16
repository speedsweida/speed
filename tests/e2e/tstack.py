from playwright.sync_api import sync_playwright
import json, time
exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'te2e.py')).read().split('with sync_playwright() as p:')[0].split('from playwright.sync_api import sync_playwright')[1])
now=int(time.time()*1000)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844}, geolocation={'latitude':32.7089,'longitude':36.5694}, permissions=['geolocation']); errs=[]
    D=ctx.new_page(); D.on('pageerror',lambda e:errs.append(str(e))); route(D)
    D.add_init_script("""if(!sessionStorage.getItem('osgo-demo-uid')){sessionStorage.setItem('osgo-demo-uid','drvX');sessionStorage.setItem('osgo-demo-user','k@k.kk');const K='osgo-demo-db';const d={};d.private={drvX:{role:'pro',pro:{fn:'Kamal',ln:'K',ph:'099',em:'k@k.kk'}}};d.pros={drvX:{name:'Kamal K',status:'approved',skills:['food'],veh:1,at:'soueida-centre',rad:10}};
      d.orders={o1:{service:'food',cid:'c1',cname:'Lina',rid:'resX',rname:'Chez Sami',rstatus:'ready',prep:10,from:'soueida-centre',to:'soueida-hay-al-nahda',total:6,sub:4,fee:2,status:1,pid:'drvX',createdAt:%d,no:'010'},
                o2:{service:'food',cid:'c2',cname:'Rami',rid:'resY',rname:'Chez Nour',rstatus:'accepted',prep:15,prepAt:%d,from:'soueida-centre',to:'soueida-hay-ash-shuhada',total:7,sub:4,fee:3,status:0,createdAt:%d,no:'011'}};
      localStorage.setItem(K,JSON.stringify(d));localStorage.setItem('osgo-pro',JSON.stringify({name:'Kamal K',phone:'',skills:['food'],at:'soueida-centre',rad:10,veh:1,online:false}));}""" % (now, now, now))
    D.goto('http://localhost:8766/?app=driver'); D.wait_for_timeout(2200)
    D.evaluate("localStorage.setItem('osgo-pro', JSON.stringify({...JSON.parse(localStorage.getItem('osgo-pro')), online:true}))"); D.reload(); D.wait_for_timeout(2500)
    D.evaluate("window.dispatchEvent(new Event('focus'))"); D.wait_for_timeout(7000)
    print('stack offer:', D.inner_text('.stkoff') if D.query_selector('.stkoff') else None)
    D.screenshot(path='/tmp/stk1.png')
    if D.query_selector('.ofacc'): D.screenshot(path='/tmp/offer.png'); D.click('.ofacc')
    D.wait_for_timeout(1000)
    db=json.loads(D.evaluate("localStorage.getItem('osgo-demo-db')")); print({k:(v['status'],v.get('pid'),v.get('stack'),v.get('stackPct')) for k,v in db['orders'].items()})
    print('strip:', D.inner_text('.stk') if D.query_selector('.stk') else None); D.screenshot(path='/tmp/stk2.png'); print(errs[:3]); b.close()
