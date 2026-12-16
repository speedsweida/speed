// Couche de données : Firebase (Firestore + connexion anonyme) ou mode démo local.
// Interface commune :
//   store.uid, store.mode ('firebase' | 'demo'), store.isAdmin
//   store.watch(collection, filters, cb) -> stop()     filters: [[champ, op, valeur], ...]
//   store.put(collection, id, data, merge) / store.del(collection, id) / store.get(collection, id)
//   store.take(orderId, patch)  -> true si la mission était encore libre (transaction)
//   store.batch([[collection, id, data], ...]) -> écritures groupées (tout ou rien), fusion
//   store.nextNo()              -> numéro de commande (4 chiffres, 100 compteurs répartis)
//   store.seqBatch(key, field, ops, i) -> numéro SÉQUENTIEL (compteur counters/<key> : « r_<restaurant> » ou « taxi »), attribué
//                                 dans la même transaction que l'écriture de la commande ops[i] (tout ou rien) ; renvoie le numéro
import { FIREBASE, DEMO_ADMIN } from './config.js?v=__V__';

// SDK Firebase hébergé sur notre site (plus de dépendance à gstatic.com, lent ou bloqué selon les réseaux)
const FB = new URL('./vendor/firebase/', import.meta.url).href;

// Adapter for restricted Fleet streams. This does not erase IndexedDB or
// replace Firestore authorization.
// A consumer must clear its data on unavailable and independently verify its
// identity, fleet and permission before subscribing and rendering.
// A malformed snapshot must invalidate previously displayed restricted data,
// never be treated as an authoritative empty result or leave stale rows visible.
const serverVerified = snap => snap?.metadata?.fromCache === false &&
  snap.metadata.hasPendingWrites === false;
const verifiedRow = doc => {
  if (!doc || typeof doc.id !== 'string' || !doc.id || typeof doc.data !== 'function')
    throw new Error('invalid verified document');
  const data = doc.data();
  if (!data || typeof data !== 'object' ||
      (Object.getPrototypeOf(data) !== Object.prototype && Object.getPrototypeOf(data) !== null))
    throw new Error('invalid verified document data');
  return { ...data, id: doc.id };
};
export function verifiedQueryRows(snap) {
  try {
    if (!serverVerified(snap) || !Array.isArray(snap.docs)) return null;
    const ids = new Set(), rows = [];
    for (const doc of snap.docs) {
      const row = verifiedRow(doc);
      if (ids.has(row.id)) return null;
      ids.add(row.id); rows.push(row);
    }
    return rows;
  } catch (e) { return null; }
}
// Distinguish a verified absence from an invalid/unavailable response.
export function verifiedDocResult(snap, expectedId) {
  try {
    if (!serverVerified(snap) || snap.id !== expectedId ||
        typeof snap.exists !== 'function') return null;
    const exists = snap.exists();
    if (exists === false) return { data: null };
    if (exists !== true) return null;
    return { data: verifiedRow(snap) };
  } catch (e) { return null; }
}
export function verifiedQueryListener(subscribe, cb, unavailable) {
  let active = true;
  const stop = subscribe(snap => {
    if (!active) return;
    const rows = verifiedQueryRows(snap);
    if (rows === null) { unavailable(); return; }
    cb(rows);
  }, () => {
    if (!active) return;
    active = false;
    unavailable();
  });
  return () => { active = false; stop(); };
}

export async function createStore() {
  if (FIREBASE.apiKey) {
    try { return await firebaseStore(); }
    catch (e) { console.error('Firebase indisponible, passage en mode démo', e); }
  }
  return demoStore();
}

async function firebaseStore() {
  const [{ initializeApp }, A, F] = await Promise.all([
    import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js')]);
  const app = initializeApp(FIREBASE);
  const auth = A.getAuth(app);
  // cache local (IndexedDB) : l'appli s'ouvre tout de suite avec les dernières données, puis se met à jour ;
  // long-polling automatique pour les réseaux lents / proxys
  let db; try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }), experimentalAutoDetectLongPolling: true }); }
  catch (e) { db = F.getFirestore(app); }
  // Garde la session existante (compte admin par e-mail) ; sinon connexion anonyme
  const user = await new Promise((res, rej) => {
    const stop = A.onAuthStateChanged(auth, u => { stop(); if (u) res(u); else A.signInAnonymously(auth).then(c => res(c.user)).catch(rej); });
  });
  // Compte d'administration : document admins/{uid} (role 'owner' ou 'staff', perms, active)
  let admin = null;
  if (!user.isAnonymous) { try { const d = await F.getDoc(F.doc(db, 'admins', user.uid)); if (d.exists() && d.data().active !== false) admin = d.data(); } catch (e) {} }
  return {
    mode: 'firebase', fbApp: app, uid: user.uid, isAdmin: !!admin, admin, email: user.email || '', anon: !!user.isAnonymous,
    // Live Firebase identity, unlike the boot-time uid. No extra Firestore reads.
    currentUid() { return auth.currentUser?.uid || null; },
    watchAuthUid(cb) { return A.onAuthStateChanged(auth, u => cb(u?.uid || null)); },
    // jeton de la personne connectée (pour le service de recharge : il agit avec SES droits, vérifiés par les règles)
    async token() { return auth.currentUser ? auth.currentUser.getIdToken() : ''; },
    curEmail() { return (auth.currentUser && !auth.currentUser.isAnonymous && auth.currentUser.email) || ''; },
    // état de vérification de l'adresse e-mail (sécurité des comptes)
    async secInfo() { const u = auth.currentUser; return u && !u.isAnonymous ? { uid: u.uid, email: u.email || '', verified: !!u.emailVerified } : null; },
    async reloadUser() { const u = auth.currentUser; if (!u) return false; await u.reload(); await u.getIdToken(true); return !!auth.currentUser.emailVerified; },
    // Comptes utilisateurs (client, chauffeur, restaurant) : e-mail ou téléphone + mot de passe.
    // Depuis une session anonyme, on « relie » le mot de passe au même identifiant : rien n'est perdu.
    async userRegister(email, pw) {
      const u = auth.currentUser;
      if (u && u.isAnonymous) await A.linkWithCredential(u, A.EmailAuthProvider.credential(email, pw));
      else await A.createUserWithEmailAndPassword(auth, email, pw);
      this.anon = false; this.email = email; this.uid = auth.currentUser.uid; return this.uid;
    },
    async userLogin(email, pw) { await A.signInWithEmailAndPassword(auth, email, pw); return auth.currentUser.uid; },
    async userLogout() { await A.signOut(auth); },
    async signIn(email, pw) {
      const c = await A.signInWithEmailAndPassword(auth, email, pw);
      const d = await F.getDoc(F.doc(db, 'admins', c.user.uid)).catch(() => null);
      if (!d || !d.exists() || d.data().active === false) { await A.signOut(auth); throw new Error('not-admin'); }
      return true;
    },
    async signOut() { await A.signOut(auth); },
    // Crée le compte (e-mail + mot de passe) d'un membre de l'équipe sans déconnecter le propriétaire
    async createUser(email, pw) {
      const sec = initializeApp(FIREBASE, 'sec' + Date.now());
      const a2 = A.getAuth(sec);
      try { const c = await A.createUserWithEmailAndPassword(a2, email, pw); return c.user.uid; }
      finally { await A.signOut(a2).catch(() => {}); }
    },
    async changePassword(pw) { await A.updatePassword(auth.currentUser, pw); },
    watch(c, filters, cb, lim, onErr, withMetadata = false) {
      let q = F.collection(db, c);
      if (filters && filters.length) q = F.query(q, ...filters.map(([f, op, v]) => F.where(f, op, v)), F.limit(lim || 300));
      else q = F.query(q, F.limit(lim || 300));
      const next = s => { try { if (window.__werr) delete window.__werr[c]; } catch (x) {} const rows = s.docs.map(d => ({ id: d.id, ...d.data() })); if (withMetadata) cb(rows, !s.metadata.fromCache && !s.metadata.hasPendingWrites); else cb(rows); };
      const error = e => { console.warn(c, e.code); if (onErr) try { onErr(e); } catch (x) {} try { (window.__werr = window.__werr || {})[c] = (e.code || String(e)) + ((filters || []).length ? ' · ' + filters.map(f => f[0] + f[1]).join(' ') : ''); } catch (x) {} };
      // Opt-in metadata only for consumers that need to distinguish cache from server.
      return withMetadata ? F.onSnapshot(q, { includeMetadataChanges: true }, next, error) : F.onSnapshot(q, next, error);
    },
    // Never present a cached or optimistic query as verified. An empty server
    // result is distinct from an unavailable query.
    watchVerifiedQuery(c, filters, cb, lim, unavailable) {
      const q = F.query(F.collection(db, c), ...(filters || []).map(([f, op, v]) => F.where(f, op, v)), F.limit(lim || 300));
      return verifiedQueryListener((next, error) => F.onSnapshot(q, { includeMetadataChanges: true }, next, error), cb, unavailable);
    },
    // merge === 'set' : fusion qui crée le document s'il n'existe pas encore (updateDoc échoue sur un document absent)
    async put(c, id, data, merge) { const r = F.doc(db, c, id); merge === 'set' ? await F.setDoc(r, data, { merge: true }) : merge ? await F.updateDoc(r, data) : await F.setDoc(r, data); },
    async del(c, id) { await F.deleteDoc(F.doc(db, c, id)); },
    // Initial registration only: create both documents atomically. Never reset an existing fleet.
    async registerFleet(id, operational) {
      if (id !== auth.currentUser?.uid) throw new Error('fleet identity changed');
      const fleet = F.doc(db, 'fleets', id), account = F.doc(db, 'fleetaccounts', id);
      return F.runTransaction(db, async tx => {
        if (id !== auth.currentUser?.uid) throw new Error('fleet identity changed');
        if ((await tx.get(fleet)).exists()) throw new Error('fleet already exists');
        // Rules require both documents to be new and the private record to be empty.
        tx.set(fleet, operational); tx.set(account, {});
      });
    },
    // Owner-only retirement: the permanent revocation marker and fleet deletion commit together.
    // No write is made to accounting or historical orders.
    async retireFleet(id, by) {
      const fleet = F.doc(db, 'fleets', id), deleted = F.doc(db, 'deleted', id);
      return F.runTransaction(db, async tx => {
        const snap = await tx.get(fleet);
        if (!snap.exists()) return false;
        if (['exp', 'share', 'shares', 'hmax', 'contracts'].some(k => k in snap.data())) throw new Error('fleet migration required');
        tx.set(deleted, { at: Date.now(), by, fleetRetired: true }, { merge: true });
        tx.delete(fleet);
        return true;
      });
    },
    async bump(c, id, k) { await F.setDoc(F.doc(db, c, id), { [k]: F.increment(1) }, { merge: true }); },
    // Écritures liées (portefeuille) : tout passe ou rien ne passe ; chaque document est fusionné
    async batch(ops) { const b = F.writeBatch(db); ops.forEach(([c, id, d]) => b.set(F.doc(db, c, id), d, { merge: true })); await b.commit(); },
    async get(c, id) { const s = await F.getDoc(F.doc(db, c, id)); return s.exists() ? { id: s.id, ...s.data() } : null; },
    // page triée (pagination par curseur) : lim documents à partir de « after » (valeur du champ de tri)
    // pagination par identifiant (égalités seulement + ordre des identifiants : aucun index composite à créer)
    async pageId(c, filters, lim, after) { const q = [...(filters || []).map(([f, op, v]) => F.where(f, op, v)), F.orderBy(F.documentId()), ...(after != null ? [F.startAfter(after)] : []), F.limit(lim || 50)]; const s = await F.getDocs(F.query(F.collection(db, c), ...q)); return s.docs.map(d => ({ id: d.id, ...d.data() })); },
    async pageIdVerified(c, filters, lim, after) { const q = [...(filters || []).map(([f, op, v]) => F.where(f, op, v)), F.orderBy(F.documentId()), ...(after != null ? [F.startAfter(after)] : []), F.limit(lim || 50)]; const rows = verifiedQueryRows(await F.getDocsFromServer(F.query(F.collection(db, c), ...q))); if (rows === null) throw new Error('unverified page'); return rows; },
    async page(c, filters, field, dir, lim, after) { const q = [...(filters || []).map(([f, op, v]) => F.where(f, op, v)), F.orderBy(field, dir || 'desc'), ...(after != null ? [F.startAfter(after)] : []), F.limit(lim || 50)]; const s = await F.getDocs(F.query(F.collection(db, c), ...q)); return s.docs.map(d => ({ id: d.id, ...d.data() })); },
    // lecture unique (pas d'écoute) : on paie seulement les documents renvoyés, une fois
    async query(c, filters, lim) { const s = await F.getDocs(F.query(F.collection(db, c), ...(filters || []).map(([f, op, v]) => F.where(f, op, v)), F.limit(lim || 50))); return s.docs.map(d => ({ id: d.id, ...d.data() })); },
    watchDoc(c, id, cb, onErr) { return F.onSnapshot(F.doc(db, c, id), s => cb(s.exists() ? { id: s.id, ...s.data() } : null), e => { console.warn(c, e.code); if (onErr) onErr(e); }); },
    // Restricted documents: never present cached or optimistic snapshots as server-authorized.
    // The consumer clears its local data on unavailable(), including when offline.
    watchVerifiedDoc(c, id, cb, unavailable) {
      return F.onSnapshot(F.doc(db, c, id), { includeMetadataChanges: true }, snap => {
        const result = verifiedDocResult(snap, id);
        if (result === null) { unavailable(); return; }
        cb(result.data);
      }, () => unavailable());
    },
    // Numéro séquentiel par restaurant (ou pour les taxis) : lu et augmenté de 1 dans une transaction atomique, écrite par le serveur
    // Firebase avec la commande elle-même ; les règles vérifient « ancien + 1 » et le lien compteur ↔ commande : jamais deux fois le même.
    async seqBatch(key, field, ops, i) {
      return F.runTransaction(db, async tx => {
        const cr = F.doc(db, 'counters', key), s = await tx.get(cr), n = (s.exists() ? +s.data().n || 0 : 0) + 1, [c, id, d] = ops[i];
        tx.set(cr, { n, oid: id });
        ops.forEach(([c2, id2, d2], j) => tx.set(F.doc(db, c2, id2), j === i ? { ...d, [field]: n, no: String(n).padStart(4, '0') } : d2, { merge: true }));
        return n;
      }, { maxAttempts: 30 });
    },
    async take(id, patch) {
      return F.runTransaction(db, async tx => {
        const r = F.doc(db, 'orders', id), s = await tx.get(r);
        if (!s.exists() || s.data().status !== 0) return false;
        tx.update(r, patch); return true;
      });
    },
    // Numéro de commande à 4 chiffres, sans document unique saturé : 100 petits compteurs (o00 … o99), un pris au hasard
    // à chaque essai ; numéro = compteur × 100 + rang (0000 → 9999, unique sur 10 000 commandes). Avec un seul compteur,
    // le test de charge montrait des conflits dès 100 commandes simultanées (attente de 6 s puis numéro au hasard, en double).
    async nextNo() {
      let last;
      for (let i = 0; i < 4; i++) {
        const k = Math.floor(Math.random() * 100), id = 'o' + String(k).padStart(2, '0');
        try {
          return await F.runTransaction(db, async tx => {
            const r = F.doc(db, 'counters', id), s = await tx.get(r);
            const n = s.exists() ? ((+s.data().n || 0) + 1) % 100 : 0;
            if (s.exists()) tx.update(r, { n }); else tx.set(r, { n });
            return k * 100 + n;
          }, { maxAttempts: 1 });
        } catch (e) { last = e; }
      }
      throw last || new Error('compteur');
    }
  };
}

// ---- Mode démo : données dans localStorage, synchronisées entre onglets du même navigateur ----
const sget = k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } };
const sha = async pw => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pw)))].map(b => b.toString(16).padStart(2, '0')).join('');
function demoStore() {
  const K = 'osgo-demo-db';
  let data = {};
  try { data = JSON.parse(localStorage.getItem(K) || '{}'); } catch (e) {}
  // En démo, chaque onglet est un utilisateur différent : ouvrez un onglet client et un onglet chauffeur pour tester.
  let uid = null;
  try { uid = sessionStorage.getItem('osgo-demo-uid'); } catch (e) {}
  if (!uid) { uid = 'demo-' + Math.random().toString(36).slice(2, 10); try { sessionStorage.setItem('osgo-demo-uid', uid); } catch (e) {} }
  const subs = new Set();
  const fresh = () => { try { data = JSON.parse(localStorage.getItem(K) || '{}'); } catch (e) {} }; // relire juste avant d'écrire : pas d'écrasement entre onglets
  const save = () => { try { localStorage.setItem(K, JSON.stringify(data)); } catch (e) {} emit(); };
  const gv = (d, f) => f.split('.').reduce((x, k) => x == null ? undefined : x[k], d);
  const ok = (d0, filters) => (filters || []).every(([f, op, v]) => { const d = { [f]: gv(d0, f) }; return (
    op === '>=' ? d[f] != null && d[f] >= v : op === '<' ? d[f] != null && d[f] < v : op === '<=' ? d[f] != null && d[f] <= v : op === '>' ? d[f] != null && d[f] > v :
    op === '==' ? d[f] === v : op === 'array-contains' ? Array.isArray(d[f]) && d[f].includes(v) : op === 'in' ? v.includes(d[f]) : op === '!=' ? d[f] !== v : true); });
  // compteur « comme Firestore » (démo seulement) : une lecture par document nouveau ou modifié livré à chaque écoute, 1 au minimum par requête
  const M = (window.__fsm = window.__fsm || { r: 0, w: 0, d: 0, b: 0, by: {}, wby: {} }), mr = (c, n) => { M.r += n; M.by[c] = (M.by[c] || 0) + n; };
  const emit = () => subs.forEach(s => { const L = Object.entries(data[s.c] || {}).map(([id, d]) => ({ id, ...d })).filter(d => ok(d, s.f) && (!s.id || d.id === s.id)), prev = s.seen, now = new Map();
    let n = 0; L.forEach(d => { const j = JSON.stringify(d); now.set(d.id, j); if (!prev || prev.get(d.id) !== j) { n++; M.b += j.length; } }); if (!prev && !n) n = 1; s.seen = now; if (n) mr(s.c, n);
    s.cb(L); });
  // L'événement « storage » arrive dans les autres onglets en même temps que les données (le message BroadcastChannel pouvait arriver avant)
  window.addEventListener('storage', e => { if (e.key === K) { try { data = JSON.parse(e.newValue || '{}'); } catch (x) {} emit(); } });
  // démo : un administrateur prend sa fiche d'équipe (admins/<uid>) si elle existe (tests à plusieurs agents), sinon propriétaire « Démo »
  let adm = false; try { adm = sessionStorage.getItem('osgo-demo-admin') === '1'; } catch (e) {}
  return {
    mode: 'demo', uid, isAdmin: adm, admin: adm ? ((data.admins && data.admins[uid]) || { role: 'owner', name: 'Démo' }) : null, email: adm ? DEMO_ADMIN.email : (sget('osgo-demo-user') || ''), anon: !adm && !sget('osgo-demo-user'),
    async token() { return ''; }, curEmail() { return this.anon ? '' : this.email || ''; },
    async secInfo() { if (this.anon || !this.email) return null; let ev = {}; try { ev = JSON.parse(localStorage.getItem('osgo-demo-ev') || '{}'); } catch (e) {} return { uid: this.uid, email: this.email, verified: !!ev[this.email.toLowerCase()] }; },
    async reloadUser() { return true; },
    async userRegister(email, pw) {
      const acc = JSON.parse(localStorage.getItem('osgo-demo-acc') || '{}');
      if (acc[email]) throw Object.assign(new Error('exists'), { code: 'auth/email-already-in-use' });
      acc[email] = { h: await sha(pw), uid }; localStorage.setItem('osgo-demo-acc', JSON.stringify(acc)); sessionStorage.setItem('osgo-demo-user', email);
      this.anon = false; this.email = email; return uid;
    },
    async userLogin(email, pw) {
      const a = JSON.parse(localStorage.getItem('osgo-demo-acc') || '{}')[email];
      if (!a || a.h !== await sha(pw)) throw Object.assign(new Error('bad'), { code: 'auth/invalid-credential' });
      sessionStorage.setItem('osgo-demo-uid', a.uid); sessionStorage.setItem('osgo-demo-user', email); return a.uid;
    },
    async userLogout() { sessionStorage.removeItem('osgo-demo-user'); sessionStorage.removeItem('osgo-demo-uid'); },
    async createUser() { return 'staff-' + Math.random().toString(36).slice(2, 10); },
    async changePassword() {},
    async signIn(email, pw) {
      const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pw)))].map(b => b.toString(16).padStart(2, '0')).join('');
      if (email.trim().toLowerCase() !== DEMO_ADMIN.email || h !== DEMO_ADMIN.passSha256) { await new Promise(r => setTimeout(r, 1200)); throw new Error('bad'); }
      try { sessionStorage.setItem('osgo-demo-admin', '1'); } catch (e) {}
      return true;
    },
    async signOut() { try { sessionStorage.removeItem('osgo-demo-admin'); } catch (e) {} },
    watch(c, f, cb, lim, onErr, withMetadata = false) { const s = { c, f, cb: withMetadata ? rows => cb(rows, true) : cb }; subs.add(s); setTimeout(emit); return () => subs.delete(s); },
    watchDoc(c, id, cb) { const s = { c, f: [], id, cb: d => cb(d.find(x => x.id === id) || null) }; subs.add(s); setTimeout(emit); return () => subs.delete(s); },
    // Simulation only: the demo store has no Firestore server or security rules.
    watchVerifiedDoc(c, id, cb, unavailable) { return this.watchDoc(c, id, cb); },
    watchVerifiedQuery(c, filters, cb, lim, unavailable) { return this.watch(c, filters, cb, lim); },
    async put(c, id, d, merge) { M.w++; M.wby[c] = (M.wby[c] || 0) + 1; fresh(); if (c === 'orders' && d && 'hc' in d && !(data.hcodes && data.hcodes[id] && data.hcodes[id].c === d.hc)) throw new Error('permission-denied'); data[c] = data[c] || {}; data[c][id] = merge ? { ...(data[c][id] || {}), ...d } : d; save(); },
    async del(c, id) { M.d++; fresh(); if (data[c]) delete data[c][id]; save(); },
    async registerFleet(id, operational) {
      fresh();
      if (id !== this.uid || data.fleets?.[id] || data.fleetaccounts?.[id] || data.deleted?.[id]) throw new Error('fleet already exists or unavailable');
      data.fleets = data.fleets || {}; data.fleetaccounts = data.fleetaccounts || {};
      data.fleets[id] = operational; data.fleetaccounts[id] = {}; M.w += 2; save();
    },
    async retireFleet(id, by) { fresh(); const fleet = data.fleets && data.fleets[id]; if (!fleet) return false; if (['exp', 'share', 'shares', 'hmax', 'contracts'].some(k => k in fleet)) throw new Error('fleet migration required'); data.deleted = data.deleted || {}; data.deleted[id] = { ...(data.deleted[id] || {}), at: Date.now(), by, fleetRetired: true }; delete data.fleets[id]; M.w++; M.d++; save(); return true; },
    async bump(c, id, k) { M.w++; fresh(); data[c] = data[c] || {}; const d = (data[c][id] = data[c][id] || {}); d[k] = (+d[k] || 0) + 1; save(); },
    async batch(ops) { M.w += ops.length; fresh(); ops.forEach(([c, id, d]) => { data[c] = data[c] || {}; data[c][id] = { ...(data[c][id] || {}), ...d }; }); save(); },
    async pageId(c, filters, lim, after) { fresh(); let L = Object.entries(data[c] || {}).map(([id, d]) => ({ id, ...d })).filter(d => ok(d, filters)).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0); if (after != null) L = L.filter(d => d.id > after); L = L.slice(0, lim || 50); mr(c, Math.max(1, L.length)); return L; },
    // Demo only; does not emulate server authorization.
    async pageIdVerified(c, filters, lim, after) { return this.pageId(c, filters, lim, after); },
    async page(c, filters, field, dir, lim, after) { fresh(); const sg = dir === 'asc' ? 1 : -1; let L = Object.entries(data[c] || {}).map(([id, d]) => ({ id, ...d })).filter(d => ok(d, filters) && d[field] != null).sort((a, b) => sg * (a[field] - b[field])); if (after != null) L = L.filter(d => sg * (d[field] - after) > 0); L = L.slice(0, lim || 50); mr(c, Math.max(1, L.length)); return L; },
    async query(c, filters, lim) { fresh(); const L = Object.entries(data[c] || {}).map(([id, d]) => ({ id, ...d })).filter(d => ok(d, filters)).slice(0, lim || 50); mr(c, Math.max(1, L.length)); L.forEach(d => { M.b += JSON.stringify(d).length; }); return L; },
    async get(c, id) { mr(c, 1); { const x = data[c] && data[c][id]; if (x) M.b += JSON.stringify(x).length; } fresh(); const d = data[c] && data[c][id]; return d ? { id, ...d } : null; },
    async nextNo() { fresh(); const c = (data.counters = data.counters || {}), k = Math.floor(Math.random() * 100), id = 'o' + String(k).padStart(2, '0'); const n = c[id] ? ((+c[id].n || 0) + 1) % 100 : 0; c[id] = { n }; save(); return k * 100 + n; },
    async seqBatch(key, field, ops, i) { fresh(); mr('counters', 1); const c = (data.counters = data.counters || {}), n = ((c[key] && +c[key].n) || 0) + 1; c[key] = { n, oid: ops[i][1] }; M.w += ops.length + 1;
      ops.forEach(([c2, id2, d2], j) => { data[c2] = data[c2] || {}; data[c2][id2] = { ...(data[c2][id2] || {}), ...(j === i ? { ...d2, [field]: n, no: String(n).padStart(4, '0') } : d2) }; }); save(); return n; },
    async take(id, patch) { fresh(); const o = data.orders && data.orders[id]; if (!o || o.status !== 0) return false; data.orders[id] = { ...o, ...patch }; save(); return true; }
  };
}
