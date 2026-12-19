# Employés hors connexion : écran masqué quand les droits ne peuvent plus être vérifiés, retour normal dès la vérification, propriétaire non concerné ;
# droit retiré : accès coupé. Kit Firebase réel : en mode employé, aucune base n'est créée sur le téléphone et l'ancienne est effacée.
exec(open('/tmp/tbon.py').read().split('with sync_playwright')[0])
import os, json
SH = os.environ.get('SHOTS')
SEED = {'config': {'tarifs': {'comm': 15, 'rate': 110}}, 'admins': {'emp': {'role': 'staff', 'active': True, 'name': 'Emp', 'perms': {'finance': True, 'orders': True}}},
        'fleets': {'fl1': {'name': 'أسطول', 'status': 'approved', 'owner': 'نزار', 'vehicles': [], 'code': 'ABC123'}}, 'fleetx': {'fl1': {'share': 33, 'exp': [{'id': 'e', 'k': 0, 'amt': 777, 'at': 1}]}}, 'private': {'fl1': {'role': 'fleet', 'fleet': {'fn': 'n', 'ln': 'b', 'ph': '09'}}, 'fe': {'role': 'fstaff'}},
        'fstaff': {'fe': {'fleet': 'fl1', 'perms': ['accounts'], 'name': 'E'}}, 'orders': {'o1': {'no': '1', 'cid': 'c', 'pid': 'd', 'fleet': 'fl1', 'status': 3, 'service': 'taxi', 'total': 5, 'createdAt': 1, 'doneAt': 1}}}
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 800}, service_workers='block')
    g = c.new_page(); route(g); g.goto('http://localhost:8766/legal.html'); g.evaluate("d=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','ar')}", json.dumps(SEED))
    # ---- kit Firebase : mémoire vive seulement ----
    g.close(); g = c.new_page(); g.route('**/fbkit/**', lambda r: r.fulfill(path='js/vendor/firebase/' + r.request.url.split('/')[-1], content_type='application/javascript')); g.goto('http://localhost:8766/legal.html')  # sans le blocage du kit posé par les autres tests
    R = g.evaluate("""async () => { const V='/fbkit/', [{initializeApp}, F] = await Promise.all([import(V+'firebase-app.js'), import(V+'firebase-firestore.js')]); const names = async () => (await indexedDB.databases()).map(x => x.name).filter(n => /firestore/.test(n));
      const cfg = {apiKey:'x', projectId:'demo-p', appId:'a'}; const a1 = initializeApp(cfg, 'k'), d1 = F.initializeFirestore(a1, {localCache: F.persistentLocalCache({tabManager: F.persistentMultipleTabManager()})}); F.setDoc(F.doc(d1,'t/x'),{secret:1}).catch(()=>{}); await new Promise(r=>setTimeout(r,900)); const n1 = await names(); await F.terminate(d1);
      const M = await import('/js/rights.js'); const s0 = M.noStore(); localStorage.setItem('osgo-fstaff', JSON.stringify({fleet:'f',perms:['accounts']})); const s1 = M.noStore(); localStorage.removeItem('osgo-fstaff'); localStorage.setItem('osgo-staff', JSON.stringify({rid:'r',perms:['orders']})); const s2 = M.noStore(); localStorage.setItem('osgo-staff', JSON.stringify({rid:'r',perms:['stats']})); const s3 = M.noStore(); localStorage.removeItem('osgo-staff');
      const m0 = M.markStaff(true, true), s4 = M.noStore(), m1 = M.markStaff(true, false); M.markStaff(false); const s5 = M.noStore();
      const d2 = F.initializeFirestore(initializeApp(cfg, 'k'), {localCache: F.memoryLocalCache()}); let clr = 'ok'; await F.clearIndexedDbPersistence(d2).catch(e => { clr = e.code; }); F.setDoc(F.doc(d2,'t/y'),{secret:2}).catch(()=>{}); await new Promise(r=>setTimeout(r,900)); const n2 = await names(); await F.terminate(d2);
      const L = M.mustLock, m = 60e3; return { n1, n2, clr, flags: [s0,s1,s2,s3,m0,s4,m1,s5], lock: [L(true,0,9*m), L(false,0,2*m), L(false,0,4*m), L(true,0,0,3*m,4*m)] }; }""")
    print(R); assert len(R['n1']) >= 1 and R['n2'] == [] and R['clr'] == 'ok', 'copie locale'
    assert R['flags'] == [False, True, False, True, True, True, False, False] and R['lock'] == [False, False, True, True], R
    g.close()
    c2 = b.new_context(viewport={'width': 390, 'height': 800}, service_workers='block'); g = c2.new_page(); route(g); g.goto('http://localhost:8766/legal.html'); g.evaluate("d=>{localStorage.setItem('osgo-demo-db',d);localStorage.setItem('osgo-lang','ar');localStorage.setItem('osgo-fstaff',JSON.stringify({fleet:'fl1',perms:['accounts'],name:'E'}))}", json.dumps(SEED)); g.close()
    def app(uid, url, admin=False, cx=None):
        g = (cx or c).new_page(); g.on('pageerror', lambda e: errs.append(uid + ' ' + str(e)[:200])); route(g)
        g.add_init_script("window.__rightsLimit=1500;window.__demoOwner='boss';sessionStorage.setItem('osgo-demo-uid','%s');sessionStorage.setItem('osgo-demo-user','%s@t');%s" % (uid, uid, "sessionStorage.setItem('osgo-demo-admin','1');" if admin else ''))
        g.goto('http://localhost:8766/' + url); g.wait_for_timeout(2600); return g
    locked = lambda g: g.evaluate("!!document.getElementById('rlock') && getComputedStyle(document.querySelector('main,#v-admin,#v-fleet')).display==='none' || !!document.getElementById('rlock')")
    E = app('emp', '#gestion-be34863c', admin=True); O = app('boss', '#gestion-be34863c', admin=True)
    FE = app('fe', '?app=fleet', cx=c2)
    assert not locked(E) and not locked(O) and not locked(FE)
    c.set_offline(True); c2.set_offline(True)
    for g in (E, FE, O): g.bring_to_front(); g.wait_for_timeout(2600)
    for g in (E, FE): assert locked(g) and g.inner_text('body').strip().startswith('لا يمكن التحقق') and '777' not in g.inner_text('body'), g.inner_text('body')[:300]
    assert not locked(O), 'le propriétaire n’est pas concerné'
    if SH: E.bring_to_front(); E.screenshot(path=SH + '/rlock.png')
    E.bring_to_front(); E.click('#rlock button'); E.wait_for_timeout(400); assert locked(E), 'réessayer sans connexion : toujours masqué'
    c.set_offline(False); c2.set_offline(False)
    for g in (E, FE): g.bring_to_front(); g.wait_for_timeout(900); assert not locked(g), 'connexion revenue : écran rendu'
    # droit retiré par le propriétaire : la page de l'employé repart avec ses nouveaux droits
    n0 = E.evaluate("performance.timeOrigin"); O.evaluate("()=>{const k='osgo-demo-db',d=JSON.parse(localStorage.getItem(k));d.admins.emp.perms={orders:true};localStorage.setItem(k,JSON.stringify(d))}"); E.bring_to_front(); E.wait_for_timeout(3500)
    assert E.evaluate("performance.timeOrigin") != n0 and not E.query_selector('[data-asec="finance"]'), 'droit « Finances » retiré'
    print('erreurs', errs); assert not errs; print('TOUT OK trights'); b.close()
