# Sauvegarde quotidienne CHIFFRÉE des données Speed : commandes, comptes, soldes et trésorerie (apports, dépenses, justificatifs).
# Lecture seule avec le compte « Robot » (droits « tech » + « audit », aucun droit « finance » : il ne peut rien modifier).
# Le fichier est chiffré (AES-256) avec la clé SPEED_BACKUP_KEY que seul le propriétaire connaît : sans elle, le fichier
# conservé dans GitHub est illisible. Sans clé configurée, rien n'est sauvegardé (jamais de fichier en clair).
# Coût Firebase : une lecture par document sauvegardé (voir le rapport en fin d'exécution).
import gzip, json, os, subprocess, sys, time, urllib.error, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from robot_sync import http, val, KEY, FS, EMAIL, PW

BK = os.environ.get('SPEED_BACKUP_KEY', '')
if len(BK) < 20: print('::warning::Clé SPEED_BACKUP_KEY absente ou trop courte (20 caractères minimum) : sauvegarde non faite.'); sys.exit(0)
if not (EMAIL and PW): print('::warning::Compte Robot non configuré : sauvegarde non faite.'); sys.exit(0)
a = http('POST', f'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={KEY}', {'email': EMAIL, 'password': PW, 'returnSecureToken': True})
if not a: sys.exit('connexion du robot impossible')
tok, now = a['idToken'], int(time.time() * 1000)
FULL = time.gmtime().tm_wday == 6          # dimanche : 35 jours de commandes et d'opérations ; sinon les 8 derniers jours
# 8 jours (et non 3) : une semaine de facturation entière + 1 jour, pour pouvoir recalculer la facture de la semaine en cours après une restauration
DAYS = 35 if FULL or os.environ.get('BACKUP_FULL') == '1' else 8

MISS = []   # collections lues en partie ou refusées : la sauvegarde est alors déclarée incomplète (échec visible), jamais « réussie »
def doc(d): return {'id': d['name'].split('/')[-1], **{k: val(v) for k, v in d.get('fields', {}).items()}}
def all_docs(c):
    out, page = [], ''
    while True:
        r = http('GET', f'{FS}/{c}?pageSize=300' + (f'&pageToken={page}' if page else ''), None, tok)
        if r is None: print(f'::warning::{c} : lecture refusée ou interrompue'); MISS.append(c); return out
        out += [doc(d) for d in r.get('documents', [])]; page = r.get('nextPageToken')
        if not page: return out
def since(c, field, days):
    q = {'structuredQuery': {'from': [{'collectionId': c}], 'where': {'fieldFilter': {'field': {'fieldPath': field}, 'op': 'GREATER_THAN_OR_EQUAL', 'value': {'integerValue': str(now - days * 86400000)}}}}}
    r = http('POST', FS + ':runQuery', q, tok)
    if r is None: print(f'::warning::{c} : lecture refusée'); MISS.append(c); return []
    return [doc(x['document']) for x in r if 'document' in x]

out = {'_at': now, '_days': DAYS}
# comptes
for c in ['private', 'pros', 'restos', 'fleets', 'staff', 'fstaff']: out[c] = all_docs(c)
# soldes et argent
for c in ['wallets', 'wd', 'cashset', 'buyreq', 'vouchers', 'coupons', 'config']: out[c] = all_docs(c)
# facturation hebdomadaire (factures, historique, anciens soldes, remboursements, commissions, état du service)
for c in ['inv', 'invlog', 'invprev', 'refresp', 'commlog', 'invgen']: out[c] = all_docs(c)
# contrats électroniques : modèles, contrats, signatures, dossiers et journal (archive)
for c in ['ctpl', 'contracts', 'ctrsig', 'onb', 'ctrlog', 'ctrend']: out[c] = all_docs(c)
# relevés hebdomadaires figés, historique des recharges, coupons utilisés (lisibles par le droit « audit » du Robot)
for c in ['stmts', 'topuplog', 'cpnuse']: out[c] = all_docs(c)
# fiches privées séparées (règles v30) : finances des flottes, dossiers, heures et dernières positions des chauffeurs, archives ; et le reste de Speed Fleet
def v30():
    try: urllib.request.urlopen(urllib.request.Request(f'{FS}/rulesv/v30-2026-12-17', headers={'Authorization': 'Bearer ' + tok}), timeout=30); return True
    except urllib.error.HTTPError as e: return e.code == 404   # document absent mais lecture permise : ces règles sont en ligne ; 403 : elles ne le sont pas
V30 = v30()
if V30:
    for c in ['fleetx', 'prosx', 'proswk', 'fleetarch', 'privarch', 'fsinv']: out[c] = all_docs(c)
else: print('Règles v30 pas encore en ligne : fiches privées séparées absentes, données encore dans les fiches d’origine.')
for c in ['pos', 'fleetperm', 'fdsvc', 'fleetcodes']: out[c] = all_docs(c)
if FULL or os.environ.get('BACKUP_ALL') == '1':
    for c in ['fleetlog', 'reviews']: out[c] = all_docs(c)
# trésorerie du propriétaire (apports, dépenses, remboursements) et justificatifs : sauvegardés en entier, chaque jour
for c in ['treso', 'tresoproof']: out[c] = all_docs(c)
# commandes et opérations récentes
# BACKUP_ALL=1 (avant une publication touchant les finances) : tout l'historique des commandes, paiements et écritures
if os.environ.get('BACKUP_ALL') == '1':
    for c in ['orders', 'ledger', 'tx']: out[c] = all_docs(c)
    out['_days'] = 'all'
else:
    out['orders'] = since('orders', 'createdAt', DAYS)
    for c in ['ledger', 'tx']: out[c] = since(c, 'at', DAYS)

os.makedirs('backup', exist_ok=True)
name = f"backup/speed-{time.strftime('%Y-%m-%d')}{'-tout' if out['_days'] == 'all' else '-complet' if DAYS > 8 else ''}"
out['_incomplet'] = MISS
raw = gzip.compress(json.dumps(out, ensure_ascii=False).encode())
subprocess.run(['openssl', 'enc', '-aes-256-cbc', '-pbkdf2', '-iter', '200000', '-salt', '-pass', 'env:SPEED_BACKUP_KEY', '-out', name + '.enc'], input=raw, check=True)
n = sum(len(v) for v in out.values() if isinstance(v, list))
print(f'Sauvegarde chiffrée : {name}.enc — {n} documents (≈ {n} lectures Firebase) :', {k: len(v) for k, v in out.items() if isinstance(v, list)})
if MISS: print('::error::SAUVEGARDE INCOMPLÈTE : ' + ', '.join(MISS) + '. Ne pas déplacer ni retirer de données avant une sauvegarde complète.'); sys.exit(1)
