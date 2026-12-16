# Centre technique (Speed Admin) : « Approuver et publier » vaut pour UNE correction précise (numéro de la pull request),
# et pour CE code (commit affiché), et le bouton revient seulement si le robot signale que l'autorisation est à redonner (code modifié ou autre pull request).
from playwright.sync_api import sync_playwright
import json, time, re
ADM = re.search(r"localhost:8766/(#[^'\"]+)", open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'tadmx.py')).read()).group(1)
now = int(time.time() * 1000)
db = {'orders': {}, 'pros': {}, 'restos': {}, 'bugs': {
    'aaa': {'m': 'TypeError A', 'status': 'proposed', 'pr': 'https://github.com/x/y/pull/41', 'prn': 41, 'prsha': 'sha41', 'fix': 'Correction A', 'sev': 'h', 'n': 1, 'last': now},
    'bbb': {'m': 'TypeError B', 'status': 'proposed', 'pr': 'https://github.com/x/y/pull/42', 'prn': 42, 'prsha': 'sha42', 'fix': 'Correction B', 'sev': 'h', 'n': 1, 'last': now, 'approve': True, 'appAt': now - 9e6, 'appPr': 40, 'reapprove': True},
    'ccc': {'m': 'TypeError C', 'status': 'proposed', 'pr': 'https://github.com/x/y/pull/43', 'prn': 43, 'fix': 'Correction C', 'sev': 'h', 'n': 1, 'last': now, 'approve': True, 'appAt': now, 'appPr': 43},
    'ddd': {'m': 'TypeError D', 'status': 'fixed', 'pr': 'https://github.com/x/y/pull/33', 'prn': 33, 'fix': 'Intégrée par #33', 'sev': 'h', 'n': 1, 'last': now}}}
with sync_playwright() as p:
    b = p.chromium.launch(); cx = b.new_context(viewport={'width': 1200, 'height': 1000}, service_workers='block'); pg = cx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200])); pg.on('dialog', lambda d: d.accept()); pg.route('**/vendor/firebase/**', lambda r: r.abort())
    pg.add_init_script("sessionStorage.setItem('osgo-demo-admin','1'); if(!localStorage.getItem('osgo-demo-db')) localStorage.setItem('osgo-demo-db', %s);" % json.dumps(json.dumps(db)))
    pg.goto('http://localhost:8766/' + ADM); pg.wait_for_timeout(2500)
    pg.click('[data-asec="tech"]'); pg.wait_for_timeout(1200)
    btn = lambda s: pg.query_selector(f'[data-aa="bug-ok"][data-id="{s}"]')
    print('boutons', {s: bool(btn(s)) for s in 'aaa bbb ccc'.split()})
    assert btn('aaa'), 'correction jamais approuvée : bouton attendu'
    assert btn('bbb'), "autorisation à redonner (signalée par le robot) : bouton attendu"
    assert not btn('ccc'), 'correction déjà approuvée : pas de bouton'
    pg.click('[data-asec="tech"]'); pg.wait_for_timeout(300)
    pg.click('[data-aa="bug-f"][data-id="done"]'); pg.wait_for_timeout(500)
    assert 'Intégrée par #33' in pg.inner_text('body') and not btn('ddd'), 'bug corrigé par une autre pull request : affiché dans « Corrigés », sans bouton'
    pg.click('[data-aa="bug-f"][data-id="todo"]'); pg.wait_for_timeout(500)
    btn('bbb').click(); pg.wait_for_timeout(1000)
    B = json.loads(pg.evaluate("localStorage.getItem('osgo-demo-db')"))['bugs']['bbb']; print('bbb', {k: B.get(k) for k in ('approve', 'appPr', 'appSha', 'reapprove')})
    assert B.get('approve') is True and B.get('appPr') == 42 and B.get('appSha') == 'sha42' and B.get('reapprove') is False and B.get('appAt', 0) > now - 60000, B
    assert not btn('bbb'), "après l'autorisation, le bouton disparaît"
    assert not errs, errs; b.close(); print('OK tbugapp')
