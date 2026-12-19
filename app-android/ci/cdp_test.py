# Pilote la page de l'appli (WebView) via le protocole de débogage Chrome, et vérifie le GPS natif :
# démarrage du service, positions reçues pendant que l'appli est en arrière-plan et l'écran verrouillé.
import os, json, subprocess, sys, time, urllib.request
import websocket  # pip install websocket-client

OUT = sys.argv[1]
res = {}
def sh(c): return subprocess.run(c, shell=True, capture_output=True, text=True).stdout.strip()
def log(*a): print('[test]', *a, flush=True)

sock = ''
for _ in range(30):
    sock = sh("adb shell cat /proc/net/unix | grep -o 'webview_devtools_remote_[0-9]*' | head -1")
    if sock: break
    time.sleep(2)
if not sock:
    log('WebView introuvable'); json.dump({'ok': False, 'err': 'no-webview'}, open(OUT + '/results.json', 'w')); sys.exit(0)
sh(f'adb forward tcp:9222 localabstract:{sock}')
pages = json.load(urllib.request.urlopen('http://127.0.0.1:9222/json'))
page = [p for p in pages if p.get('type') == 'page'][0]
ws = websocket.create_connection(page['webSocketDebuggerUrl'], timeout=60, suppress_origin=True)
n = [0]
def ev(expr, wait=True):
    n[0] += 1
    ws.send(json.dumps({'id': n[0], 'method': 'Runtime.evaluate', 'params': {'expression': expr, 'awaitPromise': wait, 'returnByValue': True}}))
    while True:
        m = json.loads(ws.recv())
        if m.get('id') == n[0]:
            r = m.get('result', {})
            if 'exceptionDetails' in r: return {'error': r['exceptionDetails'].get('text'), 'detail': str(r.get('result', {}).get('description'))[:300]}
            return r.get('result', {}).get('value')

res['url'] = ev('location.href')
res['title'] = ev('document.title')
res['native'] = ev('!!(window.Capacitor && Capacitor.isNativePlatform())')
for _ in range(20):
    if ev('!!window.SpeedNative'): break
    time.sleep(3)
res['plugin'] = ev('!!window.SpeedNative')
res['download_button_hidden'] = ev("(()=>{const b=document.querySelector('.dlapp');return !b||getComputedStyle(b.closest('.dlwrap')).display==='none'})()")
res['site_text'] = ev("document.body.innerText.slice(0,160)")
log('page :', res['url'], '|', res['title'], '| natif :', res['native'])

# version installée lue par la passerelle native (sert à la mise à jour sans désinstaller)
res['appInfo'] = ev("Capacitor.nativePromise('SpeedLocation','appInfo',{})")
res['appInfo_site'] = ev("SpeedNative.appInfo ? SpeedNative.appInfo() : null")
log('version :', res['appInfo'], '| via le site :', res['appInfo_site'])

# position ponctuelle
res['getCurrent'] = ev("SpeedNative.getCurrent({timeout:15000})")
log('position ponctuelle :', res['getCurrent'])

# suivi continu
res['start'] = ev("""(async()=>{window.__locs=[];const SL=window.SpeedNative;
  await SL.addListener('location',p=>__locs.push({lat:p.lat,lon:p.lon,rx:Date.now()}));
  return await SL.start({title:'Speed',text:'Test GPS'});})()""")
log('démarrage du service :', res['start'])
time.sleep(4)
res['service'] = 'isForeground=true' in sh(f"adb shell dumpsys activity services com.speedsweida.driver") or 'LocationService' in sh("adb shell dumpsys activity services com.speedsweida.driver")
time.sleep(3)
notif = sh("adb shell dumpsys notification --noredact | grep -A3 'pkg=com.speedsweida.driver' | head -8")
res['notification_posted'] = 'com.speedsweida.driver' in notif
log('notification du service affichée :', res['notification_posted'])
sh('adb shell cmd statusbar expand-notifications'); time.sleep(2); sh(f'adb exec-out screencap -p > {OUT}/3-notification.png'); sh('adb shell cmd statusbar collapse')

# appli en arrière-plan puis écran verrouillé
sh('adb shell input keyevent KEYCODE_HOME'); time.sleep(2)
sh('adb shell input keyevent KEYCODE_SLEEP'); time.sleep(3)
t_lock = int(time.time() * 1000)
res['screen_while_locked'] = sh("adb shell dumpsys power | grep -o 'mWakefulness=[A-Za-z]*'")
# offre reçue écran verrouillé : même code que l'appli (Alerts.java), canal important avec la sonnerie Speed ; canaux des notifications push
import re as _re
d0 = sh('adb shell dumpsys notification --noredact')
def chan(i):
    m = _re.search(r"NotificationChannel\{mId='" + i + r"'[^}]*", d0); return m.group(0) if m else ''
co, ci = chan('speed_orders'), chan('speed_info')
res['channel_orders_high'] = 'mImportance=4' in co and 'mSound=' in co and 'mSound=null' not in co
res['channel_info'] = bool(ci)
log('canal des commandes (important, avec son) :', res['channel_orders_high'], '| canal infos :', res['channel_info'])
res['notified_locked'] = ev("SpeedNative.alert({id:7003,title:'Speed',body:'Essai'}).then(()=>true,e=>String(e))")
time.sleep(3); d1 = sh('adb shell dumpsys notification --noredact')
res['locked_notification_posted'] = 'id=7003' in d1 or 'speed_rides' in d1
log('notification d’offre, écran verrouillé :', res['notified_locked'], res['locked_notification_posted'])
pts = [(36.5660 + i * 0.0012, 32.7090 + i * 0.0009) for i in range(1, 9)]
for lon, lat in pts:
    sh(f'adb emu geo fix {lon:.5f} {lat:.5f}'); time.sleep(6)
t_unlock = int(time.time() * 1000)
sh('adb shell input keyevent KEYCODE_WAKEUP'); time.sleep(2); sh('adb shell wm dismiss-keyguard'); time.sleep(1)
sh('adb shell am start -n com.speedsweida.driver/com.ostransport.speed.MainActivity'); time.sleep(3)
locs = ev('window.__locs') or []
during = [l for l in locs if t_lock <= l['rx'] <= t_unlock]
res['positions_total'] = len(locs)
res['positions_received_while_locked'] = len(during)
res['positions_sample'] = locs[-4:]
res['last_matches_last_fix'] = bool(locs) and abs(locs[-1]['lat'] - pts[-1][1]) < 0.0005 and abs(locs[-1]['lon'] - pts[-1][0]) < 0.0005
log(f"positions reçues : {len(locs)} dont {len(during)} pendant écran verrouillé · dernière = dernier point envoyé : {res['last_matches_last_fix']}")
res['stop'] = ev("SpeedNative.stop().then(()=>SpeedNative.isRunning())")
log('arrêt :', res['stop'])
sh(f'adb exec-out screencap -p > {OUT}/4-retour.png')
res['ok'] = bool(isinstance(res.get('appInfo'), dict) and int(res['appInfo'].get('versionCode') or 0) == int(os.environ.get('GITHUB_RUN_NUMBER', '0') or 0) and res['notification_posted'] and res['native'] and res['getCurrent'] and not (isinstance(res['getCurrent'], dict) and res['getCurrent'].get('error')) and res['positions_received_while_locked'] >= 3)
json.dump(res, open(OUT + '/results.json', 'w'), indent=2, ensure_ascii=False)
log('RÉSULTAT :', 'OK' if res['ok'] else 'ÉCHEC')
