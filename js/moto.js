// Speed Moto Taxi — موتو تاكسي : réglages et calculs du service, partagés par les applis, le serveur et les tests (aucune lecture ni écriture ici).
// Même système que le taxi (carte, arrêts, attente, suivi, partage, paiement) ; seuls changent : le véhicule (moto, 1 passager), le prix et la commission.
// Réglages : champ « moto » de config/tarifs, déjà chargé par toutes les applis → aucune lecture Firebase en plus.
//   { on, tb, tk, min, wm, comm, commH }  montants en dollars comme les autres tarifs ; commH = historique (js/money.js, rateAt)
// ÉTEINT par défaut, et impossible à allumer tant que la prise en charge, le prix au km et la commission ne sont pas fixés par le propriétaire.
export const MOTO_VEH = 1; // T.vehs : 0 voiture, 1 moto, 2 vélo…
export const isMoto = s => s === 'moto';
export const isRide = s => s === 'taxi' || s === 'moto'; // transport d'une personne
const num = v => v === null || v === undefined || v === '' || !Number.isFinite(+v) ? null : +v;
export function motoCfg(cfg) { const m = (cfg && cfg.moto) || {}; return { on: m.on === true, tb: num(m.tb), tk: num(m.tk), min: num(m.min) || 0, wm: Math.max(0, num(m.wm) || 0), comm: num(m.comm), commH: m.commH }; }
/** prix et commission fixés et valables ? (condition pour allumer, vérifiée aussi par les règles Firebase) */
export function motoReady(cfg) { const m = motoCfg(cfg); return m.tb !== null && m.tb >= 0 && m.tk !== null && m.tk > 0 && m.min >= 0 && m.comm !== null && m.comm >= 0 && m.comm <= 50; }
export const motoOn = cfg => motoCfg(cfg).on && motoReady(cfg);
/** prix d'une course : prise en charge + km, jamais sous le prix minimum */
export function motoFee(cfg, km) { const m = motoCfg(cfg); return Math.max(m.min, (m.tb || 0) + (m.tk || 0) * Math.max(0, +km || 0)); }
/** le véhicule du chauffeur convient-il ? Moto Taxi : moto seulement. Autres services : rien ne change. */
export const motoVeh = (p, service) => !isMoto(service) || (p && p.veh !== undefined && p.veh !== null && p.veh !== '' && +p.veh === MOTO_VEH);
// dessin de la moto (bleu et blanc de Speed)
export const MOTO_ICO = '<circle cx="5.5" cy="16.5" r="3"/><circle cx="18.5" cy="16.5" r="3"/><path d="M5.5 16.5l3-5h6l4 5M8.5 11.5L7 9H4.5M14.5 11.5L13 6.5h3M10 16.5h4.5"/>';
const TX = {
  fr: { name: 'Speed Moto Taxi', sub: 'Une place, rapide en ville', safe: 'Casque obligatoire · 1 passager', send: 'Commander Speed Moto Taxi', meta: (k, m) => `1 place · ${k} · ~${m} min`, drv: n => `${n} moto${n > 1 ? 's' : ''} proche${n > 1 ? 's' : ''}`, off: 'Speed Moto Taxi est arrêté pour le moment.', ws: 'Taxi et Moto Taxi — تكسي وموتو تاكسي', svc: 'Moto Taxi', none: 'Aucune moto en ligne à proximité pour l’instant' },
  ar: { name: 'سبيد موتو تاكسي', sub: 'راكب واحد، أسرع داخل المدينة', safe: 'الخوذة إلزامية · راكب واحد', send: 'اطلب سبيد موتو تاكسي', meta: (k, m) => `راكب واحد · ${k} · ~${m} د`, drv: n => `${n} موتو قريب`, off: 'خدمة موتو تاكسي متوقفة حالياً.', ws: 'تكسي وموتو تاكسي', svc: 'موتو تاكسي', none: 'ما في موتو متصل قريب حالياً' },
  en: { name: 'Speed Moto Taxi', sub: 'One seat, quick in town', safe: 'Helmet required · 1 passenger', send: 'Order Speed Moto Taxi', meta: (k, m) => `1 seat · ${k} · ~${m} min`, drv: n => `${n} motorbike${n > 1 ? 's' : ''} nearby`, off: 'Speed Moto Taxi is off for now.', ws: 'Taxi and Moto Taxi — تكسي وموتو تاكسي', svc: 'Moto Taxi', none: 'No motorbike online nearby right now' }
};
export const motoT = (lang, k, ...a) => { const v = (TX[lang] || TX.ar)[k]; return typeof v === 'function' ? v(...a) : v; };
