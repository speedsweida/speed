exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'ui.py')).read().split('W=int(')[0])
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1280,'height':900}, service_workers='block'); errs=[]
    seed['private']['fsX']={'role':'fleet'}
    s0=ctx.new_page(); route(s0); s0.goto('http://localhost:8766/legal.html'); s0.evaluate("(d)=>localStorage.setItem('osgo-demo-db',d)", json.dumps(seed)); s0.close()
    def page(uid,url):
        pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(uid+' '+str(e)[:200])); route(pg); pg.on('dialog', lambda d: d.accept())
        pg.add_init_script("sessionStorage.setItem('osgo-demo-uid','%s');sessionStorage.setItem('osgo-demo-user','%s@t');"%(uid,uid)); pg.goto(url); pg.wait_for_timeout(2200); return pg
    # Régression : le vrai rendu Fleet distingue l'appli native du site public.
    E=ctx.new_page(); route(E); E.goto('http://localhost:8766/legal.html')
    results=E.evaluate("""async () => {
      const {initFleet}=await import('/js/fleet.js?v=__V__');
      const box=document.createElement('div'); box.id='fleetbody'; document.body.append(box);
      const results=[];
      for (const native of [false,true]) for (const lang of ['fr','ar','en']) {
        for (const state of ['auth','wrong','ok']) {
          box.replaceChildren(); delete box.dataset.k;
          const app=initFleet({native, lang:()=>lang, state:()=>state, reg:()=>false,
            $:s=>document.querySelector(s), esc:s=>String(s??''),
            authHtml:()=>'<input id="auth-probe">', wrongHtml:()=>'<div id="wrong-probe"></div>'});
          app.render();
          const hero=!!box.querySelector('.fhero'), download=!!box.querySelector('a[download]');
          const valid=state==='ok' ? !!box.querySelector('#fsjc') && !hero :
            hero===!native && download===!native &&
            !!box.querySelector(state==='auth'?'#auth-probe':'#wrong-probe');
          results.push({native,lang,state,valid});
        }
      }
      return results;
    }""")
    assert len(results)==18 and all(r['valid'] for r in results), results
    E.close()
    F=page('flX','http://localhost:8766/?app=fleet')
    F.click('[data-ft="7"]'); F.wait_for_timeout(300); F.fill('#fsin','Sami'); F.check('[data-fip="map"]'); F.click('[data-fac="inv"]'); F.wait_for_timeout(600)
    msg=F.inner_text('#fsimsg'); print('msg',msg); code=msg.split(':')[1].split('(')[0].strip()
    F.click('[data-ft="5"]'); F.wait_for_timeout(300); F.select_option('[data-fct="d0"][data-k="t"]','rent'); F.wait_for_timeout(300); F.fill('[data-fct="d0"][data-k="v"]','100'); F.dispatch_event('[data-fct="d0"][data-k="v"]','change'); F.wait_for_timeout(500)
    d=json.loads(F.evaluate("localStorage.getItem('osgo-demo-db')")); print('contract', d['fleets']['flX'].get('contracts'))
    S=page('fsX','http://localhost:8766/?app=fleet'); S.fill('#fsjc',code); S.click('[data-fl="fjoin"]'); S.wait_for_timeout(3000)
    print('staff tabs', [e.inner_text() for e in S.query_selector_all('[data-ft]')])
    S.click('[data-ft="1"]'); S.wait_for_timeout(300); S.select_option('[data-fv="d1"]','v2'); S.wait_for_timeout(600)
    print('rm buttons for staff', len(S.query_selector_all('[data-fl="rm"]')))
    F.reload(); F.wait_for_timeout(2200); F.click('[data-ft="6"]'); F.wait_for_timeout(800)
    print('log', F.inner_text('.alog')[:400].replace('\n',' | ') if F.query_selector('.alog') else None)
    print('perf rows', len(F.query_selector_all('.ftab tbody tr')))
    F.screenshot(path='/tmp/fl-rep.png', full_page=True); print('errs', errs)
