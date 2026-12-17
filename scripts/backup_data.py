# Sauvegarde quotidienne CHIFFRÉE des données Speed : comptes, soldes, commandes, trésorerie, contrats (et tout le reste avec BACKUP_ALL=1).
# Lecture seule avec le compte « Robot » (droits « tech » + « audit », aucun droit « finance » : il ne peut rien modifier).
# Le fichier est chiffré (AES-256) avec la clé SPEED_BACKUP_KEY que seul le propriétaire connaît : sans elle, le fichier
# conservé dans GitHub est illisible. Sans clé configurée, rien n'est sauvegardé (jamais de fichier en clair).
# Format 2 : chaque valeur garde son type exact (5 et 5,0 sont distincts) + une empreinte par collection, vérifiée à la restauration.
# Une lecture refusée ou interrompue sur une collection importante fait ÉCHOUER l'exécution : un résultat vert = sauvegarde complète.
# Coût Firebase : une lecture par document sauvegardé (voir le rapport en fin d'exécution).
import gzip, hashlib, json, os, subprocess, sys, time, urllib.error, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from robot_sync import http, val, KEY, FS, EMAIL, PW

BK = os.environ.get('SPEED_BACKUP_KEY', '')
ALL = os.environ.get('BACKUP_ALL') == '1'   # avant une publication : toute la base, tout l'historique ; le moindre manque fait échouer l'exécution
if len(BK) < 20: print('::warning::Clé SPEED_BACKUP_KEY absente ou trop courte (20 caractères minimum) : sauvegarde non faite.'); sys.exit(1 if ALL else 0)
T = os.environ.get('SPEED_TEST_BASE', '')  # essais : base locale (émulateur) seulement
if T:
    if not T.startswith(('http://127.0.0.1:', 'http://localhost:')): sys.exit('SPEED_TEST_BASE : adresse locale seulement')
    FS, tok = T, os.environ.get('SPEED_TEST_TOKEN', '')
else:
    if not (EMAIL and PW): print('::warning::Compte Robot non configuré : sauvegarde non faite.'); sys.exit(1 if ALL else 0)
    a = http('POST', f'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={KEY}', {'email': EMAIL, 'password': PW, 'returnSecureToken': True})
    if not a: sys.exit('connexion du robot impossible')
    tok = a['idToken']
now = int(time.time() * 1000)
FULL = time.gmtime().tm_wday == 6          # dimanche : 35 jours de commandes et d'opérations ; sinon les 8 derniers jours
# 8 jours (et non 3) : une semaine de facturation entière + 1 jour, pour pouvoir recalculer la facture de la semaine en cours après une restauration
DAYS = 35 if FULL or os.environ.get('BACKUP_FULL') == '1' else 8

# importantes : comptes, argent, contrats (échec si une seule est refusée)
CORE = ['private', 'pros', 'restos', 'fleets', 'staff', 'fstaff', 'fleetperm', 'fdsvc', 'fleetlog', 'fleetcodes', 'pos', 'reviews',
        'wallets', 'wd', 'cashset', 'buyreq', 'vouchers', 'coupons', 'config', 'inv', 'invlog', 'invprev', 'refresp', 'commlog',
        'ctpl', 'contracts', 'ctrsig', 'onb', 'ctrlog', 'ctrend', 'stmts', 'topuplog', 'cpnuse', 'treso', 'tresoproof']
# créées par les règles v30 : refusées tant qu'elles ne sont pas publiées (elles n'existent pas encore)
V30 = ['fleetx', 'prosx', 'proswk', 'migr', 'privstate', 'fleetarch']
# créées par les règles v31 : règlements des chauffeurs (relevés, historique, comptes de paiement, n° de virement, cumul de dette, état du service)
V31 = ['dset', 'dsetlog', 'dsfl', 'dsref', 'dacct', 'dsgen', 'payacc', 'payacclog']
# le reste de la base (BACKUP_ALL) : aide, messages, pièces, avis, réglages d'affichage, journaux techniques
REST = ['contacts', 'dphone', 'tickets', 'dsim', 'dstat', 'sup', 'agents', 'assist', 'secacct', 'seclog', 'banners', 'announce', 'sos', 'perf', 'hcodes', 'dcodes', 'chats',
        'offers', 'alerts', 'chreq', 'rush', 'demand', 'errlog', 'bugs', 'vcard', 'vcallstats', 'connectusage']
# illisibles par le Robot, exprès (codes secrets, liste et journal de l'équipe, notifications) : aucune n'est touchée par la publication ni par le rangement ; aucun montant
NOT = ['deleted', 'admins', 'adminlog', 'teamlog', 'fsinv', 'sinv', 'push', 'pushlog', 'seccode', 'secip', 'vcallsec', 'ocard', 'calls', 'shares', 'vcall', 'invgen', 'ctrcnt']

refused, out = [], {}
def rec(d): return {'id': d['name'].split('/')[-1], 'f': d.get('fields', {})}
def all_docs(c):
    L, page = [], ''
    while True:
        r = http('GET', f'{FS}/{c}?pageSize=300' + (f'&pageToken={page}' if page else ''), None, tok) or (time.sleep(2) or http('GET', f'{FS}/{c}?pageSize=300' + (f'&pageToken={page}' if page else ''), None, tok))
        if r is None: refused.append(c); return None     # jamais une page manquante passée sous silence
        L += [rec(d) for d in r.get('documents', [])]; page = r.get('nextPageToken')
        if not page: return L
def since(c, field, days):
    q = {'structuredQuery': {'from': [{'collectionId': c}], 'where': {'fieldFilter': {'field': {'fieldPath': field}, 'op': 'GREATER_THAN_OR_EQUAL', 'value': {'integerValue': str(now - days * 86400000)}}}}}
    r = http('POST', FS + ':runQuery', q, tok)
    if r is None: refused.append(c); return None
    return [rec(x['document']) for x in r if 'document' in x]
def add(c, L):
    if L is not None: out[c] = L

for c in CORE + V30 + V31: add(c, all_docs(c))
core2 = ['orders', 'ledger', 'tx']
if ALL:
    for c in core2 + REST: add(c, all_docs(c))
    # sous-collections : pièces des partenaires (restaurants, flottes), photos d'identité, messages et notes
    for x in out.get('private', []):
        F = x['f']; uid = x['id']
        if val(F.get('role', {'nullValue': None})) in ('resto', 'fleet'): add(f'pdocs/{uid}/f', all_docs(f'pdocs/{uid}/f'))
    for x in out.get('pros', []): add(f"ids/{x['id']}/photos", all_docs(f"ids/{x['id']}/photos"))
    for c, S in (('sup', ('m', 'f', 'notes')), ('chats', ('msgs', 'f'))):
        for x in out.get(c, []):
            for s in S: add(f"{c}/{x['id']}/{s}", all_docs(f"{c}/{x['id']}/{s}"))
    # compteurs des numéros de commande (lus un par un : la liste est fermée)
    K = ['taxi'] + ['r_' + x['id'] for x in out.get('restos', [])]; r = http('POST', FS + ':batchGet', {'documents': [f"{FS.split('/v1/')[1]}/counters/{k}" for k in K]}, tok)
    if r is None: refused.append('counters')
    else: out['counters'] = [rec(x['found']) for x in r if 'found' in x]
else:
    add('orders', since('orders', 'createdAt', DAYS))
    for c in ['ledger', 'tx']: add(c, since(c, 'at', DAYS))
out = {c: L for c, L in out.items() if L or '/' not in c}
sha = lambda L: hashlib.sha256(json.dumps(sorted(L, key=lambda d: d['id']), sort_keys=True, ensure_ascii=False).encode()).hexdigest()
data = {'_v': 2, '_at': now, '_end': int(time.time() * 1000), '_days': 'all' if ALL else DAYS, '_refused': sorted(set(refused)), '_not': NOT, '_sha': {c: sha(L) for c, L in out.items()}, 'data': out}

os.makedirs('backup', exist_ok=True)
name = f"backup/speed-{time.strftime('%Y-%m-%d')}{'-tout' if ALL else '-complet' if DAYS > 8 else ''}"
raw = gzip.compress(json.dumps(data, ensure_ascii=False).encode())
subprocess.run(['openssl', 'enc', '-aes-256-cbc', '-pbkdf2', '-iter', '200000', '-salt', '-pass', 'env:SPEED_BACKUP_KEY', '-out', name + '.enc'], input=raw, check=True)
n = sum(len(v) for v in out.values()); tot = {}
for c, L in out.items(): k = c.split('/')[0] + ('/…' if '/' in c else ''); tot[k] = tot.get(k, 0) + len(L)
print(f'Sauvegarde chiffrée : {name}.enc — {n} documents (≈ {n} lectures Firebase) :', tot)
print('Non lisibles par le Robot (exprès) :', ', '.join(NOT))
# règles v30 / v31 en ligne ? le marqueur est refusé (403) sinon : un refus est alors « pas encore de données », jamais supposé sans preuve
def ruled(v):
    try: urllib.request.urlopen(urllib.request.Request(f'{FS}/rulesv/{v}', headers={'Authorization': 'Bearer ' + tok}), timeout=30); return True
    except urllib.error.HTTPError as e: return e.code != 403
    except Exception: return True
NEW = [(V30, 'v30-2026-12-17'), (V31, 'v31-2026-12-17')]; miss = [c for c in set(refused) if c in CORE + core2 or ALL]
for L, v in NEW:
    R = [c for c in L if c in refused]
    if not R: continue
    on = ruled(v) or ruled('v31-2026-12-17')
    if on or len(R) < len(L): miss = sorted(set(miss) | set(R))
    else: miss = [c for c in miss if c not in L]; print(f'::notice::Règles {v[:3]} pas encore en ligne, collections sans données : ' + ', '.join(R))
other = sorted(set(refused) - set(miss) - set(V30) - set(V31))
if other: print('::warning::Lecture refusée (sans montant) : ' + ', '.join({c.split('/')[0] for c in other}))
if miss: print('::error::SAUVEGARDE INCOMPLÈTE : ' + ', '.join(sorted({c.split('/')[0] for c in miss}))); sys.exit(1)
print('SAUVEGARDE COMPLÈTE')
