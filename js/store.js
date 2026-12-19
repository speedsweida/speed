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
import { noStore, markStaff } from './rights.js?v=__V__';
import { FIREBASE, DEMO_ADMIN, SEC_URL, APPCHECK } from './config.js?v=__V__';
import { wait, backoff, isBusy, busyBar } from './resil.js?v=__V__';
import { DEL } from './priv.js?v=__V__';
import { startAppCheck } from './acheck.js?v=__V__';

// SDK Firebase hébergé sur notre site (plus de dépendance à gstatic.com, lent ou bloqué selon les réseaux)
const FB = new URL('./vendor/firebase/', import.meta.url).href;

// Données fictives (démonstration) : seulement sans projet Firebase, ou sur l'ordinateur de test. JAMAIS sur le site officiel, même si Firebase est en panne ou saturé :
// avant, un refus de Firebase au démarrage affichait des restaurants fictifs à de vrais clients.
const DEMO_OK = () => !FIREBASE.apiKey || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
export async function createStore() {
  const cnt = v => { try { if (v === undefined) return +sessionStorage.getItem('speed-fbtry') || 0; sessionStorage.setItem('speed-fbtry', v); } catch (e) {} return 0; }; // gardé d'un rechargement à l'autre : attentes de plus en plus longues
  for (let i = cnt(); FIREBASE.apiKey; i++) {
    try { const s = await firebaseStore(); cnt(0); busyBar(''); return s; }
    catch (e) { console.error('Firebase indisponible', e); if (DEMO_OK()) break;
      busyBar('busy'); cnt(i + 1); await wait(backoff(i, 1500, 45000)); // nouvel essai automatique, espacé et au hasard
      // Firebase ne s'ouvre qu'une fois par page, et un fichier refusé par le réseau peut y rester « en échec » : on recharge (rien n'est saisi à ce stade)
      if (navigator.onLine !== false && !(document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) { location.reload(); await wait(60000); } }
  }
  return demoStore();
}

const val = v => 'stringValue' in v ? v.stringValue : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? +v.doubleValue : 'booleanValue' in v ? v.booleanValue : 'mapValue' in v ? flds(v.mapValue.fields) : 'arrayValue' in v ? (v.arrayValue.values || []).map(val) : 'timestampValue' in v ? v.timestampValue : null;
const flds = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, val(v)]));
/** réponse brute de Firebase (transmise par le catalogue, workers/security/pub.js) → fiches de l'appli */
export const rows = L => (L || []).filter(x => x.document).map(x => ({ id: x.document.name.split('/').pop(), ...flds(x.document.fields) }));
export function catalog(j) { const M = new Map(rows(j.base).map(r => [r.id, r])); rows(j.delta).forEach(r => r.status === 'approved' ? M.set(r.id, r) : M.delete(r.id));
  return { at: j.v, restos: [...M.values()], config: rows(j.config), banners: rows(j.banners), announce: rows(j.announce) }; }
/** Historique coupé en deux : jours récents (écoute en direct) et plus ancien (relu une fois par jour, puis gardé par le téléphone). cut = début du jour, il y a « days » jours. */
export const histCut = (now, days) => Math.floor((now - days * 864e5) / 864e5) * 864e5;

// Données publiques (règles : lecture pour tous) : lues sans compte. Le reste attend qu'un compte existe.
const PUBLIC = new Set(['restos', 'config', 'banners', 'announce', 'rush', 'demand', 'mimg', 'rulesv']);

async function firebaseStore() {
  const [{ initializeApp }, A, F] = await Promise.all([
    import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js')]);
  const app = initializeApp(FIREBASE);
  if (APPCHECK.sitekey) await startAppCheck(app, APPCHECK, SEC_URL, FB).catch(e => console.warn('app check', e && e.message)); // avant tout accès à Firebase ; éteint par défaut
  const auth = A.getAuth(app);
  // cache local (IndexedDB) : l'appli s'ouvre tout de suite avec les dernières données, puis se met à jour ;
  // long-polling automatique pour les réseaux lents / proxys
  // Employés (équipe Speed, employés de flotte…, js/rights.js) : mémoire vive seulement, rien n'est gardé sur le téléphone ; la copie laissée par une ancienne version est effacée.
  const open = m => { try { return F.initializeFirestore(app, { localCache: m ? F.memoryLocalCache() : F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }), experimentalAutoDetectLongPolling: true }); } catch (e) { return F.getFirestore(app); } };
  const clean = async d => { try { await F.clearIndexedDbPersistence(d); return true; } catch (e) { console.warn('cache', e && e.code); return false; } };
  const mem = noStore(); let db = open(mem); if (mem) await clean(db);
  // Garde la session existante. Sans session : VISITEUR, aucun compte n'est créé (Firebase n'accepte que 100 nouveaux comptes par heure et par
  // adresse IP, et tout un opérateur mobile peut partager la même). Le compte vient à l'inscription, ou à la première action qui en exige un.
  const user0 = await new Promise((res, rej) => { const stop = A.onAuthStateChanged(auth, u => { stop(); res(u); }, rej); });
  const G = user0 ? '' : 'v_' + [...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(36)).join(''), user = user0 || { uid: G, isAnonymous: true, email: '' };
  let real = user0 ? user0.uid : '', entering = null, ST = null; const later = new Set();
  // identifiant provisoire du visiteur → vrai identifiant, partout où il apparaît (documents, filtres, données)
  const id = v => !G || !real ? v : typeof v === 'string' ? v.split(G).join(real) : Array.isArray(v) ? v.map(id) : v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype ? Object.fromEntries(Object.entries(v).map(([k, x]) => [id(k), id(x)])) : v;
  const enter = uid => { if (real || !G) return; real = uid; ST.uid = uid; if (ST.onUid) try { ST.onUid(uid); } catch (e) { console.warn(e); } [...later].forEach(x => x.start()); later.clear(); };
  // action qui exige un compte (question au support…) : session anonyme créée à ce moment-là seulement
  const need = () => real ? null : (entering = entering || A.signInAnonymously(auth).then(c => enter(c.user.uid)).finally(() => { entering = null; }));
  const priv = c => !real && !PUBLIC.has(c);
  // écoute d'un visiteur sur des données privées : réponse vide tout de suite (0 lecture), vraie écoute dès que le compte existe
  const hold = (empty, start, cb) => { let stop = null, off = false; const x = { start: () => { if (!off) stop = start(); } }; later.add(x); setTimeout(() => { if (!off && !stop) cb(empty); }); return () => { off = true; later.delete(x); if (stop) stop(); }; };
  // écoute coupée par une erreur passagère (quota, charge, réseau) : reprise automatique espacée ; un refus des règles reste définitif
  const alive = (open, onErr) => { let stop = null, off = false, n = 0, tm = 0; const go = () => { if (off) return; stop = open(() => { n = 0; }, e => { if (onErr) onErr(e); if (!off && isBusy(e)) tm = setTimeout(go, backoff(n++, 2000, 120000)); }); }; go(); return () => { off = true; clearTimeout(tm); if (stop) stop(); }; };
  // Compte d'administration : document admins/{uid} (role 'owner' ou 'staff', perms, active)
  let admin = null; if (user.isAnonymous) markStaff(false);
  if (!user.isAnonymous) { try { const d = await F.getDoc(F.doc(db, 'admins', user.uid)); if (d.exists() && d.data().active !== false) admin = d.data(); if (markStaff(!!admin && admin.role !== 'owner', !mem)) { await F.terminate(db); await clean(db); db = open(true); } } catch (e) {} }
  // déconnexion : les copies de ce compte ne restent pas sur le téléphone ; une action pas encore envoyée (réseau coupé) est d'abord envoyée, sinon gardée
  const leave = async () => { const sent = await Promise.race([F.waitForPendingWrites(db).then(() => true, () => false), new Promise(r => setTimeout(() => r(false), 4000))]); await A.signOut(auth); markStaff(false); if (sent) try { await F.terminate(db); await clean(db); } catch (e) {} };
  // catalogue gardé par Cloudflare (workers/security/pub.js) ; injoignable : Firebase directement, nouvel essai 5 min plus tard
  let pubNo = 0; const pubOn = () => !!SEC_URL && Date.now() > pubNo;
  const pub = async path => { const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 9000); try { const r = await fetch(SEC_URL + path, { signal: ac.signal }); if (!r.ok) throw new Error('http ' + r.status); return await r.json(); } catch (e) { pubNo = Date.now() + 5 * 60e3; throw e; } finally { clearTimeout(tm); } };
  const IQ = { w: null, m: new Map() }, W_ = (f, op, v) => F.where(f === '@id' ? F.documentId() : f, op, v);
  return ST = {
    mode: 'firebase', guest: !!G, onUid: null, fbApp: app, uid: user.uid, isAdmin: !!admin, admin, email: user.email || '', anon: !!user.isAnonymous,
    // jeton de la personne connectée (pour le service de recharge : il agit avec SES droits, vérifiés par les règles)
    async token() { return auth.currentUser ? auth.currentUser.getIdToken() : ''; },
    curEmail() { return (auth.currentUser && !auth.currentUser.isAnonymous && auth.currentUser.email) || ''; },
    // état de vérification de l'adresse e-mail (sécurité des comptes)
    async secInfo() { const u = auth.currentUser; return u && !u.isAnonymous ? { uid: u.uid, email: u.email || '', verified: !!u.emailVerified } : null; },
    async reloadUser() { const u = auth.currentUser; if (!u) return false; await u.reload(); await u.getIdToken(true); return !!auth.currentUser.emailVerified; },
    // Comptes utilisateurs (client, chauffeur, restaurant) : e-mail ou téléphone + mot de passe.
    // Depuis une session anonyme, on « relie » le mot de passe au même identifiant : rien n'est perdu.
    async userRegister(email, pw) {
      if (entering) await entering.catch(() => {}); const u = auth.currentUser;
      if (u && u.isAnonymous) await A.linkWithCredential(u, A.EmailAuthProvider.credential(email, pw));
      else await A.createUserWithEmailAndPassword(auth, email, pw);
      this.anon = false; this.email = email; enter(auth.currentUser.uid); this.uid = auth.currentUser.uid; return this.uid;
    },
    async userLogin(email, pw) { await A.signInWithEmailAndPassword(auth, email, pw); return auth.currentUser.uid; },
    async userLogout() { await leave(); },
    async signIn(email, pw) {
      const c = await A.signInWithEmailAndPassword(auth, email, pw);
      const d = await F.getDoc(F.doc(db, 'admins', c.user.uid)).catch(() => null);
      if (!d || !d.exists() || d.data().active === false) { await A.signOut(auth); throw new Error('not-admin'); }
      return true;
    },
    async signOut() { await leave(); },
    // Crée le compte (e-mail + mot de passe) d'un membre de l'équipe sans déconnecter le propriétaire
    async createUser(email, pw) {
      const sec = initializeApp(FIREBASE, 'sec' + Date.now());
      const a2 = A.getAuth(sec);
      try { const c = await A.createUserWithEmailAndPassword(a2, email, pw); return c.user.uid; }
      finally { await A.signOut(a2).catch(() => {}); }
    },
    async changePassword(pw) { await A.updatePassword(auth.currentUser, pw); },
    watch(c, filters, cb, lim, onErr) {
      const open = () => { const FL = id(filters || []); let q = F.collection(db, id(c));
        q = F.query(q, ...FL.map(([f, op, v]) => W_(f, op, v)), F.limit(lim || 300));
        return alive((ok, ko) => F.onSnapshot(q, s => { ok(); try { if (window.__werr) delete window.__werr[c]; } catch (x) {} cb(s.docs.map(d => ({ id: d.id, ...d.data() })), s.metadata.fromCache); }, ko),
          e => { console.warn(c, e.code); if (onErr) try { onErr(e); } catch (x) {} try { (window.__werr = window.__werr || {})[c] = (e.code || String(e)) + (FL.length ? ' · ' + FL.map(f => f[0] + f[1]).join(' ') : ''); } catch (x) {} }); };
      return priv(c) ? hold([], open, cb) : open();
    },
    // Catalogue des restaurants (et, pour un visiteur, réglages, bannières, annonce) sans lecture Firebase : relu toutes les « every() » ms, écran allumé seulement.
    // on(sorte, fiches). Si le catalogue ne répond pas : écoutes Firebase d'avant, fermées dès qu'il revient ; only() = vrai : jamais de lecture directe (protection des dépenses, visiteurs).
    // kinds : tableau lu à chaque tour (on peut en retirer : un visiteur qui s'inscrit relit ses réglages en direct)
    watchCat(kinds, on, every = () => 90e3, only = () => false) {
      let off = false, tm = 0, at = 0, fb = null, n = 0; const last = {}, Q = { restos: [['status', '==', 'approved']], banners: [['on', '==', true]] };
      const direct = () => { if (!fb && !only()) fb = kinds.map(k => this.watch(k, Q[k] || [], (d, cached) => { if (!off && fb && kinds.includes(k) && !(cached && !d.length)) on(k, d); }, k === 'banners' ? 10 : 300)); };
      const run = async () => { clearTimeout(tm); if (off) return; const ev = every(); tm = setTimeout(run, Math.round(ev * (.85 + Math.random() * .3)));
        if (document.hidden || Date.now() - at < ev * .5) return; if (!pubOn()) return direct(); at = Date.now();
        try { const C = catalog(await pub('/pub/cat')); n = 0; if (off) return; if (fb) { fb.forEach(x => x()); fb = null; } kinds.forEach(k => { const j = JSON.stringify(C[k]); if (last[k] === j) return; last[k] = j; on(k, C[k]); }); }
        catch (e) { console.warn('catalogue', e && e.message); at = 0; direct(); if (!fb) { pubNo = 0; clearTimeout(tm); tm = setTimeout(run, backoff(n++, 5000, 60000)); } } };
      const vis = () => { if (!document.hidden && Date.now() - at >= every()) run(); }; document.addEventListener('visibilitychange', vis); run();
      return () => { off = true; clearTimeout(tm); document.removeEventListener('visibilitychange', vis); if (fb) fb.forEach(x => x()); };
    },
    // photo d'un plat : demandes regroupées (60 ms) vers la réserve de Cloudflare ; sinon lecture Firebase, comme avant
    async img(h) {
      const fbImg = async () => { const d = await this.get('mimg', h); return d ? d.d : ''; }; if (!pubOn()) return fbImg();
      const v = await new Promise(res => { IQ.m.set(h, res); const send = () => { clearTimeout(IQ.w); IQ.w = null; const L = [...IQ.m].slice(0, 12); L.forEach(([k]) => IQ.m.delete(k)); if (IQ.m.size) IQ.w = setTimeout(send, 60);
        pub('/pub/img?h=' + L.map(x => x[0]).sort().join(',')).catch(() => ({})).then(j => L.forEach(([k, r]) => r(j[k] || ''))); }; if (IQ.m.size >= 12) send(); else if (!IQ.w) IQ.w = setTimeout(send, 60); });
      return v || fbImg();
    },
    // Historique complet à moindre coût : RIEN n'est coupé ni effacé, cb reçoit toujours la liste entière.
    //   récent (o.days jours) : écoute en direct ; plus ancien : lu sur le serveur une fois par jour, puis relu dans la copie que Firebase garde déjà sur ce téléphone (0 lecture).
    //   Avant : tout l'historique (jusqu'à 2 000 commandes) était repayé à chaque ouverture ; au-delà de la limite, ce sont même les commandes RÉCENTES qui manquaient.
    //   o.by : 'id' (les identifiants « o… » suivent la date : aucun index à créer) ou 'createdAt' avec o.from. Employé (rien n'est gardé sur l'appareil), copie incomplète, requête refusée : lecture normale.
    hist(c, filters, cb, o = {}) {
      const days = o.days || 8, lim = o.lim || 2000, cut = histCut(Date.now(), days), byId = o.by !== 'createdAt', all = [...(filters || []), ...(byId ? [] : [['createdAt', '>=', o.from]])];
      if (priv(c)) return this.watch(c, all, cb, lim);
      const K = byId ? ['@id', 'o' + cut.toString(36)] : ['createdAt', cut], oldF = [...all, [K[0], '<', K[1]]], newF = [...(filters || []), [K[0], '>=', K[1]]];
      const key = 'speed-hist:' + real + ':' + c + ':' + JSON.stringify(byId ? filters : 'createdAt'); let L = null, O = null, off = false, shown = false; const stops = [];
      const emit = force => { if (off || (!force && !shown && !(L && O))) return; shown = true; cb([...(L || []), ...(O || [])]); };
      const whole = () => { if (off) return; stops.splice(0).forEach(f => f()); stops.push(this.watch(c, all, (d, x) => cb(d, x), lim)); };
      const tm = setTimeout(() => emit(true), 8000); stops.push(() => clearTimeout(tm));
      stops.push(this.watch(c, newF, d => { L = d; emit(); }, lim, e => { if (!isBusy(e)) whole(); }));
      const q = F.query(F.collection(db, c), ...id(oldF).map(x => W_(...x)), F.limit(Math.max(lim, 5000))), rowsOf = s => s.docs.map(d => ({ id: d.id, ...d.data() }));
      const local = min => new Promise(res => { let first = true; const stop = F.onSnapshot(q, { source: 'cache' }, s => { if (off) return; if (first) { first = false; if (s.docs.length < min) { stop(); return res(false); } stops.push(stop); res(true); } O = rowsOf(s); emit(); }, () => res(false)); });
      const load = async i => { if (off) return; let m = null; try { m = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) {}
        if (mem) { stops.push(this.watch(c, oldF, d => { O = d; emit(); }, Math.max(lim, 5000), e => { if (!isBusy(e)) whole(); })); return; }
        try { if (m && m.cut === cut && await local(m.n)) return;
          const s = await F.getDocsFromServer(q); if (off) return; O = rowsOf(s); emit(); try { localStorage.setItem(key, JSON.stringify({ cut, n: s.docs.length })); } catch (e) {} await local(0); }
        catch (e) { if (off) return; if (!isBusy(e)) return whole(); if (!O) await local(1); stops.push((t => () => clearTimeout(t))(setTimeout(() => load(i + 1), backoff(i, 3000, 120000)))); } };
      load(0); return () => { off = true; stops.splice(0).forEach(f => f()); };
    },
    // merge === 'set' : fusion qui crée le document s'il n'existe pas encore (updateDoc échoue sur un document absent)
    async put(c, id0, data, merge) { if (!real) { if (c === 'errlog' || c === 'perf') return; await need(); } data = id(data); const r = F.doc(db, id(c), id(id0)); merge === 'set' ? await F.setDoc(r, data, { merge: true }) : merge ? await F.updateDoc(r, data) : await F.setDoc(r, data); },
    async del(c, i) { if (!real) await need(); await F.deleteDoc(F.doc(db, id(c), id(i))); },
    async bump(c, i, k) { if (!real) await need(); await F.setDoc(F.doc(db, c, id(i)), { [k]: F.increment(1) }, { merge: true }); },
    // Écritures liées (portefeuille) : tout passe ou rien ne passe ; chaque document est fusionné
    // transaction : documents relus au moment d'écrire, fn([docs]) → [[collection, id, données | DEL, maj?], ...] ; tout passe ou rien ne change (une erreur dans fn annule tout).
    // données fusionnées ; maj = champs remplacés en entier, DEL = champ (ou document) supprimé
    async txn(refs, fn) { if (!real) await need(); const R = ([c, i]) => F.doc(db, id(c), id(i)), del = d => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v === DEL ? F.deleteField() : v]));
      return F.runTransaction(db, async tx => { const D = []; for (const r of refs) { const s = await tx.get(R(r)); D.push(s.exists() ? s.data() : null); } const L = fn(D) || []; L.forEach(([c, id, d, up]) => d === DEL ? tx.delete(R([c, id])) : up ? tx.update(R([c, id]), del(d)) : tx.set(R([c, id]), d, { merge: true })); return L.length; }); },
    watchUid(cb) { return A.onAuthStateChanged(auth, u => cb(u ? u.uid : null)); },
    // droit retiré : copies gardées par ce téléphone effacées avant de recharger la page
    async wipe() { try { await F.terminate(db); await F.clearIndexedDbPersistence(db); } catch (e) { console.warn('wipe', e && e.code); } },
    async batch(ops) { if (!real) await need(); ops = id(ops); const b = F.writeBatch(db); ops.forEach(([c, id, d]) => b.set(F.doc(db, c, id), d, { merge: true })); await b.commit(); },
    async get(c, i) { if (priv(c)) { if (String(c).includes(G) || String(i).includes(G)) return null; await need(); } const s = await F.getDoc(F.doc(db, id(c), id(i))); return s.exists() ? { id: s.id, ...s.data() } : null; },
    // page triée (pagination par curseur) : lim documents à partir de « after » (valeur du champ de tri)
    // pagination par identifiant (égalités seulement + ordre des identifiants : aucun index composite à créer)
    async pageId(c, filters, lim, after, srv) { const q = [...(filters || []).map(([f, op, v]) => F.where(f, op, v)), F.orderBy(F.documentId()), ...(after != null ? [F.startAfter(after)] : []), F.limit(lim || 50)]; const s = await (srv ? F.getDocsFromServer : F.getDocs)(F.query(F.collection(db, c), ...q)); return s.docs.map(d => ({ id: d.id, ...d.data() })); },
    async page(c, filters, field, dir, lim, after) { const q = [...(filters || []).map(([f, op, v]) => F.where(f, op, v)), F.orderBy(field, dir || 'desc'), ...(after != null ? [F.startAfter(after)] : []), F.limit(lim || 50)]; const s = await F.getDocs(F.query(F.collection(db, c), ...q)); return s.docs.map(d => ({ id: d.id, ...d.data() })); },
    // lecture unique (pas d'écoute) : on paie seulement les documents renvoyés, une fois
    async query(c, filters, lim) { if (priv(c)) return []; filters = id(filters || []); const s = await F.getDocs(F.query(F.collection(db, c), ...(filters || []).map(([f, op, v]) => F.where(f, op, v)), F.limit(lim || 50))); return s.docs.map(d => ({ id: d.id, ...d.data() })); },
    // réponse du serveur seulement (jamais une copie locale) : droits d'accès
    watchLive(c, id, cb) { return F.onSnapshot(F.doc(db, c, id), { includeMetadataChanges: true }, s => { if (!s.metadata.fromCache && !s.metadata.hasPendingWrites) cb(s.exists() ? { id: s.id, ...s.data() } : null); }, e => console.warn(c, e.code)); },
    // droits d'un employé : cb(fiche, vérifié sur le serveur à l'instant ?)
    watchRights(c, id, cb) { return F.onSnapshot(F.doc(db, c, id), { includeMetadataChanges: true }, s => cb(s.exists() ? { id: s.id, ...s.data() } : null, !s.metadata.fromCache), e => cb(null, /permission/.test(e.code || ''))); },
    async fresh(c, id) { const s = await F.getDocFromServer(F.doc(db, c, id)); return s.exists() ? { id: s.id, ...s.data() } : null; },
    watchDoc(c, i, cb, onErr) { const open = () => alive((ok, ko) => F.onSnapshot(F.doc(db, id(c), id(i)), s => { ok(); cb(s.exists() ? { id: s.id, ...s.data() } : null); }, ko), e => { console.warn(c, e.code); if (onErr) onErr(e); }); return priv(c) ? hold(null, open, cb) : open(); },
    // commande déjà enregistrée ? (réponse perdue par le réseau alors que l'écriture était passée) : lue sur le serveur, jamais dans la copie du téléphone
    async sent(cid, createdAt) { const s = await F.getDocsFromServer(F.query(F.collection(db, 'orders'), F.where('cid', '==', id(cid)), F.where('createdAt', '==', createdAt), F.limit(1))); return s.docs.length ? { id: s.docs[0].id, ...s.docs[0].data() } : null; },
    // tout ou rien, SEULEMENT si le serveur répond (jamais gardé dans le téléphone pour partir des heures plus tard)
    async now(ops) { if (!real) await need(); ops = id(ops); await F.runTransaction(db, async tx => { ops.forEach(([c, i, d]) => tx.set(F.doc(db, c, i), d, { merge: true })); }); },
    // Numéro séquentiel par restaurant (ou pour les taxis) : lu et augmenté de 1 dans une transaction atomique, écrite par le serveur
    // Firebase avec la commande elle-même ; les règles vérifient « ancien + 1 » et le lien compteur ↔ commande : jamais deux fois le même.
    async seqBatch(key, field, ops, i) {
      if (!real) await need(); ops = id(ops); return F.runTransaction(db, async tx => {
        const cr = F.doc(db, 'counters', key), s = await tx.get(cr), n = (s.exists() ? +s.data().n || 0 : 0) + 1, [, oid, d] = ops[i];
        tx.set(cr, { n, oid });
        ops.forEach(([c2, id2, d2], j) => tx.set(F.doc(db, c2, id2), j === i ? { ...d, [field]: n, no: String(n).padStart(4, '0') } : d2, { merge: true }));
        return n;
      }, { maxAttempts: 30 });
    },
    async take(oid, patch) {
      return F.runTransaction(db, async tx => {
        const r = F.doc(db, 'orders', oid), s = await tx.get(r);
        if (!s.exists() || s.data().status !== 0) return false;
        tx.update(r, patch); return true;
      });
    },
    // Numéro de commande à 4 chiffres, sans document unique saturé : 100 petits compteurs (o00 … o99), un pris au hasard
    // à chaque essai ; numéro = compteur × 100 + rang (0000 → 9999, unique sur 10 000 commandes). Avec un seul compteur,
    // le test de charge montrait des conflits dès 100 commandes simultanées (attente de 6 s puis numéro au hasard, en double).
    async nextNo() {
      if (!real) await need(); let last;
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
  // Deux onglets peuvent écrire au même instant : le navigateur ne montre l'écriture de l'autre qu'un peu plus tard, et la dernière effaçait la première
  // (code QR de remise affiché mais perdu). Chaque écriture est donc signée (__ops) ; si elle manque dans ce que l'autre onglet a enregistré, elle est remise.
  const KEEP = 6000; let mine = [];
  const diff = (a, b) => { const L = []; for (const c of new Set([...Object.keys(a), ...Object.keys(b)])) { if (c === '__ops') continue; const x = a[c] || {}, y = b[c] || {};
    for (const id of new Set([...Object.keys(x), ...Object.keys(y)])) { const p = x[id], q = y[id]; if (q === undefined) { L.push({ c, id, gone: true }); continue; } const o = p || {}, set = {}, del = [];
      for (const k of Object.keys(q)) if (JSON.stringify(o[k]) !== JSON.stringify(q[k])) set[k] = q[k]; for (const k of Object.keys(o)) if (!(k in q)) del.push(k);
      if (!p || Object.keys(set).length || del.length) L.push({ c, id, set, del }); } } return L; };
  const sign = (d, op) => { d.__ops = [...(d.__ops || []).filter(x => x.t > Date.now() - KEEP && x.i !== op.i), { i: op.i, t: op.t, k: op.ch.map(h => [h.c + '/' + h.id, h.gone ? null : [...Object.keys(h.set), ...h.del].join('|')]) }]; };
  const write = () => { try { localStorage.setItem(K, JSON.stringify(data)); } catch (e) {} };
  const save = () => { let was = {}; try { was = JSON.parse(localStorage.getItem(K) || '{}'); } catch (e) {} const ch = diff(was, JSON.parse(JSON.stringify(data)));
    if (ch.length) { const op = { i: Math.random().toString(36).slice(2, 10), t: Date.now(), ch }; mine = [...mine.filter(x => x.t > op.t - KEEP), op]; sign(data, op); } write(); emit(); };
  const replay = () => { if (!data.__ops) { mine = []; return; } // base remise à zéro de l'extérieur : rien à remettre
    const seen = new Set(data.__ops.map(x => x.i)), lost = mine.filter(x => x.t > Date.now() - KEEP && !seen.has(x.i)); if (!lost.length) return;
    for (const op of lost) { for (const h of op.ch) { const key = h.c + '/' + h.id, later = data.__ops.filter(x => x.t > op.t).flatMap(x => x.k.filter(k => k[0] === key)); if (later.some(k => k[1] === null) || (h.gone && later.length)) continue;
      const C = (data[h.c] = data[h.c] || {}); if (h.gone) { delete C[h.id]; continue; } const skip = new Set(later.flatMap(k => k[1].split('|'))), d = (C[h.id] = C[h.id] || {}); // un champ modifié depuis par l'autre onglet garde sa valeur
      for (const k of Object.keys(h.set)) if (!skip.has(k)) d[k] = h.set[k]; for (const k of h.del) if (!skip.has(k)) delete d[k]; } sign(data, op); }
    write(); };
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
  window.addEventListener('storage', e => { if (e.key === K) { try { data = JSON.parse(e.newValue || '{}'); } catch (x) {} replay(); emit(); } });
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
    watch(c, f, cb) { const s = { c, f, cb }; subs.add(s); setTimeout(emit); return () => subs.delete(s); },
    watchLive(c, id, cb) { return this.watchDoc(c, id, cb); },
    watchRights(c, id, cb) { return this.watchDoc(c, id, d => cb(d, navigator.onLine !== false)); }, async fresh(c, id) { if (navigator.onLine === false) throw new Error('hors connexion'); return this.get(c, id); },
    watchDoc(c, id, cb) { const s = { c, f: [], id, cb: d => cb(d.find(x => x.id === id) || null) }; subs.add(s); setTimeout(emit); return () => subs.delete(s); },
    async put(c, id, d, merge) { M.w++; M.wby[c] = (M.wby[c] || 0) + 1; fresh(); if (c === 'orders' && d && 'hc' in d && !(data.hcodes && data.hcodes[id] && data.hcodes[id].c === d.hc)) throw new Error('permission-denied'); data[c] = data[c] || {}; data[c][id] = merge ? { ...(data[c][id] || {}), ...d } : d; save(); },
    async del(c, id) { M.d++; fresh(); if (data[c]) delete data[c][id]; save(); },
    async bump(c, id, k) { M.w++; fresh(); data[c] = data[c] || {}; const d = (data[c][id] = data[c][id] || {}); d[k] = (+d[k] || 0) + 1; save(); },
    async txn(refs, fn) { fresh(); const L = fn(refs.map(([c, id]) => (data[c] && data[c][id] && JSON.parse(JSON.stringify(data[c][id]))) || null)) || []; L.forEach(([c, id, d]) => { M.w++; data[c] = data[c] || {}; if (d === DEL) { delete data[c][id]; return; } const x = { ...(data[c][id] || {}), ...d }; Object.keys(d).forEach(k => { if (d[k] === DEL) delete x[k]; }); data[c][id] = x; }); save(); return L.length; },
    async wipe() {},
    async batch(ops) { M.w += ops.length; fresh(); ops.forEach(([c, id, d]) => { data[c] = data[c] || {}; data[c][id] = { ...(data[c][id] || {}), ...d }; }); save(); },
    async pageId(c, filters, lim, after) { fresh(); let L = Object.entries(data[c] || {}).map(([id, d]) => ({ id, ...d })).filter(d => ok(d, filters)).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0); if (after != null) L = L.filter(d => d.id > after); L = L.slice(0, lim || 50); mr(c, Math.max(1, L.length)); return L; },
    async page(c, filters, field, dir, lim, after) { fresh(); const sg = dir === 'asc' ? 1 : -1; let L = Object.entries(data[c] || {}).map(([id, d]) => ({ id, ...d })).filter(d => ok(d, filters) && d[field] != null).sort((a, b) => sg * (a[field] - b[field])); if (after != null) L = L.filter(d => sg * (d[field] - after) > 0); L = L.slice(0, lim || 50); mr(c, Math.max(1, L.length)); return L; },
    async query(c, filters, lim) { fresh(); const L = Object.entries(data[c] || {}).map(([id, d]) => ({ id, ...d })).filter(d => ok(d, filters)).slice(0, lim || 50); mr(c, Math.max(1, L.length)); L.forEach(d => { M.b += JSON.stringify(d).length; }); return L; },
    async get(c, id) { mr(c, 1); { const x = data[c] && data[c][id]; if (x) M.b += JSON.stringify(x).length; } fresh(); const d = data[c] && data[c][id]; return d ? { id, ...d } : null; },
    async nextNo() { fresh(); const c = (data.counters = data.counters || {}), k = Math.floor(Math.random() * 100), id = 'o' + String(k).padStart(2, '0'); const n = c[id] ? ((+c[id].n || 0) + 1) % 100 : 0; c[id] = { n }; save(); return k * 100 + n; },
    async seqBatch(key, field, ops, i) { fresh(); mr('counters', 1); const c = (data.counters = data.counters || {}), n = ((c[key] && +c[key].n) || 0) + 1; c[key] = { n, oid: ops[i][1] }; M.w += ops.length + 1;
      ops.forEach(([c2, id2, d2], j) => { data[c2] = data[c2] || {}; data[c2][id2] = { ...(data[c2][id2] || {}), ...(j === i ? { ...d2, [field]: n, no: String(n).padStart(4, '0') } : d2) }; }); save(); return n; },
    async take(id, patch) { fresh(); const o = data.orders && data.orders[id]; if (!o || o.status !== 0) return false; data.orders[id] = { ...o, ...patch }; save(); return true; }
  };
}
