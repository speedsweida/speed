# Tests complets de Speed (navigateur) : tous les parcours Go, Driver, Store, Fleet, Pro et Admin.
# Lancé par GitHub Actions avant chaque publication : une erreur bloque la publication.
import subprocess, sys, re, os, time, shutil, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ROOT = os.environ.get('E2E_ROOT') or ROOT  # E2E_ROOT : tester le site tel qu'il est publié (_site, minifié)
HERE = os.path.dirname(os.path.abspath(__file__))
<<<<<<< HEAD
ALL = ['ttxui','tvcard','tupd','tupdride','tseq','tgohome','tgocover','tgotaxi','tprep','tmimg','tlivechat','tdispatch','tsupport','tguide','ttrack','tsec','ttopup','ttreso','tinv','tteam','tcycle','te2e','ttrk','tfood4','tfood5','tms','tstack','tbatch','tbon','tasg4','trd2','tsch','tcpn','ttip','tstf','tgo','tset2','tstore','tstore2','tsur','tadmx','tarch','thrs','tdel','tticket','tfst','tadm4','tspro','tmkt','tswitch','tdg','tapx','tqr','tsup2','tsup3','tconnect','tcontracts']
ALL.extend(['trlock','tadmwho','trrace','tbugapp'])
=======
ALL = ['ttxui','tvcard','tupd','tupdride','tseq','tgohome','tgocover','tgotaxi','tprep','tmimg','tlivechat','tdispatch','tsupport','tguide','ttrack','tsec','ttopup','ttreso','tinv','tteam','tcycle','te2e','ttrk','tfood4','tfood5','tms','tstack','tbatch','tbon','tasg4','trd2','tsch','tcpn','ttip','tstf','tgo','tset2','tstore','tstore2','tsur','tadmx','tarch','thrs','tdel','tticket','tfst','tadm4','tspro','tmkt','tswitch','tdg','tapx','tqr','tsup2','tsup3','tconnect']
ALL.extend(['trlock','tadmwho','trrace','tbugapp','toffer2','tdisp2adm','tlistfood'])
>>>>>>> pr62
names = sys.argv[1:] or ALL
# Include the focused regressions in the corresponding CI matrix groups.
for anchor, regression in [('tstore','trlock'),('tadmx','tadmwho'),('tdispatch','trrace'),('tadm4','tbugapp')]:
    if anchor in names and regression not in names: names.append(regression)
for f in os.listdir(HERE):
    if f.endswith('.py'): shutil.copy(os.path.join(HERE, f), '/tmp/' + f)   # les scénarios s'appellent entre eux par /tmp
# serveur de test isolé : ni service worker actif ni SDK Firebase (les tests ne touchent jamais la vraie base)
SRV = r'''
import http.server, functools
class H(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        path = self.path.split('?')[0]
        if path.endswith('/sw.js'):   # service worker vide : n'intercepte rien
            b = b'// test'; self.send_response(200); self.send_header('Content-Type', 'application/javascript'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b); return
        if '/vendor/firebase/' in path: self.send_error(404); return   # toujours le mode démo : jamais la vraie base
        super().do_GET()
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(('', 8766), functools.partial(H, directory=%r)).serve_forever()
''' % ROOT
srv = subprocess.Popen([sys.executable, '-c', SRV], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(50):
    try: urllib.request.urlopen('http://localhost:8766/', timeout=1); break
    except Exception: time.sleep(0.2)
bad = re.compile(r"\b(errs|errors|ERRS)\s+\[(?!\])|^\[['\"]|Traceback", re.M)
fails = []
for n in names:
    t0 = time.time()
    try: p = subprocess.run([sys.executable, f'/tmp/{n}.py', 'fr'], capture_output=True, text=True, timeout=300); out = p.stdout + p.stderr; rc = p.returncode
    except subprocess.TimeoutExpired as e: out, rc = 'TIMEOUT', -9
    ok = rc == 0 and not bad.search(out)
    print(f"{'✓' if ok else '✗'} {n} ({time.time()-t0:.0f}s)", flush=True)
    if not ok: fails.append(n); print('\n'.join([l for l in out.strip().splitlines() if 'site-packages' not in l][-40:]), flush=True)
srv.terminate()
print(f"\n{len(names)-len(fails)}/{len(names)} scénarios OK" + (f" — échecs : {', '.join(fails)}" if fails else ''))
sys.exit(1 if fails else 0)
