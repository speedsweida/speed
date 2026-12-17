# Ingrédients des plats : le restaurant les ajoute (Speed Store), le client retire ce qu'il ne veut pas (Speed Go),
# le prix ne change jamais pour un ingrédient retiré, la commande montre clairement « sans … » au restaurant et en cuisine,
# « commander à nouveau » retrouve le bon ingrédient même si le menu a changé. Les plats sans ingrédients restent comme avant.
from playwright.sync_api import sync_playwright
import json
def route(pg):
    for pat in ['**/www.gstatic.com/**', '**/vendor/firebase/**', '**/tile.openstreetmap.org/**', '**/router.project-osrm.org/**', '**/routing.openstreetmap.de/**', '**/server.arcgisonline.com/**']: pg.route(pat, lambda r: r.abort())
M = lambda i, n, p, **k: {'id': i, 'n': n, 'p': p, 'av': True, **k}
SEED = {'restos': {'resX': dict(name='مطعم الشام', cui='shawarma', at='soueida-centre', status='approved', open=True, phone='0990000100', owner='x', menu=[
            M('m1', 'شاورما', 2, sz=[{'n': 'وسط', 'p': 0}, {'n': 'كبير', 'p': 0.5}], x=[{'n': 'جبنة', 'p': 0.25}]), M('m2', 'عصير', 1)])},
        'private': {'cliX': {'role': 'client', 'client': {'fn': 'لينا', 'ln': 'م', 'ph': '0990000002', 'em': 'l@l.l', 'vil': 'soueida-centre'}},
                    'resX': {'role': 'resto', 'resto': {'fn': 'نور', 'ln': 'س', 'ph': '0990000100', 'em': 'r@r.r', 'vil': 'soueida-centre'}}}}
def init(uid, user): return ("if(!sessionStorage.getItem('osgo-demo-uid')){sessionStorage.setItem('osgo-demo-uid','%s');sessionStorage.setItem('osgo-demo-user','%s');if(!localStorage.getItem('osgo-demo-db'))localStorage.setItem('osgo-demo-db',JSON.stringify(%s));localStorage.setItem('osgo-lang','ar');localStorage.setItem('osgo-tour','1');localStorage.setItem('osgo-first','1')}" % (uid, user, json.dumps(SEED, ensure_ascii=False)))
def db(pg): return json.loads(pg.evaluate("localStorage.getItem('osgo-demo-db')"))
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []; ctx = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
    def page(uid, user, url):
        C = ctx.new_page(); C.on('pageerror', lambda e: errs.append(uid + ' ' + str(e)[:200])); C.on('dialog', lambda d: d.accept()); route(C); C.add_init_script(init(uid, user)); C.goto('http://localhost:8766' + url); C.wait_for_timeout(2600); return C
    # 1) Speed Store : ajouter des ingrédients, l'un essentiel ; les prix existants restent au centime près
    S = page('resX', '0990000100@t', '/?app=store'); S.click('#v-resto .tabs [data-t="r-menu"]'); S.wait_for_timeout(700)
    S.click('[data-a="mingr"][data-id="m1"]'); S.wait_for_timeout(300)
    S.fill('#in-ing', 'دجاج، ثوم'); S.click('[data-inadd="ing"]'); S.click('[data-insug="بصل"]'); S.fill('#in-ing', 'مخلل'); S.press('#in-ing', 'Enter'); S.wait_for_timeout(200)
    assert len(S.query_selector_all('#ingm [data-int]')) == 4, 'quatre ingrédients'
    S.click('#ingm [data-int="0"]'); assert S.get_attribute('#ingm [data-int="0"]', 'aria-checked') == 'false', 'poulet essentiel'
    S.fill('#in-x', 'ثوم زيادة'); S.click('#ingm [data-insave]'); S.wait_for_timeout(700)   # supplément écrit sans « Ajouter » : gardé
    m = [x for x in db(S)['restos']['resX']['menu'] if x['id'] == 'm1'][0]; print('menu', json.dumps(m['ing'], ensure_ascii=False))
    assert [g['n'] for g in m['ing']] == ['دجاج', 'ثوم', 'بصل', 'مخلل'] and m['ing'][0].get('c') == 1 and len({g['i'] for g in m['ing']}) == 4
    assert m['p'] == 2 and m['sz'] == [{'n': 'وسط', 'p': 0}, {'n': 'كبير', 'p': 0.5}] and m['x'] == [{'n': 'جبنة', 'p': 0.25}, {'n': 'ثوم زيادة', 'p': 0}], 'prix inchangés'
    # 2) Speed Go : plat simple comme avant ; plat avec ingrédients : en retirer deux ne change pas le prix
    C = page('cliX', '0990000002@t', '/?app=go'); C.click('#cgrid [data-s="food"]'); C.wait_for_timeout(700); C.click('[data-fr="resX"]'); C.wait_for_timeout(600)
    C.click('[data-q="resX:m2"][data-d="1"]'); C.wait_for_timeout(200)
    C.click('[data-opt="m1"]'); C.wait_for_timeout(300); p0 = C.inner_text('#optp')
    assert not C.query_selector('#optm .igx.core input') and 'دجاج' in C.inner_text('#optm .igx.core'), 'ingrédient essentiel : jamais retirable'
    C.click('#optm .igx:has-text("بصل")'); C.click('#optm .igx:has-text("مخلل")'); assert C.inner_text('#optp') == p0, 'retirer un ingrédient ne change pas le prix'
    C.click('#optm label:has([name=ox][value="0"])'); p1 = C.inner_text('#optp'); assert p1 != p0, 'supplément payant compté'
    C.click('#optm [data-igq="1"]'); assert C.inner_text('#optq') == '2'; C.click('[data-a="optAdd"]'); C.wait_for_timeout(400)
    C.click('[data-opt="m1"]'); C.wait_for_timeout(200); C.click('[data-a="optAdd"]'); C.wait_for_timeout(300)   # le même plat, complet : ligne séparée
    C.click('[data-fc]'); C.wait_for_timeout(700); t = C.inner_text('.mcart'); print(t.replace('\n', ' | ')); assert 'بدون بصل' in t and 'بدون مخلل' in t and 'جبنة' in t and len(C.query_selector_all('.mcart .mitem')) == 3
    C.click('#csend'); C.wait_for_timeout(1500); oid, o = [(k, v) for k, v in db(C)['orders'].items() if v.get('cid') == 'cliX'][0]
    it = [i for i in o['items'] if i.get('no')][0]; print('article', json.dumps(it, ensure_ascii=False))
    assert it['no'] == ['بصل', 'مخلل'] and it['ad'] == ['جبنة'] and it['p'] == 2.25 and it['q'] == 2 and 'بدون بصل' in it['n'] and it['bn'] == 'شاورما · وسط'
    assert abs(o['sub'] - (2 * 2.25 + 2 + 1)) < 1e-6, ('sous-total', o['sub']); assert sorted(next(i for i in o['items'] if i['mid'] == 'm2')) == ['mid', 'n', 'p', 'q'], 'plat simple : même format qu’avant'
    # 3) restaurant : « sans … » en évidence sur la carte et en mode cuisine
    S.bring_to_front(); S.wait_for_timeout(1500); S.evaluate("document.querySelector('#v-resto .tabs [data-t=\"r-orders\"]').click()"); S.wait_for_timeout(500)
    assert [x.inner_text().strip() for x in S.query_selector_all('#v-resto .ritems .igno')] == ['بدون بصل', 'بدون مخلل'] and S.query_selector('#v-resto .ritems .igad'), 'carte de commande'
    # 4) commander à nouveau après un changement de menu : « oignon » recréé avec un autre identifiant, « cornichons » supprimé
    C.evaluate("(id)=>{const d=JSON.parse(localStorage.getItem('osgo-demo-db'));Object.assign(d.orders[id],{status:3,rstatus:'picked',pid:'d1',pname:'K'});const m=d.restos.resX.menu[0];m.ing=[{i:'zz1',n:'ثوم'},{i:'zz2',n:'بصل'}];localStorage.setItem('osgo-demo-db',JSON.stringify(d))}", oid)
    C.bring_to_front(); C.reload(); C.wait_for_timeout(2500); C.click('#cgrid [data-gx="again"]'); C.wait_for_timeout(900)
    no = [x.inner_text().strip() for x in C.query_selector_all('.mcart .igno')]; print('à nouveau', no); assert no == ['بدون بصل'], 'le bon ingrédient est retiré'
    assert 'راجع طلبك' in (C.inner_text('#gtoast') if C.query_selector('#gtoast') else ''), 'client prévenu du changement'
    # 5) petit écran : rien ne dépasse
    C.set_viewport_size({'width': 340, 'height': 700}); C.click('[data-fm]'); C.wait_for_timeout(400); C.click('[data-opt="m1"]'); C.wait_for_timeout(300)
    assert C.evaluate("document.querySelector('.igs').scrollWidth-document.querySelector('.igs').clientWidth") <= 1 and C.evaluate("document.documentElement.scrollWidth-innerWidth") <= 1
    print('errs', errs); assert not errs, errs; b.close(); print('OK tingr')
