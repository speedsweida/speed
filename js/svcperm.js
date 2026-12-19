// Speed : services Taxi / Repas — 3 niveaux d'autorisation, calculés de la même façon partout (applis, serveur, tests).
//  0. qualifications du chauffeur validées par Speed (pros.skills ; verrouillées pour un chauffeur validé)
//  1. Speed Admin → flotte : fleetperm/{flotte}.svc (écrit seulement par l'équipe « drivers »)
//  2. flotte → chauffeur : fdsvc/{chauffeur} = { fleet, svc } (propriétaire de la flotte, employé « drivers » ou Speed Admin)
//  3. préférence du chauffeur : pros.pref (le chauffeur, comme le bouton de préférences d'Uber Driver)
// Compatibilité : un niveau absent (ancien compte, ancienne version) ne restreint rien de plus qu'aujourd'hui
// et n'accorde jamais rien : un service doit toujours être dans les qualifications du chauffeur.
// Les règles Firebase (firestore.rules, fonction wsOk) vérifient la même chose côté serveur à l'acceptation d'une mission.
export const WS = ['taxi', 'food'];
// Moto Taxi : même autorisation que le taxi (aucun niveau ni document en plus) ; le véhicule « moto » est vérifié à part (js/moto.js, règles Firebase)
export const permOf = s => s === 'moto' ? 'taxi' : s;
export const isWS = s => WS.includes(permOf(s));
const L = v => Array.isArray(v) ? v.filter(s => WS.includes(s)) : null;

/**
 * p : { skills, fleet, pref }  (document pros)
 * fp : document fleetperm de la flotte du chauffeur (ou null)
 * fd : document fdsvc du chauffeur (ou null ; ignoré s'il concerne une autre flotte)
 * → { taxi: { ok, on, why }, food: { ok, on, why }, on: [...] }
 *   ok = autorisé (niveaux 0 à 2) ; on = autorisé ET choisi par le chauffeur ; why = 'skill' | 'admin' | 'fleet' | null
 */
export function svcState(p, fp, fd) {
  p = p || {}; const fleet = p.fleet || '', sk = Array.isArray(p.skills) ? p.skills : null;
  const fs = fleet && fp ? L(fp.svc) : null, ds = fleet && fd && fd.fleet === fleet ? L(fd.svc) : null, pref = L(p.pref);
  const out = { on: [] };
  for (const s of WS) {
    const why = sk && !sk.includes(s) ? 'skill' : fs && !fs.includes(s) ? 'admin' : ds && !ds.includes(s) ? 'fleet' : null;
    const on = !why && (!pref || pref.includes(s));
    out[s] = { ok: !why, on, why }; if (on) out.on.push(s);
  }
  return out;
}
// un chauffeur peut-il recevoir ce service ? (services autres que Taxi / Repas : inchangés)
export const canWork = (st, service) => !isWS(service) || !!(st && st[permOf(service)] && st[permOf(service)].on);
// liste publiée pour l'envoi des missions (pros.wsvc, pos.svc) : null = ancienne version → filtrage habituel par les qualifications
export const pubOk = (wsvc, service) => !isWS(service) || !Array.isArray(wsvc) || wsvc.includes(permOf(service));
// choix à 3 cases (Speed Admin, Speed Fleet) ↔ liste
export const MODES = { both: ['taxi', 'food'], taxi: ['taxi'], food: ['food'] };
export const modeOf = l => !Array.isArray(l) ? 'both' : l.includes('taxi') && l.includes('food') ? 'both' : l.includes('taxi') ? 'taxi' : l.includes('food') ? 'food' : 'none';
