// Notifications push Speed (applis fermées) : Firebase Cloud Messaging (Android avec Google, navigateurs) et Huawei Push Kit
// (téléphones Huawei sans services Google). Les applis signalent un événement (« commande créée », « proposition », « message »…) ;
// le SERVEUR vérifie l'événement dans la base, choisit lui-même les destinataires et n'envoie qu'une fois (journal pushlog).
// Personne ne peut donc envoyer une notification à n'importe qui.
import { OWNER_UID } from '../../js/config.js';
// propriétaire : identifiant Firebase fixé (js/config.js) ; les tests de l'émulateur le remplacent par leur compte de test
const OWNER = () => globalThis.__SPEED_OWNER || OWNER_UID;
import { gtoken, idt, PROJECT } from '../security/core.js';
import { svcState, isWS } from '../../js/svcperm.js';
import { autoOne, autoTick, countDemand, release } from '../dispatch/auto.js';

export const enc = v => v === null || v === undefined ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) }
  : typeof v === 'number' ? { doubleValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } } : { stringValue: String(v) };
export const dec = v => !v ? null : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue
  : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(dec) : 'nullValue' in v ? null : null;

// textes courts (arabe simple, anglais, français)
export const MSG = {
  order_new: { ar: ['طلب جديد 🔔', n => `وصل طلب جديد رقم ${n}`], en: ['New order 🔔', n => `New order #${n}`], fr: ['Nouvelle commande 🔔', n => `Nouvelle commande n° ${n}`] },
  offer: { ar: ['عرض توصيل 🛵', n => `طلب رقم ${n} بانتظارك، اقبله بسرعة`], en: ['Delivery offer 🛵', n => `Order #${n} is waiting for you`], fr: ['Proposition de course 🛵', n => `La commande n° ${n} vous attend`] },
  acc: { ar: ['تم قبول طلبك ✅', n => `السائق جايي لطلبك رقم ${n}`], en: ['Order accepted ✅', n => `A driver is coming for order #${n}`], fr: ['Commande acceptée ✅', n => `Un chauffeur arrive pour la commande n° ${n}`] },
  prep: { ar: ['المطعم عم يحضّر طلبك 👨‍🍳', n => `طلب رقم ${n}`], en: ['Being prepared 👨‍🍳', n => `Order #${n}`], fr: ['En préparation 👨‍🍳', n => `Commande n° ${n}`] },
  ready: { ar: ['طلبك جاهز 🥡', n => `طلب رقم ${n} جاهز بالمطعم`], en: ['Order ready 🥡', n => `Order #${n} is ready`], fr: ['Commande prête 🥡', n => `La commande n° ${n} est prête`] },
  way: { ar: ['السائق بالطريق 🛵', n => `طلبك رقم ${n} بالطريق لعندك`], en: ['On the way 🛵', n => `Order #${n} is on its way`], fr: ['En route 🛵', n => `La commande n° ${n} est en route`] },
  done: { ar: ['وصل طلبك 🎉', n => `طلب رقم ${n}. صحتين!`], en: ['Delivered 🎉', n => `Order #${n}. Enjoy!`], fr: ['Livrée 🎉', n => `Commande n° ${n}. Bon appétit !`] },
  // taxi : mêmes étapes, avec les mots d'une course (jamais ceux d'une livraison de repas)
  offer_t: { ar: ['رحلة جديدة 🚕', n => `الرحلة رقم ${n} بانتظارك، اقبلها بسرعة`], en: ['New ride 🚕', n => `Ride #${n} is waiting for you`], fr: ['Nouvelle course 🚕', n => `La course n° ${n} vous attend`] },
  acc_t: { ar: ['تم قبول رحلتك ✅', n => `السائق جايي لعندك · الرحلة رقم ${n}`], en: ['Ride accepted ✅', n => `Your driver is coming · ride #${n}`], fr: ['Course acceptée ✅', n => `Votre chauffeur arrive · course n° ${n}`] },
  way_t: { ar: ['بدأت رحلتك 🚕', n => `الرحلة رقم ${n}. طريق السلامة!`], en: ['Your ride has started 🚕', n => `Ride #${n}`], fr: ['Votre course a commencé 🚕', n => `Course n° ${n}`] },
  done_t: { ar: ['وصلت بالسلامة 🎉', n => `انتهت الرحلة رقم ${n}. شكراً لاختيارك Speed`], en: ['You have arrived 🎉', n => `Ride #${n} completed. Thank you!`], fr: ['Vous êtes arrivé 🎉', n => `Course n° ${n} terminée. Merci !`] },
  cancel_t: { ar: ['انلغت الرحلة ❌', n => `الرحلة رقم ${n} انلغت`], en: ['Ride cancelled ❌', n => `Ride #${n} was cancelled`], fr: ['Course annulée ❌', n => `La course n° ${n} a été annulée`] },
  cancel: { ar: ['انلغى الطلب ❌', n => `الطلب رقم ${n} انلغى`], en: ['Order cancelled ❌', n => `Order #${n} was cancelled`], fr: ['Commande annulée ❌', n => `La commande n° ${n} a été annulée`] },
  rejected: { ar: ['المطعم ما قبل الطلب 😔', n => `الطلب رقم ${n}`], en: ['Refused by the restaurant 😔', n => `Order #${n}`], fr: ['Refusée par le restaurant 😔', n => `Commande n° ${n}`] },
  sup_a: { ar: ['رسالة من دعم Speed 💬', t => t], en: ['Message from Speed Support 💬', t => t], fr: ['Message de Speed Support 💬', t => t] },
  sup_t: { ar: ['حُوّلت إليك محادثة دعم 💬', t => t], en: ['Support conversation transferred to you 💬', t => t], fr: ['Conversation Speed Support transférée 💬', t => t] },
  call: { ar: ['مكالمة واردة من Speed 📞', t => t], en: ['Incoming Speed call 📞', t => t], fr: ['Appel entrant Speed 📞', t => t] },
  call_miss: { ar: ['مكالمة فائتة 📞', t => t], en: ['Missed call 📞', t => t], fr: ['Appel manqué 📞', t => t] },
  sup_u: { ar: ['رسالة جديدة للدعم 💬', t => t], en: ['New support message 💬', t => t], fr: ['Nouveau message au support 💬', t => t] },
  pay: { ar: ['رمز الشحن بإيميلك 💳', () => 'تم التحقق من دفعتك. شوف بريدك واكتب الرمز بالمحفظة.'], en: ['Top-up code sent 💳', () => 'Your payment was checked. Check your e-mail and type the code in the wallet.'], fr: ['Code de recharge envoyé 💳', () => 'Paiement vérifié : saisissez le code reçu par e-mail dans le portefeuille.'] },
  inv_validated: { ar: ['فاتورة أسبوعية جديدة 📄', n => `الفاتورة ${n} متاحة في Speed Store`], en: ['New weekly invoice 📄', n => `Invoice ${n} is available in Speed Store`], fr: ['Nouvelle facture hebdomadaire 📄', n => `La facture ${n} est disponible dans Speed Store`] },
  inv_due: { ar: ['فاتورة بانتظار الدفع 📄', n => `الفاتورة ${n}`], en: ['Invoice awaiting payment 📄', n => `Invoice ${n}`], fr: ['Facture en attente de paiement 📄', n => `Facture ${n}`] },
  dset_tofl: { ar: ['تم دفع كشفك الأسبوعي ✅', n => `دُفع الكشف ${n} لصاحب أسطولك حسب اتفاقكما.`], en: ['Your weekly statement is paid ✅', n => `Statement ${n} was paid to your fleet owner, as you agreed.`], fr: ['Votre relevé est payé ✅', n => `Le relevé ${n} a été versé à votre flotte, selon votre accord.`] },
  dset_fleet: { ar: ['وصلت دفعة سائق لأسطولك ✅', n => `${n}. التفاصيل في الحسابات.`], en: ['Driver payment sent to your fleet ✅', n => `${n}. Details in Accounts.`], fr: ['Règlement versé à votre flotte ✅', n => `${n}. Détails dans Comptes.`] },
  dset_fix: { ar: ['تم تصحيح كشفك الأسبوعي', n => `صُحّح الكشف ${n}. التفاصيل في المالية.`], en: ['Weekly statement corrected', n => `Statement ${n} was corrected. Details in Earnings.`], fr: ['Votre relevé a été corrigé', n => `Le relevé ${n} a été corrigé. Détails dans Finances.`] },
  dset_test: { ar: ['إشعار تجريبي ✅', () => 'الإشعارات تعمل على هذا الهاتف.'], en: ['Test notification ✅', () => 'Notifications work on this phone.'], fr: ['Notification d’essai ✅', () => 'Les notifications fonctionnent sur ce téléphone.'] },
  dset_paid: { ar: ['تم دفع مستحقاتك ✅', n => `دُفع كشفك الأسبوعي ${n}. التفاصيل في المالية.`], en: ['You have been paid ✅', n => `Your weekly statement ${n} is paid. Details in Earnings.`], fr: ['Votre règlement est payé ✅', n => `Votre relevé ${n} est payé. Détails dans Finances.`] },
  inv_paid: { ar: ['تمت تسوية الفاتورة ✅', n => `الفاتورة ${n} مدفوعة`], en: ['Invoice settled ✅', n => `Invoice ${n} is paid`], fr: ['Facture réglée ✅', n => `La facture ${n} est payée`] },
  // contrats électroniques (workers/contracts)
  ctr_docs: { ar: ['تمت الموافقة على وثائقك ✅', () => 'سنرسل لك العقد قريباً لتوقيعه داخل التطبيق.'], en: ['Documents approved ✅', () => 'Your contract will follow shortly, to sign in the app.'], fr: ['Documents acceptés ✅', () => 'Votre contrat arrive bientôt, à signer dans l’application.'] },
  ctr_more: { ar: ['مطلوب استكمال الوثائق 📄', () => 'افتح التطبيق لمعرفة الوثائق المطلوبة.'], en: ['More documents needed 📄', () => 'Open the app to see what is missing.'], fr: ['Documents à compléter 📄', () => 'Ouvrez l’application pour voir ce qui manque.'] },
  ctr_rej: { ar: ['بخصوص طلب تسجيلك', () => 'لم تتم الموافقة على طلبك. افتح التطبيق لمعرفة السبب.'], en: ['About your sign-up', () => 'Your request was not approved. Open the app to see why.'], fr: ['À propos de votre inscription', () => 'Votre demande n’a pas été acceptée. Ouvrez l’application pour voir le motif.'] },
  ctr_sign: { ar: ['عقدك جاهز للتوقيع ✍️', n => `العقد رقم ${n} بانتظار توقيعك داخل التطبيق`], en: ['Your contract is ready to sign ✍️', n => `Contract ${n} is waiting for your signature`], fr: ['Votre contrat est prêt à signer ✍️', n => `Le contrat ${n} attend votre signature`] },
  ctr_on: { ar: ['تم تفعيل حسابك 🎉', () => 'تم توقيع العقد وتفعيل حسابك في Speed.'], en: ['Your account is active 🎉', () => 'Contract signed, your Speed account is now active.'], fr: ['Votre compte est activé 🎉', () => 'Contrat signé : votre compte Speed est actif.'] },
  ctr_redo: { ar: ['تم قبول وثائقك الجديدة ✅', () => 'ملفك محدّث. شكراً لك.'], en: ['New documents accepted ✅', () => 'Your file is up to date. Thank you.'], fr: ['Nouveaux documents acceptés ✅', () => 'Votre dossier est à jour. Merci.'] },
  ctr_exp: { ar: ['عقدك يقترب من نهايته 📄', n => `ينتهي عقدك مع Speed في ${n}. سنرسل لك عقد التجديد.`], en: ['Your contract ends soon 📄', n => `Your Speed contract ends on ${n}. We will send you the renewal.`], fr: ['Votre contrat arrive à échéance 📄', n => `Votre contrat Speed se termine le ${n}. Nous vous enverrons le renouvellement.`] },
  ctr_docexp: { ar: ['وثيقة تقترب من نهاية صلاحيتها 📄', n => `تنتهي صلاحية إحدى وثائقك في ${n}. جهّز الوثيقة الجديدة.`], en: ['A document expires soon 📄', n => `One of your documents expires on ${n}. Please get the new one ready.`], fr: ['Un document expire bientôt 📄', n => `L’un de vos documents expire le ${n}. Préparez le nouveau.`] },
  ctr_end: { ar: ['بخصوص عقدك مع Speed', n => `سينتهي عقدك في ${n}. افتح التطبيق لمعرفة السبب.`], en: ['About your Speed contract', n => `Your contract will end on ${n}. Open the app to see why.`], fr: ['À propos de votre contrat Speed', n => `Votre contrat prendra fin le ${n}. Ouvrez l’application pour voir le motif.`] },
  ctr_ended: { ar: ['انتهى عقدك مع Speed', n => `انتهى العقد ${n} وتوقّف حسابك. عقودك محفوظة في التطبيق.`], en: ['Your Speed contract has ended', n => `Contract ${n} has ended and your account is stopped. Your contracts stay in the app.`], fr: ['Votre contrat Speed est terminé', n => `Le contrat ${n} est terminé et votre compte est arrêté. Vos contrats restent dans l’application.`] },
  paid: { ar: ['تم شحن رصيدك 💳', () => 'رصيدك بـ Speed صار جاهز.'], en: ['Balance credited 💳', () => 'Your Speed balance was credited.'], fr: ['Solde crédité 💳', () => 'Votre solde Speed a été crédité.'] }
};

export function rest(env, f) {
  const base = env.FS_BASE || `https://firestore.googleapis.com/v1/projects/${env.PROJECT || PROJECT}/databases/(default)/documents`;
  const root = base.replace(/^https?:\/\/[^/]+\/v1\//, '');
  const H = async () => ({ Authorization: 'Bearer ' + await gtoken(env, f), 'Content-Type': 'application/json' });
  return {
    async get(p) { const r = await f(`${base}/${p}`, { headers: await H() }); if (r.status === 404) return null; if (!r.ok) throw new Error('lecture ' + r.status); const j = await r.json(), d = Object.fromEntries(Object.entries(j.fields || {}).map(([k, v]) => [k, dec(v)])); return Object.defineProperty(d, '_ut', { value: j.updateTime, enumerable: false }); },
    // « une seule fois » : création conditionnelle du journal (échoue si l'événement a déjà été envoyé)
    async once(key, data) { const r = await f(base.replace(/\/documents$/, '/documents:commit'), { method: 'POST', headers: await H(), body: JSON.stringify({ writes: [{ update: { name: `${root}/pushlog/${key}`, fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, enc(v)])) }, currentDocument: { exists: false } }] }) }); return r.ok; },
    async dropTokens(uid, keys) { if (!keys.length) return; await f(base.replace(/\/documents$/, '/documents:commit'), { method: 'POST', headers: await H(), body: JSON.stringify({ writes: [{ update: { name: `${root}/push/${uid}`, fields: {} }, updateMask: { fieldPaths: keys.map(k => 't.`' + k + '`') } }] }) }).catch(() => {}); },
    async query(coll, field, op, value, limit = 50) { const r = await f(base + ':runQuery', { method: 'POST', headers: await H(), body: JSON.stringify({ structuredQuery: { from: [{ collectionId: coll }], where: { fieldFilter: { field: { fieldPath: field }, op, value: enc(value) } }, limit } }) }); if (!r.ok) return []; return (await r.json()).filter(x => x.document).map(x => ({ id: x.document.name.split('/').pop(), ...Object.fromEntries(Object.entries(x.document.fields || {}).map(([k, v]) => [k, dec(v)])) })); }
  };
}

// ---------- envoi ----------
// identifiants Huawei par appli (secret HMS_APPS = {"driver":{"id":"…","secret":"…"},"go":{…}}) ou un seul couple HMS_APP_ID / HMS_APP_SECRET
const hmsCred = (env, app) => { try { const m = env.HMS_APPS ? JSON.parse(env.HMS_APPS) : null; if (m && m[app]) return m[app]; } catch (e) {} return env.HMS_APP_ID ? { id: env.HMS_APP_ID, secret: env.HMS_APP_SECRET } : null; };
const hmsTok = {};
async function hmsToken(c, f) {
  const k = hmsTok[c.id]; if (k && k.exp > Date.now() + 60000) return k.t;
  const r = await f('https://oauth-login.cloud.huawei.com/oauth2/v3/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: `grant_type=client_credentials&client_id=${encodeURIComponent(c.id)}&client_secret=${encodeURIComponent(c.secret)}` });
  const j = await r.json(); if (!j.access_token) throw new Error('hms auth'); hmsTok[c.id] = { t: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 }; return j.access_token;
}
export async function sendTo(env, deps, db, uid, kind, n, data = {}) {
  const f = deps.fetch || fetch, P = await db.get('push/' + uid); if (!P || !P.t) return { sent: 0 };
  let sent = 0; const bad = [];
  for (const [k, x] of Object.entries(P.t)) {
    if (!x || !x.tok) continue;
    const L = MSG[kind][x.lang] ? x.lang : 'ar', [title, body] = MSG[kind][L], text = String(body(n) || '').slice(0, 180), url = data.url || '/';
    try {
      if (env.FAKE_PUSH) { deps.sent && deps.sent.push({ uid, k: x.k, tok: x.tok, title, text, data }); sent++; continue; }
      if (x.k === 'hms') {
        const hc = hmsCred(env, x.app); if (!hc) continue;
        const r = await f(`https://push-api.cloud.huawei.com/v1/${hc.id}/messages:send`, { method: 'POST', headers: { Authorization: 'Bearer ' + await hmsToken(hc, f), 'Content-Type': 'application/json' },
          body: JSON.stringify({ validate_only: false, message: { token: [x.tok], data: JSON.stringify(data), android: { urgency: 'HIGH', notification: { title, body: text, click_action: { type: 3 }, importance: 'HIGH', default_sound: true } } } }) });
        const j = await r.json().catch(() => ({})); if (j.code === '80000000') sent++; else if (['80300007', '80100000'].includes(j.code)) bad.push(k);
      } else {
        const msg = { token: x.tok, notification: { title, body: text }, data: Object.fromEntries(Object.entries({ ...data, kind }).map(([a, b]) => [a, String(b)])),
          android: { priority: 'HIGH', notification: { sound: 'default', channel_id: kind === 'offer' || kind === 'order_new' || kind === 'call' ? 'speed_orders' : 'speed_info' } },
          webpush: { headers: { Urgency: 'high' }, notification: { icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', tag: kind + (data.id || '') }, fcm_options: { link: url } } };
        const r = await f(`https://fcm.googleapis.com/v1/projects/${env.PROJECT || PROJECT}/messages:send`, { method: 'POST', headers: { Authorization: 'Bearer ' + await gtoken(env, f), 'Content-Type': 'application/json' }, body: JSON.stringify({ message: msg }) });
        if (r.ok) sent++; else { const t = await r.text(); if (/UNREGISTERED|INVALID_ARGUMENT|NOT_FOUND/.test(t)) bad.push(k); }
      }
    } catch (e) {}
  }
  await db.dropTokens(uid, bad);
  return { sent, dropped: bad.length };
}

// mots d'une course de taxi quand ils existent
const wordOf = (k, o) => o && o.service === 'taxi' && MSG[k + '_t'] ? k + '_t' : k;
const onOff = a => a === null ? null : a === 'off' ? 'off' : 'on'; // même réponse que la version #76 : une appli pas encore mise à jour ne cherche pas en parallèle
// proposition envoyée par l'attribution automatique du serveur : notification immédiate au chauffeur choisi (une fois par offre)
// P : jetons du chauffeur, déjà lus par l'attribution (une offre ne s’écrit qu’une fois : une seule notification)
export const offerNotify = (env, deps) => async (pid, o, until, P) => { if (!P) return; const db = rest(env, deps.fetch || fetch); await sendTo(env, deps, { get: async () => P, dropTokens: (...a) => db.dropTokens(...a) }, pid, wordOf('offer', o), o.no || '', { id: o.id, url: '/?app=driver' }); };

// ---------- événements (vérifiés dans la base) ----------
// Taxi / Repas : pas de notification de proposition à un chauffeur qui ne fait pas ce service (3 niveaux, comme les règles Firebase)
export async function wsAllowed(db, pid, service) {
  if (!isWS(service)) return true;
  const p = await db.get('pros/' + pid); if (!p) return true; // fiche introuvable : comme avant (l'acceptation reste vérifiée par les règles)
  const fl = p.fleet || '', fp = fl ? await db.get('fleetperm/' + fl).catch(() => null) : null, fd = fl ? await db.get('fdsvc/' + pid).catch(() => null) : null;
  return svcState(p, fp, fd)[service].on;
}
const stKind = o => o.status === -1 ? (o.rstatus === 'rejected' ? 'rejected' : 'cancel') : o.status === 3 ? 'done' : o.status === 2 ? 'way' : o.status === 1 ? (o.rstatus === 'ready' ? 'ready' : 'acc') : o.rstatus === 'ready' ? 'ready' : o.rstatus === 'accepted' ? 'prep' : '';
export async function pushEvent(env, deps, tok, b) {
  const f = deps.fetch || fetch, u = await idt(env, f).me(tok); if (!u) return [401, 'connexion requise'];
  const me = u.localId, db = rest(env, f), type = String(b.type || ''), id = String(b.id || ''); if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return [400, 'identifiant invalide'];
  const now = Date.now(), out = [];
  const staff = async () => { const a = await db.get('admins/' + me); return !!(a && a.active !== false && ((a.role === 'owner' && me === OWNER()) || (a.role === 'staff' && a.perms && (a.perms.support || a.perms.orders || a.perms.clients || a.perms.finance)))); };
  if (type === 'order') {
    const o = await db.get('orders/' + id); if (!o) return [404, 'commande introuvable'];
    // le chauffeur à qui la commande est ou a été proposée signale son refus ou l'expiration : le suivant est cherché tout de suite
    const parties = [o.cid, o.pid, o.rid, o.disp && o.disp.pid, ...(o.tried || [])].filter(Boolean); if (!parties.includes(me) && !(await staff())) return [403, 'non autorisé'];
    // attribution automatique par le serveur (taxi et repas) : sans attendre le passage de chaque minute
    let auto = null; if (o.status === 0 && isWS(o.service)) { try { auto = (await autoOne(env, { ...deps, notify: offerNotify(env, deps) }, id, { o: Object.assign({ _ut: o._ut }, o) })).act; if (auto === 'off') await countDemand(env, deps, { ...o, id }); } catch (e) { console.log('auto', e.message); } }
    if (parties.indexOf(me) >= 0 && ![o.cid, o.pid, o.rid].includes(me)) return [200, { sent: 0, auto: onOff(auto), act: auto }];
    // 1) nouvelle commande pour le restaurant
    if (o.status === 0 && o.rid && o.rstatus === 'new' && !String(o.rid).startsWith('sample') && await db.once(`${id}_new`, { at: now })) out.push(await sendTo(env, deps, db, o.rid, 'order_new', o.no || '', { id, url: '/?app=store' }));
    // 2) proposition de course au chauffeur choisi
    // (offre du serveur, « srv » : déjà notifiée au moment où elle a été écrite)
    if (o.status === 0 && o.disp && o.disp.pid && !o.disp.srv && (o.disp.until || 0) > now && await wsAllowed(db, o.disp.pid, o.service) && await db.once(`${id}_offer_${o.disp.pid}_${o.disp.until}`, { at: now })) out.push(await sendTo(env, deps, db, o.disp.pid, wordOf('offer', o), o.no || '', { id, url: '/?app=driver' }));
    // 3) changement d'état / annulation pour le client (et le restaurant quand la commande est annulée)
    const k = stKind(o);
    if (k && await db.once(`${id}_st_${o.status}_${o.rstatus || ''}`, { at: now })) {
      if (o.cid && o.cid !== me) out.push(await sendTo(env, deps, db, o.cid, wordOf(k, o), o.no || '', { id, url: '/?app=go' }));
      if (k === 'cancel' && o.rid && o.rid !== me && await db.once(`${id}_cx_r`, { at: now })) out.push(await sendTo(env, deps, db, o.rid, 'cancel', o.no || '', { id, url: '/?app=store' }));
      if (k === 'cancel' && o.pid && o.pid !== me && await db.once(`${id}_cx_p`, { at: now })) out.push(await sendTo(env, deps, db, o.pid, wordOf('cancel', o), o.no || '', { id, url: '/?app=driver' }));
    }
    // course finie ou annulée : le chauffeur est libre, la commande qui attend depuis le plus longtemps est cherchée tout de suite
    if ((o.status === 3 || o.status === -1) && o.pid && me === o.pid && isWS(o.service)) { try { await autoTick(env, { ...deps, notify: offerNotify(env, deps), max: 2, calls: 18, free: me }); } catch (e) { console.log('auto', e.message); } }
    return [200, { sent: out.reduce((a, x) => a + (x.sent || 0), 0), auto: onOff(auto), act: auto }];
  } else if (type === 'free') {
    // un chauffeur passe en ligne, ou vient de refuser : s'il y a des commandes sans chauffeur, la plus ancienne qu'il peut prendre lui est proposée tout de suite (sinon 1 lecture)
    if (id !== me) return [403, 'non autorisé']; let r = {}; try { await release(env, deps, me); r = await autoTick(env, { ...deps, notify: offerNotify(env, deps), max: 2, calls: 18, free: me }); } catch (e) { console.log('auto', e.message); }
    return [200, { sent: 0, offers: r.offers || 0 }];
  } else if (type === 'inv') {
    // facture hebdomadaire validée / en attente de paiement / payée : le restaurant est prévenu une fois par étape (équipe finance seulement)
    const a = await db.get('admins/' + me); if (!(a && a.active !== false && ((a.role === 'owner' && me === OWNER()) || (a.role === 'staff' && a.perms && a.perms.finance)))) return [403, 'non autorisé'];
    const v = await db.get('inv/' + id); if (!v) return [404, 'facture introuvable'];
    if (v.pub && ['validated', 'due', 'paid'].includes(v.status) && await db.once(`${id}_inv_${v.status}`, { at: now })) out.push(await sendTo(env, deps, db, v.rid, 'inv_' + v.status, v.no || '', { id, url: '/?app=store' }));
  } else if (type === 'dset') {
    // règlement chauffeur payé : le chauffeur est prévenu une seule fois (si cet appel n'arrive pas, le service planifié s'en charge)
    const a = await db.get('admins/' + me); if (!(a && a.active !== false && ((a.role === 'owner' && me === OWNER()) || (a.role === 'staff' && a.perms && (a.perms.setpay || a.perms.setok))))) return [403, 'non autorisé'];
    const v = await db.get('dset/' + id); if (!v) return [404, 'règlement introuvable'];
    if (v.status === 'paid' && await db.once(`${id}_dset_paid`, { at: now })) out.push(await sendTo(env, deps, db, v.uid, v.to === 'fleet' ? 'dset_tofl' : 'dset_paid', v.no || '', { id, url: '/?app=driver' }), ...(v.to === 'fleet' && v.payee ? [await sendTo(env, deps, db, v.payee, 'dset_fleet', `${v.name || ''} · ${v.no || ''}`, { id, url: '/?app=fleet' })] : []));
    // correction approuvée par une 2e personne : le chauffeur est prévenu une fois
    const x = v.status === 'paid' ? await db.get('dsfix/' + id) : null; if (x && x.st === 'done' && await db.once(`${id}_dset_fix`, { at: now })) out.push(await sendTo(env, deps, db, v.uid, 'dset_fix', v.no || '', { id, url: '/?app=driver' }));
  } else if (type === 'dstest') {
    // « Essayer la notification » : seulement vers les appareils de la personne elle-même, 1 fois par minute
    if (id !== me) return [403, 'non autorisé'];
    if (await db.once(`${me}_dstest_${Math.floor(now / 60000)}`, { at: now })) out.push(await sendTo(env, deps, db, me, 'dset_test', '', { id: 'test', url: '/' }));
  } else if (type === 'sup') {
    const c = await db.get('sup/' + id); if (!c) return [404, 'conversation introuvable'];
    const txt = String((c.last && c.last.txt) || '').slice(0, 120), at = (c.last && c.last.at) || 0;
    if (c.last && c.last.by === 'a') { if (!(await staff())) return [403, 'non autorisé']; if (await db.once(`${id}_a_${at}`, { at: now })) out.push(await sendTo(env, deps, db, c.uid, 'sup_a', txt, { id, url: '/' })); }
    else if (c.uid === me && c.st !== 'bot') {
      // message de l'utilisateur : à l'employé de la conversation, sinon aux employés disponibles
      if (await db.once(`${id}_u_${at}`, { at: now })) { const to = c.asg ? [c.asg] : (await db.query('agents', 'on', 'EQUAL', true, 20)).filter(a => now - (a.seen || 0) < 30 * 60e3).map(a => a.id);
        for (const a of to.slice(0, 10)) out.push(await sendTo(env, deps, db, a, 'sup_u', (c.name ? c.name + ' : ' : '') + txt, { id, url: '/support.html' })); }
    } else return [403, 'non autorisé'];
  } else if (type === 'supasg') {
    // transfert d'une conversation : seul un employé du support le déclenche ; le nouvel agent est prévenu une fois
    if (!(await staff())) return [403, 'non autorisé'];
    const c = await db.get('sup/' + id); if (!c) return [404, 'conversation introuvable'];
    if (c.asg && c.asg !== me && c.asgBy === me && await db.once(`${id}_asg_${c.asg}_${c.asgAt || 0}`, { at: now }))
      out.push(await sendTo(env, deps, db, c.asg, 'sup_t', (c.name ? c.name + (c.ono ? ' · n° ' + c.ono : '') : (c.ono ? 'n° ' + c.ono : '')) || 'Speed Support', { id, url: '/support.html' }));
  } else if (type === 'pay') {
    if (!(await staff())) return [403, 'non autorisé'];
    const q = await db.get('buyreq/' + id); if (!q) return [404, 'demande introuvable'];
    const k = q.status === 'coded' ? 'pay' : q.status === 'done' ? 'paid' : ''; if (k && await db.once(`${id}_pay_${q.status}`, { at: now })) out.push(await sendTo(env, deps, db, q.uid, k, '', { id, url: '/?app=go' }));
  } else return [400, 'événement inconnu'];
  return [200, { sent: out.reduce((a, x) => a + (x.sent || 0), 0) }];
}
