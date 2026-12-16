# Ticket #17 (Uncaught TypeError: Cannot read properties of null (reading 'name'), appli Store, app.js) :
# un restaurant dont la fiche publique (restos/<uid>) est connue mais dont le dossier d'inscription privé
# (private/<uid>.resto) n'est pas (encore) chargé : isReg('resto') est vrai grâce au statut, mais lockedId('resto')
# renvoie null, et renderResto() lisait L.name → plantage de l'écran du restaurant.
# Le restaurant doit s'afficher normalement (les champs restent saisissables tant que l'inscription n'est pas chargée).
from playwright.sync_api import sync_playwright
exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'trd2.py')).read().split('def slide')[0])
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844}, service_workers='block'); errs=[]
    R=ctx.new_page(); R.on('pageerror',lambda e:errs.append(str(e)[:200])); route(R); R.route('**/server.arcgisonline.com/**', lambda r: r.abort())
    # fiche publique approuvée, mais AUCUN dossier privé (private/resY absent)
    R.add_init_script("if(!sessionStorage.getItem('osgo-demo-uid')){sessionStorage.setItem('osgo-demo-uid','resY');sessionStorage.setItem('osgo-demo-user','0990000013@t');const K='osgo-demo-db';const d=JSON.parse(localStorage.getItem(K)||'{}');d.restos=d.restos||{};d.restos.resY={name:'Chez Rami',phone:'0990000013',owner:'Rami B',status:'approved',open:true,at:'soueida-centre',cui:'grill',menu:[{id:'m1',n:'Falafel',p:1,av:true}]};localStorage.setItem(K,JSON.stringify(d));}")
    R.goto('http://localhost:8766/?app=store'); R.wait_for_timeout(4000)
    print('état', R.evaluate("(document.querySelector('#rstate')||{}).textContent"))
    assert not errs, errs
    # un nouveau rendu (changement d'onglet / rafraîchissement) ne doit pas planter non plus
    R.reload(); R.wait_for_timeout(3500)
    assert not errs, errs; b.close(); print('OK trlock')
