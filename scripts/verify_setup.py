# Vérification de l'installation (Actions → « Vérifier l'installation Speed »). Ne crée aucune commande, ne modifie
# aucune donnée métier. Seules écritures : 2 erreurs de TEST dans errlog (pour essayer le robot), puis leur classement « ignoré ».
#   python3 scripts/verify_setup.py avant   → règles, compte Robot, droits, écritures financières refusées, notification, essai du robot
#   python3 scripts/verify_setup.py apres   → résultat du robot sur les bugs de test, essai du retour arrière, nettoyage
import json, os, re, sys, time, urllib.request, urllib.error
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from robot_sync import http, val, enc, KEY, FS, EMAIL, PW, GH, REPO, ROOT

STEP = sys.argv[1] if len(sys.argv) > 1 else 'avant'
RULESV = re.findall(r"'([^']+)'", re.search(r'rulesv/\{v\}\s*\{\s*allow get: if v (?:==|in) ([^;]+);', open(f'{ROOT}/firestore.rules').read()).group(1))[-1]  # marqueur le plus récent (le dernier de la liste)
TEST_SIGS = ['testrobota', 'testrobotb']
res = []
def R(ok, what, detail=''): res.append((ok, what, detail)); print(('✅' if ok is True else '⚠️' if ok is None else '❌'), what, '—', detail, flush=True)
def raw(method, url, body=None, tok=None):
    h = {'Content-Type': 'application/json'}
    if tok: h['Authorization'] = 'Bearer ' + tok
    try:
        with urllib.request.urlopen(urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None, headers=h, method=method), timeout=30) as r: return r.status, r.read().decode()
    except urllib.error.HTTPError as e: return e.code, e.read().decode()[:200]
    except Exception as e: return 0, str(e)[:200]
def gh(method, path, body=None): return http(method, f'https://api.github.com/repos/{REPO}/{path}', body, gh=True)

a = http('POST', f'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={KEY}', {'email': EMAIL, 'password': PW, 'returnSecureToken': True}) if EMAIL and PW else None
tok, uid = (a or {}).get('idToken'), (a or {}).get('localId')
now = int(time.time() * 1000)

if STEP == 'avant':
    # 1. règles publiées
    c1, _ = raw('GET', f'{FS}/rulesv/{RULESV}?key={KEY}'); c0, _ = raw('GET', f'{FS}/rulesv/2026-12-09c?key={KEY}')
    R(c1 in (200, 404) and c0 == 403, f'Règles Firebase {RULESV} actives', f'marqueur actuel HTTP {c1} (attendu 404), ancien marqueur HTTP {c0} (attendu 403)')
    # 2. compte Robot et ses droits
    R(bool(tok), 'Connexion du compte Robot', 'OK' if tok else 'échec : secrets SPEED_BOT_EMAIL / SPEED_BOT_PASSWORD ?')
    if tok:
        me = http('GET', f'{FS}/admins/{uid}', None, tok)
        f = {k: val(v) for k, v in (me or {}).get('fields', {}).items()}
        perms = sorted(k for k, v in (f.get('perms') or {}).items() if v is True)
        R(f.get('role') != 'owner' and set(perms) <= {'tech', 'audit'} and 'tech' in perms and 'audit' in perms and f.get('active', True) is not False,
          'Droits du Robot limités', f"rôle {f.get('role')}, droits {', '.join(perms) or 'aucun'}")
        c, _ = raw('GET', f'{FS}/wallets?pageSize=1', None, tok); R(c == 200, 'Le Robot peut lire les soldes (sauvegarde)', f'HTTP {c}')
        # 3. écritures financières : chaque essai vise un document INEXISTANT avec la condition « doit exister » → aucun effet possible
        for c, body in [('wallets', {'bal': 1}), ('ledger', {'amt': 1}), ('cashset', {'amt': 1}), ('wd', {'status': 'done'}), ('orders', {'total': 1}), ('vouchers', {'amt': 1}), ('tx', {'amt': 1}), ('coupons', {'pct': 99})]:
            code, txt = raw('PATCH', f'{FS}/{c}/zz-verif-robot?currentDocument.exists=true&' + '&'.join('updateMask.fieldPaths=' + k for k in body), {'fields': {k: enc(v) for k, v in body.items()}}, tok)
            R(True if code == 403 else None if code == 404 else False, f'Écriture financière du Robot refusée ({c})', f'HTTP {code}' + (' (refus des règles)' if code == 403 else ' (document absent : sans effet)' if code == 404 else ' ' + txt[:80]))
        c, _ = raw('PATCH', f'{FS}/bugs/_verif?updateMask.fieldPaths=approve', {'fields': {'approve': enc(True)}}, tok)
        R(c == 403, 'Le Robot ne peut pas approuver une correction lui-même', f'HTTP {c}')
        # 4. erreurs de TEST pour essayer le robot (clairement marquées, application « test »)
        for s in TEST_SIGS:
            c, _ = raw('PATCH', f'{FS}/errlog/verif-{s}-{now}', {'fields': {k: enc(v) for k, v in {'app': 'test', 'v': 'verif', 'm': f'TEST de vérification du robot ({s[-1].upper()}) — erreur simulée, à ignorer', 'src': 'verify_setup.py', 'dev': 'GitHub Actions', 'os': 'test', 'role': 'test', 'sig': s, 'at': now}.items()}}, tok)
            R(c == 200, f'Erreur de test envoyée au Centre technique ({s})', f'HTTP {c}')
    # 5. notification
    t = os.environ.get('NTFY_TOPIC', '').strip()
    if t:
        try:
            r = urllib.request.urlopen(urllib.request.Request(f'https://ntfy.sh/{t}', data='🧪 Test Speed : si vous lisez ceci, les alertes arrivent bien sur votre téléphone.'.encode(), headers={'Title': 'Speed - test', 'Priority': 'high', 'Tags': 'test_tube'}), timeout=15); c = r.status
        except Exception as e: c = str(e)[:60]
        R(c == 200, 'Notification de test envoyée à ntfy', f'HTTP {c} — à confirmer sur le téléphone')
    else: R(False, 'Notification', 'secret NTFY_TOPIC absent')

if STEP == 'apres' and tok:
    for s in TEST_SIGS:
        b = http('GET', f'{FS}/bugs/{s}', None, tok)
        f = {k: val(v) for k, v in (b or {}).get('fields', {}).items()}
        R(bool(f), f'Bug de test détecté et regroupé par le robot ({s})', f"statut {f.get('status')}, ticket #{f.get('issueN')}, gravité {f.get('sev')}, correction {('PR #' + str(f.get('prn'))) if f.get('prn') else 'aucune'}, sensible={f.get('sensitive')}, approuvée={f.get('approve', False)}")
        if s == 'testrobota': R(f.get('sensitive') is False and f.get('status') != 'merged', 'Correction ordinaire reconnue comme non sensible', f"sensible={f.get('sensitive')}")
        if s == 'testrobotb': R(f.get('sensitive') is True and f.get('status') != 'merged', 'Correction touchant à l’argent reconnue sensible et NON publiée', f"sensible={f.get('sensitive')}, statut {f.get('status')}")
        # nettoyage
        http('PATCH', f'{FS}/bugs/{s}?updateMask.fieldPaths=status', {'fields': {'status': enc('ignored')}}, tok)
        if f.get('issueN'):
            gh('POST', f"issues/{f['issueN']}/comments", {'body': 'Ticket de TEST (vérification de l’installation) : fermé automatiquement.'}); gh('PATCH', f"issues/{f['issueN']}", {'state': 'closed'})
        if f.get('prn'): gh('PATCH', f"pulls/{f['prn']}", {'state': 'closed'})
    for br in ['robot/testrobota', 'robot/testrobotb', 'ci-debug']:
        c = http('DELETE', f'https://api.github.com/repos/{REPO}/git/refs/heads/{br}', gh=True)
        print('branche supprimée' if c is not None else 'branche absente', br)
    # essai du retour arrière : version publiée sur l'adresse de test, site en ligne inchangé
    def v(u):
        c, t = raw('GET', u + '/v.json?d=' + str(now))
        try: return json.loads(t).get('v')
        except Exception: return f'HTTP {c}'
    live, test = v('https://speedsweida.com'), v('https://essai-retour.speedsweida.pages.dev')
    want = os.environ.get('ROLLBACK_TO', '')
    R(test == want and live != want, 'Retour à la version précédente (essai sur adresse de test)', f'adresse de test = {test} (attendu {want}), site en ligne = {live} (inchangé)')

bad = [x for x in res if x[0] is False]
print(f"\nRÉSULTAT : {sum(1 for x in res if x[0] is True)} réussis, {sum(1 for x in res if x[0] is None)} à confirmer, {len(bad)} échecs")
sys.exit(1 if bad else 0)
