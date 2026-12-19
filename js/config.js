// =====================================================================
//  Speed — configuration
//  1) Collez ici la configuration de VOTRE projet Firebase (voir README).
//     Tant que apiKey est vide, l'appli tourne en « mode démo » :
//     les données restent dans le navigateur (utile pour tester).
// =====================================================================
export const FIREBASE = {
  apiKey: "AIzaSyBj2JmKFIIzfe_ZdPNMHOGEJTPRWRQ5WJI",
  authDomain: "osgo-soueida.firebaseapp.com",
  projectId: "osgo-soueida",
  storageBucket: "osgo-soueida.firebasestorage.app",
  messagingSenderId: "463208514442",
  appId: "1:463208514442:web:e8d051856ff81cdfc5be73"
};

// Fond de carte. OpenStreetMap est gratuit mais limité à un usage modéré :
// pour beaucoup d'utilisateurs, créez une clé gratuite MapTiler et remplacez l'URL.
export const TILES = {
  url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  maxZoom: 19
};

// Calcul d'itinéraire (distance et durée réelles par la route). Serveur public gratuit OSRM.
// Si le serveur ne répond pas, l'appli estime la distance à vol d'oiseau × 1,3.
export const ROUTER = "https://router.project-osrm.org/route/v1/driving/";
// serveurs d'itinéraire gratuits (OpenStreetMap, couvrent Soueïda) : le 2e prend le relais si le 1er ne répond pas
export const ROUTERS = [ROUTER, "https://routing.openstreetmap.de/routed-car/route/v1/driving/"];

// Centre et zoom de départ (Soueïda)
export const START = { lat: 32.709, lon: 36.5695, zoom: 11 };

// Tarifs par défaut (en $), modifiables ensuite dans l'écran Administration
// Montants en dollars. cur = monnaie affichée ('SYP' ou 'USD'), rate = nouvelles livres syriennes pour 1 $ (affichage et saisie en anciennes livres : × 100, voir OLD dans app.js)
// (taux officiel moyen du 25/11/2026 : 134,50 — à mettre à jour dans l'écran Administration)
export const TARIFS = { tb: 1, tk: 0.35, pb: 1.5, pk: 0.3, fb: 0.5, fk: 0.15, cur: 'SYP', rate: 134.5, wm: 0, wf: 3 }; // wm = prix de la minute d'attente (0 = gratuit tant que l'admin ne le fixe pas)
export const COMMISSION = 15; // %

// Fréquence d'envoi de la position GPS du chauffeur (en secondes, et en mètres)
export const GPS_EVERY_S = 20;
// en course : position envoyée toutes les 4 s quand la voiture bouge (suivi en direct par le client)
export const GPS_JOB_MS = 4000;
export const GPS_MIN_M = 100;

// ---------------------------------------------------------------------
//  Administration cachée
//  - Aucune page ne contient de lien vers l'administration.
//  - Adresse secrète : https://…/osgo-soueida/#gestion-be34863c  (changez-la si vous voulez)
//  - Connexion par e-mail + mot de passe (compte Firebase Authentication),
//    et le compte doit aussi être déclaré dans la collection Firestore « admins ».
// ---------------------------------------------------------------------
export const ADMIN_ROUTE = 'gestion-be34863c';

// Mode démo seulement (sans Firebase) : identifiants de test, à ne pas utiliser en vrai.
// La vraie protection est celle de Firebase : en mode démo, tout reste dans le navigateur.
export const DEMO_ADMIN = { email: 'admin@osgo.demo', passSha256: '020e769ef9405ee76a4993d79582837ddcad8e05d749e4203f848248494de9f3' };

// Service de recharge (Cloudflare Worker « speed-topup ») : codes de recharge envoyés par e-mail depuis topup@speedsweida.com
// Adresse Speed (domaine personnalisé du Worker). L'ancienne adresse *.workers.dev reste active pour les pages déjà ouvertes.
export const TOPUP_URL = 'https://topup.speedsweida.com';
// service de sécurité des comptes (confirmation d'e-mail, mot de passe oublié) : noreply@speedsweida.com
export const SEC_URL = 'https://api.speedsweida.com';
// Firebase App Check par Cloudflare Turnstile (docs/INFRASTRUCTURE.md) : vide = éteint. Coller ici la « clé du site » (publique), jamais la clé secrète.
export const APPCHECK = { sitekey: '' };
// Identifiant Firebase unique (UID) du propriétaire de Speed : le même que dans firestore.rules (ownerUid).
// Seul ce compte, avec le rôle « owner », a tous les droits dans Speed Admin.
export const OWNER_UID = 'fR2BDxSjx6hP5JDmZs4l9LXd7Ws1';
