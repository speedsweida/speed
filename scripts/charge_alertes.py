# Alertes de charge, ajoutées au contrôle existant (monitor.py) : temps de réponse, quota Firebase épuisé ou service saturé, hausse des erreurs « affluence ».
# 1 lecture Firebase par contrôle, aucune écriture, aucun service payant. La consommation exacte se lit dans la console Firebase › Utilisation (aucune clé ici ne peut la lire).
import re, time, urllib.request, urllib.error
SLOW, VERY = 3.0, 8.0   # secondes : avertissement / critique (médiane de 3 essais)
BUSY = re.compile(r'resource-exhausted|unavailable|deadline-exceeded|too-many-requests|quota', re.I)

def probe(url, tries=3, get=None):
    """(code HTTP le plus mauvais, temps médian en s)"""
    T, codes = [], []
    for _ in range(tries):
        t = time.time()
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'SpeedMonitor/1', 'Cache-Control': 'no-cache'}), timeout=15) as r: r.read(); codes.append(r.status)
        except urllib.error.HTTPError as e: codes.append(e.code)
        except Exception: codes.append(0)
        T.append(time.time() - t)
    return max(codes, key=lambda c: (c == 0, c)), sorted(T)[len(T) // 2]

def judge(name, code, sec):
    """→ (critique ou '', avertissement ou '')"""
    if code == 429: return (f'{name} : quota épuisé ou trop de demandes (HTTP 429). Les applis ne peuvent plus lire leurs données', '')
    if code in (0, 500, 502, 503, 504): return (f'{name} ne répond pas (HTTP {code})', '')
    if sec >= VERY: return (f'{name} très lent : {sec:.1f} s', '')
    return ('', f'{name} lent : {sec:.1f} s') if sec >= SLOW else ('', '')

def errors(rows, prev=0):
    """erreurs d'affluence des 30 dernières minutes, en nombre de téléphones"""
    d = {r.get('dev') or r.get('sig') for r in rows if BUSY.search(str(r.get('m', '')))}
    return (f'affluence : {len(d)} modèles de téléphone signalent un service saturé en 30 min', '') if len(d) >= 5 else ('', f'{len(d)} modèles de téléphone signalent un service saturé') if len(d) >= 2 else ('', '')

def service(h):
    """état du service (page /health) → avertissements"""
    if not h: return []   # injoignable : déjà signalé par judge()
    return ([] if h.get('smtp') else ['e-mails de confirmation : messagerie non configurée']) + ([] if h.get('sa') else ['service Speed : compte de service Firebase absent'])

def backup(runs, now):
    """runs : [(résultat, date)] du plus récent au plus ancien → avertissement ou ''"""
    ok = [t for c, t in runs if c == 'success']
    if not ok: return 'aucune sauvegarde réussie récente'
    if now - max(ok) > 30 * 3600: return f'dernière sauvegarde réussie il y a {int((now - max(ok)) / 3600)} h'
    return 'la dernière sauvegarde a échoué' if runs and runs[0][0] == 'failure' else ''

def conso(x, now_ms):
    """compteur de dépenses (workers/security/conso.js) → (critique, avertissement)"""
    if not x or now_ms - int(x.get('at') or 0) > 3 * 3600e3: return ('', '')
    if x.get('err'): return ('', 'compteur des dépenses Firebase illisible')
    p = int(x.get('pct') or 0); m = f"dépenses Firebase : {p} % du budget du jour ({x.get('eur', 0)} €)"
    return (m, '') if p >= 100 else ('', m) if p >= 50 else ('', '')

if __name__ == '__main__':  # essais
    ok = [judge('F', 429, .1)[0] != '', judge('F', 503, .1)[0] != '', judge('F', 200, .4) == ('', ''), judge('F', 404, .4) == ('', ''), judge('F', 200, 4)[1] != '', judge('F', 200, 9)[0] != '',
          errors([{'m': 'resource-exhausted', 'dev': str(i)} for i in range(5)])[0] != '', errors([{'m': 'x is undefined', 'dev': str(i)} for i in range(9)]) == ('', ''), errors([{'m': 'quota', 'dev': 'a'}] * 9) == ('', ''),
          service({'smtp': True, 'sa': True}) == [], len(service({'ok': True})) == 2, service({}) == [], backup([('success', 1e6)], 1e6 + 3600) == '', 'il y a' in backup([('success', 1e6)], 1e6 + 40 * 3600), 'échoué' in backup([('failure', 1e6 + 5), ('success', 1e6)], 1e6 + 60), backup([], 1) != '',
          conso({'at': 5, 'pct': 120, 'eur': 4}, 10)[0] != '', conso({'at': 5, 'pct': 60}, 10)[1] != '', conso({'at': 5, 'pct': 10}, 10) == ('', ''), conso({}, 10) == ('', '')]
    print('alertes de charge', sum(ok), '/', len(ok)); raise SystemExit(0 if all(ok) else 1)
