# Accueil Speed Store (nouvelle mise en page) : 3 compteurs justes, commandes récentes, bouton « Demander un livreur »,
# chaque compteur et chaque commande ouvrent l'onglet Commandes sur le bon filtre ; rien n'est modifié dans les données.
from playwright.sync_api import sync_playwright
import time, json, datetime
exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'te2e.py')).read().split('with sync_playwright() as p:')[0].split('from playwright.sync_api import sync_playwright')[1])
# horloge du navigateur fixée à midi : les commandes « d'aujourd'hui » (jusqu'à 50 min avant) restent dans la journée,
# sinon le test échouait chaque nuit entre 0 h 00 et 0 h 50 (commande de la veille)
NOON=datetime.datetime.now().replace(hour=12, minute=0, second=0, microsecond=0)
now=int(NOON.timestamp()*1000)
init=open('tests/e2e/tstore.py').read().split('init="""')[1].split('"""')[0] % (now - 120000, now - 600000, now - 900000, now - 3000000)
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    for vw,vh in [(390,844),(1280,800)]:
        ctx=b.new_context(viewport={'width':vw,'height':vh}); ctx.clock.install(time=NOON); R=ctx.new_page(); R.on('pageerror',lambda e:errs.append(str(e))); route(R); R.add_init_script(init)
        R.goto('http://localhost:8766/?app=store'); R.wait_for_timeout(3000)
        R.locator('[data-t="r-home"]:visible').first.click(); R.wait_for_timeout(600)
        n=[R.inner_text(f'.sh-t.{c} b') for c in 'npr']; print('compteurs', n); assert n==['1','1','0'], n
        rows=R.query_selector_all('.sh-recent .sh-ro'); print('récentes', [r.inner_text().replace('\n',' ') for r in rows]); assert len(rows)==3 and '#014' in rows[0].inner_text()
        assert 'Nouvelle' in rows[0].inner_text() and 'En préparation' in rows[1].inner_text() and 'Remise' in rows[2].inner_text()
        before=R.evaluate("localStorage.getItem('osgo-demo-db')")
        R.click('.sh-t.p'); R.wait_for_timeout(600); assert R.evaluate("document.querySelector('#rseg .on').dataset.rf")=='cur', 'filtre en préparation'
        R.locator('[data-t="r-home"]:visible').first.click(); R.wait_for_timeout(500)
        R.click('.sh-recent .sh-ro >> nth=0'); R.wait_for_timeout(600); assert R.evaluate("document.querySelector('#rseg .on').dataset.rf")=='new', 'filtre nouvelles'
        R.locator('[data-t="r-home"]:visible').first.click(); R.wait_for_timeout(500)
        if R.query_selector('.sh-dlv'): R.click('.sh-dlv'); R.wait_for_timeout(800); assert R.query_selector('[data-a="rd-close"]'), 'demande de livreur ouverte'
        assert R.evaluate("localStorage.getItem('osgo-demo-db')")==before, 'aucune donnée modifiée'
        assert R.query_selector('.sh-kpis') and R.query_selector('.sh-quick') and R.query_selector('.sh-chart'), 'chiffres, accès rapide et graphique toujours là'
        ctx.close()
    print('erreurs', errs[:4]); assert not errs; b.close()
