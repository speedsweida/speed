# Ticket #6 (write-refused orders permission-denied [disp,tried], appli Store) :
# pour une commande passée par un CLIENT, l'appli du client et celle du restaurant envoient toutes deux l'offre au livreur.
# Dès que l'offre expire, les deux écrivent en même temps : la 1re gagne et les règles Firebase refusent la 2e
# (« le restaurant ne peut pas relancer pendant qu'une offre est en cours »). Le restaurant doit laisser la priorité
# à l'appli du client (6 s de marge, comme les chauffeurs) et ne prendre le relais que si le client ne l'a pas fait.
# Les commandes créées par le restaurant lui-même (« demander un livreur ») restent envoyées sans attendre.
from playwright.sync_api import sync_playwright
import json, time
exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'trd2.py')).read().split('def slide')[0])
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844}, service_workers='block'); errs=[]
    R=ctx.new_page(); R.on('pageerror',lambda e:errs.append(str(e)[:200])); route(R); R.route('**/server.arcgisonline.com/**', lambda r: r.abort())
    R.add_init_script("if(!sessionStorage.getItem('osgo-demo-uid')){sessionStorage.setItem('osgo-demo-uid','resX');sessionStorage.setItem('osgo-demo-user','0990000003@t');const K='osgo-demo-db';const d=JSON.parse(localStorage.getItem(K)||'{}');d.private=d.private||{};d.private.resX={role:'resto',resto:{fn:'Sami',ln:'A',ph:'0990000003',em:'s@s.s',rn:'Chez Sami',ra:'soueida-centre'}};d.restos=d.restos||{};d.restos.resX={name:'Chez Sami',phone:'0990000003',owner:'Sami A',status:'approved',open:true,at:'soueida-centre',cui:'grill',menu:[{id:'m1',n:'Shawarma',p:2,av:true}]};localStorage.setItem(K,JSON.stringify(d));}")
    R.goto('http://localhost:8766/?app=store'); R.wait_for_timeout(3000)
    # deux commandes prêtes dont l'offre au livreur drvX expire dans 1,5 s : c1 passée par un client, s1 créée par le restaurant
    R.evaluate("""()=>{const K='osgo-demo-db',d=JSON.parse(localStorage.getItem(K)||'{}'),n=Date.now();d.orders=d.orders||{};
      const base={service:'food',status:0,rid:'resX',rname:'Chez Sami',rstatus:'ready',from:'soueida-centre',to:'shahba',sub:4,fee:1,total:5,createdAt:n-120000,disp:{pid:'drvX',until:n+1500},tried:[]};
      d.orders.c1={...base,cid:'cliX',no:'301'};d.orders.s1={...base,cid:'resX',src:'store',no:'302'};localStorage.setItem(K,JSON.stringify(d));}""")
    R.reload(); R.wait_for_timeout(4500)
    o=db(R)['orders']; print('après 4,5 s', o['c1'].get('disp'), o['s1'].get('disp'))
    assert o['s1'].get('disp') is None or o['s1']['disp'].get('pid')!='drvX' or o['s1']['disp']['until']>int(time.time()*1000), 'commande du restaurant : relance immédiate attendue'
    assert o['c1'].get('disp') and o['c1']['disp'].get('pid')=='drvX', "commande d'un client : le restaurant ne doit pas écrire en même temps que l'appli du client (refusé par les règles)"
    R.wait_for_timeout(6000)
    o=db(R)['orders']; print('après 10,5 s', o['c1'].get('disp'), o['c1'].get('tried'))
    assert not (o['c1'].get('disp') and o['c1']['disp'].get('pid')=='drvX'), "client absent : le restaurant doit prendre le relais"
    assert 'drvX' in (o['c1'].get('tried') or []), o['c1']
    assert not errs, errs; b.close(); print('OK trrace')
