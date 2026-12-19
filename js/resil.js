// Résistance à la charge et aux coupures : attentes progressives au hasard (tous les téléphones ne réessaient pas au même instant),
// reconnaissance des erreurs passagères, et un bandeau clair au lieu de données fictives. Aucune dépendance : testé dans Node.
export const wait = ms => new Promise(r => setTimeout(r, ms));
/** attente avant l'essai i (0, 1, 2…) : double à chaque fois, plafonnée, entre 50 % et 100 % de la valeur */
export const backoff = (i, base = 800, max = 30000, rnd = Math.random) => { const v = Math.min(max, base * 2 ** Math.min(i, 10)); return Math.round(v / 2 + rnd() * v / 2); };
const BUSY = /resource-exhausted|unavailable|deadline-exceeded|too-many-requests|network-request-failed|internal|aborted|cancelled|quota|http (429|5\d\d)|failed to fetch|networkerror|load failed/i;
/** erreur passagère (charge, quota, réseau) : réessayer a un sens ; un refus des règles, jamais */
export const isBusy = e => { const s = String((e && (e.code || e.message)) || e || ''); return !/permission-denied|unauthenticated|invalid-argument/.test(s) && BUSY.test(s); };

const TX = {
  ar: { busy: 'في ضغط كبير أو الاتصال ضعيف. عم نحاول من جديد تلقائياً…', ord: 'عم نرسل طلبك… لا تغلق التطبيق', ko: 'ما قدرنا نرسل طلبك بسبب الضغط أو الاتصال. لم يُسجَّل أي طلب، جرّب بعد دقيقة.' },
  fr: { busy: 'Forte affluence ou connexion faible. Nouvel essai automatique…', ord: 'Envoi de votre commande… gardez l’application ouverte', ko: 'Votre commande n’a pas pu partir (affluence ou réseau). Aucune commande n’a été enregistrée : réessayez dans une minute.' },
  en: { busy: 'Very busy or weak connection. Retrying automatically…', ord: 'Sending your order… keep the app open', ko: 'Your order could not be sent (busy or network). No order was recorded: please try again in a minute.' }
};
export const busyText = (k, lang) => (TX[lang] || TX.ar)[k] || '';
const lng = () => { try { return localStorage.getItem('osgo-lang') || 'ar'; } catch (e) { return 'ar'; } };
/** bandeau en haut de l'écran, même style que l'annonce de l'équipe (.annb) ; k = '' : retiré */
export function busyBar(k) {
  if (typeof document === 'undefined' || !document.body) return;
  let el = document.getElementById('busyb'); if (!k) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'busyb'; el.className = 'annb'; el.setAttribute('role', 'status'); document.body.prepend(el); }
  const s = '⏳ ' + busyText(k, lng()); if (el.textContent !== s) { el.textContent = ''; const x = document.createElement('span'); x.textContent = s; el.appendChild(x); }
}
