# Alerte reçue application fermée : le vrai service worker, dans un vrai navigateur, sans aucune page ouverte. Usage : sw_push.py <site demo>
import json, os, subprocess, sys, time
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); srv = subprocess.Popen([sys.executable, HERE + '/serve.py', sys.argv[1], '8794']); time.sleep(1); bad = 0
def ok(m, c, d=''):
    global bad; bad += not c; print('✓' if c else '✗', m, '' if c else d, flush=True)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--headless=new'], ignore_default_args=['--headless=old']); c = b.new_context(permissions=['notifications'], locale='ar'); g = c.new_page(); U = 'http://127.0.0.1:8794/'
        g.goto(U); g.evaluate("navigator.serviceWorker.register('sw.js').then(()=>navigator.serviceWorker.ready).then(()=>1)"); g.evaluate("caches.open('tcfg').then(c=>c.put('/__n',new Response(JSON.stringify({task:'مهمة جديدة'}))))")
        s = c.new_cdp_session(g); R = {}; s.on('ServiceWorker.workerRegistrationUpdated', lambda e: [R.update({x['scopeURL']: x['registrationId']}) for x in e['registrations']]); s.send('ServiceWorker.enable'); g.wait_for_timeout(800); g.goto('about:blank') if False else None
        sw = c.service_workers[0] if c.service_workers else c.wait_for_event('serviceworker'); other = c.new_page(); other.goto('about:blank'); other.bring_to_front()
        s.send('ServiceWorker.deliverPushMessage', {'origin': U, 'registrationId': R[U], 'data': json.dumps({'k': 'task', 't': 'مهمة عاجلة', 'g': 'tasks/1'})}); time.sleep(1.5)
        N = sw.evaluate("self.registration.getNotifications().then(L=>L.map(n=>[n.title,n.body,n.data.g]))"); ok('alerte affichée, titre en arabe, texte et destination justes', N == [['مهمة جديدة', 'مهمة عاجلة', 'tasks/1']], N)
        s.send('ServiceWorker.deliverPushMessage', {'origin': U, 'registrationId': R[U], 'data': 'abîmé'}); time.sleep(1); N = sw.evaluate("self.registration.getNotifications().then(L=>L.length)"); ok('message illisible : aucune panne, alerte simple', N == 2, N); b.close()
finally: srv.kill()
sys.exit(1 if bad else 0)
