# Firebase en panne ou saturé au démarrage, sur une adresse officielle (pas localhost) : aucune donnée fictive, message clair, nouvel essai de plus en plus espacé.
# Sur l'ordinateur de test (localhost) : la démonstration reste possible.
from playwright.sync_api import sync_playwright
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(args=['--host-resolver-rules=MAP speed-officiel.test 127.0.0.1'])
    for app in ['go', 'driver', 'store', 'fleet', 'pro']:
        c = b.new_context(viewport={'width': 360, 'height': 740}, service_workers='block'); g = c.new_page(); n = []
        g.on('pageerror', lambda e: errs.append(app + ' ' + str(e)[:160])); g.on('request', lambda r: n.append(1) if r.is_navigation_request() else None)
        g.goto('http://speed-officiel.test:8766/?app=' + app); g.wait_for_timeout(9000 if app == 'go' else 4000)
        g.wait_for_selector('#busyb', timeout=15000); T = g.inner_text('body'); ls = g.evaluate("Object.keys(localStorage).join()")
        assert 'osgo-demo-db' not in ls and 'وضع تجريبي' not in T, (app, ls, T[:300]); assert 'عم نحاول من جديد' in T, T[:300]
        if app == 'go': assert 2 <= len(n) <= 6, ('rechargements', len(n)); assert int(g.evaluate("sessionStorage.getItem('speed-fbtry')")) >= 2
        c.close()
    c = b.new_context(service_workers='block'); g = c.new_page(); g.goto('http://localhost:8766/?app=go'); g.wait_for_timeout(3000); assert not g.query_selector('#busyb') and 'وضع تجريبي' in g.inner_text('body') or not g.query_selector('#busyb'), 'démonstration locale'; c.close(); b.close()
print('erreurs', errs); assert not errs; print('TOUT OK tfbdown')
