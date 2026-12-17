// Réglages de Smart Dispatch : réservés au PROPRIÉTAIRE, à travers ce service.
// Le service vérifie son compte Firebase, écrit config/dispatch lui-même et le scelle (HMAC avec CODE_KEY, jamais visible).
// Un employé, une base modifiée à la main ou d'anciennes règles Firebase ne peuvent donc pas allumer le mode réel.
// Trois interrupteurs indépendants :
//   auto      : attribution automatique taxi + repas (workers/dispatch/auto.js) : reste ALLUMÉE, comme en production depuis #68 ;
//   mode live : éteint ; regroupement V2 (workers/dispatch/run2.js) — il faut EN PLUS la variable DISPATCH_LIVE = "1" sur le service, absente aujourd'hui ;
//   espèces   : formule unique (config/cash.grpFrom), PR financière séparée.
import { hmac, idt, gtoken, PROJECT } from '../security/core.js';
import { OWNER_UID } from '../../js/config.js';
import { cleanCfg } from './v2.js';

const enc = v => v === null || v === undefined ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) }
  : typeof v === 'number' ? { doubleValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } } : { stringValue: String(v) };
const OWNER = () => globalThis.__SPEED_OWNER || OWNER_UID;
// écriture stable (ordre des champs sans importance) ; « id » et « _ut » sont ajoutés par les lecteurs, jamais enregistrés
const canon = x => Array.isArray(x) ? '[' + x.map(canon).join() + ']' : x && typeof x === 'object' ? '{' + Object.keys(x).sort().map(k => JSON.stringify(k) + ':' + canon(x[k])).join() + '}' : JSON.stringify(x ?? null);
export const seal = (env, cfg) => { const { sig, id, _ut, ...c } = cfg; return hmac(env, 'dispatch|' + canon(c)); };
const SEEN = { k: '', ok: false }; // même réglage : sceau déjà vérifié (calcul du serveur)
export async function sealed(env, cfg) {
  if (!cfg || typeof cfg.sig !== 'string' || !env.CODE_KEY || cfg.by !== OWNER()) return false;
  const k = canon(cfg); if (SEEN.k !== k) { SEEN.ok = (await seal(env, cfg)) === cfg.sig; SEEN.k = k; } return SEEN.ok;
}
/**
 * attribution automatique taxi + repas : allumée, sauf si config/dispatch.auto vaut false. C'est le réglage déjà en vigueur en production
 * depuis #68 (aucun réglage = allumée) : la publication de cette version ne l'éteint donc pas et n'a aucun paramètre à convertir.
 * L'éteindre ou la rallumer reste réservé au propriétaire : règles Firebase v30 (config/dispatch) et POST /d/set.
 */
export const isAuto = (env, cfg) => !(cfg && cfg.auto === false);
/** regroupement V2 réel : variable du service, choix du propriétaire et sceau */
export const isLive = async (env, cfg) => env.DISPATCH_LIVE === '1' && !!cfg && cfg.mode === 'live' && cfg.liveOn === true && await sealed(env, cfg);

const NUM = { lead: [3, 30, 10], buffer: [0, 15, 2], radius: [1, 60, 8], maxBatch: [1, 5, 2], maxRestKm: [0, 20, 1.5], maxDetourMin: [0, 60, 8], maxExtraDelayMin: [0, 60, 10], bonusPct: [0, 100, 50], offerSec: [20, 120, 45] };
const V2K = ['target', 'batch', 'maxOrders', 'maxDelayMin', 'maxBagMin', 'searchMin', 'minExtra', 'payKm', 'payMin', 'minSave', 'radius', 'roads', 'peakOn', 'peak', 'peakDelayMin', 'peakSearchMin', 'offerSec', 'horizonMin', 'listFood', 'costKm'];
export function cleanDispatch(b = {}) {
  const o = { auto: b.auto !== false, mode: ['off', 'sim', 'live'].includes(b.mode) ? b.mode : 'off', engine: b.engine === 'v2' ? 'v2' : 'v1', batch: b.batch !== false, prio: b.prio === 'km' ? 'km' : 'eta' };
  for (const [k, [a, z, d]] of Object.entries(NUM)) { const v = +b[k]; o[k] = b[k] != null && b[k] !== '' && Number.isFinite(v) ? Math.min(z, Math.max(a, v)) : d; }
  const v2 = b.v2 && typeof b.v2 === 'object' ? b.v2 : {}, c = cleanCfg(v2); o.v2 = {};
  for (const k of V2K) { const v = k === 'listFood' ? v2.listFood !== false : c[k]; o.v2[k] = k === 'peak' ? (v.length <= 6 && v.flat().every(h => h >= 0 && h <= 24) ? v : [[13, 16], [19, 23]]).map(([a, b]) => ({ a, b })) : typeof v === 'boolean' ? v : +v; } // Firestore refuse une liste de listes
  return o;
}
/** POST /d/set : le propriétaire enregistre les réglages. */
export async function setDispatch(env, deps, tok, b) {
  const f = deps.fetch || fetch, u = await idt(env, f).me(tok); if (!u) return [401, 'connexion requise'];
  const base = env.FS_BASE || `https://firestore.googleapis.com/v1/projects/${env.PROJECT || PROJECT}/databases/(default)/documents`, root = base.replace(/^https?:\/\/[^/]+\/v1\//, '');
  if (u.localId !== OWNER()) return [403, 'réservé au propriétaire'];
  const H = { Authorization: 'Bearer ' + await gtoken(env, f), 'Content-Type': 'application/json' }, r = await f(`${base}/admins/${u.localId}`, { headers: H }), a = r.ok ? (await r.json()).fields || {} : {};
  if ((a.role || {}).stringValue !== 'owner' || (a.active || {}).booleanValue === false) return [403, 'réservé au propriétaire'];
  if (!env.CODE_KEY) return [503, 'service non configuré'];
  const c = cleanDispatch(b && b.cfg); if (c.mode === 'live' && (env.DISPATCH_LIVE !== '1' || c.engine !== 'v2')) return [409, 'mode réel V2 verrouillé'];
  const d = { ...c, liveOn: c.mode === 'live', by: u.localId, upd: Date.now() }; d.sig = await seal(env, d);
  const w = await f(base + ':commit', { method: 'POST', headers: H, body: JSON.stringify({ writes: [{ update: { name: `${root}/config/dispatch`, fields: Object.fromEntries(Object.entries(d).map(([k, v]) => [k, enc(v)])) } }] }) });
  return w.ok ? [200, { cfg: d }] : [502, 'base indisponible'];
}
