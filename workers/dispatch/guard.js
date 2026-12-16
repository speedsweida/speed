// Réglages de Smart Dispatch : le mode réel n'existe que s'il a été enregistré par le PROPRIÉTAIRE, à travers ce service.
// Le service vérifie son compte Firebase, écrit config/dispatch lui-même et le scelle (HMAC avec CODE_KEY, jamais visible).
// Un employé, une base modifiée à la main ou d'anciennes règles Firebase ne peuvent donc pas allumer l'envoi ni changer un réglage actif.
import { hmac, idt, gtoken, PROJECT } from '../security/core.js';
import { OWNER_UID } from '../../js/config.js';
import { cleanCfg } from './v2.js';
import { enc, dec } from '../push/push.js';

const OWNER = () => globalThis.__SPEED_OWNER || OWNER_UID;
const canon = x => Array.isArray(x) ? '[' + x.map(canon).join() + ']' : x && typeof x === 'object' ? '{' + Object.keys(x).sort().map(k => JSON.stringify(k) + ':' + canon(x[k])).join() + '}' : JSON.stringify(x ?? null);
export const seal = (env, cfg) => { const { sig, ...c } = cfg; return hmac(env, 'dispatch|' + canon(c)); };
export async function sealed(env, cfg) { if (!cfg || typeof cfg.sig !== 'string' || !env.CODE_KEY || cfg.by !== OWNER()) return false; return (await seal(env, cfg)) === cfg.sig; }
/** mode réel : interrupteur du service, choix du propriétaire (mode + liveOn, lus aussi par les téléphones) et sceau valide */
export const isLive = async (env, cfg) => env.DISPATCH_LIVE === '1' && !!cfg && cfg.mode === 'live' && cfg.liveOn === true && await sealed(env, cfg);

const NUM = { lead: [3, 30, 10], buffer: [0, 15, 2], radius: [1, 60, 8], maxBatch: [1, 5, 2], maxRestKm: [0, 20, 1.5], maxDetourMin: [0, 60, 8], maxExtraDelayMin: [0, 60, 10], bonusPct: [0, 100, 50], offerSec: [20, 170, 30] };
const V2K = ['target', 'batch', 'maxOrders', 'maxDelayMin', 'maxBagMin', 'searchMin', 'minExtra', 'payKm', 'payMin', 'minSave', 'radius', 'roads', 'peakOn', 'peak', 'peakDelayMin', 'peakSearchMin', 'offerSec', 'horizonMin', 'listFood', 'costKm'];
export function cleanDispatch(b = {}) {
  const o = { mode: ['off', 'sim', 'live'].includes(b.mode) ? b.mode : 'off', engine: b.engine === 'v2' ? 'v2' : 'v1', batch: b.batch !== false, grouping: b.grouping === true, prio: b.prio === 'km' ? 'km' : 'eta' };
  for (const [k, [a, z, d]] of Object.entries(NUM)) { const v = +b[k]; o[k] = b[k] != null && b[k] !== '' && Number.isFinite(v) ? Math.min(z, Math.max(a, v)) : d; }
  const c = cleanCfg(b.v2 && typeof b.v2 === 'object' ? b.v2 : {}); o.v2 = {};
  for (const k of V2K) { const v = k === 'listFood' ? (b.v2 || {}).listFood !== false : c[k]; o.v2[k] = k === 'peak' ? (v.flat().every(h => Number.isFinite(+h) && h >= 0 && h <= 24) && v.length <= 6 ? v.flatMap(x => x.slice(0, 2)).map(Number) : [13, 16, 19, 23]) : typeof v === 'boolean' ? v : +v; }
  o.v2.peak = Array.from({ length: o.v2.peak.length >> 1 }, (_, i) => ({ a: o.v2.peak[2 * i], b: o.v2.peak[2 * i + 1] })); // Firestore n'accepte pas une liste de listes
  return o;
}
// heures de pointe relues comme [[début, fin], …] par le moteur et Speed Admin
export const peakIn = p => Array.isArray(p) ? p.map(x => Array.isArray(x) ? x : x && typeof x === 'object' ? [+x.a, +x.b] : null).filter(x => x && x.every(Number.isFinite)) : p;

/** POST /d/set : le propriétaire enregistre les réglages (mode réel compris). */
export async function setDispatch(env, deps, tok, b) {
  const f = deps.fetch || fetch, u = await idt(env, f).me(tok); if (!u) return [401, 'connexion requise'];
  const base = env.FS_BASE || `https://firestore.googleapis.com/v1/projects/${env.PROJECT || PROJECT}/databases/(default)/documents`, root = base.replace(/^https?:\/\/[^/]+\/v1\//, ''), H = { Authorization: 'Bearer ' + await gtoken(env, f), 'Content-Type': 'application/json' };
  const r = u.localId === OWNER() ? await f(`${base}/admins/${u.localId}`, { headers: H }) : null, a = r && r.ok ? (await r.json()).fields || {} : null;
  if (!a || !a.role || dec(a.role) !== 'owner' || (a.active && dec(a.active) === false)) return [403, 'réservé au propriétaire'];
  const c = cleanDispatch(b && b.cfg); if (c.mode === 'live' && env.DISPATCH_LIVE !== '1') return [409, 'envoi automatique non autorisé sur le service'];
  const d = { ...c, liveOn: c.mode === 'live', by: u.localId, upd: Date.now() }; d.sig = await seal(env, d);
  const w = await f(base + ':commit', { method: 'POST', headers: H, body: JSON.stringify({ writes: [{ update: { name: `${root}/config/dispatch`, fields: Object.fromEntries(Object.entries(d).map(([k, v]) => [k, enc(v)])) } }] }) });
  return w.ok ? [200, { cfg: d }] : [502, 'base indisponible'];
}
