// Couche de données de Speed Teams. Deux modes, même interface :
//  - firebase : base Speed (Firestore), avec réserve locale : les saisies faites sans réseau partent seules au retour de la connexion ;
//  - local : démonstration sans base, données fictives gardées dans ce téléphone seulement.
// Requêtes volontairement limitées à celles que Firestore sert SANS index composite (contrôlé par chk) : rien à créer dans la console.
import * as CFG from '../../js/config.js?v=__V__';
const { FIREBASE } = CFG;
export const INC = n => ({ __op: 'inc', n }), NOW = { __op: 'now' }, DEL = { __op: 'del' };
const cut = p => { const i = p.lastIndexOf('/'); return [p.slice(0, i), p.slice(i + 1)]; };
/** q : { eq: {champ: valeur}, has: [champ, valeur], ids: [de, à], range: [champ, de, à], order: [champ, sens], after, lim } */
export function chk(q) { const e = Object.keys(q.eq || {}).length, h = q.has ? 1 : 0; if (h && (e || q.range || q.order || q.ids)) throw new Error('requête à index composite (contient + autre)'); if (e && (q.range || q.order)) throw new Error('requête à index composite (égalité + tri)'); if (q.range && q.order && q.order[0] !== q.range[0]) throw new Error('requête à index composite (plage + tri)'); if (q.ids && (q.range || q.order)) throw new Error('requête à index composite (identifiants + tri)'); return q; }
export const M = { r: 0, w: 0, by: {} }; // compteur de lectures et d'écritures de cet appareil (écran Paramètres)
const mr = (c, n) => { M.r += Math.max(1, n); const k = c.split('/')[0]; M.by[k] = (M.by[k] || 0) + Math.max(1, n); };

export async function openDb(emu) { return FIREBASE.apiKey ? fire(emu) : local(); }

async function fire(emu) {
  const B = new URL('../../js/vendor/firebase/', import.meta.url).href;
  const [{ initializeApp, deleteApp }, A, F] = await Promise.all([import(B + 'firebase-app.js'), import(B + 'firebase-auth.js'), import(B + 'firebase-firestore.js')]);
  const app = initializeApp(FIREBASE, 'teams'), auth = A.getAuth(app);
  let db; try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }), experimentalAutoDetectLongPolling: true }); } catch (e) { db = F.getFirestore(app); }
  if (emu) { A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); F.connectFirestoreEmulator(db, '127.0.0.1', 8080); }
  const conv = v => v && v.__op === 'inc' ? F.increment(v.n) : v && v.__op === 'now' ? F.serverTimestamp() : v && v.__op === 'del' ? F.deleteField() : v instanceof Uint8Array ? F.Bytes.fromUint8Array(v) : Array.isArray(v) ? v.map(conv) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, conv(x)])) : v;
  const back = v => v && typeof v.toMillis === 'function' ? v.toMillis() : v && typeof v.toUint8Array === 'function' ? v.toUint8Array() : v;
  const out = d => { const x = d.data({ serverTimestamps: 'estimate' }); return { id: d.id, ...Object.fromEntries(Object.entries(x).map(([k, v]) => [k, back(v)])) }; };
  const Q = (c, q) => { chk(q); const K = []; for (const [k, v] of Object.entries(q.eq || {})) K.push(F.where(k, '==', v)); if (q.has) K.push(F.where(q.has[0], 'array-contains', q.has[1]));
    if (q.range) { K.push(F.where(q.range[0], '>=', q.range[1]), F.where(q.range[0], '<=', q.range[2])); } if (q.ids) K.push(F.where(F.documentId(), '>=', q.ids[0]), F.where(F.documentId(), '<=', q.ids[1]));
    if (q.order) K.push(F.orderBy(q.order[0], q.order[1])); else if (!q.range && !q.has) K.push(F.orderBy(F.documentId())); if (q.after != null) K.push(F.startAfter(q.after)); K.push(F.limit(q.lim || 50)); return F.query(F.collection(db, c), ...K); };
  const wait = auth.authStateReady ? auth.authStateReady() : new Promise(r => { const s = A.onAuthStateChanged(auth, () => { s(); r(); }); }); await wait;
  // alertes application fermée : après l'envoi réussi (même parti plus tard, au retour du réseau), le site prévient les téléphones des destinataires. Un échec ne gêne jamais l'appli.
  const ring = async ops => { const n = ops.filter(o => o.op === 'set' && o.p.startsWith('tmNotif/')).map(({ d }) => ({ to: d.to, kind: d.kind, txt: d.txt, go: d.go })); if (!n.length || !CFG.TEAMS_VAPID || !auth.currentUser) return; try { await fetch('/api/push', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await auth.currentUser.getIdToken() }, body: JSON.stringify({ n }) }); } catch (e) {} };
  let pend = 0; const on = new Set(), tell = e => on.forEach(f => f(pend, e));
  return {
    mode: 'firebase', me: () => auth.currentUser && !auth.currentUser.isAnonymous ? { uid: auth.currentUser.uid, email: auth.currentUser.email } : null,
    onPending: f => on.add(f), pending: () => pend,
    async login(em, pw) { await A.signInWithEmailAndPassword(auth, em, pw); }, async reset(em) { await A.sendPasswordResetEmail(auth, em); },
    async password(old, pw) { const u = auth.currentUser; await A.reauthenticateWithCredential(u, A.EmailAuthProvider.credential(u.email, old)); await A.updatePassword(u, pw); },
    // déconnexion : la réserve locale (données de l'entreprise) est effacée de l'appareil
    async logout() { await A.signOut(auth); try { await F.terminate(db); await F.clearIndexedDbPersistence(db); } catch (e) {} await deleteApp(app).catch(() => {}); },
    async createUser(em, pw) { const s = initializeApp(FIREBASE, 'new' + Date.now()), a = A.getAuth(s); if (emu) A.connectAuthEmulator(a, 'http://127.0.0.1:9099', { disableWarnings: true }); try { return (await A.createUserWithEmailAndPassword(a, em, pw)).user.uid; } finally { await A.signOut(a).catch(() => {}); await deleteApp(s).catch(() => {}); } },
    async get(p) { const s = await F.getDoc(F.doc(db, p)); mr(p, 1); return s.exists() ? out(s) : null; },
    async query(c, q = {}) { const s = await F.getDocs(Q(c, q)); mr(c, s.size); return s.docs.map(out); },
    watch(c, q, cb, err) { return F.onSnapshot(Q(c, q), s => { mr(c, s.docChanges().length); cb(s.docs.map(out)); }, e => err && err(e)); },
    // tout ou rien ; sans réseau, l'envoi est gardé sur l'appareil et repart seul : la promesse répond alors 'queued'
    async commit(ops) {
      const b = F.writeBatch(db); M.w += ops.length;
      for (const o of ops) { const r = F.doc(db, o.p); if (o.op === 'del') b.delete(r); else if (o.op === 'upd') b.update(r, conv(o.d)); else b.set(r, conv(o.d), o.op === 'merge' ? { merge: true } : {}); }
      pend++; tell(); let late = false; const run = b.commit().then(() => { pend--; tell(); ring(ops); return 'ok'; }, e => { pend--; tell(late ? e : null); throw e; });
      const r = await Promise.race([run, new Promise(z => setTimeout(() => z('queued'), navigator.onLine === false ? 250 : 12000))]); if (r === 'queued') { late = true; run.catch(() => {}); } return r;
    }
  };
}

// ---------- mode local (démonstration) ----------
async function local() {
  const { seed, canRead } = await import('./demo.js?v=__V__');
  const idb = await new Promise((r, j) => { const q = indexedDB.open('speed-teams-demo', 1); q.onupgradeneeded = () => q.result.createObjectStore('d'); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); });
  const D = new Map(); await new Promise(r => { const c = idb.transaction('d').objectStore('d').openCursor(); c.onsuccess = () => { const x = c.result; if (x) { D.set(x.key, x.value); x.continue(); } else r(); }; c.onerror = r; });
  const save = L => new Promise((r, j) => { const t = idb.transaction('d', 'readwrite'), s = t.objectStore('d'); for (const [k, v] of L) v === undefined ? s.delete(k) : s.put(v, k); t.oncomplete = r; t.onerror = t.onabort = () => j(t.error); });
  if (!D.size) { const L = Object.entries(seed(Date.now())); for (const [k, v] of L) D.set(k, v); await save(L); }
  let uid = null; try { uid = localStorage.getItem('tm-demo'); } catch (e) {} if (uid && !D.has('tmUsers/' + uid)) uid = null;
  const W = new Set(), G = p => D.get(p) || null, ok = (c, id, d) => canRead(c, { id, ...d }, uid, G);
  const run = (c, q) => { chk(q); let L = []; for (const [k, v] of D) { const [a, id] = cut(k); if (a !== c) continue; if (Object.entries(q.eq || {}).some(([f, x]) => v[f] !== x)) continue; if (q.has && !(v[q.has[0]] || []).includes(q.has[1])) continue; if (q.range && !(v[q.range[0]] >= q.range[1] && v[q.range[0]] <= q.range[2])) continue; if (q.ids && !(id >= q.ids[0] && id <= q.ids[1])) continue; if (ok(c, id, v)) L.push({ id, ...v }); }
    const f = q.order ? q.order[0] : q.range ? q.range[0] : 'id', s = q.order && q.order[1] === 'desc' ? -1 : 1; L.sort((a, b) => (a[f] < b[f] ? -1 : a[f] > b[f] ? 1 : 0) * s); if (q.after != null) L = L.filter(x => s > 0 ? x[f] > q.after : x[f] < q.after); return L.slice(0, q.lim || 50); };
  const ap = (old, d) => { const o = { ...(old || {}) }; for (const [k, v] of Object.entries(d)) o[k] = v && v.__op === 'inc' ? (+o[k] || 0) + v.n : v && v.__op === 'now' ? Date.now() : v && v.__op === 'del' ? undefined : v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Uint8Array) ? ap(o[k] && typeof o[k] === 'object' ? o[k] : {}, v) : v; for (const k in o) if (o[k] === undefined) delete o[k]; return o; };
  const cl = x => x instanceof Uint8Array ? x : structuredClone(x);
  return {
    mode: 'local', me: () => uid ? { uid, email: (G('tmPriv/' + uid) || {}).email || '' } : null, onPending() {}, pending: () => 0,
    users: () => [...D].filter(([k]) => /^tmUsers\//.test(k)).map(([k, v]) => ({ id: cut(k)[1], ...v })),
    as(u) { uid = u; try { localStorage.setItem('tm-demo', u); } catch (e) {} }, async login() { throw new Error('demo'); }, async reset() {}, async password() {},
    async logout() { uid = null; try { localStorage.removeItem('tm-demo'); } catch (e) {} }, async wipe() { await new Promise(r => { const t = idb.transaction('d', 'readwrite'); t.objectStore('d').clear(); t.oncomplete = r; }); await this.logout(); },
    async createUser() { return 'demo_' + Math.random().toString(36).slice(2, 10); },
    async get(p) { mr(p, 1); const [c, id] = cut(p), d = G(p); if (!d) return null; if (!ok(c, id, d)) throw Object.assign(new Error('denied'), { code: 'permission-denied' }); return { id, ...cl(d) }; },
    async query(c, q = {}) { const L = run(c, q); mr(c, L.length); return L.map(cl); },
    watch(c, q, cb) { const w = () => cb(run(c, q).map(cl)); W.add(w); setTimeout(w); return () => W.delete(w); },
    async commit(ops) { M.w += ops.length; for (const o of ops) if (/^tmKeys\//.test(o.p) && o.op === 'set' && G(o.p) && G(o.p).pid !== o.d.pid) throw Object.assign(new Error('dup'), { code: 'permission-denied' });
      const L = []; for (const o of ops) { if (o.op === 'del') { D.delete(o.p); L.push([o.p]); continue; } const top = o.op === 'set' ? null : G(o.p); let v = ap(top, o.d); if (o.op === 'upd') for (const k in o.d) if (o.d[k] && typeof o.d[k] === 'object' && !o.d[k].__op && !Array.isArray(o.d[k])) v[k] = ap({}, o.d[k]); D.set(o.p, v); L.push([o.p, v]); } await save(L); setTimeout(() => W.forEach(f => f())); return 'ok'; }
  };
}
