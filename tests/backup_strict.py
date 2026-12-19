# Sauvegarde avant publication : échoue dès qu'une lecture manque. Fausse base locale, aucune donnée réelle.
import http.server, json, os, subprocess, sys, tempfile, threading
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); M = {}; bad = 0
class H(http.server.BaseHTTPRequestHandler):
    def log_message(s, *a): pass
    def out(s, c, b): s.send_response(c); s.end_headers(); s.wfile.write(json.dumps(b).encode())
    def do_POST(s): s.out(200, [{}])
    def do_GET(s):
        if 'readTime=' in s.path: M['snap'] = M.get('snap', 0) + 1
        if M.get('nosnap') and 'readTime=' in s.path: return s.out(400, {})
        p = s.path.split('?')[0].split('/documents/')[1]; c = p.split('/')[0]
        if c == 'rulesv': return s.out(404 if ('sauv' if 'sauvegarde' in p else p.split('/')[1][:3]) in M['live'] else 403, {})
        if c in M['deny']: return s.out(403, {})
        if c == 'counters': return s.out(500 if M.get('cnt') else 404, {})
        s.out(200, {'documents': []})
sv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); threading.Thread(target=sv.serve_forever, daemon=True).start()
P30 = ['fleetx', 'prosx', 'proswk', 'migr', 'privstate', 'fleetarch']; P31 = ['dset', 'dsetlog', 'dsfl', 'dsref', 'dacct', 'dsgen', 'payacc', 'payacclog', 'dsdraft', 'dsrev', 'dpayee', 'dpayeelog']
BK = ['deleted', 'admins', 'adminlog', 'teamlog', 'fsinv', 'sinv', 'push', 'pushlog', 'seccode', 'secip', 'vcallsec', 'ocard', 'calls', 'shares', 'vcall', 'invgen', 'ctrcnt', 'mimg', 'invdraft', 'dlock']
def run(name, want, env={}, **m):
    global bad; M.clear(); M.update({'deny': [], 'live': [], **m})
    e = {**os.environ, 'SPEED_TEST_BASE': f'http://127.0.0.1:{sv.server_port}/v1/projects/p/databases/(default)/documents', 'SPEED_TEST_TOKEN': 'x', 'SPEED_BACKUP_KEY': 'k' * 24, 'BACKUP_ALL': '1', **env}
    r = subprocess.run([sys.executable, ROOT + '/scripts/backup_data.py'], capture_output=True, text=True, env=e, cwd=tempfile.mkdtemp()); ok = (r.returncode == 0) == want; bad += not ok; print('✓' if ok else '✗', name, '' if ok else r.stdout[-300:] + r.stderr[-300:])
A = P30 + P31; L = ['v30', 'v31', 'sauv']
run('règles v29 d’aujourd’hui, avant publication : REFUSÉE tant que des collections sont illisibles', False, deny=A + BK); run('règles v29, chaque jour : complète, sauf les collections signalées', True, env={'BACKUP_ALL': ''}, deny=A + BK); run('règles v29-sauvegarde, droit donné : complète', True, deny=A, live=['sauv']); run('règles v29-sauvegarde, droit pas encore donné : échec', False, deny=A + BK, live=['sauv']); run('une seule de ces collections refusée : échec', False, deny=A + ['push'], live=['sauv']); run('règles v31, droit pas donné : échec', False, deny=BK, live=L); run('règles v31 en ligne, tout lisible : complète', True, live=L)
run('règles v31 en ligne, données privées refusées : échec', False, deny=A, live=L); run('une seule collection privée refusée : échec', False, deny=['fleetx'] + P31); run('soldes refusés : échec', False, deny=['wallets'] + A)
run('messages refusés : échec', False, deny=['tickets'] + A); run('compteur en panne : échec', False, deny=A, cnt=1); run('clé absente avant publication : échec', False, env={'SPEED_BACKUP_KEY': ''}); run('clé absente, chaque jour : avertissement seulement', True, env={'SPEED_BACKUP_KEY': '', 'BACKUP_ALL': ''})
run('instantané accepté : complète', True, env={'SPEED_TEST_SNAP': '1'}, live=L); n = M.get('snap', 0); print('✓' if n > 60 else '✗', f'toutes les lectures au même instant ({n})'); bad += n <= 60
run('instantané refusé avant publication : échec', False, env={'SPEED_TEST_SNAP': '1'}, live=L, nosnap=1)
# aucune collection des règles oubliée par la sauvegarde
import re
R = open(ROOT + '/firestore.rules', encoding='utf-8').read(); S = open(ROOT + '/scripts/backup_data.py', encoding='utf-8').read()
top = set(re.findall(r'(?m)^    match /(\w+)/\{', R)) - {'rulesv'}; lst = set(re.findall(r"'(\w+)'", S[S.index('CORE = ['):S.index('refused, out')])) | {'orders', 'ledger', 'tx', 'counters', 'pdocs', 'ids', 'mimg'}
print('✓' if top <= lst else '✗', f'les {len(top)} collections des règles sont toutes sauvegardées ou listées comme exclues', sorted(top - lst)); bad += not top <= lst
print(f'{18 - bad} OK, {bad} FAIL'); sys.exit(1 if bad else 0)
