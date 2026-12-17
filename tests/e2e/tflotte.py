# Speed Fleet : employé sans le droit « Comptes ». Vrai écran, service du serveur simulé : aucun montant affiché, jamais de faux zéro, accès retiré.
exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'ui.py')).read().split('W=int(')[0])
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':360,'height':780}, service_workers='block'); errs=[]; g=ctx.new_page(); route(g); g.on('pageerror',lambda e:errs.append(str(e)[:200])); g.goto('http://localhost:8766/legal.html')
    r=g.evaluate("""async () => {
      const {initFleet}=await import('/js/fleet.js?v=__V__'); const box=document.createElement('div'); box.id='fleetbody'; document.body.replaceChildren(box);
      const now=Date.now(), direct=[], calls=[], puts=[]; let mode='ok';
      window.fetch=async (u,q)=>{ calls.push([String(u),JSON.parse(q.body)]); if(mode==='403') return {ok:false,status:403,json:async()=>({ok:false})}; if(mode==='net') throw new Error('réseau');
        return {ok:true,status:200,json:async()=>({ok:true,full:true,fleet:{id:'F',name:'Flotte',status:'approved',vehicles:[{id:'v1',plate:'AB 12',model:'Kia',type:0}]},orders:[{id:'a',fleet:'F',pid:'d1',status:3,service:'food',km:4,createdAt:now-5e3,doneAt:now-1e3},{id:'b',fleet:'F',pid:'d1',status:1,service:'taxi',km:3,from:'shahba',to:'qanawat',createdAt:now}]})}; };
      const store={mode:'firebase',uid:'e',token:async()=>'t',put:async c=>{puts.push(c)},del:async()=>{},watchDoc:(c,i,cb)=>{direct.push(c);cb&&cb(null);return()=>{}},watch:(c,w,cb)=>{direct.push(c); if(c==='pros') setTimeout(()=>cb([{id:'d1',name:'Karim',status:'approved',online:true,seen:now,wk:{}}]),5); else setTimeout(()=>cb&&cb([]),5); return()=>{}}};
      let app; const st={perms:['drivers','vehicles'],fleet:'F',name:'Sami'};
      const mk=perms=>{ st.perms=perms; return initFleet({secUrl:'https://srv.test',native:false,lang:()=>'fr',state:()=>'ok',reg:()=>true,fstaff:()=>st,store:()=>store,$:s=>document.querySelector(s),esc:s=>String(s??''),t:k=>k,orders:()=>[{id:'fuite',fleet:'F',pid:'d1',status:3,total:999,doneAt:now}],money:n=>n.toFixed(2)+' $',net:o=>o.total,where:o=>o.from+'→'+o.to,weekStart:()=>now-6e7,due:()=>1,rerender:()=>app.render(),stmHtml:()=>''}); };
      const wait=ms=>new Promise(r=>setTimeout(r,ms)), out={}; app=mk(['drivers','vehicles']); app.start('F'); app.render(); out.wait=box.innerText.slice(0,80); await wait(80); app.render();
      const tabs=[...box.querySelectorAll('[data-ft]')].map(x=>x.dataset.ft); out.tabs=tabs.join(); out.txt=''; for(const i of tabs){ box.querySelector('[data-ft="'+i+'"]').click(); await wait(30); out['t'+i]=document.querySelector('#fpane').innerText; out.txt+=out['t'+i]+' '; }
      out.direct=direct.join(); out.url=calls[0][0]; out.w=document.documentElement.scrollWidth;
      box.querySelector('[data-ft="3"]').click(); await wait(30); document.querySelector('#fvp').value='NEUF 1'; document.querySelector('[data-fl="vadd"]').click(); await wait(60); const vq=calls.filter(c=>c[1].veh); out.veh=vq.length===1&&vq[0][1].veh.op==='add'&&vq[0][1].veh.v.plate==='NEUF 1'&&!puts.includes('fleets');
      mode='403'; document.dispatchEvent(new Event('visibilitychange')); await wait(60); out.gone=box.innerText; mode='ok'; const b2=box.querySelector('[data-fl="opsre"]'); if(b2){b2.click(); await wait(60);} out.back=box.innerText.includes('Flotte');
      return out; }""")
    print({k:(v if k not in('txt','t1','t6') else v[:300]) for k,v in r.items()}); ok=[]
    def t(n,c): ok.append(bool(c)); print('OK' if c else 'ÉCHEC',n)
    t('aucune lecture directe des commandes ni de la fiche flotte', 'orders' not in r['direct'] and 'fleets' not in r['direct'])
    t('aucun montant dans tous les onglets', '$' not in r['txt'] and '999' not in r['txt'])
    t('courses, chauffeur, trajet et véhicule toujours visibles', 'Karim' in r['t1'] and 'shahba→qanawat' in r['t1'] and 'AB 12' in r['t3'] and '1 course' in r['t1'])
    t('onglets Comptes et Relevés absents', '4' not in r['tabs'] and '5' not in r['tabs'])
    t('véhicule ajouté par le serveur, un seul à la fois, jamais la liste entière', r['veh'])
    t('droit retiré : écran vidé, message clair', 'Karim' not in r['gone'] and 'Impossible de charger' in r['gone']); t('bouton Réessayer', r['back']); t('aucune erreur', not errs)
    print(errs); b.close(); assert all(ok)
