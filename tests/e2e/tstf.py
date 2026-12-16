from playwright.sync_api import sync_playwright
import json
exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'tbon.py')).read().split('with sync_playwright')[0])
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844}, geolocation={'latitude':32.7089,'longitude':36.5694}, permissions=['geolocation'])
    errs=[]
    def page(uid, email, seed, url):
        pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(uid+' '+str(e))); route(pg)
        pg.add_init_script("if(!sessionStorage.getItem('osgo-demo-uid')){sessionStorage.setItem('osgo-demo-uid','%s');sessionStorage.setItem('osgo-demo-user','%s');const K='osgo-demo-db';const d=JSON.parse(localStorage.getItem(K)||'{}');%s;localStorage.setItem(K,JSON.stringify(d));}" % (uid,email,seed))
        pg.goto(url); pg.wait_for_timeout(2300); return pg
    R=page('resX','0990000003@t',"d.private=d.private||{};d.private.resX={role:'resto',resto:{fn:'Sami',ln:'A',ph:'0990000003',em:'s@s.s',rn:'Chez Sami',ra:'soueida-centre'}};d.restos=d.restos||{};d.restos.resX={name:'Chez Sami',phone:'0990000003',owner:'Sami A',status:'approved',open:true,at:'soueida-centre',cui:'grill',menu:[{id:'m1',n:'Shawarma',p:2,av:true},{id:'m2',n:'Falafel',p:1,av:true}]}","http://localhost:8766/?app=store")
    R.click('[data-t="r-me"]'); R.wait_for_timeout(500)
    R.click('[data-a="rs-badd"]'); R.wait_for_timeout(300); R.select_option('[data-bra="0"]','shahba'); R.fill('[data-brp="0"]','0944111222')
    R.click('[data-a="rs-save"]'); R.wait_for_timeout(700)
    print('branches', db(R)['restos']['resX'].get('branches'))
    print('staff card', R.query_selector('#rstaff .stfc') is not None)
    R.evaluate("document.querySelector('[data-t=r-team]').click()"); R.wait_for_timeout(400); R.fill('#stnm','Ali'); R.click('[data-a="st-inv"]'); R.wait_for_timeout(600); msg=R.inner_text('#stmsg'); print('msg', msg)
    code=[k for k in (db(R).get('sinv') or {}).keys()][0]; print('code', code, db(R)['sinv'][code]['perms'])
    R.screenshot(path='/tmp/stf1.png', full_page=True)
    # client orders food delivered to shahba
    C=page('cliX','0990000002@t',"d.private=d.private||{};d.private.cliX={role:'client',client:{fn:'Lina',ln:'L',ph:'0990000002',em:'l@l.l',vil:'shahba'}}","http://localhost:8766/?app=go")
    C.click('[data-s="food"]'); C.wait_for_timeout(600)
    C.evaluate("(()=>{const s=document.querySelector('#to'); s.value='shahba'; s.dispatchEvent(new Event('input',{bubbles:true}));})()"); C.wait_for_timeout(500)
    cards=C.inner_text('#v-client').replace('\n',' | '); print('resto card shows shahba', 'Chez Sami' in cards and ('شهبا' in cards or 'Shahba' in cards))
    # staff joins
    S=page('stfX','0990000077@t',"d.private=d.private||{};d.private.stfX={role:'resto'}","http://localhost:8766/?app=store")
    print('join card', S.query_selector('#sjcode') is not None)
    S.fill('#sjcode', code); S.click('[data-a="sjoin"]'); S.wait_for_timeout(3000)
    d=db(S); print('staff doc', d.get('staff',{}).get('stfX'), 'inv used', d['sinv'][code].get('used'), 'role', d['private']['stfX'].get('role'))
    print('stf class', S.evaluate("document.querySelector('#v-resto').className"))
    print('ERRS', errs[:5]); print('tabs', S.evaluate("[...document.querySelectorAll('#v-resto .rtabs button')].map(b=>b.dataset.t+':'+(b.offsetParent!==null))"), 'reg', S.evaluate("document.querySelector('#reg-resto').hidden")); S.screenshot(path='/tmp/stf2a.png'); S.click('[data-t="r-me"]'); S.wait_for_timeout(400); print('stfme', S.inner_text('#rstfme').replace('\n',' | ')[:120], '| menu tab visible', S.is_visible('[data-t="r-menu"]'), '| own card', S.is_visible('#rown'))
    S.screenshot(path='/tmp/stf2.png', full_page=True)
    # owner removes
    R.wait_for_timeout(800); R.reload(); R.wait_for_timeout(2300); R.evaluate("document.querySelector('[data-t=r-team]').click()"); R.wait_for_timeout(400)
    print('owner sees staff', R.inner_text('#rstaff')[:200].replace('\n',' | '))
    print(errs[:4]); b.close()
