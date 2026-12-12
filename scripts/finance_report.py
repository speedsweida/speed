# Contrôle financier AVANT publication (lecture seule, compte « Robot » : aucun droit d'écriture sur les finances).
# N'accepte ni ne refuse aucune demande de retrait. Affiche seulement des totaux (aucun nom, numéro ni compte Sham Cash).
import os, sys, time, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from robot_sync import http, val, KEY, FS, EMAIL, PW
if not (EMAIL and PW): sys.exit('compte Robot non configuré')
a = http('POST', f'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={KEY}', {'email': EMAIL, 'password': PW, 'returnSecureToken': True})
if not a: sys.exit('connexion du robot impossible')
tok = a['idToken']
def all_docs(c):
    out, page = [], ''
    while True:
        r = http('GET', f'{FS}/{c}?pageSize=300' + (f'&pageToken={page}' if page else ''), None, tok)
        if r is None: print(f'  {c} : lecture refusée'); return out
        out += [{'id': d['name'].split('/')[-1], **{k: val(v) for k, v in d.get('fields', {}).items()}} for d in r.get('documents', [])]
        page = r.get('nextPageToken')
        if not page: return out
restos = {d['id'] for d in all_docs('restos')}
priv = {d['id']: d.get('role', '') for d in all_docs('private')}
wals, wd, cs = all_docs('wallets'), all_docs('wd'), all_docs('cashset')
usd = lambda c: f'{c / 100:,.2f} $'.replace(',', ' ')
isR = lambda u: u in restos or priv.get(u) == 'resto'
print('=== Contrôle financier avant publication (lecture seule) ===')
for who, f in [('restaurants', isR), ('chauffeurs et autres', lambda u: not isR(u))]:
    W = [w for w in wals if f(w['id'])]; pos = [w for w in W if (w.get('bal') or 0) > 0]
    print(f'Soldes Speed — {who} : {len(pos)} compte(s) avec un solde, total {usd(sum(int(w.get("bal") or 0) for w in pos))}')
    P = [x for x in wd if x.get('status') == 'pending' and f(x.get('uid', ''))]
    print(f'Demandes de retrait EN ATTENTE — {who} : {len(P)}, total {usd(sum(int(x.get("amt") or 0) for x in P))}' + (' (non traitées automatiquement)' if P else ''))
R = [x for x in wd if x.get('status') == 'rejected' and isR(x.get('uid', ''))]
print(f'Retraits de restaurants déjà refusés (déjà revenus sur le solde) : {len(R)}, total {usd(sum(int(x.get("amt") or 0) for x in R))}')
neg = [w for w in wals if (w.get('bal') or 0) < 0]; print(f'Soldes négatifs : {len(neg)} (attendu : 0)')
print(f'Versements de commissions en espèces enregistrés : {len(cs)}, dont restaurants {len([x for x in cs if isR(x.get("who", ""))])}')
print('Rien n\'a été modifié.')
