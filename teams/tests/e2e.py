# Parcours complets de Speed Teams dans un vrai navigateur, à plusieurs personnes en même temps.
#   python3 teams/tests/e2e.py demo <site>   démonstration (données de l'appareil)
#   python3 teams/tests/e2e.py emu  <site>   vrai SDK Firebase + émulateurs Auth et Firestore + règles Speed réunies (lancé par GitHub Actions)
import io, json, os, re, struct, subprocess, sys, time, urllib.request, zipfile, zlib
from playwright.sync_api import sync_playwright
MODE, SITE = sys.argv[1], sys.argv[2]; EMU = MODE == 'emu'; ALONE = EMU and os.environ.get('ALONE') == '1'; HERE = os.path.dirname(os.path.abspath(__file__)); B = 'http://127.0.0.1:8791/'; PID = 'speed-teams-e2e'; OW = 'ownerE2Eteams0000000000000001'
srv = subprocess.Popen([sys.executable, HERE + '/serve.py', SITE, '8791', '0' if EMU else '1']); time.sleep(1); N = [0]; ERR = []
def ok(m, c, d=''):
    if not c: raise AssertionError(f'{m} {d}')
    N[0] += 1; print('✓', m, flush=True)
def rest(path, body=None, base='http://127.0.0.1:8080/v1/projects/%s/databases/(default)/documents/' % PID, method=None):
    r = urllib.request.Request(base + path, data=json.dumps(body).encode() if body is not None else None, headers={'Authorization': 'Bearer owner', 'Content-Type': 'application/json'}, method=method or ('POST' if body is not None else 'GET')); return json.load(urllib.request.urlopen(r))
def wf(g, x, timeout=15000):
    # attente sans eval : la politique de sécurité (CSP) du site l'interdit
    end = time.time() + timeout / 1000
    while time.time() < end:
        try:
            if g.evaluate('()=>!!(' + x + ')'): return
        except Exception as e:
            if 'context' not in str(e) and 'navigat' not in str(e): raise
        g.wait_for_timeout(60)
    raise AssertionError('délai dépassé : ' + x[:150])
fv = lambda o: {'fields': {k: {'booleanValue': v} if isinstance(v, bool) else {'integerValue': str(v)} if isinstance(v, int) else {'stringValue': v} for k, v in o.items()}}
def png(w=900, h=1200):
    raw = b''.join(b'\0' + bytes([(210 if (x // 60 + y // 60) % 2 else 235) if c != 2 else 225 for x in range(w) for c in range(3)]) for y in range(h)); c = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d)); return b'\x89PNG\r\n\x1a\n' + c(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + c(b'IDAT', zlib.compress(raw, 1)) + c(b'IEND', b'')
IMG = {'name': 'facture-recu.png', 'mimeType': 'image/png', 'buffer': png()}
def docx():
    b = io.BytesIO(); z = zipfile.ZipFile(b, 'w', zipfile.ZIP_DEFLATED); z.writestr('word/document.xml', '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>عقد تجريبي Speed</w:t></w:r></w:p></w:body></w:document>'); z.close(); return b.getvalue()
class U:
    def __init__(s, br, name, w=390, h=844):
        s.c = br.new_context(viewport={'width': w, 'height': h}, locale='ar', timezone_id='Asia/Damascus', accept_downloads=True, geolocation={'latitude': 32.709, 'longitude': 36.569}, permissions=['geolocation'], service_workers='block'); s.n = name
        if not EMU: import datetime; s.c.clock.install(time=datetime.datetime.combine((datetime.datetime.utcnow() + datetime.timedelta(hours=3)).date(), datetime.time(5, 0), datetime.timezone.utc))   # 8 h à Damas : la démonstration compte la journée en cours après 11 h, le contrôle ne dépend plus de l'heure
        if EMU: s.c.add_init_script('window.__EMU=1;window.__OWNER=%s' % json.dumps(OW))
        s.g = s.c.new_page(); s.g.set_default_timeout(15000); s.g.on('pageerror', lambda e: ERR.append(f'{name}: {e}')); s.g.on('console', lambda m: ERR.append(f'{name}: {m.text[:200]}') if 'Content Security' in m.text else (print('   ·', name, m.text[:160]) if m.type in ('warning', 'error') else None)); s.g.goto(B)
    def login(s, em, pw): s.g.fill('#em', em); s.g.fill('#pw', pw); s.g.click('#lg [type=submit]'); s.g.wait_for_selector('#pg .hm', timeout=30000); return s
    def demo(s, uid): s.g.click(f'[data-a=demo][data-v={uid}]'); s.g.wait_for_selector('#pg .hm'); return s
    def go(s, h):
        s.g.evaluate("h=>{document.querySelector('#pg').dataset.t='1';document.querySelector('#pg').innerHTML='<i id=old></i>';location.hash=h+'';}", h) if s.g.evaluate('location.hash.slice(1)') != h else s.g.evaluate("()=>{document.querySelector('#pg').innerHTML='<i id=old></i>'}") or s.g.evaluate("dispatchEvent(new HashChangeEvent('hashchange'))")
        wf(s.g, "!document.querySelector('#old') && !document.querySelector('#pg .skel')"); return s
    def a(s, act, v=None, scope=''): s.g.evaluate("document.querySelectorAll('#pg details,#sheet details').forEach(d=>d.open=true)"); s.g.locator(f'{scope} [data-a="{act}"]' + (f'[data-v="{v}"]' if v is not None else '')).first.click(); return s
    def f(s, **k):
        s.g.evaluate("document.querySelectorAll('#sheet details').forEach(d=>d.open=true)")
        for n, v in k.items():
            e = s.g.locator(f'#sheet [name="{n}"]')
            if isinstance(v, str) and e.count() > 1: s.g.locator(f'#sheet [name="{n}"][value="{v}"]').check(); continue
            if isinstance(v, bool): e.set_checked(v)
            elif isinstance(v, list):
                for x in v: s.g.locator(f'#sheet [name="{n}"][value="{x}"]').check()
            elif e.evaluate('e=>e.tagName') == 'SELECT': e.select_option(v)
            else: e.fill(v)
        return s
    def send(s, wait=True):
        s.g.click('#sheet form [type=submit]')
        if wait: wf(s.g, "!document.querySelector('#sheet').open||!document.querySelector('#sheet form')||document.querySelector('#sheet .err:not(:empty)')", timeout=30000); e = s.g.locator('#sheet .err:not(:empty)'); assert not (e.count() and s.g.evaluate("document.querySelector('#sheet').open&&!!document.querySelector('#sheet form')")), s.n + ' formulaire : ' + e.first.inner_text()
        s.g.wait_for_timeout(250); return s
    def refused(s): s.g.click('#sheet form [type=submit]'); e = s.g.wait_for_selector('#sheet .err:not(:empty)'); t = e.inner_text(); s.g.click('#sheet header [data-a=close]'); return t
    def file(s, F, v='files:file'):
        with s.g.expect_file_chooser() as fc: s.a('fAdd', v, '#sheet')
        fc.value.set_files(F); s.g.wait_for_selector('#sheet .fup li'); return s
    def pick(s, q): s.g.fill('#sheet [data-pick] [type=search]', q); s.g.locator('#sheet .pl button').first.click(); return s
    def txt(s, sel='#pg'): return s.g.inner_text(sel)
    def fresh(s): s.g.reload(); s.g.wait_for_selector('#pg .hm, #pg .stats, #pg .list, #pg .card, .login', timeout=30000); s.g.wait_for_timeout(300); return s
    def dl(s, act, v=None):
        with s.g.expect_download() as d: s.a(act, v)
        return open(d.value.path(), 'rb').read()
def run(p):
    br = p.chromium.launch(executable_path=os.environ.get('CHROME') or None); O = U(br, 'propriétaire', 1280, 900)
    if EMU:
        rest('accounts', {'localId': OW, 'email': 'maher@e2e.test', 'password': 'Owner-pass-1'}, 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/%s/' % PID); rest('admins/' + OW, fv({'role': 'owner', 'active': True}), method='PATCH')
        rest('restos/restoE2E', fv({'name': 'مطعم الأصالة', 'phone': '0933123456', 'status': 'pending', 'open': False}), method='PATCH'); rest('onb/restoE2E', fv({'uid': 'restoE2E', 'st': 'sent', 'curNo': 'SPD-1'}), method='PATCH')
        O.g.fill('#em', 'maher@e2e.test'); O.g.fill('#pw', 'faux'); O.g.click('#lg [type=submit]'); O.g.wait_for_selector('#lg .err:not(:empty)'); ok('mauvais mot de passe refusé', True); O.login('maher@e2e.test', 'Owner-pass-1'); ok('propriétaire : premier accès, fiche et espaces créés', True); acc = {}
        for nm, em, role in [('Rana', 'rana@e2e.test', 'director'), ('Samer', 'samer@e2e.test', 'employee'), ('Layla', 'layla@e2e.test', 'employee')]:
            O.go('team').a('uNew').f(name=nm, email=em, phone='0999', role=role).send(); pw = O.g.wait_for_selector('#npw').inner_text(); acc[nm] = (em, pw); O.g.click('#sheet [data-a=close]')
        ok('comptes directeur et employés créés', True); O.go('team').a('uNew').f(name='Double', email='samer@e2e.test'); ok('adresse déjà utilisée refusée', O.refused())
        D, A, L = [U(br, n, *((1280, 900) if n == 'Rana' else ())).login(*acc[n]) for n in ('Rana', 'Samer', 'Layla')]; IDS = {x['name']: x['id'] for x in O.g.evaluate("(async()=>{const m=await import('./'+[...document.scripts].find(s=>/app\\.js/.test(s.src)).getAttribute('src').replace('app.js','core.js'));return Object.values(m.X.users).map(u=>({id:u.id,name:u.name}))})()")}; sid, lid, did = IDS['Samer'], IDS['Layla'], IDS['Rana']
    else:
        # une seule base par navigateur en démonstration : chaque personne prend la main à tour de rôle dans le même navigateur
        class One(U):
            def __init__(s, uid, name): s.c, s.g, s.n, s.uid = O.c, O.g, name, uid
        def turn(x):
            O.g.evaluate("u=>localStorage.setItem('tm-demo',u)", x.uid); O.g.goto(B); O.g.reload(); O.g.wait_for_selector('#pg .hm'); return x
        O.demo('demo_owner'); O.uid = 'demo_owner'; D, A, L = One('demo_dir', 'Rana'), One('demo_e1', 'Samer'), One('demo_e2', 'Layla'); sid, lid, did = 'demo_e1', 'demo_e2', 'demo_dir'
    T = (lambda x: x) if EMU else turn
    # ---------- employé : journée, partenaire, doublon, activité, dépense ----------
    T(A); A.a('clock', 'start'); A.g.wait_for_selector('.hm.on'); ok('pointage : journée commencée', True); A.go('crm').a('pNew').f(name='مطعم الأصالة', phone='+963 933 123 456', resp='أبو سعيد', comm='12,5').send(); A.g.wait_for_selector('.ph'); pid = A.g.evaluate("location.hash.split('/')[1]"); t = A.txt(); ok('dossier créé avec commission et numéro', '12.5 %' in t and '933 123 456' in t, t[:200])
    T(L).go('crm').a('pNew').f(name='Autre nom', phone='٠٩٣٣ ١٢٣ ٤٥٦'); r = L.refused(); ok('doublon de numéro détecté (autre écriture)', 'الأصالة' in r, r); L.a('pNew').f(name='الاصاله', phone=''); r = L.refused(); ok('nom proche signalé', 'الأصالة' in r, r)
    ok('collègue : dossier invisible dans la liste', 'الأصالة' not in L.go('crm').txt()); L.go('crm/' + pid); ok('collègue : adresse directe refusée', 'الأصالة' not in L.txt() and L.g.locator('.empty').count() == 1)
    T(A).go('crm/' + pid).a('logAct'); A.f(type='visit', note='شرح العرض', res='موافقة مبدئية', loc=True).file(IMG).send(); t = A.go('crm/' + pid).txt(); ok('visite enregistrée avec note, résultat, photo et position', 'شرح العرض' in t and A.g.locator('.chip').count() >= 1 and A.g.locator('.ac a[href*=openstreetmap]').count() >= 1)
    A.a('pSt').f(st='signed').send(); t = A.go('work').txt(); ok('contrat signé compté une fois', A.g.locator('.stats .st:nth-child(5) b').inner_text() == '1', t[:300]); A.go('crm/' + pid).a('logAct').f(type='contract', note='encore').send(); ok('même contrat jamais compté deux fois', A.go('work').g.locator('.stats .st:nth-child(5) b').inner_text() == '1')
    A.go('exp').a('eNew').f(amt='25 000', note='تاكسي').file(IMG).send(); ok('dépense déclarée avec justificatif', '25,000' in A.go('exp').txt()); A.a('eNew'); A.f(amt='-5', note='x'); ok('montant négatif refusé', A.refused())
    # ---------- brouillon gardé ----------
    A.go('crm').a('pNew').f(name='مسودة محل', notes='نص طويل'); A.fresh(); A.go('crm').a('pNew'); ok('brouillon retrouvé après fermeture', A.g.input_value('#sheet [name=name]') == 'مسودة محل'); A.a('_nod'); ok('brouillon effacé sur demande', A.g.input_value('#sheet [name=name]') == ''); A.g.click('#sheet header [data-a=close]')
    # ---------- scanner, versions, archives, aperçu ----------
    A.go('docs').a('dNew')
    with A.g.expect_file_chooser() as fc: A.a('fAdd', 'files:scan', '#sheet')
    fc.value.set_files(IMG); A.g.wait_for_selector('.pgs img')
    with A.g.expect_file_chooser() as fc: A.a('scAdd')
    fc.value.set_files(IMG); wf(A.g, "document.querySelectorAll('.pgs img').length===2"); A.a('scOk'); A.g.wait_for_selector('#sheet .fup li'); A.send(); A.go('docs'); A.g.locator('#dl a:has-text("scan-")').first.click(); A.g.wait_for_selector('.ph'); fid = A.g.evaluate("location.hash.split('/')[1]"); A.a('fView'); A.g.wait_for_selector('#sheet iframe.pv'); b = A.dl('_dl'); ok('scan de 2 pages en PDF, aperçu et téléchargement', b[:5] == b'%PDF-' and b.count(b'/Type/Page/') == 2, b[:20]); A.g.click('#sheet header [data-a=close]')
    with A.g.expect_file_chooser() as fc: A.a('dVer')
    fc.value.set_files({'name': 'عقد.docx', 'mimeType': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'buffer': docx()}); A.g.wait_for_selector('#pg .list li:nth-child(2)', timeout=20000); A.a('fView', fid); A.g.wait_for_selector('#sheet .doc'); ok('nouvelle version Word, aperçu du texte', 'عقد تجريبي' in A.txt('#sheet')); A.g.click('#sheet header [data-a=close]'); A.a('dBack'); A.a('_yes'); A.g.wait_for_selector('#pg .list li:nth-child(3)'); A.a('fView', fid); A.g.wait_for_selector('#sheet iframe.pv'); ok('ancienne version rétablie, les 3 lignes restent', True); A.g.click('#sheet header [data-a=close]')
    A.a('dArch'); A.g.wait_for_timeout(700); ok('employé : aucun bouton de suppression définitive', A.go('docs/' + fid).g.locator('[data-a=dDel]').count() == 0); A.a('dArch'); A.g.wait_for_timeout(700); ok('document archivé puis restauré', A.go('docs/' + fid).g.locator('[data-a=dVer]').count() == 1); A.go('docs'); A.g.fill('#dq', 'عقد'); A.g.wait_for_timeout(900); A.g.fill('#dq', 'scan'); A.g.wait_for_timeout(900); ok('recherche de document', A.g.locator('#dl li a').count() >= 1)
    T(L).go('docs/' + fid); ok('collègue : document fermé', 'scan-' not in L.txt())
    # ---------- rapport ----------
    day = T(A).g.evaluate("new Date(Date.now()+10800000).toISOString().slice(0,10)"); A.go('rep/new/' + day); t = A.txt(); ok('résumé préparé tout seul', 'شرح العرض' in t and '25,000' in t, t[:300]); A.a('rWrite'); ok('rapport prérempli', 'الأصالة' in A.g.input_value('#sheet [name=work]')); A.f(next='زيارة محلين', ideas='منشورات').send(); A.g.wait_for_selector('[data-a=rPdf]'); b = A.dl('rPdf'); ok('rapport PDF', b[:5] == b'%PDF-' and len(b) > 5000); b = A.dl('rXls'); ok('rapport Excel', 'xl/workbook.xml' in zipfile.ZipFile(io.BytesIO(b)).namelist())
    # ---------- direction ----------
    T(D); D.g.wait_for_timeout(500); D.go('rep').a('rTab', 'in'); D.g.wait_for_timeout(700); D.g.locator(f'a[href="#rep/{sid}_d{day}"]').click(); D.g.wait_for_selector('[data-a=rFix]'); D.a('rFix'); D.g.fill('#askr', 'أضف عدد الزيارات'); D.a('_yes'); D.g.wait_for_selector('.cm'); ok('direction : correction demandée', True)
    T(A).go('rep/new/' + day); ok('employé : voit la correction', 'أضف عدد الزيارات' in A.txt()); A.a('rWrite').f(goals='1/30').send()
    T(D).go(f'rep/{sid}_d{day}'); D.a('rOk'); D.g.wait_for_selector('[data-a=rOpen]'); ok('direction : rapport accepté', True); D.g.wait_for_timeout(1500); T(A).go('work'); ok('journée verrouillée', A.g.locator('[data-a=clock]').count() == 0 and A.g.locator('[data-a=hours]').count() == 0)
    T(D).go('exp').a('eTab', 'wait'); D.g.wait_for_timeout(700); D.g.locator('li:has-text("25,000") [data-a=eOk]').click(); D.g.wait_for_timeout(1500); T(A).go('exp'); ok('dépense validée, visible par l’employé', A.g.locator('.tag.s-active').count() >= 1)
    due = D.g.evaluate("new Date(Date.now()+10800000+86400000).toISOString().slice(0,16)"); T(D).go('tasks').a('tNew').f(title='زيارة 3 مطاعم', to=[sid], prio='3', w='other', due=due, rec='week').send(); D.go('tasks').a('tTab', 'goals'); D.g.wait_for_timeout(400); D.a('gNew').f(title='30 مطعماً', kind='resto', target='30').send(); D.go('tasks'); D.g.wait_for_timeout(300); t = D.txt(); ok('objectif : contrat déjà compté', '30 مطعماً' in t and re.search(r'[1-9]\d* / 30', t), t[:400]); D.a('tTab', 'mine')
    if EMU: wf(A.g, "[...document.querySelectorAll('.bell .dot')].some(e=>!e.hidden)"); ok('alerte reçue en direct par l’employé', True)
    T(A).go('tasks'); A.g.locator('a:has-text("زيارة 3 مطاعم")').first.click(); A.g.wait_for_selector('[data-a=tPct]'); tid = A.g.evaluate("location.hash.split('/')[1]"); A.a('tPct', tid + ':50'); A.g.wait_for_timeout(900); A.a('tPct', tid + ':100'); A.g.wait_for_timeout(900); t = A.go('tasks').txt(); ok('mission répétée : la suivante est créée', 'زيارة 3 مطاعم' in t); ok('mission : sans droit, pas de création', A.g.locator('[data-a=tNew]').count() == 0)
    T(D).go('stats'); D.g.wait_for_selector('.tblw'); t = D.txt(); ok('tableau de bord : employé et contrat visibles', ('Samer' if EMU else 'سامر') in t); b = D.dl('hPdf'); ok('tableau de bord PDF', b[:5] == b'%PDF-'); b = D.dl('hXls'); ok('tableau de bord Excel (3 feuilles)', sum('worksheets/' in n for n in zipfile.ZipFile(io.BytesIO(b)).namelist()) == 3); D.g.select_option('[data-k=uid]', lid); D.g.wait_for_timeout(700); ok('filtre par employé', D.g.locator('.tblw tbody tr').count() <= 1)
    for per in 'dmx': D.a('hPer', per); D.g.wait_for_timeout(500); assert D.g.locator('.stats').count()
    ok('filtres de période', True)
    # ---------- lien avec un compte Speed ----------
    if ALONE: ok('projet séparé : aucun accès proposé aux comptes Speed', O.go('crm/' + pid).g.locator('[data-a=spFind]').count() == 0)
    elif EMU:
        O.go('crm/' + pid).a('spFind'); O.g.locator('[data-a=spSet]').first.click(); O.g.wait_for_selector('[data-a=spRef]'); t = O.txt(); ok('compte Speed retrouvé par téléphone et relié', 'SPD-1' in t, t[:600]); ok('compte non activé par Speed Admin : dossier pas « actif »', O.g.locator('.ph .tag.s-active').count() == 0)
        rest('restos/restoE2E?updateMask.fieldPaths=status', fv({'status': 'approved'}), method='PATCH'); O.a('spRef'); O.g.wait_for_selector('.ph .tag.s-active'); ok('activé dans Speed Admin → partenaire actif', True); ok('compte Speed jamais modifié par Speed Teams', rest('restos/restoE2E')['fields'].keys() == {'name', 'phone', 'status', 'open'} or set(rest('restos/restoE2E')['fields']) == {'name', 'phone', 'status', 'open'})
    # ---------- messages ----------
    T(A).go('chat').a('cDm'); A.a('cDmGo', did); A.g.wait_for_selector('#ct'); cid = A.g.evaluate("location.hash.split('/')[1]"); A.g.fill('#ct', 'مرحباً رنا'); A.g.click('#cf [type=submit]'); A.g.wait_for_selector('.ms.me'); wf(A.g, "!document.querySelector('#ct').value"); A.g.wait_for_timeout(300); T(D).go('chat/' + cid); D.g.wait_for_selector('.ms:has-text("مرحباً رنا")'); ok('message privé reçu', True)
    if EMU: A.g.wait_for_timeout(500); wf(A.g, "/مقروءة/.test(document.querySelector('.ms.me').innerText)", timeout=30000); ok('confirmation de lecture', True); D.g.fill('#ct', 'أهلاً'); D.g.click('#cf [type=submit]'); A.g.wait_for_selector('.ms:has-text("أهلاً")'); ok('réponse reçue en direct', True)
    if EMU:
        D.go('chat').a('cGr'); D.f(name='فريق الاختبار', mem=[sid, lid]).send(); D.g.wait_for_selector('#ct'); gid = D.g.evaluate("location.hash.split('/')[1]")
        for u, m in ((A, 'رسالة أولى'), (L, 'رسالة ثانية'), (A, 'رسالة ثالثة')): u.go('chat/' + gid); u.g.fill('#ct', m); u.g.click('#cf [type=submit]'); wf(u.g, "!document.querySelector('#ct').value")
        D.go('home'); D.go('chat/' + gid); D.g.wait_for_selector('.ms:has-text("رسالة ثالثة")'); ok('groupe : plusieurs personnes écrivent à la suite', D.g.locator('.ms:has-text("رسالة")').count() == 3)
    T(L).go('chat/' + cid); ok('message privé fermé aux autres', 'مرحباً' not in L.txt()); L.go('chat/annonces'); ok('annonces : lecture seule pour l’employé', L.g.locator('#ct').count() == 0)
    T(D).go('chat/annonces'); D.g.fill('#ct', 'اجتماع غداً'); D.g.click('#cf [type=submit]'); D.g.wait_for_selector('.ms.me:has-text("اجتماع غداً")'); wf(D.g, "!document.querySelector('#ct').value"); D.g.wait_for_timeout(300); T(L).go('chat/annonces'); L.g.wait_for_selector('.ms:has-text("اجتماع غداً")'); ok('annonce officielle lue par l’équipe', True)
    T(D).go('cal').a('evNew').f(title='اجتماع', mem=[sid]).send(); ok('calendrier : événement partagé', 'اجتماع' in T(A).go('cal').txt()); ok('calendrier : privé pour les autres', 'اجتماع' not in T(L).go('cal').txt())
    # ---------- hors connexion ----------
    if EMU:
        L.go('work'); L.c.set_offline(True); L.g.wait_for_selector('#net.off'); L.a('logAct', 'visit').f(note='زيارة بدون إنترنت').send(); L.g.wait_for_selector('#net.off:has-text("1")'); ok('sans réseau : saisie gardée et annoncée', True); assert 'بدون إنترنت' not in O.go('team/' + lid).txt(); L.c.set_offline(False); wf(L.g, "!document.querySelector('#net').className", timeout=60000); O.g.wait_for_timeout(500); O.a and O.g.evaluate("location.reload()"); O.g.wait_for_selector('#pg .tln'); ok('retour du réseau : envoyée seule, visible par la direction', 'زيارة بدون إنترنت' in O.txt())
    # ---------- parcours simple : visite en 3 gestes, fin de journée, validation en un seul endroit ----------
    T(L).go('home'); n0 = None
    if L.g.locator('[data-a=clock]').count(): L.a('clock', 'start'); L.g.wait_for_selector('.hm.on')
    L.a('visit'); L.g.fill('#sheet [data-pick] [type=search]', 'الأصالة'); L.g.wait_for_timeout(500); L.f(out='interested'); r = L.refused(); ok('visite : lieu déjà suivi par un collègue signalé', 'الأصالة' in r, r)
    L.a('visit'); L.g.fill('#sheet [data-pick] [type=search]', 'محل الورد الجديد'); L.g.wait_for_timeout(500); L.f(kind='shop', out='signed', note='اتفقنا').send(); t = L.go('crm').txt(); ok('visite d’un nouveau lieu : dossier créé tout seul', 'محل الورد الجديد' in t and 'عقد موقّع' in t, t[:300])
    ok('visite, nouveau lieu et contrat comptés', int(L.go('work').g.locator('.stats .st:nth-child(5) b').inner_text()) >= 1 and 'محل الورد الجديد' in L.txt()); L.go('home').a('visit'); L.pick('الورد').f(out='interested', note='متابعة').send(); L.go('crm'); L.g.locator('#pl a:has-text("الورد")').click(); L.g.wait_for_selector('.ph'); ok('contrat signé jamais rétrogradé par une nouvelle visite', L.g.locator('.ph .tag.s-signed').count() == 1)
    L.go('home').a('endDay'); L.f(next='زيارة محلين').send(); L.go('home'); ok('fin de journée : heures arrêtées', L.g.locator('.hm.on').count() == 0); ok('rapport du jour envoyé tout seul', 'محل الورد الجديد' in L.go('rep/' + lid + '_d' + day).txt())
    T(D); D.g.wait_for_timeout(800); D.go('ok'); D.g.locator(f'[data-a=rOk][data-v="{lid}_d{day}"]').click(); D.g.wait_for_timeout(1500); ok('direction : rapport accepté depuis « à valider »', D.go('ok').g.locator(f'[data-v="{lid}_d{day}"]').count() == 0); t = D.go('team/' + lid).txt(); ok('journée de l’employé heure par heure', 'محل الورد الجديد' in t and D.g.locator('.tln time').count() >= 2)
    T(L); L.g.wait_for_timeout(300); L.go('home').a('visit'); L.pick('الورد').f(out='time'); ok('journée acceptée : plus de saisie', 'مقفل' in L.refused())
    # ---------- jour et nuit ----------
    L.g.emulate_media(color_scheme='light'); L.go('set').a('themeS', 'dark'); bg = lambda: L.g.evaluate('getComputedStyle(document.body).backgroundColor'); ok('mode nuit', bg() == 'rgb(11, 18, 36)', bg()); L.fresh(); ok('mode nuit gardé après fermeture', bg() == 'rgb(11, 18, 36)'); L.go('set').a('themeS', 'auto'); ok('automatique : suit le téléphone', bg() == 'rgb(243, 247, 253)'); L.g.emulate_media(color_scheme='dark'); L.g.wait_for_timeout(200); ok('automatique : passe en nuit avec le téléphone', bg() == 'rgb(11, 18, 36)'); L.a('themeS', 'light'); ok('mode jour forcé', bg() == 'rgb(243, 247, 253)')
    # ---------- droits, journal, suspension ----------
    T(L); ok('employé : pas de tableau de bord ni de journal', L.go('home').g.locator('[data-v=stats],.sq').count() == 0 and L.go('stats').g.locator('.tblw tbody tr').count() <= 1 and 'سجل' not in L.go('set').txt()); L.go('set/audit'); ok('employé : adresse du journal sans effet', L.g.locator('[data-a-change=auD]').count() == 0)
    T(O).go('set/audit'); t = O.txt(); ok('journal du propriétaire complet', all(x in t for x in ['إنشاء ملف شريك', 'قبول تقرير', 'قبول مصروف', 'إرسال تقرير']), t[:500]); O.go('set').a('sConf').f(eur='15000').send(); O.go('exp').a('eTab', 'all')
    O.g.wait_for_timeout(600); t = O.txt(); ok('montants en livres et en euros', 'ل.س' in t and '€' in t, t[:300]); O.go('team/' + lid).a('uOff', lid); O.a('_yes'); O.g.wait_for_timeout(1200)
    if EMU: L.g.goto(B); L.g.reload(); L.g.wait_for_selector('#lg', timeout=30000); ok('employé suspendu : accès coupé', True)
    else: O.g.evaluate("localStorage.setItem('tm-demo','demo_e2')"); O.g.goto(B); O.g.reload(); O.g.wait_for_selector('.demo'); ok('employé suspendu : accès coupé', O.g.locator('[data-v=demo_e2]').count() == 0); turn(O)
    b = None; O.go('set').a('sBk')
    with O.g.expect_download(timeout=60000) as dd: O.a('_yes')
    J = json.load(open(dd.value.path())); ok('sauvegarde complète : fiches et contenu des documents', len(J['tmPartners']) >= 1 and len(J['files']) >= 3 and len(J['tmAudit']) >= 8); print('   lectures / écritures (propriétaire, toute la session) :', re.search(r'(\d+) قراءة، (\d+)', O.go('set').txt()).groups())
    open('/tmp/teams-backup.json', 'w').write(json.dumps(J))
    # ---------- 3 langues, écrans, débordements ----------
    for lg, d in [('fr', 'ltr'), ('en', 'ltr'), ('ar', 'rtl')]:
        O.go('set').a('lang', lg); O.g.wait_for_timeout(300); assert O.g.evaluate('document.documentElement.dir') == d
        for w in (320, 390, 768, 1280):
            O.g.set_viewport_size({'width': w, 'height': 800})
            for h in ['home', 'ok', 'stats', 'work', 'tasks', 'crm', 'crm/' + pid, 'docs', 'rep', 'exp', 'cal', 'chat', 'team', 'team/' + sid, 'set']:
                O.go(h); sw = O.g.evaluate('document.documentElement.scrollWidth'); assert 'function' not in O.txt('.top') and 'undefined' not in O.txt('.main'), h; assert sw <= w, f'débordement {lg} {w}px {h} : {sw}'; m = O.g.evaluate('[...(window.__miss||[])]'); assert not m, m
                if lg != 'ar': x = re.sub(r'العربية', '', O.txt('#pg .b') if O.g.locator('#pg .b').count() else ''); assert not re.search('[\u0600-\u06ff]', x), (lg, h, x)
    ok('3 langues × 4 tailles × 15 écrans : aucun débordement, aucun texte manquant', True); ok('aucune erreur JavaScript ni blocage de sécurité', not ERR, ERR[:5]); br.close()
with sync_playwright() as p:
    try: run(p); print(f'\n{N[0]} parcours réussis ({MODE})')
    finally: srv.terminate()
