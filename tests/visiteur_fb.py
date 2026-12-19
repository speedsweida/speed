# Vrai SDK Firebase sur les ÉMULATEURS (jamais la production) : un visiteur regarde les restaurants SANS créer de compte, puis s'inscrit au moment de
# commander ; sa commande part une seule fois, même si la réponse du serveur est perdue. Lancé par : firebase emulators:exec --only firestore,auth
import http.server, functools, json, os, re, subprocess, threading, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT, PJ = os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'osgo-soueida'; FS = f'http://127.0.0.1:8080/v1/projects/{PJ}/databases/(default)/documents'
class H(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        p = self.path.split('?')[0]
        if p.endswith('/sw.js'): b = b'//'
        elif p.endswith('/js/store.js'):   # seule différence avec le site : l'adresse de Firebase est celle des émulateurs
            s = open(ROOT + '/js/store.js', encoding='utf-8').read(); n = s.count('F.initializeFirestore(app, {'); assert n == 1 and s.count('const auth = A.getAuth(app);') == 1
            b = s.replace('F.initializeFirestore(app, {', "F.initializeFirestore(app, { host: '127.0.0.1:8080', ssl: false,").replace('const auth = A.getAuth(app);', "const auth = A.getAuth(app); A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });").encode()
        elif p.endswith('/js/config.js'):   # service Speed : le vrai code, en local (tests/pub_srv.mjs)
            b = open(ROOT + '/js/config.js', encoding='utf-8').read().replace("'https://api.speedsweida.com'", "'http://127.0.0.1:8791'").replace("sitekey: ''", "sitekey: 'cle-essai'").encode()
        else: return super().do_GET()
        self.send_response(200); self.send_header('Content-Type', 'application/javascript'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def log_message(self, *a): pass
node = subprocess.Popen(['node', os.path.join(ROOT, 'tests/pub_srv.mjs'), '8791', FS])
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8790), functools.partial(H, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
def req(m, u, b=None):
    r = urllib.request.Request(u, method=m, data=None if b is None else json.dumps(b).encode(), headers={'Authorization': 'Bearer owner', 'Content-Type': 'application/json'}); return json.loads(urllib.request.urlopen(r, timeout=20).read() or b'{}')
def enc(v): return {'booleanValue': v} if isinstance(v, bool) else {'integerValue': str(v)} if isinstance(v, int) else {'doubleValue': v} if isinstance(v, float) else {'arrayValue': {'values': [enc(x) for x in v]}} if isinstance(v, list) else {'mapValue': {'fields': {k: enc(x) for k, x in v.items()}}} if isinstance(v, dict) else {'stringValue': v}
def put(p, d): req('PATCH', f'{FS}/{p}', {'fields': {k: enc(v) for k, v in d.items()}})
def docs(c): return [(x['name'].split('/')[-1], x.get('fields', {})) for x in req('GET', f'{FS}/{c}?pageSize=100').get('documents', [])]
def accounts(): return req('POST', f'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/{PJ}/accounts:query', {}).get('userInfo', [])
put('restos/rX', {'name': 'Chez Sami', 'status': 'approved', 'open': True, 'at': 'soueida-centre', 'cui': 'grill', 'phone': '1', 'owner': 'Sami Prive', 'comm': 12, 'updatedAt': 1, 'menu': [{'id': 'm1', 'n': 'Shawarma', 'p': 2, 'av': True}]}); put('config/tarifs', {'comm': 15, 'rate': 134.5, 'cur': 'SYP', 'tb': 1, 'tk': .35, 'fb': .5, 'fk': .15})
bad = []
def ok(n, c, x=''):
    print('✓' if c else '✗', n, '' if c else x, flush=True)
    if not c: bad.append(n)
with sync_playwright() as p:
    b = p.chromium.launch(); cx = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', geolocation={'latitude': 32.7089, 'longitude': 36.5694}, permissions=['geolocation']); g = cx.new_page(); errs = []; g.on('pageerror', lambda e: errs.append(str(e)[:200])); log = []; g.on('console', lambda m: log.append(m.text[:200])); dlg = []; g.on('dialog', lambda d: (dlg.append(d.message), d.accept()))
    lose = {'n': 0}; seen = []
    def net(r):
        u = r.request.url
        if u.startswith('http://127.0.0.1:8080') and 'ACJETON' in (u + str(r.request.headers) + (r.request.post_data or '')): seen.append(1)
        if u.startswith('http://127.0.0.1:'): return r.continue_()
        if 'challenges.cloudflare.com' in u: return r.fulfill(content_type='application/javascript', body="window.turnstile={render:(e,o)=>{setTimeout(()=>o.callback('TS-OK'),50);return 1},remove(){}}")
        r.abort()
    g.route('**/*', net); g.goto('http://127.0.0.1:8790/?app=go'); g.wait_for_timeout(5000)
    g.click('[data-s="food"]'); g.wait_for_selector('[data-fr="rX"]', timeout=20000); ok('visiteur : le vrai restaurant est affiché', True); ok('visiteur : AUCUN compte Firebase créé', len(accounts()) == 0, accounts())
    ok('visiteur : aucune donnée fictive', 'Falafel d' not in g.inner_text('body') and not g.evaluate('!!window.__fsm'))
    n = json.loads(urllib.request.urlopen('http://127.0.0.1:8791/compte').read()); ok('liste venue du catalogue gardé (service Speed), pas de Firebase', n['hits'] >= 1 and n['reads'] >= 1, n)
    ok('le catalogue ne contient ni propriétaire ni commission', not re.search('Sami Prive|"comm"', urllib.request.urlopen('http://127.0.0.1:8791/pub/cat').read().decode().replace('"config"', '\n').split('\n')[0]))
    g.click('[data-fr="rX"]'); g.wait_for_timeout(900);
    put('restos/rX?updateMask.fieldPaths=menu&updateMask.fieldPaths=updatedAt', {'menu': [{'id': 'm1', 'n': 'Shawarma', 'p': 3, 'av': True}], 'updatedAt': int(time.time() * 1000)}); g.wait_for_timeout(2500)
    ok('prix changé pendant que le client regarde le menu : affiché tout de suite (fiche en direct)', re.search('403|404', re.sub(r'[^0-9]', '', g.inner_text('#v-client'))), g.inner_text('#v-client')[:400])
    g.click('[data-q="rX:m1"][data-d="1"]'); g.wait_for_timeout(400); g.click('[data-fc]'); g.wait_for_timeout(900); g.click('#csend', force=True); g.wait_for_timeout(1500)
    g.fill('#reg-client [data-au="id"]', '0991234567'); g.fill('#reg-client [data-au="pw"]', 'secret12'); 
    if g.query_selector('#reg-client [data-au="pw2"]'): g.fill('#reg-client [data-au="pw2"]', 'secret12')
    g.click('#reg-client [data-au="go"]'); g.wait_for_selector('#reg-client [data-r="fn"]', timeout=15000); ok('compte créé seulement à l’inscription (1)', len(accounts()) == 1, accounts())
    for k, v in {'fn': 'Lina', 'ln': 'K', 'ph': '0991234567', 'em': 'l@l.test'}.items():
        e = g.query_selector(f'#reg-client [data-r="{k}"]')
        if e and e.is_visible(): e.fill(v)
    for e in g.query_selector_all('#reg-client input[type=checkbox]'):
        if e.is_visible() and not e.is_checked(): e.check()
    g.click('#reg-client [data-r="go"]'); g.wait_for_timeout(9000)
    O = docs('orders'); A = accounts(); uid = A[0]['localId'] if A else ''
    ok('la commande commencée est partie toute seule, une fois', len(O) == 1, [O, g.inner_text('#v-client')[:500], dlg, log[-8:]]); ok('au nom du vrai compte', bool(O) and O[0][1]['cid']['stringValue'] == uid, O[:1]); ok('profil client enregistré', any(i == uid and f.get('role', {}).get('stringValue') == 'client' for i, f in docs('private')), docs('private'))
    ok('la commande s’affiche sans recharger la page (écoutes reprises)', 'Chez Sami' in g.inner_text('#c-list'), g.inner_text('#c-list')[:300]); ok('rien ne garde l’identifiant provisoire', 'v_' not in json.dumps([x for c in ('orders', 'private', 'contacts', 'dcodes') for x in docs(c)]).replace('rev_', ''), '')
    n = json.loads(urllib.request.urlopen('http://127.0.0.1:8791/compte').read()); ok('App Check : preuve vérifiée par le service, jeton joint aux demandes Firebase', n['ac'] >= 1 and bool(seen), [n, len(seen)])
    ok('commande au nouveau prix', bool(O) and float(list(O[0][1]['sub'].values())[0]) == 3.0, O[:1])
    # historique : complet, mais l'ancien n'est payé qu'une fois par jour
    now = int(time.time() * 1000); D36 = '0123456789abcdefghijklmnopqrstuvwxyz'
    def b36(n):
        s = ''
        while n: n, r = divmod(n, 36); s = D36[r] + s
        return s
    for i in range(60): at = now - (i + 1) * 86400000; put('orders/o' + b36(at) + 'aaaa', {'cid': 'x', 'pid': uid, 'status': 3, 'createdAt': at, 'service': 'taxi', 'from': 'soueida-centre', 'to': 'soueida-centre', 'total': 1})
    VIDE = 'http://127.0.0.1:8790/css/style.css'   # même site, sans l'appli : une seule connexion Firebase par page
    J = "async () => { const { createStore } = await import('/js/store.js?v=h'); const s = window.__hs = await createStore(); window.__H = []; s.hist('orders', [['pid', '==', s.uid]], d => { window.__H = d; }); }"
    g.goto(VIDE); g.evaluate(J); g.wait_for_timeout(5000); ok('historique : 60 commandes, rien de perdu', g.evaluate('__H.length') == 60 and g.evaluate('new Set(__H.map(x => x.id)).size') == 60, g.evaluate('__H.length'))
    old = 'orders/o' + b36(now - 41 * 86400000) + 'aaaa'; put(old + '?updateMask.fieldPaths=total', {'total': 77}); g.goto(VIDE); g.evaluate(J); g.wait_for_timeout(5000)
    ok('2e ouverture le même jour : toujours 60, l’ancien relu dans le téléphone (0 lecture)', g.evaluate('__H.length') == 60 and not g.evaluate('__H.some(x => x.total === 77)'), g.evaluate('__H.length'))
    g.evaluate("Object.keys(localStorage).filter(k => k.startsWith('speed-hist:')).forEach(k => localStorage.setItem(k, JSON.stringify({ cut: 1, n: 1 })))"); g.goto(VIDE); g.evaluate(J); g.wait_for_timeout(5000)
    ok('le lendemain : une correction faite sur une vieille commande arrive', g.evaluate('__H.some(x => x.total === 77)') and g.evaluate('__H.length') == 60)
    ok('aucune erreur', not errs, errs)
    b.close()
srv.shutdown(); node.terminate(); print('visiteur OK' if not bad else f'{len(bad)} ÉCHEC(S)'); raise SystemExit(1 if bad else 0)
