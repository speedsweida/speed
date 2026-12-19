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

if __name__ == '__main__':  # essais
    ok = [judge('F', 429, .1)[0] != '', judge('F', 503, .1)[0] != '', judge('F', 200, .4) == ('', ''), judge('F', 404, .4) == ('', ''), judge('F', 200, 4)[1] != '', judge('F', 200, 9)[0] != '',
          errors([{'m': 'resource-exhausted', 'dev': str(i)} for i in range(5)])[0] != '', errors([{'m': 'x is undefined', 'dev': str(i)} for i in range(9)]) == ('', ''), errors([{'m': 'quota', 'dev': 'a'}] * 9) == ('', '')]
    print('alertes de charge', sum(ok), '/', len(ok)); raise SystemExit(0 if all(ok) else 1)
