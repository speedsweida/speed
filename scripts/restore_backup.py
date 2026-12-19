# Restauration d'une sauvegarde chiffrée de Speed — UNIQUEMENT dans une base isolée (émulateur Firestore local).
# Sert à prouver qu'une sauvegarde est complète et réutilisable, sans jamais toucher à la vraie base.
# Une restauration sur la vraie base se fait seulement à la main, avec le propriétaire, document par document.
# Usage : SPEED_BACKUP_KEY=… python3 scripts/restore_backup.py backup/speed-AAAA-MM-JJ.enc
#         (à lancer dans « firebase emulators:exec --only firestore », qui fournit FIRESTORE_EMULATOR_HOST)
import gzip, hashlib, json, os, subprocess, sys, time, urllib.request

EMU = os.environ.get('FIRESTORE_EMULATOR_HOST')
if not EMU: sys.exit('Refusé : la restauration automatique ne fonctionne que dans l’émulateur (jamais sur la vraie base).')
PROJ = os.environ.get('GCLOUD_PROJECT', 'speed-restore')
BASE = f'http://{EMU}/v1/projects/{PROJ}/databases/(default)/documents'

raw = subprocess.run(['openssl', 'enc', '-d', '-aes-256-cbc', '-pbkdf2', '-iter', '200000', '-pass', 'env:SPEED_BACKUP_KEY', '-in', sys.argv[1]], capture_output=True, check=True).stdout
data = json.loads(gzip.decompress(raw))
if data.get('_v') != 2: sys.exit('Ancien format de sauvegarde : utiliser la version précédente de ce script.')
sha = lambda L: hashlib.sha256(json.dumps(sorted(L, key=lambda d: d['id']), sort_keys=True, ensure_ascii=False).encode()).hexdigest()
def req(method, url, body=None):
    r = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None, method=method, headers={'Content-Type': 'application/json', 'Authorization': 'Bearer owner'})
    with urllib.request.urlopen(r, timeout=60) as x: return json.loads(x.read() or b'{}')
def canon(v):  # même valeur, écriture unique (l'émulateur omet les listes et objets vides) ; les types restent distincts
    if 'mapValue' in v: return {'m': {k: canon(x) for k, x in (v['mapValue'].get('fields') or {}).items()}}
    if 'arrayValue' in v: return {'a': [canon(x) for x in (v['arrayValue'].get('values') or [])]}
    if 'doubleValue' in v: return {'d': float(v['doubleValue'])}
    if 'integerValue' in v: return {'i': int(v['integerValue'])}
    return v

bad, n = [], 0
for c, L in data['data'].items():
    if sha(L) != data['_sha'].get(c): bad.append(c.split('/')[0] + ' : empreinte différente')
    for i in range(0, len(L), 100):   # écritures par lots
        req('POST', f'{BASE}:commit', {'writes': [{'update': {'name': f"projects/{PROJ}/databases/(default)/documents/{c}/{d['id']}", 'fields': d['f']}} for d in L[i:i + 100]]})
for c, L in data['data'].items():      # relecture de CHAQUE document, champ par champ, type par type
    back, page = {}, ''
    while True:
        r = req('GET', f'{BASE}/{c}?pageSize=300' + (f'&pageToken={page}' if page else ''))
        back.update({d['name'].split('/')[-1]: d.get('fields', {}) for d in r.get('documents', [])}); page = r.get('nextPageToken')
        if not page: break
    if len(back) != len(L): bad.append(f"{c.split('/')[0]} : {len(L)} sauvegardés, {len(back)} restaurés")
    for d in L:
        n += 1
        if canon({'mapValue': {'fields': back.get(d['id'], {})}}) != canon({'mapValue': {'fields': d['f']}}): bad.append(c.split('/')[0] + ' : un document différent')
print(f"{n} documents de {len({c.split('/')[0] for c in data['data']})} collections relus ; sauvegarde du {time.strftime('%d/%m/%Y %H:%M', time.gmtime(data['_at'] / 1000))} UTC ({'toute la base' if data['_days'] == 'all' else str(data['_days']) + ' jours'})")
for b in sorted(set(bad)): print('✘', b)
print('RESTAURATION ' + ('OK : chaque document est identique, champ par champ' if not bad else 'INCOMPLÈTE'))
sys.exit(1 if bad else 0)
