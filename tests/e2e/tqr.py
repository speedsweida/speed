exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'ui.py')).read().split('W=int(')[0])
import sys
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture=/tmp/qr.y4m'])
    ctx=b.new_context(viewport={'width':390,'height':844}, service_workers='block', permissions=['camera']); errs=[]
    seed['private']['d0']={'role':'pro','pro':{'fn':'Karim','ph':'09'}}
    seed['orders']['oq1']={'service':'food','cid':'cliX','cname':'Lina','rid':'resX','rname':'Chez Sami','from':'soueida-centre','to':'shahba','status':1,'pid':'d0','pname':'Karim','rstatus':'ready','total':5,'sub':3,'fee':2,'km':4,'createdAt':now,'items':[]}
    seed['hcodes']={'oq1':{'rid':'resX','c':'123456'}}
    s0=ctx.new_page(); route(s0); s0.goto('http://localhost:8766/legal.html'); s0.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr')}", json.dumps(seed)); s0.close()
    D=ctx.new_page(); D.on('pageerror',lambda e:errs.append(str(e)[:200])); route(D); D.add_init_script("sessionStorage.setItem('osgo-demo-uid','d0');sessionStorage.setItem('osgo-demo-user','d0@t');"); D.goto('http://localhost:8766/?app=driver'); D.wait_for_timeout(2500)
    D.evaluate("document.querySelector('[data-a=scanqr]') ? 0 : (()=>{const b=document.createElement('button');b.dataset.a='scanqr';b.dataset.id='oq1';b.id='tq';document.body.appendChild(b)})()")
    t0=time.time(); D.click('[data-a=scanqr]', force=True)
    for i in range(60):
        D.wait_for_timeout(200)
        o=db(D)['orders']['oq1']
        if o.get('rstatus')=='picked': break
    print('picked', o.get('rstatus'), 'in %.1fs'%(time.time()-t0))
    assert o.get('rstatus')=='picked', 'QR non détecté'
    print('errs', errs)
