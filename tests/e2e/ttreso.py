# Trésorerie et dépenses (Speed Admin) : apports en capital / avances, dépenses avec justificatif, remboursement plafonné,
# annulation motivée (pas de suppression), totaux, filtres, exports Excel et PDF, aucune incidence sur les soldes des chauffeurs/restaurants.
exec(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'ui.py')).read().split('W=int(')[0])
import zipfile, io
from PIL import Image
Image.new('RGB', (60, 40), (200, 30, 30)).save('/tmp/recu.png')
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1280,'height':900}, service_workers='block', accept_downloads=True); errs=[]
    s0=ctx.new_page(); route(s0); s0.goto('http://localhost:8766/legal.html'); s0.evaluate("(d)=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','fr')}", json.dumps(seed)); s0.close()
    A=ctx.new_page(); A.on('pageerror',lambda e:errs.append(str(e)[:200])); route(A); A.add_init_script("sessionStorage.setItem('osgo-demo-admin','1')"); A.goto('http://localhost:8766/#gestion-be34863c'); A.wait_for_timeout(2500)
    W0=json.dumps(db(A).get('wallets'), sort_keys=True)
    A.click('[data-asec="treso"]'); A.wait_for_timeout(500)
    assert 'Trésorerie et dépenses' in A.inner_text('#ahead h2')
    F='#as-treso '
    def op(kind, amt, cur, rate=None, desc='', proof=None, expect_err=None):
        A.click(F+f'[data-trk="{kind}"]'); A.wait_for_timeout(200)
        A.select_option(F+'[data-tv="cur"]', cur); A.wait_for_timeout(200)
        A.fill(F+'[data-tv="amt"]', str(amt))
        if rate is not None: A.fill(F+'[data-tv="rate"]', str(rate))
        A.fill(F+'[data-tv="desc"]', desc)
        if kind=='exp' and cur=='SYP': A.select_option(F+'[data-tv="cat"]', 'fuel')
        if proof: A.set_input_files(F+'[data-tv="proof"]', proof); A.wait_for_timeout(300)
        n=len(db(A).get('treso',{})); A.click(F+'[data-tr="save"]'); A.wait_for_timeout(900)
        err=A.inner_text(F+'.err')
        if expect_err: assert expect_err in err and len(db(A).get('treso',{}))==n, ('erreur attendue', err)
        else: assert not err and len(db(A).get('treso',{}))==n+1, ('échec enregistrement', kind, err)
    op('cap', 1000, 'EUR', 1.1, 'Apport initial')
    op('adv', 500, 'USD', None, 'Avance pour lancer la pub')
    op('exp', 100, 'EUR', 1.1, 'Affiches', '/tmp/recu.png')
    op('exp', 1500000, 'SYP', 13000, 'Carburant livreurs')
    op('rep', 600, 'USD', None, 'Trop', expect_err='dépasse')
    op('rep', 200, 'USD', None, 'Remboursement partiel')
    T=db(A)['treso']; P=db(A).get('tresoproof',{})
    kinds=sorted(v['kind'] for v in T.values()); print('kinds', kinds)
    assert kinds==['adv','cap','exp','exp','rep'], kinds
    e=[ (k,v) for k,v in T.items() if v['kind']=='exp' and v['cur']=='EUR'][0]
    assert e[1]['usd']==110 and e[1]['proof'] is True and e[0] in P and P[e[0]]['d'].startswith('data:image/jpeg'), 'justificatif'
    s=[v for v in T.values() if v['cur']=='SYP'][0]; assert abs(s['usd']-115.38)<0.01 and s['pay']=='cash' and s['cat']=='fuel', s
    # annulation motivée de la dépense en euros
    A.once('dialog', lambda d: d.accept('Doublon de saisie'))
    A.click(F+f'tr[data-trid="{e[0]}"] [data-tr="void"]'); A.wait_for_timeout(900)
    T=db(A)['treso']; v=T.get('void_'+e[0]); assert v and v['kind']=='void' and v['why']=='Doublon de saisie' and e[0] in T, 'annulation'
    A.click(F+'[data-trp="all"]'); A.wait_for_timeout(400)
    txt=A.inner_text('#as-treso').replace('\u202f',' ').replace('\xa0',' '); print(txt[:900].replace('\n',' | '))
    for want in ['1 600,00 $', '1 284,62 $', '300,00 $', '115,38 $']: assert want in txt, ('total manquant', want)
    assert 'Annulée' in txt and 'Doublon de saisie' in txt
    assert not A.query_selector(F+'[data-tr="delete"]'), 'pas de suppression'
    # filtres
    A.select_option(F+'[data-trx="fc"]', 'SYP'); A.wait_for_timeout(300); rows=A.query_selector_all(F+'table.trh tbody tr'); assert len(rows)==1, len(rows)
    A.select_option(F+'[data-trx="fc"]', ''); A.wait_for_timeout(200)
    A.click(F+'[data-trp="cust"]'); A.wait_for_timeout(200); A.fill(F+'[data-trf="from"]','2000-01-01'); A.dispatch_event(F+'[data-trf="from"]','change'); A.wait_for_timeout(200)
    A.fill(F+'[data-trf="to"]','2000-12-31'); A.dispatch_event(F+'[data-trf="to"]','change'); A.wait_for_timeout(300)
    assert 'Aucune opération' in A.inner_text('#as-treso'), 'filtre période'
    A.click(F+'[data-trp="all"]'); A.wait_for_timeout(300)
    # Excel
    with A.expect_download() as dl: A.click(F+'[data-tr="xls"]')
    path='/tmp/treso-export.xlsx'; dl.value.save_as(path); z=zipfile.ZipFile(path); names=z.namelist(); print('xlsx', dl.value.suggested_filename, names)
    sh=z.read('xl/worksheets/sheet2.xml').decode(); assert 'Apport en capital' in sh and 'Doublon de saisie' in sh and 'Avance remboursable' in sh
    try:
        import openpyxl; wb=openpyxl.load_workbook(path); ws=wb.worksheets[1]; print('excel rows', ws.max_row, [c.value for c in ws[1]][:5]); assert ws.max_row==1+6, ws.max_row; cats=[r[2] for r in ws.iter_rows(min_row=2, values_only=True)]; print('cats', cats); assert 'Transport / carburant' in cats and 'Capital' in cats
        print('synthese', [[c.value for c in r] for r in wb.worksheets[0].iter_rows(min_row=1, max_row=8)])
    except ImportError: print('openpyxl absent : contrôle zip seulement')
    # PDF (impression)
    A.click(F+'[data-tr="pdf"]'); A.wait_for_timeout(600)
    fr=A.query_selector('iframe.trprint'); assert fr, 'pdf'; ptxt=fr.content_frame().inner_text('body'); assert 'Rapport de trésorerie' in ptxt and 'Doublon' in ptxt
    # séparation : les soldes des chauffeurs / restaurants / clients ne bougent pas
    assert json.dumps(db(A).get('wallets'), sort_keys=True)==W0, 'soldes modifiés !'
    A.screenshot(path='/tmp/treso.png', full_page=True)
    # arabe (RTL)
    A.evaluate("localStorage.setItem('osgo-lang','ar')"); A.reload(); A.wait_for_timeout(2500); A.click('[data-asec="treso"]'); A.wait_for_timeout(500)
    assert 'الخزينة' in A.inner_text('#as-treso'); A.screenshot(path='/tmp/treso-ar.png', full_page=True)
    print('errors', errs); assert not errs, errs; b.close()
