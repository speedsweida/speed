# Speed : secours en cas de panne de Cloudflare Pages

## Comment ça marche

- **Deux copies du site :** à chaque version, le même code est publié sur **Cloudflare Pages**, qui sert le site normalement, et sur **GitHub Pages**, qui sert de copie de secours.
- **Le Worker de secours :** le Worker Cloudflare `speed-secours` sert la copie GitHub. Il est toujours en ligne sur **https://secours.speedsweida.com**, et la surveillance le contrôle toutes les 30 minutes.
- **Pourquoi ça dure :** Cloudflare garde le certificat de speedsweida.com. GitHub n'a besoin d'aucun certificat pour notre domaine, donc rien n'expire, ni en mars 2027 ni plus tard.

## En cas de panne de Cloudflare Pages

Une alerte ntfy indique « Si Cloudflare Pages est en panne… ».

1. Ouvrez GitHub › Actions › **Secours** › Run workflow, choisissez le mode **activer**, puis cliquez sur Run.
   - speedsweida.com, www, driver, store, fleet, pro et support passent alors par la copie GitHub.
   - Les applis et les APK continuent de fonctionner, avec le même Firebase et les mêmes services.
2. Quand Cloudflare Pages fonctionne de nouveau : relancez **Secours** en mode **desactiver**.

Le mode `etat` affiche la situation sans rien changer.

**Il faut un réglage du jeton :** l'activation automatique demande la permission « Zone › Workers Routes › Edit » sur le jeton Cloudflare. Sans elle, le workflow affiche le lien et la manipulation à faire à la main : ajouter une route `adresse/*` vers `speed-secours` pour chaque adresse.

## Ce que le secours ne couvre pas

- **Panne totale de Cloudflare** (DNS compris) : rien ne peut répondre sur speedsweida.com. La copie reste lisible sur https://speedsweida.github.io/speed/, mais les connexions Firebase y sont refusées, car ce domaine n'est pas autorisé.
- **Panne des services :** Firebase, ntfy et les Workers de sécurité et de recharge ne dépendent pas de Pages. Le secours ne les remplace pas.
