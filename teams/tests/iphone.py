# iPhone (moteur WebKit de Safari) : chaque fenêtre s'ouvre assez haute, son contenu est visible et utilisable
import os, subprocess, sys, time
from playwright.sync_api import sync_playwright
srv = subprocess.Popen([sys.executable, os.path.dirname(os.path.abspath(__file__)) + '/serve.py', sys.argv[1], '8792']); time.sleep(1); n = 0
try:
    with sync_playwright() as p:
        kw = {'executable_path': os.environ['CHROME']} if os.environ.get('CHROME') else {}; b = (p.chromium if kw else p.webkit).launch(**kw); er = []
        for size in [{'width': 390, 'height': 664}, {'width': 375, 'height': 553}]:
            g = b.new_context(viewport=size, is_mobile=True, has_touch=True, device_scale_factor=3, locale='ar').new_page(); g.on('pageerror', lambda e: er.append(str(e))); g.goto('http://127.0.0.1:8792/'); g.tap('[data-v=demo_owner]'); g.wait_for_selector('#pg .hm')
            def sheet(name, hash_, sel, need):
                global n
                g.evaluate('h=>{location.hash=h}', hash_); g.wait_for_timeout(500); g.locator(sel).first.tap(); g.wait_for_selector('#sheet[open]'); g.wait_for_timeout(250)
                r = g.evaluate("()=>{const s=document.querySelector('#sheet .sb'),h=s.getBoundingClientRect();return [h.height,s.scrollHeight,h.bottom,innerHeight]}"); ok = r[0] >= min(need, r[1] - 2) and r[2] <= r[3] + 1
                print('✓' if ok else '✗', name, size['width'], [round(x) for x in r], flush=True); g.screenshot(path=f"/tmp/ip_{size['width']}_{n}.png"); assert ok, name; n += 1; g.locator('#sheet header [data-a=close]').tap(); g.wait_for_timeout(150)
            sheet('menu', 'home', '[data-a=menu]', 300); sheet('visite', 'crm/' + g.evaluate("(async()=>{const r=indexedDB.open('speed-teams-demo',1);const d=await new Promise(z=>r.onsuccess=()=>z(r.result));const q=d.transaction('d').objectStore('d').getAllKeys();return (await new Promise(z=>q.onsuccess=()=>z(q.result))).find(k=>k.startsWith('tmPartners/')).split('/')[1]})()"), '[data-a=visit]', 350); sheet('alertes', 'home', '[data-a=bell]', 60); sheet('nouvel employé', 'team', '[data-a=uNew]', 350); sheet('nouvelle mission', 'tasks', '[data-a=tNew]', 350); sheet('nouveau partenaire', 'crm', '[data-a=pNew]', 350); sheet('activité', 'work', '[data-a=logAct]', 350); sheet('document', 'docs', '[data-a=dNew]', 200)
            # parcours demandé : menu › équipe › ajouter un employé
            g.evaluate("location.hash='home'"); g.wait_for_timeout(300); g.tap('[data-a=menu]'); g.locator('#sheet [data-v=team]').tap(); g.tap('[data-a=uNew]'); g.fill('[name=name]', 'موظف جديد'); g.fill('[name=email]', 'a@b.cd'); g.locator('#sheet [type=submit]').tap(); g.wait_for_selector('#sheet .box'); g.locator('#sheet header [data-a=close]').tap(); assert 'موظف جديد' in g.inner_text('#pg'); print('✓ employé ajouté au doigt', size['width'])
        assert not er, er; print(n, 'fenêtres contrôlées'); b.close()
finally: srv.terminate()
