# Facturation hebdomadaire et centre de notifications de Speed Store (données fictives, mode démonstration) :
# calcul (espèces, solde Speed, commission, commande directe sans commission, annulée exclue), pas de double facture,
# ajustement (remboursement), validation, attente de paiement, règlement confirmé (solde et commission en espèces cohérents),
# historique, mention PAYÉE dans le PDF (ar / fr / en), plus de retrait depuis Speed Store, notifications sans contradiction,
# suppression / tout lu sans jamais toucher aux commandes.
exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'tbon.py')).read().split('with sync_playwright')[0])
import sys, os
SH = os.environ.get('SHOTS')
DAY = 864e5; TZ = 3 * 36e5
def week_start(ts):
    d = time.gmtime((ts + TZ) / 1000); wd = d.tm_wday
    return int((int((ts + TZ) // DAY) * DAY) - wd * DAY - TZ)
now = int(time.time() * 1000); W0 = week_start(now); WK = int(W0 - 7 * DAY)   # semaine dernière (facturée)
def od(i, **x):
    o = {'service': 'food', 'cid': 'c' + i, 'cname': 'Client ' + i, 'rid': 'resX', 'rname': 'Chez Sami', 'from': 'soueida-centre', 'to': 'shahba', 'fee': 1, 'no': i, 'items': [{'n': 'شاورما', 'p': 2, 'q': 1}], 'pid': 'd1', 'pname': 'Karim', 'rstatus': 'picked'}
    o.update(x); o['total'] = o.get('sub', 0) + 1; return o
t = WK + 2 * DAY
orders = {
  'o1': od('201', sub=10, status=3, createdAt=t, doneAt=t + 1800e3, pay='cash'),                                  # espèces : commission 1,00 due
  'o2': od('202', sub=20, status=3, createdAt=t, doneAt=t + 2000e3, paid='wallet'),                              # solde Speed : part 18,00 déjà créditée
  'o3': od('203', sub=50, status=-1, createdAt=t, ts={'cx': t + 600e3}, rstatus='accepted'),                     # annulée : exclue
  'o4': od('204', sub=8, status=3, createdAt=t, doneAt=t + 2500e3, src='store', pay='cash'),                     # envoyée par le restaurant : sans commission
  'o5': od('205', sub=5, status=3, createdAt=max(W0, now - 3600e3), doneAt=max(W0 + 60e3, now - 1800e3), paid='wallet'),   # semaine en cours
  'o6': od('206', sub=7, status=-1, createdAt=now - 3600e3, ts={'arr': now - 3000e3, 'pk': now - 2800e3, 'cx': now - 2000e3}),  # annulée APRÈS remise au livreur
  'o7': od('207', sub=4, status=-1, createdAt=now - 1500e3, rstatus='rejected', ts={'cx': now - 1400e3}),        # refusée par le restaurant
  'o8': od('208', sub=6, status=3, createdAt=now - 900e3, doneAt=now - 300e3, ts={'arr': now - 800e3, 'pk': now - 700e3}, paid='wallet'),
}
seed = {'private': {'resX': {'role': 'resto', 'resto': {'fn': 'Sami', 'ln': 'Abou', 'ph': '0933000111', 'rn': 'Chez Sami'}}},
        'restos': {'resX': {'name': 'Chez Sami', 'status': 'approved', 'open': True, 'at': 'soueida-centre', 'cui': 'shawarma', 'owner': 'Sami A', 'comm': 10, 'menu': [{'id': 'm1', 'n': 'شاورما', 'p': 2, 'av': True}]}},
        'orders': orders, 'wallets': {'resX': {'bal': 2500, 'op': 'claim', 'ref': 'o2', 'at': now}, 'd1': {'bal': 400, 'op': 'claim', 'ref': 'x', 'at': now}},
        'tx': {'o2': {'oid': 'o2', 'cid': 'c202', 'to': ['resX', 'd1'], 'sh': {'resX': 1800, 'd1': 100}, 'cl': {'resX': True}, 'at': t}},
        'wd': {'wOld': {'uid': 'resX', 'amt': 300, 'to': '0933', 'status': 'done', 'at': now - 40 * DAY}}}
errs = []
PDFDIR = '/tmp/inv-pdf'; os.makedirs(PDFDIR, exist_ok=True)
from PIL import Image, ImageDraw
im = Image.new('RGBA', (300, 300), (11, 18, 32, 255)); dr = ImageDraw.Draw(im); dr.ellipse((40, 40, 260, 260), fill=(0, 194, 255, 255)); dr.rectangle((120, 90, 180, 210), fill=(255, 255, 255, 255)); im.save('/tmp/logo-test.png')
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1280, 'height': 900}, service_workers='block', accept_downloads=True)
    s0 = ctx.new_page(); route(s0); s0.goto('http://localhost:8766/legal.html'); s0.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr')}", json.dumps(seed)); s0.close()
    A = ctx.new_page(); A.on('pageerror', lambda e: errs.append('admin ' + str(e)[:200])); route(A)
    A.add_init_script("sessionStorage.setItem('osgo-demo-admin','1')"); A.goto('http://localhost:8766/#gestion-be34863c'); A.wait_for_timeout(2500)
    # ---- coordonnées officielles et logo de Speed (sans toucher au code) ----
    A.click('[data-asec="company"]'); A.wait_for_timeout(500)
    assert 'Coordonnées de Speed' in A.inner_text('#ahead h2'), A.inner_text('#ahead h2')
    C = '#as-company '
    for k, v in [('name', 'Speed'), ('legal', 'Speed Livraison SARL'), ('addr', 'Rue principale 12'), ('city', 'Soueïda, Syrie'), ('ph', '+963 16 000 000'), ('tid', 'SY-2026-00451')]: A.fill(C + f'[data-ivc="{k}"]', v)
    A.set_input_files(C + 'input[data-iv="logo"]', os.path.join(os.getcwd(), 'icons', 'speed-logo-512.png'))   # logo officiel de la plateforme
    A.click(C + '[data-iv="csave"]'); A.wait_for_timeout(700)
    D = db(A); B = D['config']['billing']; assert B['tid'] == 'SY-2026-00451' and B['legal'] == 'Speed Livraison SARL' and B['logo'] in D['brand'], B
    LOGO_H = B['logo']; print('logo', LOGO_H)
    # ---- facturation ----
    A.click('[data-asec="billing"]'); A.wait_for_timeout(600)
    assert 'Facturation hebdomadaire' in A.inner_text('#ahead h2'), A.inner_text('#ahead h2')
    F = '#as-billing '
    A.click(F + '[data-iv="gen"]'); A.wait_for_timeout(1500)
    D = db(A); I = D.get('inv', {}); assert len(I) == 1, I.keys()
    iid, inv = list(I.items())[0]; print('facture', iid, inv['no'])
    assert iid == f'i_{WK}_resX' and inv['status'] == 'pending' and inv['pub'] is False and inv['rev'] == 1, inv
    # solde antérieur : 25,00 sur le solde − 18,00 déjà reçus pour la commande 202 de la semaine = 7,00
    exp = {'n': 3, 'nDirect': 1, 'salesC': 3000, 'commC': 300, 'directC': 800, 'cashC': 1800, 'elecC': 2000, 'walC': 1800, 'cashCommC': 100, 'prevC': 700, 'adjC': 0, 'netC': 2400, 'rate': 10}
    for k, v in exp.items(): assert inv[k] == v, (k, inv[k], v)
    assert D['invprev']['resX']['inv'] == iid and D['invprev']['resX']['prevC'] == 700, 'repère du solde antérieur'
    assert [l['no'] for l in inv['lines']] == ['201', '202', '204'], 'annulée exclue'
    assert inv['buyer']['name'] == 'Chez Sami' and inv['buyer']['ph'] == '0933000111' and inv['seller']['legal'] == 'Speed Livraison SARL' and inv['seller']['tid'] == 'SY-2026-00451' and inv['logo'] == LOGO_H
    assert D['invlog'][iid + '_1']['act'] == 'gen'
    # pas de double facture ni de second solde antérieur
    A.click(F + '[data-iv="gen"]'); A.wait_for_timeout(1000)
    assert len(db(A)['inv']) == 1 and 'déjà existante' in A.inner_text(F), A.inner_text(F)[:300]
    A.click(F + f'[data-iv="open"][data-id="{iid}"]'); A.wait_for_timeout(400)
    assert 'Les montants correspondent' in A.inner_text(F) and 'Solde antérieur' in A.inner_text(F), A.inner_text(F)[:600]
    # ---- remboursements : qui paie ? ----
    A.click(F + 'details.ivrp summary'); A.wait_for_timeout(200)
    def refund(no, amt, who, why):
        A.fill(F + '[data-ivf="rpNo"]', no); A.fill(F + '[data-ivf="rpAmt"]', amt); A.select_option(F + '[data-ivf="rpWho"]', who); A.fill(F + '[data-ivf="rpWhy"]', why)
        A.click(F + '[data-iv="rp"]'); A.wait_for_timeout(700)
    refund('201', '2', 'resto', 'Plat oublié par le restaurant')
    refund('208', '1.5', 'driver', 'Boisson renversée pendant la livraison')
    refund('202', '99', 'speed', 'Montant trop élevé')                 # au-delà du prix : refusé
    refund('202', '3', 'speed', 'Geste commercial Speed')
    refund('201', '1', 'speed', 'Doublon')                             # une seule fois par commande
    R = db(A)['refresp']; print('remboursements', {k: (v['bearer'], v['amtC'], v['who']) for k, v in R.items()})
    assert set(R) == {'rp_o1', 'rp_o8', 'rp_o2'} and R['rp_o1']['who'] == 'resX' and R['rp_o8']['who'] == 'd1' and R['rp_o2']['who'] == '' and R['rp_o2']['amtC'] == 300, R
    # la validation attend l'imputation du remboursement à la charge du restaurant
    assert A.is_disabled(F + '[data-iv="validated"]') and 'à imputer' in A.inner_text(F), 'validation bloquée'
    A.click(F + '[data-iv="imp"][data-rp="rp_o1"]'); A.wait_for_timeout(900)
    D = db(A); inv = D['inv'][iid]; assert inv['adjC'] == -200 and inv['netC'] == 2200 and inv['rev'] == 2 and D['refresp']['rp_o1']['inv'] == iid, inv
    assert 'Les montants correspondent' in A.inner_text(F), 'vérification après ajustement'
    # chauffeur : remboursement ajouté à ce qu'il doit (Espèces)
    A.click('[data-asec="cash"]'); A.wait_for_timeout(500); cs = A.inner_text('#as-cash'); assert 'Karim' in cs, cs[:300]
    A.click('[data-asec="billing"]'); A.wait_for_timeout(500)
    # double clic sur « Valider » : une seule validation
    A.evaluate(f"""()=>{{const b=document.querySelector('#as-billing [data-iv="validated"]');b.click();b.click();}}"""); A.wait_for_timeout(1000)
    D = db(A); inv = D['inv'][iid]; L = [v['act'] for k, v in D['invlog'].items() if k.startswith(iid)]
    assert inv['status'] == 'validated' and inv['pub'] is True and L.count('validated') == 1, (inv['status'], L)
    A.click(F + '[data-iv="due"]'); A.wait_for_timeout(800)
    inv = db(A)['inv'][iid]; assert inv['status'] == 'due' and inv['dueAt'], inv['status']
    A.click(F + '[data-iv="payf"]'); A.wait_for_timeout(300)
    if SH: A.screenshot(path='/tmp/inv-admin-pay.png', full_page=True)
    A.select_option(F + '[data-ivf="payMode"]', 'sham'); A.fill(F + '[data-ivf="payRef"]', 'SC-778899')
    A.on('dialog', lambda d: d.accept())
    A.evaluate("""()=>{const b=document.querySelector('#as-billing [data-iv="paid"]');b.click();b.click();}"""); A.wait_for_timeout(1500)
    D = db(A); inv = D['inv'][iid]
    assert inv['status'] == 'paid' and inv['paidC'] == 2200 and inv['payMode'] == 'sham' and inv['payRef'] == 'SC-778899' and len(inv['fp']) == 64, inv
    assert D['wallets']['resX']['bal'] == 0 and D['wallets']['resX']['op'] == 'inv' and D['wallets']['resX']['ref'] == iid, ('solde débité une fois', D['wallets']['resX'])
    assert D['wallets']['d1']['bal'] == 400, 'solde du chauffeur jamais touché'
    cs = D['cashset']['inv_' + iid]; assert cs['who'] == 'resX' and cs['kind'] == 'r' and abs(cs['amt'] - 1.0) < 1e-9, cs
    L = sorted(v['act'] for k, v in D['invlog'].items() if k.startswith(iid)); print('historique', L)
    assert L == sorted(['gen', 'adj', 'validated', 'due', 'paid']), L
    assert not A.query_selector(F + f'[data-iv="open"][data-id="{iid}"]'), 'facture payée retirée des factures ouvertes'
    A.select_option(F + 'select[data-iv="hwk"]', str(WK)); A.wait_for_timeout(500)
    if not A.query_selector(F + '.ivcard.on'): A.click(F + f'[data-iv="open"][data-id="{iid}"]'); A.wait_for_timeout(300)
    txt = A.inner_text(F); assert 'Payée le' in txt and not A.query_selector(F + '[data-iv="payf"]') and not A.query_selector(F + '[data-iv="adjf"]'), 'facture payée figée'
    # le document définitif ne change pas si les coordonnées ou les commissions changent ensuite
    A.evaluate("""()=>{const d=JSON.parse(localStorage.getItem('osgo-demo-db'));d.config.billing.tid='CHANGÉ';d.config.billing.legal='Autre société';d.restos.resX.comm=25;localStorage.setItem('osgo-demo-db',JSON.stringify(d))}""")
    # ---- vrais PDF (bibliothèques hébergées avec Speed), dans les trois langues ----
    PDFS = {}
    for lg, mark in [('fr', 'PAYÉE'), ('ar', 'مدفوعة'), ('en', 'PAID')]:
        A.evaluate(f"localStorage.setItem('osgo-lang','{lg}')"); A.reload(); A.wait_for_timeout(2200); A.click('[data-asec="billing"]'); A.wait_for_timeout(500)
        A.select_option(F + 'select[data-iv="hwk"]', str(WK)); A.wait_for_timeout(500)
        if not A.query_selector(F + '.ivcard.on'): A.click(F + f'[data-iv="open"][data-id="{iid}"]'); A.wait_for_timeout(300)
        with A.expect_download(timeout=30000) as dl: A.click(F + f'[data-iv="pdf"][data-id="{iid}"]')
        path = f'{PDFDIR}/facture-{lg}.pdf'; dl.value.save_as(path); PDFS[lg] = path
        P = A.evaluate("window.__lastInvPdf"); T = P['text']
        assert mark in T and inv['no'] in T and 'Chez Sami' in T and 'SY-2026-00451' in T and 'Speed Livraison SARL' in T and 'CHANGÉ' not in T, (lg, T[:400])
        assert inv['fp'] in T, 'empreinte imprimée'
        assert P['real'] == 1, ('une seule page', P.get('real'))
        WHO = {'fr': 'Speed verse au restaurant', 'ar': 'تدفع Speed للمطعم', 'en': 'Speed pays the restaurant'}[lg]; assert WHO in T, ('qui paie qui', lg)
        assert 'SC-778899' in T and ('$22.00' in T), ('référence et montant final en dollars', T[-500:])
        assert T.count('$') == 1, ('un seul montant en dollars', T.count('$'))
        for z in {'fr': ['Commissions en espèces antérieures', 'Anciennes demandes de retrait'], 'ar': ['عمولات نقدية سابقة'], 'en': ['Earlier cash commissions']}[lg]: assert z not in T, ('ligne à zéro masquée', z)
        with A.expect_download(timeout=30000) as dl2: A.click(F + f'[data-iv="stmt"][data-id="{iid}"]')
        dl2.value.save_as(f'{PDFDIR}/releve-{lg}.pdf'); P2 = A.evaluate("window.__lastInvPdf")
        assert P2['real'] == 1 and '201' in P2['text'] and '204' in P2['text'], ('relevé détaillé', P2.get('real'))
        if lg == 'fr':
            assert 'ne comprend pas 1 commande' in T, 'écart chiffre d’affaires / relevé expliqué sur la facture'
            assert 'dont 1 commande(s) directe(s) sans commission' in P2['text'] and 'Chiffre d’affaires de la facture' in P2['text'], 'écart expliqué dans le relevé'
        raw = open(path, 'rb').read(); assert raw[:5] == b'%PDF-' and len(raw) > 30000, (lg, len(raw))
        print('PDF', lg, dl.value.suggested_filename, len(raw), 'octets')
        if SH: A.evaluate("(h)=>{const d=document.createElement('div');d.id='pv';d.style.cssText='position:fixed;inset:0;z-index:99999;background:#888;overflow:auto';d.innerHTML=h;document.body.appendChild(d)}", A.evaluate("()=>window.__lastInvHtml")); A.screenshot(path=f'/tmp/inv-pdf-{lg}.png'); A.evaluate("document.getElementById('pv').remove()")
    A.evaluate("localStorage.setItem('osgo-lang','fr')")
    A.close()
    # ---------- Speed Store ----------
    R = ctx.new_page(); R.on('pageerror', lambda e: errs.append('store ' + str(e)[:200])); route(R)
    R.add_init_script("sessionStorage.setItem('osgo-demo-uid','resX');sessionStorage.setItem('osgo-demo-user','r@r.r')")
    R.goto('http://localhost:8766/?app=store'); R.wait_for_timeout(2500)
    O0 = json.dumps(db(R)['orders'], sort_keys=True)
    R.click('[data-t="r-fin"]'); R.wait_for_timeout(700)
    if SH: R.screenshot(path='/tmp/inv-store-fin.png', full_page=True)
    f = R.inner_text('#r-fin'); print(f[:400].replace('\n', ' | '))
    assert not R.query_selector('#wdamt') and 'Retirer vers Sham Cash' not in f, 'retrait supprimé'
    assert inv['no'] in f and 'Payée' in f, 'facture visible'
    for k in ['Solde actuel', 'Chiffre d’affaires', 'Commissions Speed', 'Encaissé en espèces', 'Encaissé électroniquement', 'Montant net', 'Prochain règlement', 'Mes factures', 'Demandes de retrait précédentes']: assert k in f, k
    with R.expect_download(timeout=30000) as dl: R.click(f'#r-fin [data-iv="pdf"][data-id="{iid}"]')
    dl.value.save_as(f'{PDFDIR}/facture-store-fr.pdf'); P = R.evaluate("window.__lastInvPdf")
    assert 'PAYÉE' in P['text'] and 'SC-778899' in P['text'] and 'Solde antérieur' in P['text'] and inv['fp'] in P['text'], P['text'][:300]
    assert open(f'{PDFDIR}/facture-store-fr.pdf', 'rb').read()[:5] == b'%PDF-' and P['real'] == 1
    with R.expect_download(timeout=30000) as dl: R.click(f'#r-fin [data-iv="stmt"][data-id="{iid}"]')
    dl.value.save_as(f'{PDFDIR}/releve-store-fr.pdf'); P = R.evaluate("window.__lastInvPdf"); assert P['real'] == 1 and 'Relevé détaillé' in P['text'], P['text'][:200]
    # centre de notifications
    R.click('#rbell'); R.wait_for_timeout(400); n = R.inner_text('#rnotif'); print(n.replace('\n', ' | ')[:700])
    if SH: R.screenshot(path='/tmp/inv-store-notif.png')
    assert 'Commande n° 206 annulée après remise au livreur' in n and 'Commande n° 206 remise au livreur' not in n, 'contradiction 206'
    assert 'Commande n° 207 refusée par le restaurant' in n and 'Commande n° 207 annulée' not in n, 'refus 207'
    assert n.count('Commande n° 208 remise au livreur') == 1, 'doublon 208'
    assert f'Facture {inv["no"]} payée — PDF définitif disponible' in n and f'Nouvelle facture {inv["no"]} disponible' in n, 'notifications facture'
    ids = R.eval_on_selector_all('#rnotif li', 'l => l.map(x => x.dataset.nid)'); assert len(ids) == len(set(ids)), 'doublons'
    assert 'non lue' in R.inner_text('#rnotif .sh-nc')
    first = ids[0]; R.click(f'#rnotif [data-sh="ndel"][data-nid="{first}"]'); R.wait_for_timeout(300)
    assert first not in R.eval_on_selector_all('#rnotif li', 'l => l.map(x => x.dataset.nid)')
    R.click('#rnotif [data-sh="nall"]'); R.wait_for_timeout(300)
    assert R.inner_text('#rnotif .sh-nc').strip() == 'Tout est lu' and not R.query_selector('#rbell em'), 'tout lu'
    R.once('dialog', lambda d: d.dismiss()); R.click('#rnotif [data-sh="ndelall"]'); R.wait_for_timeout(300); assert R.query_selector('#rnotif li'), 'annulation de la confirmation'
    R.once('dialog', lambda d: d.accept()); R.click('#rnotif [data-sh="ndelall"]'); R.wait_for_timeout(300); assert not R.query_selector('#rnotif li'), 'tout supprimé'
    R.reload(); R.wait_for_timeout(2200); R.click('#rbell'); R.wait_for_timeout(300); assert not R.query_selector('#rnotif li'), 'suppression conservée'
    assert json.dumps(db(R)['orders'], sort_keys=True) == O0 and len(db(R)['orders']) == 8, 'les commandes ne sont jamais touchées'
    R.close(); b.close()
print('errs', errs) if errs else print('OK tinv')
