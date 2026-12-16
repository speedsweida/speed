# Ticket #55 : touche Entrée dans l'écran « mot de passe oublié » (ouvert par-dessus l'appli, hors d'un bloc .reg).
# Avant : « Cannot read properties of null (reading 'querySelector') » à chaque Entrée. La connexion par Entrée doit continuer de marcher.
from playwright.sync_api import sync_playwright
import re
with sync_playwright() as p:
    b = p.chromium.launch()
    for app in ('fleet', 'store', 'driver'):
        cx = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block'); pg = cx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200])); pg.route('**/vendor/firebase/**', lambda r: r.abort())
        pg.goto(f'http://localhost:8766/?app={app}'); pg.wait_for_selector('button[data-am="in"]:visible', timeout=15000)
        pg.click('button[data-am="in"]:visible')
        # Entrée dans le formulaire normal : lance toujours la connexion (ici, identifiant incorrect : message affiché)
        pg.fill('[data-au="id"]:visible', 'abc'); pg.fill('[data-au="pw"]:visible', 'secret1'); pg.press('[data-au="pw"]:visible', 'Enter')
        pg.wait_for_function("[...document.querySelectorAll('[data-au=\"err\"]')].some(x => x.textContent.trim())", timeout=5000)
        # mot de passe oublié, uniquement au clavier
        pg.click('[data-au="forgot"]:visible'); pg.fill('#secov [data-sec="em"]', 'test@exemple.com'); pg.press('#secov [data-sec="em"]', 'Enter')
        pg.wait_for_selector('#secov [data-sec="code"]', timeout=5000)
        pg.fill('#secov [data-sec="code"]', '12'); pg.press('#secov [data-sec="code"]', 'Enter')
        pg.wait_for_function("document.querySelector('#secov [data-sec=\"err\"]').textContent.trim()", timeout=5000)
        print(app, 'erreurs', len(errs), re.sub(r'\s+', ' ', errs[0]) if errs else '')
        assert not errs, errs; cx.close()
    b.close(); print('OK tentree')
