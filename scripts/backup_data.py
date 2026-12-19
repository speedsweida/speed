# Sauvegarde quotidienne CHIFFRÉE des données Speed : comptes, soldes, commandes, trésorerie, contrats (et tout le reste avec BACKUP_ALL=1).
# Lecture seule avec le compte « Robot » (droits « tech » + « audit », aucun droit « finance » : il ne peut rien modifier).
# Le fichier est chiffré (AES-256) avec la clé SPEED_BACKUP_KEY que seul le propriétaire connaît : sans elle, le fichier
# conservé dans GitHub est illisible. Sans clé configurée, rien n'est sauvegardé (jamais de fichier en clair).
# Format 2 : chaque valeur garde son type exact (5 et 5,0 sont distincts) + une empreinte par collection, vérifiée à la restauration.
# Une lecture refusée ou interrompue sur une collection importante fait ÉCHOUER l'exécution : un résultat vert = sauvegarde complète.
# Coût Firebase : une lecture par document sauvegardé (voir le rapport en fin d'exécution).
import gzip, hashlib, json, os, subprocess, sys, time, urllib.error, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from robot_sync import http, val, KEY, FS, EMAIL, PW, ac_header

BK = os.environ.get('SPEED_BACKUP_KEY', '')
ALL = os.environ.get('BACKUP_ALL') == '1'   # avant une publication : toute la base, tout l'historique ; la moindre lecture manquante est alors un échec
if len(BK) < 20 and ALL: sys.exit('::error::Clé SPEED_BACKUP_KEY absente : sauvegarde avant publication IMPOSSIBLE.')
if len(BK) < 20: print('::warning::Clé SPEED_BACKUP_KEY absente ou trop courte (20 caractères minimum) : sauvegarde non faite.'); sys.exit(0)
T = os.environ.get('SPEED_TEST_BASE', '')  # essais : base locale (émulateur) seulement
if T:
    if not T.startswith(('http://127.0.0.1:', 'http://localhost:')): sys.exit('SPEED_TEST_BASE : adresse locale seulement')
    FS, tok = T, os.environ.get('SPEED_TEST_TOKEN', '')
else:
    if not (EMAIL and PW) and ALL: sys.exit('::error::Compte Robot non configuré : sauvegarde avant publication IMPOSSIBLE.')
    if not (EMAIL and PW): print('::warning::Compte Robot non configuré : sauvegarde non faite.'); sys.exit(0)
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
V31 = ['dset', 'dsetlog', 'dsfl', 'dsref', 'dacct', 'dsgen', 'payacc', 'payacclog', 'dsdraft', 'dsrev', 'dpayee', 'dpayeelog']
# le reste de la base (BACKUP_ALL) : aide, messages, pièces, avis, réglages d'affichage, journaux techniques
REST = ['contacts', 'dphone', 'tickets', 'dsim', 'dstat', 'sup', 'agents', 'assist', 'secacct', 'seclog', 'banners', 'announce', 'sos', 'perf', 'hcodes', 'dcodes', 'chats',
        'brand', 'offers', 'alerts', 'chreq', 'rush', 'demand', 'errlog', 'bugs', 'vcard', 'vcallstats', 'connectusage']
# lues avec le droit « backup » du Robot (lecture seulement, donné par le propriétaire) : équipe et son journal, comptes supprimés, invitations, notifications, codes (empreintes
# seulement), appels, photos des menus, états des calculs. Possible dès que les règles « v29-sauvegarde » ou v31 sont en ligne.
BKP = ['deleted', 'admins', 'adminlog', 'teamlog', 'fsinv', 'sinv', 'push', 'pushlog', 'seccode', 'secip', 'vcallsec', 'ocard', 'calls', 'shares', 'vcall', 'invgen', 'ctrcnt', 'mimg', 'invdraft', 'dlock']
BKDAY = ['deleted', 'admins', 'teamlog', 'fsinv', 'sinv']   # chaque jour : les petites ; avant une publication : toutes

refused, out = [], {}
# INSTANTANÉ : toutes les lectures demandent l'état de la base au MÊME instant (readTime, gratuit, une heure au plus en arrière) : une commande ou un solde qui
# change pendant la sauvegarde ne peut pas laisser deux documents incohérents. Si Firebase refuse l'instantané : échec avant une publication, avertissement chaque jour.
SNAP = time.strftime('%Y-%m-%dT%H:%M:%S.000000Z', time.gmtime(time.time() - 10)) if not T or os.environ.get('SPEED_TEST_SNAP') else ''
if SNAP and http('GET', f'{FS}/config?pageSize=1&readTime={SNAP}', None, tok) is None:
    if ALL: sys.exit('::error::Instantané refusé par Firebase : sauvegarde avant publication IMPOSSIBLE.')
    print('::warning::Instantané refusé : lecture document par document.'); SNAP = ''
AT = f'&readTime={SNAP}' if SNAP else ''
def rec(d): return {'id': d['name'].split('/')[-1], 'f': d.get('fields', {})}
def all_docs(c):
    L, page = [], ''
    while True:
        u = f'{c}?pageSize=300{AT}' + (f'&pageToken={page}' if page else ''); r = http('GET', f'{FS}/{u}', None, tok)
        if r is None and status(u) != 403: time.sleep(2); r = http('GET', f'{FS}/{u}', None, tok)   # coupure : un nouvel essai ; refus des règles : inutile d'insister
        if r is None: refused.append(c); return None     # jamais une page manquante passée sous silence
        L += [rec(d) for d in r.get('documents', [])]; page = r.get('nextPageToken')
        if not page: return L
def status(p):   # code HTTP d'une lecture : 200, 404 (permis, absent), 403 (refusé par les règles en ligne), 0 (réseau)
    try:
        with urllib.request.urlopen(urllib.request.Request(f'{FS}/{p}', headers={'Authorization': 'Bearer ' + tok, **ac_header()}), timeout=30) as r: return r.status
    except urllib.error.HTTPError as e: return e.code
    except Exception: return 0
def since(c, field, days):
    q = {'structuredQuery': {'from': [{'collectionId': c}], 'where': {'fieldFilter': {'field': {'fieldPath': field}, 'op': 'GREATER_THAN_OR_EQUAL', 'value': {'integerValue': str(now - days * 86400000)}}}}, **({'readTime': SNAP} if SNAP else {})}
    r = http('POST', FS + ':runQuery', q, tok)
    if r is None: refused.append(c); return None
    return [rec(x['document']) for x in r if 'document' in x]
def add(c, L):
    if L is not None: out[c] = L

for c in CORE + V30 + V31 + (BKP if ALL else BKDAY): add(c, all_docs(c))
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
    for x in out.get('vcall', []): add(f"vcall/{x['id']}/sig", all_docs(f"vcall/{x['id']}/sig"))
    # compteurs des numéros de commande : tous avec le droit « backup » ; sinon lus un par un (la liste est fermée)
    if status('counters?pageSize=1') == 200: add('counters', all_docs('counters'))   # y compris ceux des restaurants supprimés
    else:
        ks = ['taxi', 'orders'] + ['o%02d' % i for i in range(100)] + ['r_' + x['id'] for x in out.get('restos', [])]; cnt = [http('GET', f'{FS}/counters/{k}' + (f'?readTime={SNAP}' if SNAP else ''), None, tok) for k in ks]
        if any(d is None and status(f'counters/{k}') != 404 for k, d in zip(ks, cnt)): refused.append('counters')     # 404 : aucun numéro encore attribué
        out['counters'] = [rec(d) for d in cnt if d and 'name' in d]
else:
    add('orders', since('orders', 'createdAt', DAYS))
    for c in ['ledger', 'tx']: add(c, since(c, 'at', DAYS))
out = {c: L for c, L in out.items() if L or '/' not in c}
sha = lambda L: hashlib.sha256(json.dumps(sorted(L, key=lambda d: d['id']), sort_keys=True, ensure_ascii=False).encode()).hexdigest()
data = {'_v': 2, '_at': now, '_end': int(time.time() * 1000), '_days': 'all' if ALL else DAYS, '_snap': SNAP, '_refused': sorted(set(refused)), '_not': [c for c in BKP if c not in out] if ALL else [], '_sha': {c: sha(L) for c, L in out.items()}, 'data': out}

os.makedirs('backup', exist_ok=True)
name = f"backup/speed-{time.strftime('%Y-%m-%d')}{'-tout' if ALL else '-complet' if DAYS > 8 else ''}"
raw = gzip.compress(json.dumps(data, ensure_ascii=False).encode())
subprocess.run(['openssl', 'enc', '-aes-256-cbc', '-pbkdf2', '-iter', '200000', '-salt', '-pass', 'env:SPEED_BACKUP_KEY', '-out', name + '.enc'], input=raw, check=True)
n = sum(len(v) for v in out.values()); tot = {}
for c, L in out.items(): k = c.split('/')[0] + ('/…' if '/' in c else ''); tot[k] = tot.get(k, 0) + len(L)
print(f'Sauvegarde chiffrée : {name}.enc — {n} documents (≈ {n} lectures Firebase) :', tot)
miss = [c for c in set(refused) if c in CORE + core2]; v30 = [c for c in V30 if c in refused]; v31 = [c for c in V31 if c in refused]; bkp = [c for c in BKP if c in refused]; other = sorted(set(refused) - set(miss) - set(v30) - set(v31) - set(bkp))
# marqueur lisible (200 ou 404) : ces règles SONT en ligne, un refus est donc une vraie erreur ; 403 : pas encore publiées ; autre : on ne sait pas, donc échec
for L, m in ((v30, 'rulesv/v30-2026-12-17'), (v31, 'rulesv/v31-2026-12-19')):
    if L and status(m) != 403: miss.extend(L); L.clear()
if ALL and other: miss.extend(other)
if ALL and bkp: print('::error::Avant une publication ou une migration, la sauvegarde doit être TOTALE. Illisibles : ' + ', '.join(bkp) + '. Publier d’abord les règles « v29-sauvegarde » et donner au Robot le droit « Sauvegarde ».'); miss.extend(bkp)
if bkp:
    if status('rulesv/v29-sauvegarde-2026-12-19') == 403: print('::warning::Pas encore lisibles (règles « v29-sauvegarde » à publier d’abord) : ' + ', '.join(bkp))
    else:
        miss.extend(bkp); print('::error::Donner au Robot le droit « Sauvegarde » (Speed Admin › Équipe et accès) : ' + ', '.join(bkp))
if v30: print('::notice::Règles v30 pas encore en ligne, collections sans données : ' + ', '.join(v30)) if len(v30) == len(V30) else miss.extend(v30)
if v31: print('::notice::Règles v31 pas encore en ligne : règlements chauffeurs sans données') if len(v31) == len(V31) else miss.extend(v31)
if other: print('::warning::Lecture refusée (sans montant) : ' + ', '.join(c.split('/')[0] for c in other))
if miss: print('::error::SAUVEGARDE INCOMPLÈTE : ' + ', '.join(sorted(miss))); sys.exit(1)
print(f'Instantané : {SNAP}' if SNAP else 'Sans instantané')
print('SAUVEGARDE COMPLÈTE' + (f' SAUF {len(bkp)} collections pas encore lisibles' if bkp else ''))
