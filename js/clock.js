// Heure commune des téléphones. Une offre de course dure moins d'une minute : avec une horloge de téléphone décalée, elle paraissait déjà
// expirée et le chauffeur ne la voyait jamais (seules les offres de l'équipe, 20 min, arrivaient). On mesure le décalage avec l'en-tête « Date »
// de notre propre site et on corrige Date.now() dans l'appli. Aucun service extérieur, aucune donnée envoyée.
const raw = Date.now.bind(Date), S = { off: 0, at: 0 };
export const clockOff = () => S.off;
/** Décalage (ms) d'après une réponse : milieu de l'aller-retour ; 0 si l'écart est dans la marge de mesure. */
export function offsetOf(dateHeader, t0, t1) { const d = Date.parse(dateHeader || ''); if (!Number.isFinite(d) || t1 - t0 > 8000) return null; const o = d + 500 - (t0 + t1) / 2; return Math.abs(o) < 3000 ? 0 : Math.round(o); }
async function once(f) { const t0 = raw(), r = await f(new URL('../manifest.webmanifest?clock=' + t0, import.meta.url), { method: 'HEAD', cache: 'no-store' }), t1 = raw(); if (!r.ok || +(r.headers.get('age') || 0) > 2) return null; return offsetOf(r.headers.get('date'), t0, t1); }
export async function syncClock(f = fetch) {
  try { let o = await once(f); if (o == null) return S.off; if (o !== 0) { const b = await once(f); if (b == null || Math.abs(b - o) > 4000) return S.off; o = Math.round((o + b) / 2); } S.off = o; S.at = raw(); } catch (e) {} return S.off;
}
if (typeof window !== 'undefined') {
  Date.now = () => raw() + S.off; // heure corrigée partout : offres, commandes, positions
  syncClock(); setInterval(() => { if (!document.hidden) syncClock(); }, 10 * 60e3);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && raw() - S.at > 60e3) syncClock(); });
  window.__speedClock = { off: clockOff, sync: syncClock };
}
