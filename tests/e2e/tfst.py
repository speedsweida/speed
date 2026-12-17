exec(open('/tmp/ui.py').read().split('W=int(')[0])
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
    # Synthetic lifecycle test of the actual Fleet client: a queued callback from
    # a previous scope must not be accepted, even after unsubscribe.
    scope=E.evaluate("""async () => {
      const {initFleet}=await import('/js/fleet.js?v=__V__');
      const entries=[]; let renders=0;
      const watch=(kind,key,cb)=>{const entry={kind,key,cb,stopped:false};entries.push(entry);return ()=>{entry.stopped=true;};};
      const st={uid:'a',watch:(c,f,cb)=>watch(c,f[0]?.[2],cb),
        watchDoc:(c,id,cb)=>watch(c,id,cb),watchVerifiedDoc:(c,id,cb)=>watch(c,id,cb),
        watchVerifiedQuery:(c,f,cb)=>watch(c,f[0]?.[2],cb)};
      const app=initFleet({lang:()=> 'fr',state:()=> 'ok',store:()=>st,
        fstaff:()=>null,$:s=>document.querySelector(s),esc:String,rerender:()=>renders++});
      app.start('a');
      const first=entries.slice(); const oldFleet=first.find(e=>e.kind==='fleets');
      oldFleet.cb({status:'pending',name:'A'});
      const before=app.fleet()?.name==='A';
      st.uid='b';app.start('b');const allStopped=first.every(e=>e.stopped);
      const newFleet=entries.slice(first.length).find(e=>e.kind==='fleets');
      newFleet.cb({status:'pending',name:'B'});
      const n=renders;
      for(const e of first) e.cb(e.kind==='fleets'?{status:'pending',name:'stale'}:[]);
      return {before,allStopped,staleIgnored:renders===n && app.fleet()?.name==='B'};
    }""")
    assert all(scope.values()), scope
    # Simulated server-verified membership (no real Firebase data). A cached
    # fstaff navigation hint alone must never expose the Fleet dashboard.
    access=E.evaluate("""async () => {
      const {initFleet}=await import('/js/fleet.js?v=__V__');
      const box=document.querySelector('#fleetbody'), calls=[];
      const watch=(kind,key,cb,err,verified=false)=>{
        const x={kind,key,cb,err,verified,stopped:false};calls.push(x);
        return ()=>{x.stopped=true;};
      };
      let live='employee', authCb, authStopped=false;
      const st={uid:'employee',currentUid:()=>live,watchAuthUid:cb=>{authCb=cb;return ()=>{authStopped=true}},watch:(c,f,cb)=>watch(c,f[0]?.[2],cb),
        watchDoc:(c,id,cb,err)=>watch(c,id,cb,err),
        watchVerifiedDoc:(c,id,cb,err)=>watch(c,id,cb,err,true),
        watchVerifiedQuery:(c,f,cb,lim,err)=>watch(c,f[0]?.[2],cb,err,true)};
      const app=initFleet({lang:()=> 'fr',state:()=> 'ok',store:()=>st,reg:()=>true,
        fstaff:()=>({fleet:'fleet1',perms:['map','accounts']}),native:true,
        $:s=>document.querySelector(s),esc:String,rerender:()=>{}});
      const denied=()=>box.dataset.k.startsWith('fleet-access-unverified-') &&
        !!box.querySelector('[data-acc-out]') && !box.querySelector('[data-ft]');
      app.start('fleet1'); app.render();
      const f=calls.find(x=>x.kind==='fleets'), s=calls.find(x=>x.kind==='fstaff');
      const checks=[denied(),f.verified&&s.verified];
      f.cb({status:'pending',name:'Fleet1'});app.render();checks.push(denied());
      s.cb({id:'other',fleet:'fleet1',perms:['accounts']});app.render();checks.push(denied());
      s.cb({id:'employee',fleet:'other',perms:['accounts']});app.render();checks.push(denied());
      s.cb({id:'employee',fleet:'fleet1',perms:['map']});app.render();
      checks.push(!!box.querySelector('.fpend')&&!denied());
      s.err();app.render();checks.push(denied());
      s.cb({id:'employee',fleet:'fleet1',perms:['map']});app.render();
      checks.push(!!box.querySelector('.fpend'));
      f.err();app.render();checks.push(denied());
      f.cb({status:'pending',name:'Fleet1'});app.render();checks.push(!!box.querySelector('.fpend'));
      live='different';app.render();checks.push(denied()); // live UID differs, boot UID unchanged
      authCb(live);app.render();checks.push(denied()&&authStopped&&f.stopped&&s.stopped);
      const n=calls.length;app.start('fleet1');checks.push(calls.length===n); // no stale resubscription
      st.uid=live;app.start('fleet2');s.cb({id:'employee',fleet:'fleet1',perms:['accounts']});app.render();
      checks.push(denied()&&f.stopped&&s.stopped);
      return checks;
    }""")
    assert len(access)==14 and all(access), access
    # Isolated synthetic map lifecycle; no GPS data, tiles, or Firebase network.
    M=ctx.new_page(); route(M); M.goto('http://localhost:8766/legal.html')
    maps=M.evaluate("""async () => {
      const {initFleet}=await import('/js/fleet.js?v=__V__');
      Object.defineProperty(document,'hidden',{configurable:true,value:false});
      const box=document.createElement('div');box.id='fleetbody';document.body.append(box);
      const points=new Set(), calls=[]; let state='ok';
      window.L={map:el=>({setView(){return this},getContainer:()=>el,fitBounds(){},invalidateSize(){},remove(){points.clear()}}),
        layerGroup:()=>({addTo(){}}),tileLayer:()=>({}),Control:{extend:()=>class{addTo(){}}},
        divIcon:()=>({}),marker:xy=>({addTo(){points.add(this);this.xy=xy;return this},bindTooltip(){return this},remove(){points.delete(this)}})};
      const watch=(kind,key,cb,err,verified=false)=>{
        const x={kind,key,cb,err,verified,stopped:false};calls.push(x);
        return ()=>{x.stopped=true;};
      };
      const st={uid:'employee',watch:(c,f,cb,lim,err,metadata)=>watch(c,f[0]?.[2],cb,err,metadata),
        watchDoc:(c,id,cb,err)=>watch(c,id,cb,err),
        watchVerifiedDoc:(c,id,cb,err)=>watch(c,id,cb,err,true),
        watchVerifiedQuery:(c,f,cb,lim,err)=>watch(c,f[0]?.[2],cb,err,true)};
      const app=initFleet({lang:()=> 'fr',state:()=>state,store:()=>st,reg:()=>true,
        fstaff:()=>({fleet:'fleet1',perms:['map']}),native:true,weekStart:()=>0,
        authHtml:()=>'',wrongHtml:()=>'',money:String,net:()=>0,orderPlaceOk:()=>true,
        $:s=>document.querySelector(s),esc:String,rerender:()=>{}});
      app.start('fleet1');
      const f=calls.find(x=>x.kind==='fleets'), s=calls.find(x=>x.kind==='fstaff'), p=calls.find(x=>x.kind==='pros');
      const member={id:'employee',fleet:'fleet1',perms:['map']};
      f.cb({status:'approved',name:'Fleet1'});s.cb(member);app.render();
      box.querySelector('[data-ft="2"]').click();
      const gps=calls.find(x=>x.kind==='pos');
      const raw={id:'driver',fleet:'fleet1',online:true,seen:Date.now(),lat:1,lon:2};
      const checks=[p.verified&&gps.verified,points.size===0];
      p.cb([raw],false);gps.cb([{id:'driver',fleet:'fleet1',lat:3,lon:4}]);app.render();
      checks.push(points.size===0);
      p.cb([raw],true);app.render();checks.push(points.size===1&&[...points][0].xy[0]===3);
      gps.err();app.render();checks.push(points.size===0&&document.querySelector('#fmapn').textContent.includes('vérification'));
      gps.cb([]);app.render();checks.push(points.size===1&&[...points][0].xy[0]===1);
      p.cb([raw],false);app.render();checks.push(points.size===0);
      p.cb([raw],true);app.render();checks.push(points.size===1);
      s.cb({...member,perms:[]});app.render();checks.push(gps.stopped&&points.size===0&&!box.querySelector('[data-ft="2"]'));
      gps.cb([{id:'driver',lat:5,lon:6}]);app.render();checks.push(points.size===0);
      s.cb(member);app.render();box.querySelector('[data-ft="2"]').click();
      const again=calls.filter(x=>x.kind==='pos').at(-1);
      checks.push(again!==gps&&again.verified&&points.size===0);
      again.cb([]);app.render();checks.push(points.size===1);
      state='auth';app.render();checks.push(again.stopped&&points.size===0);
      return checks;
    }""")
    assert len(maps)==13 and all(maps), maps
    M.close()
    # Synthetic verification loss during active input: stale driver/review data
    # must disappear even though normal rerenders preserve a focused select.
    V=ctx.new_page(); route(V); V.goto('http://localhost:8766/legal.html')
    verification=V.evaluate("""async () => {
      const {initFleet}=await import('/js/fleet.js?v=__V__');
      const box=document.createElement('div');box.id='fleetbody';document.body.append(box);
      const calls=[];const watch=(kind,cb,err)=>{const entry={kind,cb,err};calls.push(entry);return ()=>{};};
      const st={uid:'fleet1',watch:(c,f,cb,lim,err)=>watch(c,cb,err),
        watchDoc:(c,id,cb,err)=>watch(c,cb,err),
        watchVerifiedDoc:(c,id,cb,err)=>watch(c,cb,err),
        watchVerifiedQuery:(c,f,cb,lim,err)=>watch(c,cb,err)};
      const app=initFleet({lang:()=> 'fr',state:()=> 'ok',store:()=>st,reg:()=>true,
        fstaff:()=>null,native:true,weekStart:()=>0,money:String,net:()=>0,orderPlaceOk:()=>true,
        $:s=>document.querySelector(s),esc:String,rerender:()=>{}});
      app.start('fleet1');app.render();
      const f=calls.find(x=>x.kind==='fleets'),p=calls.find(x=>x.kind==='pros'),
        r=calls.find(x=>x.kind==='reviews'),fp=calls.find(x=>x.kind==='fleetperm'),
        fd=calls.find(x=>x.kind==='fdsvc');
      const checks=[box.dataset.k.startsWith('fleet-access-unverified-')&&!box.querySelector('[data-fr]')];
      const fleet={status:'approved',name:'Fleet1',vehicles:[{id:'v1',plate:'TEST',model:'Van'}]};
      const driver={id:'driver',fleet:'fleet1',name:'PrivateDriver',status:'approved',fleetVeh:'v1'};
      f.cb(fleet);p.cb([driver],true);r.cb([{pid:'driver',stars:5,txt:'PrivateReview',at:1}]);fp.cb(null);fd.cb([]);
      app.render();box.querySelector('[data-ft="1"]').click();
      const select=()=>box.querySelector('[data-fv="driver"]');
      checks.push(!!select()&&box.textContent.includes('PrivateReview'));
      select().focus();checks.push(document.activeElement===select());
      r.err();app.render();checks.push(!!select()&&!box.textContent.includes('PrivateReview'));
      r.cb([{pid:'driver',stars:5,txt:'PrivateReview',at:1}]);app.render();
      select().focus();p.err();app.render();
      checks.push(!select()&&!box.textContent.includes('PrivateDriver')&&!box.textContent.includes('PrivateReview'));
      checks.push(box.textContent.includes('vérification'));
      p.cb([driver],true);app.render();checks.push(!!select()&&box.textContent.includes('PrivateReview'));
      select().focus();fp.err();app.render();checks.push(!!select()&&box.textContent.includes('vérification'));
      fp.cb(null);app.render();select().focus();fd.err();app.render();checks.push(!!select()&&box.textContent.includes('vérification'));
      f.err();app.render();checks.push(!select()&&!box.textContent.includes('PrivateDriver')&&!box.querySelector('[data-fr]'));
      f.cb(fleet);app.render();checks.push(!!select());
      // An authoritative missing account must not be interpreted as zero.
      // Synthetic callbacks, separate from Firestore rules/emulator tests.
      const fin=calls.filter(x=>x.kind==='fleetaccounts').at(-1), ord=calls.filter(x=>x.kind==='orders').at(-1);
      ord.cb([]);p.cb([driver],true);app.render();box.querySelector('[data-ft="5"]').click();
      const share=()=>box.querySelector('#fshare');
      const unavailable=()=>!share()&&box.textContent.includes('Comptabilité indisponible');
      fin.cb(null);app.render();checks.push(unavailable());
      fin.cb({id:'other',share:77});app.render();checks.push(unavailable());
      fin.cb({id:'fleet1',unexpected:77});app.render();checks.push(unavailable());
      fin.cb({id:'fleet1'});app.render();checks.push(!!share()&&share().value==='0');
      fin.cb({id:'fleet1',share:0});app.render();checks.push(!!share()&&share().value==='0');
      fin.cb({id:'fleet1',share:37});app.render();checks.push(!!share()&&share().value==='37');
      share()?.focus();fin.cb(null);app.render();checks.push(unavailable());
      fin.cb({id:'fleet1',share:37});app.render();checks.push(!!share()&&share().value==='37');
      share()?.focus();fin.err();app.render();checks.push(unavailable());
      return checks;
    }""")
    assert len(verification)==20 and all(verification), verification
    V.close()
    T=ctx.new_page(); route(T); T.goto('http://localhost:8766/legal.html')
    team_checks=T.evaluate("""async () => {
      const {initFleet}=await import('/js/fleet.js?v=__V__');
      // A fresh owner instance with a distinct DOM and independent synthetic feeds.
      const box=document.createElement('div');box.id='fleetbody';document.body.append(box);
      const calls=[];const watch=(kind,cb,err)=>{const entry={kind,cb,err};calls.push(entry);return ()=>{};};
      const st={uid:'fleet2',watch:(c,f,cb,lim,err)=>watch(c,cb,err),
        watchDoc:(c,id,cb,err)=>watch(c,cb,err),watchVerifiedDoc:(c,id,cb,err)=>watch(c,cb,err),
        watchVerifiedQuery:(c,f,cb,lim,err)=>watch(c,cb,err)};
      const app=initFleet({lang:()=> 'fr',state:()=> 'ok',store:()=>st,reg:()=>true,
        fstaff:()=>null,native:true,weekStart:()=>0,money:String,net:()=>0,orderPlaceOk:()=>true,
        $:s=>document.querySelector(s),esc:String,rerender:()=>{}});
      app.start('fleet2');
      const f=calls.find(x=>x.kind==='fleets'),staff=calls.find(x=>x.kind==='fstaff'),inv=calls.find(x=>x.kind==='fsinv');
      f.cb({status:'approved',name:'Fleet2'});app.render();
      box.querySelector('[data-ft="7"]').click();app.render();
      const checks=[!box.querySelector('#fsin')];
      const member={id:'staff2',name:'FixtureMember',perms:['map']};
      const code={id:'FIXTURE2',name:'FixtureInvite',perms:['map'],until:Date.now()+10000};
      staff.cb([member]);app.render();checks.push(!box.querySelector('#fsin'));
      inv.cb([code]);app.render();checks.push(!!box.querySelector('#fsin')&&box.textContent.includes('FixtureMember')&&box.textContent.includes('FIXTURE2'));
      box.querySelector('#fsin').focus();inv.err();app.render();
      checks.push(!box.querySelector('#fsin')&&!box.textContent.includes('FIXTURE2')&&!box.textContent.includes('FixtureMember'));
      inv.cb([code]);app.render();checks.push(!!box.querySelector('#fsin'));
      staff.err();app.render();checks.push(!box.querySelector('#fsin')&&!box.textContent.includes('FixtureMember'));
      staff.cb([]);inv.cb([]);app.render();checks.push(!!box.querySelector('#fsin')&&!box.textContent.includes('FIXTURE2'));
      return checks;
    }""")
    assert len(team_checks)==7 and all(team_checks), team_checks
    T.close()
    # Synthetic snapshot checks: cache, pending writes, authoritative ID and empty result.
    log_rows=E.evaluate("""async () => {
      const {verifiedQueryRows,verifiedQueryListener,verifiedDocResult}=await import('/js/store.js?v=__V__');
      const doc={id:'server-id',data:()=>({id:'fake-id',d:'fixture'})};
      const snap=(fromCache,hasPendingWrites,docs=[doc])=>({metadata:{fromCache,hasPendingWrites},docs});
      const good=snap(false,false), single={...doc,metadata:good.metadata,exists:()=>true};
      let receive, fail, rows=null, stopped=false;
      const stop=verifiedQueryListener((cb,err)=>{receive=cb;fail=err;return()=>{stopped=true}},
        data=>{rows=data},()=>{rows=null});
      receive(good); const initiallyReady=rows?.length===1;
      receive({metadata:good.metadata}); const cleared=rows===null;
      receive(good); fail(); receive(good); const staysCleared=rows===null;
      stop();
      return [verifiedQueryRows(snap(true,false))===null,verifiedQueryRows(snap(false,true))===null,
        verifiedQueryRows(good)[0].id==='server-id',verifiedQueryRows(snap(false,false,[])).length===0,
        verifiedQueryRows(null)===null,verifiedQueryRows({metadata:{},docs:[doc]})===null,
        verifiedQueryRows(snap(false,false,[doc,doc]))===null,
        verifiedQueryRows(snap(false,false,[{...doc,data:()=>null}]))===null,
        verifiedQueryRows(snap(false,false,[{...doc,data:()=>{throw Error('fixture')}}]))===null,
        verifiedQueryRows(snap(false,false,[{...doc,id:''}]))===null,
        initiallyReady,cleared,staysCleared,stopped,
        verifiedDocResult(single,'server-id')?.data.id==='server-id',
        verifiedDocResult({...single,exists:()=>false},'server-id')?.data===null,
        verifiedDocResult({...single,exists:()=>undefined},'server-id')===null,
        verifiedDocResult(single,'other-id')===null,
        verifiedDocResult({...single,data:()=>[]},'server-id')===null,
        verifiedDocResult({...single,metadata:{}},'server-id')===null];
    }""")
    assert len(log_rows)==20 and all(log_rows), log_rows
    # Synthetic verified stream lifecycle. This is not a Firestore rule test.
    feeds=E.evaluate("""async () => {
      const {createFleetOrderFeed}=await import('/js/fleet.js?v=__V__');
      const calls=[]; const store={uid:'employee',watchVerifiedQuery:(collection,filters,cb,limit,err)=>{
        const x={collection,filters,cb,err,stopped:false}; calls.push(x); return ()=>{x.stopped=true;};
      }};
      const feed=createFleetOrderFeed(()=>{}, id=>id==='soueida-centre');
      const op={id:'order1',fleet:'fleet1',pid:'driver1',status:1,service:'taxi',from:'soueida-centre',createdAt:1,km:3};
      const raw={...op,total:123,fee:12};
      const checks=[];
      feed.sync(store,'fleet1','ops'); const first=calls[0];
      checks.push(first.collection==='fleetorderops' && !feed.ready('ops') && feed.rows('finance').length===0);
      first.cb([op]); checks.push(feed.ready('ops') && feed.rows('ops').length===1);
      first.cb([raw]); checks.push(!feed.ready('ops') && feed.rows('ops').length===0);
      first.cb([{...op,fleet:'other'}]); checks.push(!feed.ready('ops'));
      first.cb([]); checks.push(feed.ready('ops') && feed.rows('ops').length===0);
      feed.sync(store,'fleet1','finance'); const second=calls[1];
      checks.push(first.stopped && second.collection==='orders' && !feed.ready('finance'));
      second.cb([raw]); checks.push(feed.ready('finance') && feed.rows('finance')[0].total===123);
      feed.sync(store,'fleet1','ops'); const third=calls[2];
      checks.push(second.stopped && !feed.ready('finance') && !feed.ready('ops'));
      second.cb([raw]); checks.push(!feed.ready('finance') && feed.rows('finance').length===0);
      third.cb([op]); third.err(); checks.push(!feed.ready('ops') && feed.rows('ops').length===0);
      feed.sync(null,null,null); third.cb([op]); checks.push(third.stopped && !feed.ready('ops'));
      feed.sync(store,'fleet1','ops'); const fourth=calls[3];
      store.uid='different'; fourth.cb([op]); checks.push(!feed.ready('ops') && feed.rows('ops').length===0);
      feed.sync(store,'fleet2','ops'); const fifth=calls[4];
      checks.push(fourth.stopped && fifth.filters[0][2]==='fleet2');
      fifth.cb([{...op,fleet:'fleet2',status:3,from:'soueida-centre'}]); checks.push(!feed.ready('ops'));
      const completed={id:'order1',fleet:'fleet2',pid:'driver1',status:3,service:'taxi',doneAt:2};
      fifth.cb([completed]); checks.push(feed.ready('ops') && feed.rows('ops')[0].status===3);
      feed.reset();
      // Firebase Auth may change independently of the boot-time store.uid.
      let live='employee';
      const liveStore={...store,uid:'employee',currentUid:()=>live};
      feed.sync(liveStore,'fleet1','finance'); const beforeLogout=calls.at(-1);
      beforeLogout.cb([raw]); checks.push(feed.ready('finance') && feed.rows('finance')[0].total===123);
      live=null;
      checks.push(!feed.ready('finance') && beforeLogout.stopped && feed.rows('finance').length===0);
      live='employee'; beforeLogout.cb([raw]);
      checks.push(!feed.ready('finance') && feed.rows('finance').length===0);
      live='other'; const count=calls.length;
      feed.sync(liveStore,'fleet1','finance'); checks.push(calls.length===count && !feed.ready('finance'));
      live='employee'; feed.sync(liveStore,'fleet1','finance'); const afterLogin=calls.at(-1);
      checks.push(afterLogin!==beforeLogout && !feed.ready('finance'));
      afterLogin.cb([raw]); checks.push(feed.ready('finance'));
      live='other'; afterLogin.cb([raw]);
      checks.push(afterLogin.stopped && !feed.ready('finance'));
      live='employee'; afterLogin.cb([raw]); checks.push(!feed.ready('finance'));
      feed.sync(liveStore,'fleet1','finance'); const fresh=calls.at(-1);
      fresh.cb([raw]); checks.push(fresh!==afterLogin && feed.ready('finance'));
      feed.reset(); return checks;
    }""")
    assert len(feeds)==24 and all(feeds), feeds
    E.close()
    F=page('flX','http://localhost:8766/?app=fleet')
    F.click('[data-ft="7"]'); F.wait_for_timeout(300); F.fill('#fsin','Sami'); F.check('[data-fip="map"]'); F.click('[data-fac="inv"]'); F.wait_for_timeout(600)
    msg=F.inner_text('#fsimsg'); print('msg',msg); code=msg.split(':')[1].split('(')[0].strip()
    F.click('[data-ft="5"]'); F.wait_for_timeout(300); F.select_option('[data-fct="d0"][data-k="t"]','rent'); F.wait_for_timeout(300); F.fill('[data-fct="d0"][data-k="v"]','100'); F.dispatch_event('[data-fct="d0"][data-k="v"]','change'); F.wait_for_timeout(500)
    d=json.loads(F.evaluate("localStorage.getItem('osgo-demo-db')"))
    # Browser demo verifies routing and UI only. Firestore authorization is tested separately in the emulator.
    assert not set(['exp','share','shares','hmax','contracts']).intersection(d['fleets']['flX'])
    contract=d['fleetaccounts']['flX']['contracts']['d0']
    assert contract['t']=='rent' and contract['v']>0, contract
    print('contract stored only in private accounting document')
    S=page('fsX','http://localhost:8766/?app=fleet'); S.fill('#fsjc',code); S.click('[data-fl="fjoin"]'); S.wait_for_timeout(3000)
    print('staff tabs', [e.inner_text() for e in S.query_selector_all('[data-ft]')])
    S.click('[data-ft="1"]'); S.wait_for_timeout(300); S.select_option('[data-fv="d1"]','v2'); S.wait_for_timeout(600)
    assert not S.query_selector('[data-fl="rm"]')
    assert not S.query_selector('[data-ft="5"]')
    S.click('[data-ft="6"]'); S.wait_for_selector('.ftab thead th')
    assert len(S.query_selector_all('.ftab thead th'))==7
    assert S.query_selector('[data-fac="rpdf"]') and S.query_selector('[data-fac="rcsv"]')
    # Grant and revoke via the owner's existing team controls, not by editing real data.
    # Keep the owner tab alive: the demo shares localStorage between simulated
    # identities. Reloading it would clear the employee's cached identity.
    F.click('[data-ft="7"]')
    F.wait_for_selector('[data-fsp="fsX"][data-p="accounts"]')
    F.check('[data-fsp="fsX"][data-p="accounts"]')
    F.wait_for_function("JSON.parse(localStorage.getItem('osgo-demo-db')).fstaff.fsX.perms.includes('accounts')")
    S.wait_for_selector('[data-ft="5"]', timeout=15000)
    S.click('[data-ft="5"]'); S.wait_for_selector('[data-fct="d0"][data-k="v"]', timeout=10000)
    assert float(S.input_value('[data-fct="d0"][data-k="v"]'))>0
    F.uncheck('[data-fsp="fsX"][data-p="accounts"]')
    S.wait_for_selector('[data-ft="5"]', state='detached', timeout=15000)
    S.click('[data-ft="6"]'); S.wait_for_selector('.ftab thead th')
    assert len(S.query_selector_all('.ftab thead th'))==7 and not S.query_selector('[data-fct]')
    F.click('[data-ft="6"]'); F.wait_for_timeout(800)
    assert len(F.query_selector_all('.ftab thead th'))==12
    print('log', F.inner_text('.alog')[:400].replace('\n',' | ') if F.query_selector('.alog') else None)
    print('perf rows', len(F.query_selector_all('.ftab tbody tr')))
    F.screenshot(path='/tmp/fl-rep.png', full_page=True); print('errs', errs)
