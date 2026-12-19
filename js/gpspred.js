// Suivi GPS économe, aussi précis : le chauffeur n'envoie pas une position que le téléphone du client peut calculer lui-même.
// Les deux côtés utilisent LA MÊME estimation (vitesse entre les deux dernières positions ENVOYÉES, prolongée) : le chauffeur compare
// sa vraie position à cette estimation et envoie dès que l'écart dépasse ERR_M, ou au plus tard après MAX_MS.
// Près d'une arrivée et à l'arrêt : rythme d'avant, inchangé. L'attribution des commandes lit la fiche « pros », jamais touchée ici.
export const ERR_M = 12, MAX_MS = 12000;
const R = 111195, rad = Math.PI / 180;
export const dist = (a, b) => Math.hypot((b.lat - a.lat) * R, (b.lon - a.lon) * R * Math.cos(a.lat * rad)); // mètres (courtes distances)
/** position estimée à l'instant t, à partir des deux dernières positions envoyées { lat, lon, at } ; sans estimation fiable : la dernière */
export function predict(prev, last, t) {
  if (!last) return null; const here = { lat: last.lat, lon: last.lon };
  if (!prev) return here; const gap = last.at - prev.at; if (!(gap >= 1000 && gap <= MAX_MS + 8000)) return here;
  const v = dist(prev, last) / gap * 1000; if (v < 2 || v > 45) return here;
  const k = Math.max(0, Math.min(MAX_MS, t - last.at)) / gap;
  return { lat: last.lat + (last.lat - prev.lat) * k, lon: last.lon + (last.lon - prev.lon) * k };
}
/** vrai : l'autre côté se trompe (virage, arrêt) : envoyer sans attendre le rythme normal, 2 s au moins entre deux envois */
export const wrong = (prev, last, live, t) => { if (!prev || !last || t - last.at < 2000) return false; const p = predict(prev, last, t); return dist(p, last) > 1 && dist(p, live) > ERR_M; };
/** vrai : l'autre côté sait déjà où est la voiture à ERR_M près, inutile d'envoyer */
export const known = (prev, last, live, t) => !!prev && !!last && t - last.at < MAX_MS && dist(predict(prev, last, t), live) <= ERR_M;
