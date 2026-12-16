# Tickets #8 et #9 (TypeError: undefined is not an object (evaluating 'id.slice'), Speed Admin, admin.js) :
# l'onglet Finances affiche le nom de la personne de chaque ligne avec who(uid). Certaines lignes n'ont pas de personne :
# e-mail d'essai des recharges (journal topuplog, op « test », écrit par workers/topup sans uid), bon utilisé sans usedBy,
# écriture du grand livre sans uid. who(undefined) faisait id.slice(0, 8) → plantage de l'écran Finances.
from playwright.sync_api import sync_playwright
import json, time, re
ADM = re.search(r"localhost:8766/(#[^'\"]+)", open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'tadmx.py')).read()).group(1)   # adresse de l'administration du mode démo
now=int(time.time()*1000)
db={'orders':{},'pros':{},'restos':{},'private':{'c1':{'client':{'fn':'Lina','ln':'L','ph':'0933'}}},'wallets':{'c1':{'bal':100}},
    'topuplog':{'Lt1':{'op':'test','by':'adm','at':now-60000,'to':'essai@example.com','ok':True},'Lr1':{'op':'resend','req':'b1','uid':'c1','amt':500,'by':'adm','at':now-30000,'ok':True}},
    'vouchers':{'v1':{'code':'AAAA-BBBB','amt':500,'at':now-90000,'used':True,'usedAt':now-80000}},
    'buyreq':{'b1':{'uid':'c1','amt':500,'ref':'R1','status':'coded','vh':'v1','at':now-100000,'mail':'sent','mailN':1}}}
with sync_playwright() as p:
    b=p.chromium.launch(); cx=b.new_context(viewport={'width':1200,'height':1000}, service_workers='block'); pg=cx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)[:200])); pg.route('**/vendor/firebase/**', lambda r: r.abort())
    pg.add_init_script("sessionStorage.setItem('osgo-demo-admin','1'); if(!localStorage.getItem('osgo-demo-db')) localStorage.setItem('osgo-demo-db', %s);" % json.dumps(json.dumps(db)))
    pg.goto('http://localhost:8766/' + ADM); pg.wait_for_timeout(2500)
    pg.click('[data-asec="finance"]'); pg.wait_for_timeout(1200)
    txt=pg.inner_text('#as-finance') if pg.query_selector('#as-finance') else pg.inner_text('body')
    print('FIN', txt[:300].replace('\n',' | '))
    assert not errs, errs
    assert 'Lina' in txt, 'la ligne avec une personne doit toujours afficher son nom'
    b.close(); print('OK tadmwho')
