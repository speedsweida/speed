// Appels au service des contrats (serveur « speed-security », /k/…). Mode démo (tests) : le même moteur, sur les données du navigateur.
import { SEC_URL } from './config.js?v=__V__';
export async function ctrCall(store, path, body) {
  if (store.mode === 'demo') return demo(store, path, body || {});
  try {
    const r = await fetch(SEC_URL + '/k/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await store.token() }, body: JSON.stringify(body || {}) });
    const j = await r.json().catch(() => ({})); return { s: r.status, ...j, ok: r.status === 200 };
  } catch (e) { return { s: 0, ok: false, err: 'net' }; }
}
async function demo(store, path, body) {
  const [{ ctrApi, sha256 }, { requiredPhotos }] = await Promise.all([import('./ctrcore.js?v=__V__'), import('./account.js?v=__V__')]);
  const cut = p => { const i = p.lastIndexOf('/'); return [p.slice(0, i), p.slice(i + 1)]; }, get = async p => { const d = await store.get(...cut(p)); if (!d) return null; const { id, ...data } = d; return { data }; };
  const db = { get, has: async p => { const d = await get(p); return d && { t: +d.data.at || 0 }; },
    commit: async W => { for (const w of W) if (w.pre && 'exists' in w.pre && w.pre.exists !== !!await get(w.path)) throw Object.assign(new Error('conflict'), { status: 409 }); await store.batch(W.map(w => [...cut(w.path), w.data])); } };
  const X = { uid: store.uid, email: store.email || '', ownerUid: '', demoOwner: !!(store.isAdmin && store.admin && store.admin.role === 'owner'), now: Date.now(), ua: navigator.userAgent, ipH: '', photos: requiredPhotos, seal: s => sha256('demo|' + s), out: [] };
  const [s, r] = await ctrApi(db, X, path, JSON.parse(JSON.stringify(body))); if (s === 200) (window.__ctrOut = window.__ctrOut || []).push(...X.out);
  return { s, ...r, ok: s === 200 };
}
