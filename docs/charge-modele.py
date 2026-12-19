# Modèle de charge de Speed, tiré du code (js/app.js : fréquence GPS et écoutes ; tests/worker_runtime.mjs : lectures du serveur). ESTIMATION, pas une mesure de production.
# python3 docs/charge-modele.py   — prix Firestore région simple relevés le 08/12/2026 (docs/cout-firebase-model.py)
PR, PW, EG = .03 / 1e5, .09 / 1e5, .12
FREE_R, FREE_W, D = 50_000, 20_000, 30
def jour(n, jours, eco=False):
    """n commandes par jour, `jours` jours d'historique, eco : avec les allègements proposés"""
    drv = max(5, round(n / 10)); rest = max(8, round(n / 12)); staff = 2 + n // 150
    # une course de 22 min : 13 min de route (1 position / 5 s), 9 min sur place (1 / 30 s)
    gps = (13 * 60 / (10 if eco else 5) + 9 * 2)
    w = {'positions pendant la course': n * gps, 'chauffeurs en attente (6 h, présence + position)': drv * 6 * 50, 'commande (création, offre, étapes, contacts, argent)': n * 16}
    hist = min(90, jours)
    r = {'position vue par le client et le restaurant': n * gps * 1.4, 'règles de sécurité (vérifications)': n * 16 * 2 + n * gps * .2,
         'clients : ouverture': n * 3 * 2 * (rest + 25), 'serveur (attribution, notifications)': n * 8 * 5 + 2160 * 3,
         'chauffeurs : leur historique à chaque ouverture': drv * 3 * min(2000, (30 if eco else jours) * n / drv),
         'restaurants : leur historique à chaque ouverture': rest * 2 * min(2000, (30 if eco else jours) * n / rest),
         'équipe : commandes à chaque ouverture': staff * 4 * n * (7 if eco else hist), 'équipe : mises à jour en direct': staff * (n * 16 + drv * 6 * 30) * .6}
    R, W = sum(r.values()), sum(w.values()); eg = max(0, R * D * 1.5 / 1024 / 1024 - 10) * EG
    return R, W, (max(0, R - FREE_R) * PR + max(0, W - FREE_W) * PW) * D + eg, r, w
if __name__ == '__main__':
    f = lambda x: f'{x:,.0f}'.replace(',', ' ')
    for eco in (False, True):
        print('AVEC ALLÈGEMENTS' if eco else 'AUJOURD’HUI (production et version finale : mêmes écoutes)')
        for n in (20, 50, 100, 300, 1000, 5000):
            for j in (30, 365):
                R, W, c, r, w = jour(n, j, eco); print(f'  {n:>5} commandes/jour, {j:>3} jours d’historique : {f(R):>12} lectures, {f(W):>10} écritures / jour → {c:7.0f} $/mois')
        for what, i, lim in (('lectures', 0, FREE_R), ('écritures', 1, FREE_W)): print('  quota gratuit atteint (', what, ') à', next(n for n in range(5, 5000) if jour(n, 90, eco)[i] > lim), 'commandes/jour (90 jours d’historique)')
    R, W, c, r, w = jour(100, 90)
    for k, v in {**r, **w}.items(): print(f'   {f(v):>9}  {k}')
