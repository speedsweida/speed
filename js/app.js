// Speed — application principale (client, chauffeur/prestataire, administration)
import './clock.js?v=__V__';
import { stateText, foodN } from './ordstate.js?v=__V__';
import { noW } from './num.js?v=__V__';
import { putPriv, putHours, joinFleet } from './priv.js?v=__V__';
import { mergeLists } from './ordmerge.js?v=__V__';
import { split, cashDue as dueOf, jobRate, rateLog, restoRate } from './money.js?v=__V__';
import { isMoto, isRide, motoOn, motoFee, motoCfg, motoVeh, motoT, MOTO_ICO } from './moto.js?v=__V__';
import { PLD } from './places.js?v=__V__';
import { T } from './i18n.js?v=__V__';
import { TARIFS, COMMISSION, GPS_JOB_MS, GPS_MIN_M, ADMIN_ROUTE, SEC_URL } from './config.js?v=__V__';
import { createStore } from './store.js?v=__V__';
import { guardRights } from './rights.js?v=__V__';
import { makeMap, draw, route, multiRoute, haversine, navRoute } from './maps.js?v=__V__';
import { tracker } from './track.js?v=__V__';
import { predict, known, wrong } from './gpspred.js?v=__V__';
import { isBusy, backoff, busyBar, busyText } from './resil.js?v=__V__';
import { initGuide, liteMode } from './guide.js?v=__V__';
import { initLiveChat } from './livechat.js?v=__V__';
import { morph, typingIn } from './morph.js?v=__V__';
import { waits, forecast, foodDue, LEAD } from './demand.js?v=__V__';
import { initPush } from './push.js?v=__V__';
import { isV2, seqTasks, groupOf, initOffer2 } from './offer2.js?v=__V__';
// téléphone ancien / Internet faible : animations et carte allégées
try { document.documentElement.classList.toggle('lite', liteMode()); } catch (e) {}
import { TXT, regForm, readForm, requiredPhotos, MOTOR, PHOTO_FACING } from './account.js?v=__V__';
import { takePhoto, rearStream, cameras } from './camera.js?v=__V__';
import { HOME } from './home-i18n.js?v=__V__';
import { secGate, secForgot } from './security.js?v=__V__';
import { initWallet } from './wallet.js?v=__V__';
import { initStatements } from './statements.js?v=__V__';
import { svcState, canWork, pubOk, isWS, WS } from './svcperm.js?v=__V__';
// Taxi / Repas : état chargé avec le compte du chauffeur (voir « préférences du chauffeur » plus bas)
let PROD = null, FPD = null, FDD = null, WST = null, wsFl = null, wsStop = [], wsPub = '';
const WSI = { taxi: '🚕', food: '🍔' };
// avant le chargement des autorisations : comportement d'avant (les règles Firebase vérifient de toute façon à l'acceptation)
const wk = s => !isWS(s) || !WST || canWork(WST, s);
import { partnerHtml } from './partner.js?v=__V__';
import { initChat } from './chat.js?v=__V__';
import { initConnect } from './connect.js?v=__V__';
import { ordTools, CATS, setOrdChange } from './ordtabs.js?v=__V__';
import { prnCfg, prnSave, prnSupport, printTicket, pairPrinter } from './print.js?v=__V__';
import { initGoHome } from './gohome.js?v=__V__';
import { initIngr, removed, againCode } from './ingr.js?v=__V__';
try { window.__bm && __bm('modules'); } catch (e) {}
// ---------- modules chargés à la demande : chaque appli ne télécharge que ce dont elle se sert ----------
// (Administration et ses textes, Speed Fleet, Speed Pro, accueil et factures de Speed Store). En attendant : objets « vides »
// sans effet, puis l'écran se redessine dès que le module est là. Rien d'autre ne change dans le fonctionnement.
const LZ = {}; let SESSION = false, fleetStartId = null;
let CTR = null, CTRC = {}, ctrTry = 0; // contrats électroniques (voir ctrSync)
const lazyMod = (k, imp, init) => LZ[k] || (LZ[k] = imp().then(m => { init(m); try { render(); } catch (e) {} return m; }).catch(e => { console.error('module ' + k, e); LZ[k] = null; throw e; }));
let driverFleetHtml = () => '', driverFleetAction = async () => null;

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
window.__errs = []; { const pushE = (m, src) => { try { window.__errs.push({ at: Date.now(), m: String(m).slice(0, 200) }); if (window.__errs.length > 50) window.__errs.shift(); if (window.__repErr) window.__repErr(m, src); } catch (e) {} }; window.addEventListener('error', e => pushE(e.message || e, (e.filename || '').split('/').pop().split('?')[0] + ':' + (e.lineno || 0))); window.addEventListener('unhandledrejection', e => pushE((e.reason && (e.reason.message || e.reason)) || 'promise')); }
const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
let lang = ls.get('osgo-lang') || 'ar'; // langue officielle des plateformes : l'arabe ; 2e langue : l'anglais

// Textes ajoutés pour la version publiée
Object.assign(T.fr, { myPos: 'Ma position', myPosNear: p => `Ma position (près de ${p})`, gpsDenied: 'Position indisponible : autorisez la localisation.', track: 'Suivi du chauffeur', eta: (k, m) => `${k} km · ~${m} min`, gpsOn: 'GPS actif', gpsOff: 'GPS inactif : position de votre zone', recenter: 'Recentrer', yourUid: 'Votre identifiant (à ajouter dans « admins » pour gérer)', notAdmin: "Accès réservé à l'administrateur.", syncFb: 'En ligne' });
Object.assign(T.ar, { myPos: 'موقعي', myPosNear: p => `موقعي (قرب ${p})`, gpsDenied: 'تعذّر تحديد الموقع: اسمح بالوصول إلى الموقع.', track: 'تتبّع السائق', eta: (k, m) => `${k} كم · ~${m} دقيقة`, gpsOn: 'GPS مفعّل', gpsOff: 'GPS غير مفعّل: موقع منطقتك', recenter: 'توسيط', yourUid: 'معرّفك (أضفه في « admins » للإدارة)', notAdmin: 'الدخول مخصص للمشرف.', syncFb: 'متصل' });
Object.assign(T.en, { myPos: 'My position', myPosNear: p => `My position (near ${p})`, gpsDenied: 'Position unavailable: allow location access.', track: 'Driver tracking', eta: (k, m) => `${k} km · ~${m} min`, gpsOn: 'GPS on', gpsOff: 'GPS off: position of your area', recenter: 'Recenter', yourUid: 'Your ID (add it in "admins" to manage)', notAdmin: 'Access reserved for the administrator.', syncFb: 'Online' });
Object.assign(T.fr, TXT.fr, HOME.fr); Object.assign(T.ar, TXT.ar, HOME.ar); Object.assign(T.en, TXT.en, HOME.en); // textes de l'administration : chargés avec elle
Object.assign(T.fr, { aLogin: 'Administration', aPw: 'Mot de passe', aSignIn: 'Se connecter', aSignOut: 'Se déconnecter', aBad: 'E-mail ou mot de passe incorrect.', aNotAdmin: "Ce compte n'a pas les droits d'administration.", aWho: e => `Connecté : ${e}`, homeNote: 'Chaque appli a son propre lien : #client, #pro et #resto.' });
Object.assign(T.ar, { aLogin: 'الإدارة', aPw: 'كلمة المرور', aSignIn: 'تسجيل الدخول', aSignOut: 'تسجيل الخروج', aBad: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.', aNotAdmin: 'هذا الحساب لا يملك صلاحيات الإدارة.', aWho: e => `متصل: ${e}`, homeNote: 'لكل تطبيق رابطه الخاص: ‎#client و ‎#pro و ‎#resto.' });
// Refus d'une course : avertissement, puis le chauffeur passe après les autres pendant REF_MS
const REF_MS = 10 * 60e3;
Object.assign(T.fr, { refWarn: 'Si vous refusez, vous serez moins prioritaire pour recevoir les prochaines commandes.', refYes: 'Refuser quand même', refNo: 'Garder la commande', refDone: () => "Commande refusée : vous êtes moins prioritaire pour les prochaines commandes." });
Object.assign(T.ar, { refWarn: 'إذا رفضت، ستصبح أولويتك أقل في استلام الطلبات القادمة.', refYes: 'رفض على أي حال', refNo: 'الاحتفاظ بالطلب', refDone: () => "تم رفض الطلب: أولويتك أقل في الطلبات القادمة." });
Object.assign(T.en, { refWarn: 'If you decline, you will have lower priority for the next orders.', refYes: 'Decline anyway', refNo: 'Keep the order', refDone: () => "Order declined: you have lower priority for the next orders." });
let refAsk = null;
// courses refusées par ce chauffeur : ne lui sont plus reproposées automatiquement pendant 5 min (sinon l'offre revient sans arrêt)
const REFX = 5 * 60e3; let refusedMap = {}; try { refusedMap = JSON.parse(sessionStorage.getItem('osgo-refused') || '{}'); } catch (e) {}
const myRefused = id => refusedMap[id] && Date.now() - refusedMap[id] < REFX;
const markRefused = id => { refusedMap[id] = Date.now(); Object.keys(refusedMap).forEach(k => { if (Date.now() - refusedMap[k] > REFX) delete refusedMap[k]; }); try { sessionStorage.setItem('osgo-refused', JSON.stringify(refusedMap)); } catch (e) {} };
Object.assign(T.fr, { newReq: 'Nouvelle demande pour vous', refuse: 'Refuser', secLeft: s => `${s} s pour répondre`, searching: 'Recherche du chauffeur le plus proche…', noneFree: "Aucun chauffeur libre à proximité pour l'instant. La recherche continue automatiquement.", retry: 'Relancer la recherche', chat: 'Message', chatPh: 'Votre message…', chatSend: 'Envoyer', chatEmpty: 'Aucun message pour le moment.', chatNote: "Numéros de téléphone et e-mails masqués tant que la demande n'est pas acceptée.", phoneAfter: 'Numéro visible après acceptation.', sv_mech: 'Panne, entretien ou réparation : un mécanicien proche propose son prix.', autoNote: 'Envoyé automatiquement au chauffeur libre le plus proche.' });
Object.assign(T.ar, { newReq: 'طلب جديد لك', refuse: 'رفض', secLeft: s => `${s} ثانية للرد`, searching: 'جارٍ البحث عن أقرب سائق…', noneFree: 'لا يوجد سائق متاح قريب حالياً. البحث مستمر تلقائياً.', retry: 'أعد البحث', chat: 'رسالة', chatPh: 'اكتب رسالتك…', chatSend: 'إرسال', chatEmpty: 'لا توجد رسائل بعد.', chatNote: 'أرقام الهاتف والبريد الإلكتروني مخفية حتى قبول الطلب.', phoneAfter: 'يظهر الرقم بعد القبول.', sv_mech: 'عطل أو صيانة أو تصليح: ميكانيكي قريب يقترح سعره.', autoNote: 'يُرسل تلقائياً إلى أقرب سائق متاح.' });
T.fr.svc.mech = 'Mécanicien'; T.ar.svc.mech = 'ميكانيكي'; T.fr.sk.mech = 'Mécanicien'; T.ar.sk.mech = 'ميكانيكي';
T.fr.hint.mech = 'Décrivez la panne, la marque et le modèle du véhicule.'; T.ar.hint.mech = 'صف العطل ونوع المركبة وطرازها.';
T.fr.hint.parcel = 'Décrivez le colis (taille, poids). Prix conseillé déjà rempli : les coursiers proposent le leur.'; T.ar.hint.parcel = 'صف الطرد (الحجم والوزن). السعر المقترح مكتوب، والموصّلون يقترحون أسعارهم.';
Object.assign(T.en, { aLogin: 'Administration', aPw: 'Password', aSignIn: 'Sign in', aSignOut: 'Sign out', aBad: 'Wrong e-mail or password.', aNotAdmin: 'This account has no administration rights.', aWho: e => `Signed in: ${e}`, homeNote: 'Each app has its own link: #client, #pro and #resto.' });
Object.assign(T.en, { newReq: 'New request for you', refuse: 'Decline', secLeft: s => `${s} s to answer`, searching: 'Looking for the nearest driver…', noneFree: 'No free driver nearby right now. The search continues automatically.', retry: 'Search again', chat: 'Message', chatPh: 'Your message…', chatSend: 'Send', chatEmpty: 'No messages yet.', chatNote: 'Phone numbers and e-mails are hidden until the request is accepted.', phoneAfter: 'Number visible after acceptance.', sv_mech: 'Breakdown, service or repair: a nearby mechanic proposes a price.', autoNote: 'Sent automatically to the nearest free driver.' });
T.en.svc.mech = 'Mechanic'; T.en.sk.mech = 'Mechanic'; T.en.hint.mech = 'Describe the breakdown and the make and model of the vehicle.'; T.en.hint.parcel = 'Describe the parcel (size, weight). A suggested price is filled in: couriers propose theirs.';
Object.assign(T.fr, { gpsNotif: 'En ligne : votre position est partagée avec les clients', dlApp: "Télécharger l'application", dlNote: 'Android (Huawei compris) · fichier APK, sans Google Play' });
Object.assign(T.ar, { gpsNotif: 'متصل: يتم مشاركة موقعك مع الزبائن', dlApp: 'تحميل التطبيق', dlNote: 'أندرويد (بما فيها هواوي) · ملف APK بدون Google Play' });
Object.assign(T.en, { gpsNotif: 'Online: your position is shared with clients', dlApp: 'Download the app', dlNote: 'Android (incl. Huawei) · APK file, no Google Play needed' });
// --- Entreprise, véhicule nécessaire, selfie de contrôle, numéro et code de retrait ---
Object.assign(T.fr, { bizName: "Nom de l'entreprise", bizSec: 'Secteur', bizSecs: ['Meubles', 'Électronique', 'Électroménager', 'Matériaux', 'Alimentation', 'Autre'], bizAcc: 'Compte entreprise (magasin, société)', bizNeed: "Indiquez le nom de l'entreprise.", nveh: 'Véhicule nécessaire', nvehs: ['Peu importe', 'Voiture', "Camionnette (jusqu'à 2 t)", 'Camion (plus de 2 t)'], weight: 'Poids approximatif (kg)',
  orderNo: n => `Commande n° ${n}`, pcode: 'Code de retrait', pcodeGive: 'Donnez ce code au restaurant / magasin pour récupérer la commande.', pcodeAsk: 'Code donné par le livreur', handover: 'Remettre la commande', badCode: 'Code incorrect.', handed: 'Remise au livreur ✓', waitHand: 'En attente : donnez le code au restaurant / magasin.',
  selfieT: 'Selfie de contrôle', selfieH: "Pour confirmer que c'est bien vous qui utilisez le compte, prenez un selfie avant de passer en ligne.", selfieNeed: 'Selfie obligatoire pour passer en ligne.', ph_check: 'Selfie de contrôle', lastCheck: d => `Dernier selfie de contrôle : ${d}` });
Object.assign(T.ar, { bizName: 'اسم الشركة', bizSec: 'القطاع', bizSecs: ['مفروشات', 'إلكترونيات', 'أجهزة منزلية', 'مواد بناء', 'مواد غذائية', 'أخرى'], bizAcc: 'حساب شركة (متجر، شركة)', bizNeed: 'اكتب اسم الشركة.', nveh: 'المركبة المطلوبة', nvehs: ['أي مركبة', 'سيارة', 'فان (حتى 2 طن)', 'شاحنة (أكثر من 2 طن)'], weight: 'الوزن التقريبي (كغ)',
  orderNo: n => `طلب رقم ${n}`, pcode: 'رمز الاستلام', pcodeGive: 'أعطِ هذا الرمز للمطعم / المتجر لاستلام الطلب.', pcodeAsk: 'الرمز الذي أعطاه السائق', handover: 'تسليم الطلب', badCode: 'الرمز غير صحيح.', handed: 'تم التسليم للسائق ✓', waitHand: 'بانتظار التسليم: أعطِ الرمز للمطعم / المتجر.',
  selfieT: 'صورة سيلفي للتحقق', selfieH: 'لتأكيد أنك أنت من يستخدم الحساب، التقط صورة سيلفي قبل أن تصبح متصلاً.', selfieNeed: 'صورة السيلفي ضرورية لتصبح متصلاً.', ph_check: 'سيلفي التحقق', lastCheck: d => `آخر سيلفي للتحقق: ${d}` });
Object.assign(T.en, { bizName: 'Company name', bizSec: 'Sector', bizSecs: ['Furniture', 'Electronics', 'Appliances', 'Materials', 'Food', 'Other'], bizAcc: 'Business account (shop, company)', bizNeed: 'Enter the company name.', nveh: 'Vehicle needed', nvehs: ['Any', 'Car', 'Van (up to 2 t)', 'Truck (over 2 t)'], weight: 'Approximate weight (kg)',
  orderNo: n => `Order no. ${n}`, pcode: 'Pick-up code', pcodeGive: 'Give this code to the restaurant / shop to collect the order.', pcodeAsk: 'Code given by the courier', handover: 'Hand over the order', badCode: 'Wrong code.', handed: 'Handed to the courier ✓', waitHand: 'Waiting: give the code to the restaurant / shop.',
  selfieT: 'Check selfie', selfieH: 'To confirm it is really you using the account, take a selfie before going online.', selfieNeed: 'A selfie is required to go online.', ph_check: 'Check selfie', lastCheck: d => `Last check selfie: ${d}` });
T.fr.svc.moto = 'Moto Taxi'; T.ar.svc.moto = 'موتو تاكسي'; T.en.svc.moto = 'Moto Taxi';
T.fr.svc.biz = 'Entreprise'; T.ar.svc.biz = 'شركات'; T.en.svc.biz = 'Business';
T.fr.hint.biz = 'Magasins et sociétés : faites livrer vos clients ou transporter vos marchandises. Choisissez le véhicule (camionnette jusqu’à 2 t).';
T.ar.hint.biz = 'للمتاجر والشركات: وصّل طلبات زبائنك أو انقل بضائعك. اختر المركبة (فان حتى 2 طن).';
T.en.hint.biz = 'Shops and companies: deliver to your customers or move your goods. Choose the vehicle (van up to 2 t).';
T.fr.sv_biz = 'Magasins de meubles, électronique, sociétés : livraison de vos marchandises.'; T.ar.sv_biz = 'متاجر المفروشات والإلكترونيات والشركات: توصيل بضائعكم.'; T.en.sv_biz = 'Furniture and electronics shops, companies: delivery of your goods.';
Object.assign(T.fr, { blkMsg: v => `Speed ne dessert pas ${v} pour le moment. Votre demande a été transmise à l'administration.`, blkL: 'Villages fermés (un nom arabe par ligne) : pas de commande vers ou depuis ces villages', blkH: "Toute tentative de commande ou inscription depuis ces villages apparaît dans les alertes de l'admin." });
Object.assign(T.ar, { blkMsg: v => `خدمة Speed غير متاحة حالياً في ${v}. تم إبلاغ الإدارة بطلبك.`, blkL: 'القرى المغلقة (اسم واحد في كل سطر): لا طلبات منها أو إليها', blkH: 'كل محاولة طلب أو تسجيل من هذه القرى تظهر في تنبيهات الإدارة.' });
Object.assign(T.en, { blkMsg: v => `Speed does not serve ${v} at the moment. Your request was sent to the administration.`, blkL: 'Closed villages (one Arabic name per line): no orders to or from them', blkH: 'Any order attempt or sign-up from these villages shows in the admin alerts.' });
Object.assign(T.fr, { rcommL: 'Commission Speed sur les restaurants (% du prix des plats)' });
Object.assign(T.ar, { rcommL: 'عمولة Speed على المطاعم (٪ من سعر الوجبات)' });
Object.assign(T.en, { rcommL: 'Speed commission on restaurants (% of food price)' });
Object.assign(T.fr, { scT: 'Sham Cash (achat de solde)', scAcc: 'Numéro / compte Sham Cash de Speed', scName: 'Nom du compte', scQr: 'Code QR Sham Cash (photo)', scNote: "Affichés au client quand il achète du solde. Vérifiez chaque paiement dans Sham Cash avant de valider l'achat (Comptabilité)." });
Object.assign(T.ar, { scT: 'شام كاش (شراء الرصيد)', scAcc: 'رقم / حساب شام كاش الخاص بـ Speed', scName: 'اسم الحساب', scQr: 'رمز QR لشام كاش (صورة)', scNote: 'تظهر للزبون عند شراء الرصيد. تحقق من كل دفعة في شام كاش قبل تأكيد الشراء (المحاسبة).' });
Object.assign(T.en, { scT: 'Sham Cash (buying balance)', scAcc: 'Speed Sham Cash number / account', scName: 'Account name', scQr: 'Sham Cash QR code (photo)', scNote: 'Shown to the client when buying balance. Check each payment in Sham Cash before approving the purchase (Accounting).' });
Object.assign(T.fr, { supT: 'Support', supS: 'Une question, un problème avec une commande ? Contactez-nous.', supPh: 'Téléphone du support', supEm: 'E-mail du support', supHr: 'Horaires (ex. 9 h – 21 h)', supAdm: "Affiché sur l'accueil et dans les 3 applis. WhatsApp : numéro au format international.", supCall: 'Appeler', supMail: 'E-mail', supSoon: 'Contact bientôt disponible.', callResto: 'Appeler le restaurant', msgResto: 'Message au restaurant', msgDriver: 'Message au livreur' });
Object.assign(T.ar, { supT: 'الدعم', supS: 'سؤال أو مشكلة في طلب؟ تواصل معنا.', supPh: 'هاتف الدعم', supEm: 'بريد الدعم', supHr: 'أوقات العمل (مثلاً 9 – 21)', supAdm: 'يظهر في الصفحة الرئيسية وفي التطبيقات الثلاثة. واتساب: الرقم بالصيغة الدولية.', supCall: 'اتصال', supMail: 'بريد', supSoon: 'معلومات التواصل قريباً.', callResto: 'اتصل بالمطعم', msgResto: 'رسالة للمطعم', msgDriver: 'رسالة للسائق' });
Object.assign(T.en, { supT: 'Support', supS: 'A question, a problem with an order? Contact us.', supPh: 'Support phone', supEm: 'Support e-mail', supHr: 'Hours (e.g. 9am – 9pm)', supAdm: 'Shown on the home page and in the 3 apps. WhatsApp: number in international format.', supCall: 'Call', supMail: 'E-mail', supSoon: 'Contact details coming soon.', callResto: 'Call the restaurant', msgResto: 'Message the restaurant', msgDriver: 'Message the courier' });
Object.assign(T.fr, { selfieH: "Contrôle surprise : prenez un selfie pour confirmer que c'est bien vous qui travaillez.", chkBanner: "Selfie de contrôle demandé. Vous ne recevrez pas de nouvelle demande avant de l'avoir pris (vous pouvez terminer la course en cours).", chkBtn: 'Prendre le selfie' });
Object.assign(T.ar, { selfieH: 'تحقق مفاجئ: التقط صورة سيلفي لتأكيد أنك أنت من يعمل.', chkBanner: 'مطلوب سيلفي للتحقق. لن تصلك طلبات جديدة قبل التقاطه (يمكنك إنهاء الرحلة الحالية).', chkBtn: 'التقط السيلفي' });
Object.assign(T.en, { selfieH: 'Surprise check: take a selfie to confirm it is really you working.', chkBanner: 'A check selfie is required. You will not get new requests until you take it (you can finish the current job).', chkBtn: 'Take the selfie' });
const legalUrl = () => 'https://speedsweida.com/legal.html#' + lang;
document.addEventListener('click', e => { const a = e.target.closest('[data-legal]'); if (a) a.href = legalUrl(); }, true);
for (const [L, v] of Object.entries({ fr: [['Plomberie', 'Plombier'], ['Électricité', 'Électricien'], ['Peinture', 'Peintre'], ['Climatisation', 'Technicien climatisation']], ar: [['سباكة', 'سبّاك'], ['كهرباء', 'كهربائي'], ['دهان', 'دهّان'], ['تكييف', 'فني تكييف']], en: [['Plumbing', 'Plumber'], ['Electricity', 'Electrician'], ['Painting', 'Painter'], ['Air conditioning', 'AC technician']] })) {
  ['plumb', 'elec', 'paint', 'ac'].forEach((k, i) => { T[L].svc = { ...T[L].svc, [k]: v[i][0] }; T[L].sk = { ...T[L].sk, [k]: v[i][1] }; }); }
Object.assign(T.fr, { spAppt: 'Rendez-vous', spWhen: 'Date proposée' }); Object.assign(T.ar, { spAppt: 'الموعد', spWhen: 'الموعد المقترح' }); Object.assign(T.en, { spAppt: 'Appointment', spWhen: 'Proposed date' });
Object.assign(T.fr, { gvYes: 'Visible dans Speed Go : les clients peuvent commander.', gvNo: 'Pas visible dans Speed Go', gvPend: 'le restaurant attend la validation de l’équipe Speed (Speed Admin › Restaurants)', gvPlace: 'adresse inconnue : choisissez le quartier ou village dans Paramètres', gvClosed: 'le restaurant est fermé : activez l’interrupteur d’ouverture', gvHours: 'en dehors de vos horaires d’ouverture (Paramètres)', gvMenu: 'aucun plat disponible dans le menu' });
Object.assign(T.ar, { gvYes: 'ظاهر في Speed Go: يمكن للزبائن الطلب.', gvNo: 'غير ظاهر في Speed Go', gvPend: 'المطعم بانتظار موافقة فريق Speed (Speed Admin › المطاعم)', gvPlace: 'العنوان غير معروف: اختر الحي أو القرية في الإعدادات', gvClosed: 'المطعم مغلق: شغّل زر الفتح', gvHours: 'خارج أوقات الدوام (الإعدادات)', gvMenu: 'لا يوجد طبق متاح في القائمة' });
Object.assign(T.en, { gvYes: 'Visible in Speed Go: customers can order.', gvNo: 'Not visible in Speed Go', gvPend: 'the restaurant is waiting for Speed team approval (Speed Admin › Restaurants)', gvPlace: 'unknown address: choose the area or village in Settings', gvClosed: 'the restaurant is closed: turn on the open switch', gvHours: 'outside your opening hours (Settings)', gvMenu: 'no dish available in the menu' });
Object.assign(T.fr, { mntT: 'Maintenance en cours', mntS: 'Speed revient dans quelques minutes. Merci de votre patience.' });
Object.assign(T.ar, { mntT: 'صيانة جارية', mntS: 'يعود Speed خلال دقائق. شكراً لصبركم.' });
Object.assign(T.en, { mntT: 'Maintenance in progress', mntS: 'Speed will be back in a few minutes. Thank you for your patience.' });
Object.assign(T.fr, { rFinT: 'Finances', rFinS: 'Solde, ventes de la semaine, factures hebdomadaires et règlements avec Speed.', rRevT: 'Avis clients', rTeamT: 'Équipe', rSetT: 'Paramètres', rsbS: 'Portail marchand' });
Object.assign(T.ar, { rFinT: 'المالية', rFinS: 'الرصيد ومبيعات الأسبوع والفواتير الأسبوعية والتسويات مع Speed.', rRevT: 'تقييمات الزبائن', rTeamT: 'الفريق', rSetT: 'الإعدادات', rsbS: 'بوابة التاجر' });
Object.assign(T.en, { rFinT: 'Finances', rFinS: 'Balance, week’s sales, weekly invoices and settlements with Speed.', rRevT: 'Customer reviews', rTeamT: 'Team', rSetT: 'Settings', rsbS: 'Merchant portal' });
Object.assign(T.fr, { mCombo: 'Menu combiné : contenu', mComboPh: 'ex. Shawarma, Frites, Pepsi', comboIn: 'Comprend', rsT: 'Règlements avec Speed', rsS: 'Commissions Speed sur les commandes payées en espèces, et versements enregistrés par l’équipe Speed. Les commandes payées avec le solde sont réglées automatiquement (voir le solde).', rsDue: 'Commissions dues', rsPaid: 'Déjà réglé', rsBal: 'Reste à régler', rsNone: 'Aucun règlement enregistré.', rsRev: 'annulation' });
Object.assign(T.ar, { mCombo: 'وجبة مجمّعة: المحتوى', mComboPh: 'مثلاً: شاورما، بطاطا، بيبسي', comboIn: 'تتضمن', rsT: 'التسويات مع Speed', rsS: 'عمولات Speed على الطلبات المدفوعة نقداً، والمبالغ التي سجّلها فريق Speed. الطلبات المدفوعة من الرصيد تُسوّى تلقائياً (انظر الرصيد).', rsDue: 'العمولات المستحقة', rsPaid: 'المسدّد', rsBal: 'الباقي', rsNone: 'لا توجد تسويات مسجّلة.', rsRev: 'إلغاء' });
Object.assign(T.en, { mCombo: 'Combo meal: contents', mComboPh: 'e.g. Shawarma, Fries, Pepsi', comboIn: 'Includes', rsT: 'Settlements with Speed', rsS: 'Speed commissions on cash orders, and payments recorded by the Speed team. Orders paid with the balance are settled automatically (see the balance).', rsDue: 'Commissions due', rsPaid: 'Settled', rsBal: 'Remaining', rsNone: 'No settlement recorded yet.', rsRev: 'reversal' });
Object.assign(T.fr, { stockShort: n => `Stock insuffisant pour : ${n}. Refusez la commande (« plat indisponible ») ou corrigez le stock.` });
Object.assign(T.ar, { stockShort: n => `المخزون غير كافٍ لـ: ${n}. ارفض الطلب («صنف غير متوفر») أو صحّح المخزون.` });
Object.assign(T.en, { stockShort: n => `Not enough stock for: ${n}. Decline the order (“item unavailable”) or fix the stock.` });
Object.assign(T.fr, { rrWhy: 'Motif du refus (visible par le client) :', rr_busy: 'Trop de commandes', rr_out: 'Plat indisponible', rr_closing: 'Fermeture imminente', rr_other: 'Autre…', rrOtherQ: 'Motif du refus :', rrShow: (r, w) => `${r} a refusé la commande : ${w}`, prnRe: 'Imprimer', prnErr: 'Impression impossible :', prnT: 'Imprimante de tickets', prnS: 'Imprimantes thermiques 58 mm ou 80 mm : Bluetooth, USB ou Wi-Fi. Réglage propre à cet appareil.', prnW: 'Largeur du papier', prnVia: 'Connexion', prnSys: 'Impression du système (USB, Wi-Fi, Bluetooth installée)', prnBt: 'Bluetooth direct', prnUsb: 'USB direct (ordinateur)', prnRaw: 'Application RawBT (Android)', prnNa: 'non disponible ici', prnCp: 'Copies', prnAuto: 'Imprimer automatiquement chaque commande acceptée', prnHow_system: 'La fenêtre d’impression s’ouvre : choisissez l’imprimante thermique et le format 58 ou 80 mm. Fonctionne avec toutes les imprimantes installées sur le téléphone, la tablette ou l’ordinateur.', prnHow_bt: 'Allumez l’imprimante, touchez « Associer » et choisissez-la dans la liste (Chrome). Le ticket est envoyé directement.', prnHow_usb: 'Branchez l’imprimante en USB, touchez « Associer » et choisissez son port (Chrome ou Edge sur ordinateur).', prnHow_rawbt: 'Installez l’application gratuite RawBT, connectez-y l’imprimante (Bluetooth, USB ou Wi-Fi) une seule fois ; Speed lui envoie ensuite les tickets.', prnPair: 'Associer l’imprimante', prnTest: 'Test d’impression', prnSent: 'Ticket envoyé à l’imprimante.', prnSample1: 'Shawarma', prnSample2: 'Falafel', prnSample3: 'Sans piment', prnPaid: 'Payé avec le solde Speed', prnCash: 'À payer en espèces', courOnWay: 'Le livreur est en route', courHere: 'Le livreur est arrivé', courEta: (m, d) => `Le livreur arrive dans ~${m} min (${d})`, courGone: 'Le livreur est parti avec la commande', rrateQ: r => `Notez le restaurant ${r}`, rrevPh: 'Un mot sur le repas (facultatif)', mCat: 'Catégorie', mCatPh: 'ex. Grillades, Boissons', mStock: 'Stock', revsT: 'Avis des clients', revsNone: 'Pas encore d’avis.', rP365: 'Année' });
Object.assign(T.ar, { rrWhy: 'سبب الرفض (يظهر للزبون):', rr_busy: 'طلبات كثيرة', rr_out: 'صنف غير متوفر', rr_closing: 'نغلق قريباً', rr_other: 'سبب آخر…', rrOtherQ: 'سبب الرفض:', rrShow: (r, w) => `رفض ${r} الطلب: ${w}`, prnRe: 'طباعة', prnErr: 'تعذّرت الطباعة:', prnT: 'طابعة الإيصالات', prnS: 'طابعات حرارية 58 أو 80 مم: بلوتوث أو USB أو Wi-Fi. الإعداد خاص بهذا الجهاز.', prnW: 'عرض الورق', prnVia: 'الاتصال', prnSys: 'طباعة النظام (USB، Wi-Fi، بلوتوث مثبتة)', prnBt: 'بلوتوث مباشر', prnUsb: 'USB مباشر (كمبيوتر)', prnRaw: 'تطبيق RawBT (أندرويد)', prnNa: 'غير متاح هنا', prnCp: 'النسخ', prnAuto: 'طباعة تلقائية لكل طلب مقبول', prnHow_system: 'تفتح نافذة الطباعة: اختر الطابعة الحرارية ومقاس 58 أو 80 مم. يعمل مع كل الطابعات المثبتة على الهاتف أو اللوحي أو الكمبيوتر.', prnHow_bt: 'شغّل الطابعة، اضغط «ربط» واخترها من القائمة (Chrome). يُرسل الإيصال مباشرة.', prnHow_usb: 'صِل الطابعة بـ USB، اضغط «ربط» واختر منفذها (Chrome أو Edge على الكمبيوتر).', prnHow_rawbt: 'ثبّت تطبيق RawBT المجاني واربط به الطابعة (بلوتوث أو USB أو Wi-Fi) مرة واحدة؛ ثم يرسل Speed الإيصالات إليه.', prnPair: 'ربط الطابعة', prnTest: 'تجربة طباعة', prnSent: 'أُرسل الإيصال إلى الطابعة.', prnSample1: 'شاورما', prnSample2: 'فلافل', prnSample3: 'بدون حار', prnPaid: 'مدفوع من رصيد Speed', prnCash: 'الدفع نقداً', courOnWay: 'السائق في الطريق', courHere: 'وصل السائق', courEta: (m, d) => `يصل السائق خلال ~${m} د (${d})`, courGone: 'غادر السائق مع الطلب', rrateQ: r => `قيّم المطعم ${r}`, rrevPh: 'كلمة عن الوجبة (اختياري)', mCat: 'الفئة', mCatPh: 'مثلاً: مشاوي، مشروبات', mStock: 'المخزون', revsT: 'آراء الزبائن', revsNone: 'لا توجد آراء بعد.', rP365: 'سنة' });
Object.assign(T.en, { rrWhy: 'Reason (shown to the customer):', rr_busy: 'Too many orders', rr_out: 'Item unavailable', rr_closing: 'Closing soon', rr_other: 'Other…', rrOtherQ: 'Reason for rejecting:', rrShow: (r, w) => `${r} declined the order: ${w}`, prnRe: 'Print', prnErr: 'Cannot print:', prnT: 'Receipt printer', prnS: 'Thermal printers 58 mm or 80 mm: Bluetooth, USB or Wi-Fi. Setting for this device.', prnW: 'Paper width', prnVia: 'Connection', prnSys: 'System printing (installed USB, Wi-Fi, Bluetooth)', prnBt: 'Direct Bluetooth', prnUsb: 'Direct USB (computer)', prnRaw: 'RawBT app (Android)', prnNa: 'not available here', prnCp: 'Copies', prnAuto: 'Print every accepted order automatically', prnHow_system: 'The print window opens: choose the thermal printer and the 58 or 80 mm format. Works with any printer installed on the phone, tablet or computer.', prnHow_bt: 'Turn the printer on, tap “Pair” and pick it in the list (Chrome). Receipts are sent directly.', prnHow_usb: 'Plug the printer in by USB, tap “Pair” and choose its port (Chrome or Edge on a computer).', prnHow_rawbt: 'Install the free RawBT app and connect the printer to it once (Bluetooth, USB or Wi-Fi); Speed then sends receipts to it.', prnPair: 'Pair printer', prnTest: 'Test print', prnSent: 'Receipt sent to the printer.', prnSample1: 'Shawarma', prnSample2: 'Falafel', prnSample3: 'No chili', prnPaid: 'Paid with Speed balance', prnCash: 'Cash on delivery', courOnWay: 'The courier is on the way', courHere: 'The courier has arrived', courEta: (m, d) => `The courier arrives in ~${m} min (${d})`, courGone: 'The courier left with the order', rrateQ: r => `Rate the restaurant ${r}`, rrevPh: 'A word about the meal (optional)', mCat: 'Category', mCatPh: 'e.g. Grill, Drinks', mStock: 'Stock', revsT: 'Customer reviews', revsNone: 'No reviews yet.', rP365: 'Year' });
Object.assign(T.fr, { cashOver: (b, l) => `Limite d'espèces dépassée : ${b} à remettre à Speed (limite ${l}). Les nouvelles courses reprendront après votre versement.` });
Object.assign(T.ar, { cashOver: (b, l) => `تجاوزت حد النقد: عليك تسليم ${b} لـ Speed (الحد ${l}). تعود الطلبات الجديدة بعد التسليم.` });
Object.assign(T.en, { cashOver: (b, l) => `Cash limit exceeded: ${b} to hand over to Speed (limit ${l}). New rides resume after your settlement.` });
Object.assign(T.fr, { wkH: 'Heures en ligne aujourd\'hui', wkW: 'semaine' });
Object.assign(T.ar, { wkH: 'ساعات الاتصال اليوم', wkW: 'الأسبوع' });
Object.assign(T.en, { wkH: 'Hours online today', wkW: 'week' });
Object.assign(T.fr, { brT: 'Branches', brS: 'Chaque commande va à la branche ouverte la plus proche du client.', brAdd: 'Ajouter une branche', brOn: 'Ouverte', brNone: 'Aucune branche : seulement l\'adresse principale.', brL: b => `Branche : ${b}`,
  stT: 'Employés', stS: 'Invitez vos employés avec un code. Chacun a son propre compte et seulement les droits choisis.', stNone: 'Aucun employé.', stInv: 'Invitations en attente', stNew: 'Nouvel employé', stName: 'Nom de l\'employé', stInvB: 'Créer le code d\'invitation', stNeed: 'Écrivez un nom et choisissez au moins un droit.', stCode: c => `Code : ${c} (valable 7 jours). L'employé l'entre dans Speed Store, après avoir créé son compte.`, stDel: 'Retirer', stDelQ: 'Retirer cet accès ?', stWa: (r, c) => `Speed Store · ${r} : votre code employé est ${c}. Ouvrez Speed Store, créez votre compte, puis entrez le code.`, stPerms: 'Vos droits',
  sp_orders: 'Commandes', sp_menu: 'Menu et réglages', sp_stats: 'Statistiques et relevés',
  sjT: 'Vous êtes employé d\'un restaurant ?', sjS: 'Entrez le code donné par le propriétaire.', sjB: 'Rejoindre', sjBad: 'Code invalide, déjà utilisé ou expiré.', sjMe: r => `Employé de ${r}`, sjGone: 'Votre accès employé a été retiré par le restaurant.' });
Object.assign(T.ar, { brT: 'الفروع', brS: 'كل طلب يذهب إلى أقرب فرع مفتوح للزبون.', brAdd: 'إضافة فرع', brOn: 'مفتوح', brNone: 'لا توجد فروع: العنوان الرئيسي فقط.', brL: b => `الفرع: ${b}`,
  stT: 'الموظفون', stS: 'ادعُ موظفيك برمز. لكل موظف حسابه الخاص وفقط الصلاحيات التي تختارها.', stNone: 'لا يوجد موظفون.', stInv: 'دعوات بانتظار القبول', stNew: 'موظف جديد', stName: 'اسم الموظف', stInvB: 'إنشاء رمز الدعوة', stNeed: 'اكتب الاسم واختر صلاحية واحدة على الأقل.', stCode: c => `الرمز: ${c} (صالح 7 أيام). يدخله الموظف في Speed Store بعد إنشاء حسابه.`, stDel: 'إزالة', stDelQ: 'إزالة هذا الوصول؟', stWa: (r, c) => `Speed Store · ${r}: رمز الموظف الخاص بك هو ${c}. افتح Speed Store، أنشئ حسابك، ثم أدخل الرمز.`, stPerms: 'صلاحياتك',
  sp_orders: 'الطلبات', sp_menu: 'القائمة والإعدادات', sp_stats: 'الإحصاءات والكشوف',
  sjT: 'هل أنت موظف في مطعم؟', sjS: 'أدخل الرمز الذي أعطاك إياه صاحب المطعم.', sjB: 'انضمام', sjBad: 'رمز غير صحيح أو مستخدم أو منتهي.', sjMe: r => `موظف في ${r}`, sjGone: 'أزال المطعم صلاحية الموظف عن حسابك.' });
Object.assign(T.en, { brT: 'Branches', brS: 'Each order goes to the open branch nearest the customer.', brAdd: 'Add a branch', brOn: 'Open', brNone: 'No branches: main address only.', brL: b => `Branch: ${b}`,
  stT: 'Staff', stS: 'Invite your staff with a code. Each one has their own account and only the rights you choose.', stNone: 'No staff yet.', stInv: 'Pending invitations', stNew: 'New staff member', stName: 'Name', stInvB: 'Create invitation code', stNeed: 'Enter a name and choose at least one right.', stCode: c => `Code: ${c} (valid 7 days). They enter it in Speed Store after creating their account.`, stDel: 'Remove', stDelQ: 'Remove this access?', stWa: (r, c) => `Speed Store · ${r}: your staff code is ${c}. Open Speed Store, create your account, then enter the code.`, stPerms: 'Your rights',
  sp_orders: 'Orders', sp_menu: 'Menu and settings', sp_stats: 'Statistics and statements',
  sjT: 'Do you work at a restaurant?', sjS: 'Enter the code the owner gave you.', sjB: 'Join', sjBad: 'Invalid, used or expired code.', sjMe: r => `Staff at ${r}`, sjGone: 'The restaurant removed your staff access.' });
Object.assign(T.fr, { stopN: n => `Arrêt ${n}`, stopsN: n => `${n} arrêt${n > 1 ? 's' : ''}`, stopAdd: 'Ajouter un arrêt', stopDel: 'Retirer l\'arrêt', pickTS: n => `Arrêt ${n}`, stStop: (n, m) => `Arrêt ${n} sur ${m}`, stopArr: 'Arrivé à l\'arrêt', stopGo: 'Reprendre la course', arrPick: 'Je suis arrivé (lancer l\'attente)', minS: m => `${m} min`, wFree: f => `${f} min gratuites`, wRate: r => `puis ${r}/min`, cWait: (m, f) => `Le chauffeur attend depuis ${m} min (${f} min gratuites)`, dchgB: 'Changer la destination', dchgT: 'Nouvelle destination', dchgOld: 'Prix actuel', dchgNew: 'Nouveau prix', dchgOk: 'Accepter le nouveau prix', dchgDrv: (v, p) => `Le client a changé la destination : ${v} · nouveau prix ${p}`, wfeeL: 'Attente', wmL: 'Attente : prix par minute', wfL: 'Minutes d\'attente gratuites' });
Object.assign(T.ar, { stopN: n => `المحطة ${n}`, stopsN: n => n === 1 ? 'محطة واحدة' : n === 2 ? 'محطتان' : `${n} محطات`, stopAdd: 'إضافة محطة', stopDel: 'حذف المحطة', pickTS: n => `المحطة ${n}`, stStop: (n, m) => `المحطة ${n} من ${m}`, stopArr: 'وصلت إلى المحطة', stopGo: 'متابعة الرحلة', arrPick: 'وصلت (بدء عدّاد الانتظار)', minS: m => `${m} د`, wFree: f => `${f} د مجانية`, wRate: r => `ثم ${r} للدقيقة`, cWait: (m, f) => `السائق ينتظر منذ ${m} د (${f} د مجانية)`, dchgB: 'تغيير الوجهة', dchgT: 'وجهة جديدة', dchgOld: 'السعر الحالي', dchgNew: 'السعر الجديد', dchgOk: 'أوافق على السعر الجديد', dchgDrv: (v, p) => `غيّر الزبون الوجهة إلى ${v} · السعر الجديد ${p}`, wfeeL: 'الانتظار', wmL: 'الانتظار: سعر الدقيقة', wfL: 'دقائق انتظار مجانية' });
Object.assign(T.en, { stopN: n => `Stop ${n}`, stopsN: n => `${n} stop${n > 1 ? 's' : ''}`, stopAdd: 'Add a stop', stopDel: 'Remove stop', pickTS: n => `Stop ${n}`, stStop: (n, m) => `Stop ${n} of ${m}`, stopArr: 'Arrived at stop', stopGo: 'Continue the ride', arrPick: 'I have arrived (start waiting)', minS: m => `${m} min`, wFree: f => `${f} min free`, wRate: r => `then ${r}/min`, cWait: (m, f) => `Your driver has been waiting ${m} min (${f} min free)`, dchgB: 'Change destination', dchgT: 'New destination', dchgOld: 'Current price', dchgNew: 'New price', dchgOk: 'Accept the new price', dchgDrv: (v, p) => `The customer changed the destination: ${v} · new price ${p}`, wfeeL: 'Waiting', wmL: 'Waiting: price per minute', wfL: 'Free waiting minutes' });
Object.assign(T.fr, { tipT: 'Pourboire', tipS: '100 % pour le chauffeur', tipN: 'Sans' });
Object.assign(T.ar, { tipT: 'إكرامية', tipS: '100 % للسائق', tipN: 'بدون' });
Object.assign(T.en, { tipT: 'Tip', tipS: '100 % goes to the driver', tipN: 'None' });
Object.assign(T.fr, { surT: 'Majorations (nuit et villages éloignés)', surS: 'Ajoutées au prix du taxi et de la livraison. Jamais en dessous du tarif normal.', surNp: 'Nuit (%)', surNf: 'De (heure)', surNt: 'À (heure)', surZ: 'Villages : « nom: % », un par ligne', surZPh: 'صلخد: 20\nShahba: 10', surUnk: 'introuvable :' });
Object.assign(T.ar, { surT: 'زيادات (الليل والقرى البعيدة)', surS: 'تُضاف إلى سعر التكسي والتوصيل. لا تقل أبداً عن التعرفة العادية.', surNp: 'الليل (%)', surNf: 'من الساعة', surNt: 'إلى الساعة', surZ: 'القرى: «الاسم: %»، قرية في كل سطر', surZPh: 'صلخد: 20\nشهبا: 10', surUnk: 'غير موجود:' });
Object.assign(T.en, { surT: 'Surcharges (night and remote villages)', surS: 'Added to taxi and delivery prices. Never below the normal rate.', surNp: 'Night (%)', surNf: 'From (hour)', surNt: 'To (hour)', surZ: 'Villages: “name: %”, one per line', surZPh: 'Salkhad: 20\nShahba: 10', surUnk: 'not found:' });
Object.assign(T.fr, { bonTi: 'Paliers : « courses: montant », un par ligne', bonTiPh: '30: 1350\n50: 2000', bonPer: 'Période', bonWeek: 'Semaine (lundi → dimanche)', bonDay: 'Journée', bonTitle: 'Progression de votre bonus', bonGot: v => `Bonus gagné : ${v} (versé par Speed)`, bonTrips: n => `${n} courses`, bonNext: (r, a) => `Encore ${r} courses pour obtenir ${a}`, bonMini: (k, n, a) => `${k}/${n} courses → ${a}`, bonAll: 'Tous les bonus débloqués 🎉' });
Object.assign(T.ar, { bonTi: 'المراحل: «عدد المهام: المبلغ»، مرحلة في كل سطر', bonTiPh: '30: 1350\n50: 2000', bonPer: 'الفترة', bonWeek: 'أسبوع (الاثنين ← الأحد)', bonDay: 'يوم', bonTitle: 'تقدّم مكافآتك', bonGot: v => `ربحت: ${v} (يدفعها Speed)`, bonTrips: n => `${n} مهمة`, bonNext: (r, a) => `باقٍ ${r} مهمة لتحصل على ${a}`, bonMini: (k, n, a) => `${k}/${n} مهمة ← ${a}`, bonAll: 'فتحت كل المكافآت 🎉' });
Object.assign(T.en, { bonTi: 'Tiers: “jobs: amount”, one per line', bonTiPh: '30: 1350\n50: 2000', bonPer: 'Period', bonWeek: 'Week (Monday → Sunday)', bonDay: 'Day', bonTitle: 'Your bonus progress', bonGot: v => `Bonus earned: ${v} (paid by Speed)`, bonTrips: n => `${n} jobs`, bonNext: (r, a) => `${r} more jobs to get ${a}`, bonMini: (k, n, a) => `${k}/${n} jobs → ${a}`, bonAll: 'All bonuses unlocked 🎉' });
Object.assign(T.fr, { acT: 'Codes promo', acS: 'Réduction en % (ou montant fixe si 0 %), plafonnée au maximum ; une seule utilisation par client. Le chauffeur ne paie jamais la réduction.', acBy: 'Qui paie la réduction ?', acBySp: 'Speed', acByS: 'Restaurant : le code ne marche que chez lui et la réduction est ajoutée à sa facture hebdomadaire. Ce choix ne change plus après la création.', acByQ: n => `La réduction sera facturée à « ${n} ». Le restaurant est-il d’accord ?`, acDup: 'Ce code existe déjà avec un autre payeur. Choisissez un autre code.', cpnOnly: n => `Ce code est valable seulement chez ${n}.`, acCode: 'Code', acPct: 'Réduction (%)', acMax: 'Réduction maximum', acMin: 'Commande minimum', acDays: 'Valable (jours)', acSvc: 'Service', acAll: 'Tous', acTaxi: 'Taxi', acFood: 'Repas', acCreate: 'Créer le code', acBad: 'Code (3 caractères min.) et maximum obligatoires.', anT: 'Annonce dans les applis', anS: 'Un bandeau en haut des applis (clients, chauffeurs, restaurants), jusqu’à ce que la personne le ferme.', anGo: 'Publier', anOff: 'Retirer' });
Object.assign(T.ar, { acT: 'أكواد الخصم', acS: 'خصم بالنسبة (أو مبلغ ثابت إذا كانت 0 %) بحد أقصى؛ مرة واحدة لكل زبون. السائق لا يدفع الخصم أبداً.', acBy: 'من يدفع الخصم؟', acBySp: 'Speed', acByS: 'إذا اخترت مطعماً، يعمل الكود عنده فقط ويُضاف الخصم إلى فاتورته الأسبوعية. لا يمكن تغيير هذا الاختيار بعد الإنشاء.', acByQ: n => `سيُحسب الخصم على «${n}». هل وافق المطعم؟`, acDup: 'هذا الكود موجود وجهة الدفع مختلفة. اختر كوداً آخر.', cpnOnly: n => `هذا الكود يعمل فقط عند ${n}.`, acCode: 'الكود', acPct: 'الخصم (%)', acMax: 'أقصى خصم', acMin: 'أقل قيمة للطلب', acDays: 'صالح (أيام)', acSvc: 'الخدمة', acAll: 'الكل', acTaxi: 'تكسي', acFood: 'طعام', acCreate: 'إنشاء الكود', acBad: 'الكود (3 أحرف على الأقل) والحد الأقصى مطلوبان.', anT: 'إعلان في التطبيقات', anS: 'شريط أعلى التطبيقات (زبائن، سائقون، مطاعم) حتى يغلقه الشخص.', anGo: 'نشر', anOff: 'إزالة' });
Object.assign(T.en, { acT: 'Promo codes', acS: 'Discount in % (or fixed amount if 0 %), capped at the maximum; one use per customer. The driver never pays the discount.', acBy: 'Who pays the discount?', acBySp: 'Speed', acByS: 'If you choose a restaurant, the code works only there and the discount is added to its weekly invoice. This choice cannot change after creation.', acByQ: n => `The discount will be charged to “${n}”. Has the restaurant agreed?`, acDup: 'This code already exists with another payer. Choose another code.', cpnOnly: n => `This code works only at ${n}.`, acCode: 'Code', acPct: 'Discount (%)', acMax: 'Maximum discount', acMin: 'Minimum order', acDays: 'Valid (days)', acSvc: 'Service', acAll: 'All', acTaxi: 'Taxi', acFood: 'Food', acCreate: 'Create code', acBad: 'Code (3+ characters) and maximum are required.', anT: 'In-app announcement', anS: 'A banner at the top of the apps (customers, drivers, restaurants) until the person closes it.', anGo: 'Publish', anOff: 'Remove' });
Object.assign(T.fr, { cpnT: '🏷️ Code promo', cpnPh: 'Votre code', cpnApply: 'Appliquer', cpnBad: 'Code invalide ou expiré.', cpnUsed: 'Vous avez déjà utilisé ce code.', cpnOk: (v, m) => `Réduction ${v} (maximum ${m})`, cpnMin: v => `dès ${v}` });
Object.assign(T.ar, { cpnT: '🏷️ كود خصم', cpnPh: 'اكتب الكود', cpnApply: 'تطبيق', cpnBad: 'الكود غير صحيح أو منتهي.', cpnUsed: 'استخدمت هذا الكود من قبل.', cpnOk: (v, m) => `خصم ${v} (حتى ${m})`, cpnMin: v => `للطلبات من ${v}` });
Object.assign(T.en, { cpnT: '🏷️ Promo code', cpnPh: 'Your code', cpnApply: 'Apply', cpnBad: 'Invalid or expired code.', cpnUsed: 'You already used this code.', cpnOk: (v, m) => `Discount ${v} (up to ${m})`, cpnMin: v => `from ${v}` });
Object.assign(T.fr, { tkT: 'Centre d’aide : réclamations', tkS: 'Un problème ? Écrivez-nous : l’équipe Speed vous répond ici, et vous suivez votre demande.', tkCat: 'Sujet', tkOrd: 'Commande concernée', tkC_order: 'Commande', tkC_pay: 'Paiement / remboursement', tkC_driver: 'Chauffeur / client', tkC_app: 'Application', tkC_other: 'Autre', tkPh: 'Décrivez le problème…', tkSend: 'Envoyer', tkShort: 'Écrivez quelques mots de plus.', tkOk: 'Demande envoyée : vous serez notifié de la réponse ici.', tkSt_open: 'En cours', tkSt_answered: 'Répondu', tkSt_closed: 'Clôturé', tkTeam: 'Équipe Speed', tkMe: 'Moi', tkReply: 'Répondre…' });
Object.assign(T.ar, { tkT: 'مركز المساعدة: الشكاوى', tkS: 'عندك مشكلة؟ اكتب لنا: يرد عليك فريق Speed هنا، وتتابع طلبك.', tkCat: 'الموضوع', tkOrd: 'الطلب المعني', tkC_order: 'طلب', tkC_pay: 'دفع / استرداد', tkC_driver: 'سائق / زبون', tkC_app: 'التطبيق', tkC_other: 'أخرى', tkPh: 'اشرح المشكلة…', tkSend: 'إرسال', tkShort: 'اكتب تفاصيل أكثر.', tkOk: 'تم إرسال الطلب: ستجد الرد هنا.', tkSt_open: 'قيد المعالجة', tkSt_answered: 'تم الرد', tkSt_closed: 'مغلق', tkTeam: 'فريق Speed', tkMe: 'أنا', tkReply: 'ردّ…' });
Object.assign(T.en, { tkT: 'Help centre: complaints', tkS: 'A problem? Write to us: the Speed team answers here and you can follow your request.', tkCat: 'Topic', tkOrd: 'Order concerned', tkC_order: 'Order', tkC_pay: 'Payment / refund', tkC_driver: 'Driver / customer', tkC_app: 'App', tkC_other: 'Other', tkPh: 'Describe the problem…', tkSend: 'Send', tkShort: 'Write a few more words.', tkOk: 'Request sent: the answer will appear here.', tkSt_open: 'In progress', tkSt_answered: 'Answered', tkSt_closed: 'Closed', tkTeam: 'Speed team', tkMe: 'Me', tkReply: 'Reply…' });
Object.assign(T.fr, { shT: 'Partager le trajet en direct', shMsg: u => `Suivez mon trajet Speed en direct : ${u}` });
Object.assign(T.ar, { shT: 'شارك الرحلة مباشرة', shMsg: u => `تابع رحلتي مع Speed مباشرة: ${u}` });
Object.assign(T.en, { shT: 'Share the trip live', shMsg: u => `Follow my Speed trip live: ${u}` });
Object.assign(T.fr, { schT: '⏰ Programmer pour plus tard', schL: 'Date et heure', schS: 'La commande est envoyée aux chauffeurs 15 minutes avant (jusqu’à 14 jours à l’avance).', forT: '🧍 Pour une autre personne', forN: 'Nom du passager', forP: 'Téléphone du passager', forS: 'Le chauffeur appellera ce numéro (visible seulement après l’acceptation).', forBy: n => `commandé par ${n}`, schOn: d => `Programmée : ${d}` });
Object.assign(T.ar, { schT: '⏰ جدولة لوقت لاحق', schL: 'التاريخ والساعة', schS: 'يُرسل الطلب إلى السائقين قبل 15 دقيقة من الموعد (حتى 14 يوماً مسبقاً).', forT: '🧍 لشخص آخر', forN: 'اسم الراكب', forP: 'هاتف الراكب', forS: 'سيتصل السائق بهذا الرقم (يظهر فقط بعد قبول الطلب).', forBy: n => `بطلب من ${n}`, schOn: d => `مجدول: ${d}` });
Object.assign(T.en, { schT: '⏰ Schedule for later', schL: 'Date and time', schS: 'The order is sent to drivers 15 minutes before (up to 14 days ahead).', forT: '🧍 For someone else', forN: 'Passenger name', forP: 'Passenger phone', forS: 'The driver will call this number (visible only after acceptance).', forBy: n => `ordered by ${n}`, schOn: d => `Scheduled: ${d}` });
Object.assign(T.fr, { optSize: 'Taille (un seul choix)', optX: 'Suppléments (plusieurs choix)', optAdd: 'Ajouter au panier', optHas: 'options', optEdit: 'Options du plat', optSzPh: 'Moyen: 0\nGrand: 1000', optXPh: 'Fromage: 500\nSauce piquante: 0', optHow: 'Une option par ligne, « nom: prix en plus » (0 si gratuit). Laissez vide pour aucune option.' });
Object.assign(T.ar, { optSize: 'الحجم (خيار واحد)', optX: 'إضافات (عدة خيارات)', optAdd: 'أضف إلى السلة', optHas: 'خيارات', optEdit: 'خيارات الطبق', optSzPh: 'وسط: 0\nكبير: 1000', optXPh: 'جبنة: 500\nصوص حار: 0', optHow: 'خيار في كل سطر: «الاسم: السعر الإضافي» (0 إذا كان مجانياً). اتركه فارغاً بدون خيارات.' });
Object.assign(T.en, { optSize: 'Size (one choice)', optX: 'Extras (several choices)', optAdd: 'Add to cart', optHas: 'options', optEdit: 'Dish options', optSzPh: 'Medium: 0\nLarge: 1000', optXPh: 'Cheese: 500\nHot sauce: 0', optHow: 'One option per line, “name: extra price” (0 if free). Leave empty for no options.' });
Object.assign(T.fr, { crQ: 'Noter le client', crRep: 'Signaler un problème', crPh: 'Ex. : client absent, adresse fausse, comportement…', crSent: 'Problème signalé à Speed' });
Object.assign(T.ar, { crQ: 'قيّم الزبون', crRep: 'أبلغ عن مشكلة', crPh: 'مثلاً: الزبون غير موجود، العنوان خاطئ، سوء تعامل…', crSent: 'تم إبلاغ Speed بالمشكلة' });
Object.assign(T.en, { crQ: 'Rate the customer', crRep: 'Report a problem', crPh: 'E.g. customer absent, wrong address, behaviour…', crSent: 'Problem reported to Speed' });
Object.assign(T.fr, { bonT: 'Prime hebdomadaire des chauffeurs', bonS: 'Prime versée par Speed quand un chauffeur termine ce nombre de courses dans la semaine (lundi → dimanche). 0 = pas de prime.', bonN: 'Courses par semaine', bonA: 'Montant de la prime', bonDrv: (n, a) => `Prime de la semaine : ${n} courses = ${a}`, bonWon: 'Objectif atteint 🎉 La prime vous sera versée par Speed.', bonLeft: (k, n) => `${k} / ${n} courses cette semaine`, dWork: 'Travail', dHome: 'Mon domicile', dHomeOn: 'Courses vers la maison', dHomeS: 'Ne recevoir que les courses qui vous rapprochent de chez vous.', dDocs: 'Mes documents', dDocsS: 'Indiquez les dates d’expiration : l’appli vous prévient 30 jours avant.', dExp_lic: 'Permis de conduire', dExp_ins: 'Assurance', dExp_reg: 'Carte grise', dExpired: 'Expiré : à renouveler', dExpSoon: d => `Expire dans ${d} jours` });
Object.assign(T.ar, { bonT: 'مكافأة السائقين الأسبوعية', bonS: 'مكافأة يدفعها Speed عندما يُنهي السائق هذا العدد من المهام خلال الأسبوع (الاثنين ← الأحد). 0 = بدون مكافأة.', bonN: 'عدد المهام أسبوعياً', bonA: 'قيمة المكافأة', bonDrv: (n, a) => `مكافأة الأسبوع: ${n} مهمة = ${a}`, bonWon: 'تم تحقيق الهدف 🎉 سيدفع لك Speed المكافأة.', bonLeft: (k, n) => `${k} / ${n} مهمة هذا الأسبوع`, dWork: 'العمل', dHome: 'مكان سكني', dHomeOn: 'طلبات باتجاه المنزل', dHomeS: 'استقبل فقط الطلبات التي تقرّبك من منزلك.', dDocs: 'وثائقي', dDocsS: 'أدخل تواريخ الانتهاء: ينبّهك التطبيق قبل 30 يوماً.', dExp_lic: 'رخصة القيادة', dExp_ins: 'التأمين', dExp_reg: 'ميكانيك المركبة', dExpired: 'منتهية: يجب تجديدها', dExpSoon: d => `تنتهي خلال ${d} يوماً` });
Object.assign(T.en, { bonT: 'Weekly driver bonus', bonS: 'Bonus paid by Speed when a driver completes this many jobs in the week (Monday → Sunday). 0 = no bonus.', bonN: 'Jobs per week', bonA: 'Bonus amount', bonDrv: (n, a) => `Weekly bonus: ${n} jobs = ${a}`, bonWon: 'Goal reached 🎉 Speed will pay your bonus.', bonLeft: (k, n) => `${k} / ${n} jobs this week`, dWork: 'Work', dHome: 'My home', dHomeOn: 'Jobs towards home', dHomeS: 'Only receive jobs that bring you closer to home.', dDocs: 'My documents', dDocsS: 'Enter expiry dates: the app warns you 30 days before.', dExp_lic: 'Driving licence', dExp_ins: 'Insurance', dExp_reg: 'Vehicle registration', dExpired: 'Expired: renew it', dExpSoon: d => `Expires in ${d} days` });
Object.assign(T.fr, { accDelT: 'Compte supprimé', accDelS: 'Ce compte a été supprimé par l’équipe Speed. Pour toute question, contactez le support Speed.' });
Object.assign(T.ar, { accDelT: 'تم حذف الحساب', accDelS: 'تم حذف هذا الحساب من قبل فريق Speed. لأي استفسار تواصل مع دعم Speed.' });
Object.assign(T.en, { accDelT: 'Account deleted', accDelS: 'This account was deleted by the Speed team. For any question, contact Speed support.' });
Object.assign(T.fr, { promoMin: v => `dès ${v}`, promoL: p => `Promotion du restaurant (−${p} %)`, busyB: 'Très demandé', minOrdE: v => `Commande minimum chez ce restaurant : ${v}. Ajoutez des plats.`, rsT: 'Réglages du restaurant', rsHours: 'Horaires d’ouverture', rsHoursS: 'Hors de ces horaires, le restaurant n’apparaît pas comme ouvert aux clients, même si le bouton « Ouvert » est activé.', rsHoursOn: 'Utiliser des horaires', rsMin: 'Commande minimum', rsMinL: 'Montant minimum des plats', rsPromo: 'Promotion', rsPct: 'Réduction (%) — 0 pour aucune', rsPMin: 'À partir de (montant)', rsSaved: 'Réglages enregistrés', rsBusyQ: 'Débordé ? Ajoutez du temps de préparation pendant 1 h :', rsBusyOn: (a, m) => `Mode débordé : +${a} min de préparation (encore ${m} min)`, rsBusyOff: 'Arrêter' });
Object.assign(T.ar, { promoMin: v => `من ${v}`, promoL: p => `عرض المطعم (−${p} %)`, busyB: 'ضغط طلبات', minOrdE: v => `الحد الأدنى للطلب من هذا المطعم: ${v}. أضف أطباقاً.`, rsT: 'إعدادات المطعم', rsHours: 'ساعات العمل', rsHoursS: 'خارج هذه الساعات لا يظهر المطعم مفتوحاً للزبائن، حتى لو كان زر «مفتوح» مفعّلاً.', rsHoursOn: 'استخدام ساعات عمل', rsMin: 'الحد الأدنى للطلب', rsMinL: 'أقل قيمة للأطباق', rsPromo: 'عرض وخصم', rsPct: 'الخصم (%) — 0 بدون خصم', rsPMin: 'ابتداءً من (قيمة)', rsSaved: 'تم حفظ الإعدادات', rsBusyQ: 'ضغط طلبات؟ أضف وقت تحضير لمدة ساعة:', rsBusyOn: (a, m) => `وضع الضغط: +${a} د للتحضير (باقٍ ${m} د)`, rsBusyOff: 'إيقاف' });
Object.assign(T.en, { promoMin: v => `from ${v}`, promoL: p => `Restaurant promotion (−${p} %)`, busyB: 'Busy', minOrdE: v => `Minimum order at this restaurant: ${v}. Add dishes.`, rsT: 'Restaurant settings', rsHours: 'Opening hours', rsHoursS: 'Outside these hours the restaurant is not shown as open to customers, even if “Open” is on.', rsHoursOn: 'Use opening hours', rsMin: 'Minimum order', rsMinL: 'Minimum dishes amount', rsPromo: 'Promotion', rsPct: 'Discount (%) — 0 for none', rsPMin: 'From (amount)', rsSaved: 'Settings saved', rsBusyQ: 'Busy? Add preparation time for 1 h:', rsBusyOn: (a, m) => `Busy mode: +${a} min preparation (${m} min left)`, rsBusyOff: 'Stop' });
Object.assign(T.fr, { trkS1: 'Le chauffeur arrive', trkS1f: r => `Le livreur va au restaurant${r ? ' ' + r : ''}`, trkS2: 'En route vers vous', trkKm: k => `${k} km restants`, trkLost: m => `signal perdu : dernière position il y a ${m} min`, trkOff: 'pas de connexion Internet', trkBatch: 'le chauffeur livre aussi une autre commande sur le même trajet' });
Object.assign(T.ar, { trkS1: 'السائق في الطريق إليك', trkS1f: r => `الموصّل في الطريق إلى المطعم${r ? ' ' + r : ''}`, trkS2: 'في الطريق إليك', trkKm: k => `متبقٍّ ${k} كم`, trkLost: m => `انقطعت الإشارة: آخر موقع قبل ${m} د`, trkOff: 'لا يوجد اتصال بالإنترنت', trkBatch: 'السائق عم يوصّل طلب تاني على نفس الطريق' });
Object.assign(T.en, { trkS1: 'Your driver is on the way', trkS1f: r => `Courier heading to ${r || 'the restaurant'}`, trkS2: 'On the way to you', trkKm: k => `${k} km left`, trkLost: m => `signal lost: last position ${m} min ago`, trkOff: 'no Internet connection', trkBatch: 'the driver also delivers another order on the same route' });
Object.assign(T.fr, { trkPick: (r, m) => `Au restaurant ${r} dans ~${m} min`, trkYou: m => `Chez vous dans ~${m} min`, trkNoPos: 'Position du chauffeur pas encore reçue…' });
Object.assign(T.ar, { trkPick: (r, m) => `يصل إلى ${r} خلال ~${m} د`, trkYou: m => `يصل إليك خلال ~${m} د`, trkNoPos: 'لم يصل موقع السائق بعد…' });
Object.assign(T.en, { trkPick: (r, m) => `At ${r} in ~${m} min`, trkYou: m => `At your place in ~${m} min`, trkNoPos: 'Waiting for the driver position…' });
Object.assign(T.fr, { adHome: 'Maison', adWork: 'Travail', adSaveH: 'Enregistrer comme maison', adSaveW: 'Enregistrer comme travail', adSaved: 'Enregistré', favL: 'Ajouter aux favoris', favN: 'Favoris', againB: 'Commander à nouveau', sosB: 'Urgence', sosT: 'Urgence', sosS: 'En danger ? Appelez les secours. Vous pouvez aussi envoyer votre position à un proche et prévenir l’équipe Speed.', sosPol: 'Police', sosAmb: 'Ambulance', sosFire: 'Pompiers', sosShare: 'Envoyer ma position à un proche (WhatsApp)', sosSpeed: 'Prévenir l’équipe Speed', sosSent: 'L’équipe Speed est prévenue avec votre position.', sosMsg: (u, n, no) => `🆘 Urgence pendant une course Speed${no ? ' (n° ' + no + ')' : ''}${n ? ' avec ' + n : ''}. Ma position : ${u}`, delT: 'Supprimer mon compte', delS: 'Demandez la suppression de votre compte et de vos données personnelles. L’équipe Speed s’en occupe sous 30 jours (les justificatifs de commandes exigés par la loi sont gardés).', delBtn: 'Demander la suppression', delSure: 'Confirmer la demande de suppression', delSent: d => `Demande envoyée le ${d}. Vous pouvez l’annuler tant qu’elle n’est pas traitée.`, delUndo: 'Annuler la demande' });
Object.assign(T.ar, { adHome: 'المنزل', adWork: 'العمل', adSaveH: 'احفظ كمنزل', adSaveW: 'احفظ كعمل', adSaved: 'تم الحفظ', favL: 'أضف إلى المفضلة', favN: 'المفضلة', againB: 'اطلب مرة أخرى', sosB: 'طوارئ', sosT: 'طوارئ', sosS: 'في خطر؟ اتصل بالإسعاف أو الشرطة. يمكنك أيضاً إرسال موقعك لشخص قريب منك وإبلاغ فريق Speed.', sosPol: 'الشرطة', sosAmb: 'الإسعاف', sosFire: 'الإطفاء', sosShare: 'أرسل موقعي لشخص قريب (واتساب)', sosSpeed: 'أبلغ فريق Speed', sosSent: 'تم إبلاغ فريق Speed مع موقعك.', sosMsg: (u, n, no) => `🆘 حالة طوارئ أثناء رحلة Speed${no ? ' (رقم ' + no + ')' : ''}${n ? ' مع ' + n : ''}. موقعي: ${u}`, delT: 'حذف حسابي', delS: 'اطلب حذف حسابك وبياناتك الشخصية. يتولى فريق Speed ذلك خلال 30 يوماً (تُحفظ فقط سجلات الطلبات التي يفرضها القانون).', delBtn: 'اطلب حذف الحساب', delSure: 'تأكيد طلب الحذف', delSent: d => `أُرسل الطلب بتاريخ ${d}. يمكنك إلغاؤه ما دام لم يُنفَّذ.`, delUndo: 'إلغاء الطلب' });
Object.assign(T.en, { adHome: 'Home', adWork: 'Work', adSaveH: 'Save as home', adSaveW: 'Save as work', adSaved: 'Saved', favL: 'Add to favourites', favN: 'Favourites', againB: 'Order again', sosB: 'Emergency', sosT: 'Emergency', sosS: 'In danger? Call emergency services. You can also send your location to someone close and alert the Speed team.', sosPol: 'Police', sosAmb: 'Ambulance', sosFire: 'Fire brigade', sosShare: 'Send my location to someone (WhatsApp)', sosSpeed: 'Alert the Speed team', sosSent: 'The Speed team has been alerted with your location.', sosMsg: (u, n, no) => `🆘 Emergency during a Speed trip${no ? ' (no. ' + no + ')' : ''}${n ? ' with ' + n : ''}. My location: ${u}`, delT: 'Delete my account', delS: 'Ask for your account and personal data to be deleted. The Speed team handles it within 30 days (order records required by law are kept).', delBtn: 'Request deletion', delSure: 'Confirm deletion request', delSent: d => `Request sent on ${d}. You can cancel it until it is handled.`, delUndo: 'Cancel the request' });
Object.assign(T.fr, { ofDet: 'Détails', ofPerKm: v => `${v}/km`, ofGross: 'Montant de la course', ofComm: c => `Commission Speed (${c} %)`, ofNet: 'Vous recevez', ofKmP: 'Jusqu’au retrait', ofKmD: 'Livraison', ofKmT: 'Distance totale' });
Object.assign(T.ar, { ofDet: 'التفاصيل', ofPerKm: v => `${v} لكل كم`, ofGross: 'قيمة المهمة', ofComm: c => `عمولة Speed (${c} %)`, ofNet: 'صافي ربحك', ofKmP: 'إلى نقطة الاستلام', ofKmD: 'مسافة التوصيل', ofKmT: 'المسافة الإجمالية' });
Object.assign(T.en, { ofDet: 'Details', ofPerKm: v => `${v}/km`, ofGross: 'Job amount', ofComm: c => `Speed commission (${c} %)`, ofNet: 'You receive', ofKmP: 'To pick-up', ofKmD: 'Delivery', ofKmT: 'Total distance' });
Object.assign(T.fr, { rdBtn: 'Demander un livreur Speed', rdHow: 'Pour une commande reçue par téléphone ou WhatsApp : Speed calcule la livraison et l’envoie aux livreurs disponibles.', rdName: 'Nom du client', rdPh: 'Téléphone du client', rdTo: 'Village / quartier de livraison', rdVal: 'Montant de la commande', rdAddr: 'Adresse précise', rdAddrPh: 'Rue, repère, bâtiment…', rdPay: 'Paiement', rdCash: 'Le client paie tout au livreur (commande + livraison)', rdPre: 'Commande déjà payée : le livreur encaisse seulement la livraison', rdDist: 'Distance', rdFee: 'Livraison', rdCollect: 'Le livreur encaisse auprès du client', rdSend: 'Envoyer aux livreurs', rdCancel: 'Annuler', rdBadC: 'Nom et téléphone du client obligatoires.', rdBadV: 'Indiquez le montant de la commande.', rdBadA: 'Indiquez l’adresse précise.', rdFail: 'Envoi impossible : vérifiez la connexion.', rdOk: n => `Commande n° ${n} envoyée aux livreurs : elle apparaît dans « En préparation ».`, rdItem: 'Commande par téléphone / WhatsApp', payPre: f => `Commande déjà payée : encaissez seulement la livraison (${f}).` });
Object.assign(T.ar, { rdBtn: 'اطلب سائق Speed', rdHow: 'لطلب وصلك بالهاتف أو واتساب: يحسب Speed رسوم التوصيل ويرسله إلى السائقين المتاحين.', rdName: 'اسم الزبون', rdPh: 'هاتف الزبون', rdTo: 'قرية / حي التوصيل', rdVal: 'قيمة الطلب', rdAddr: 'العنوان بالتفصيل', rdAddrPh: 'الشارع، علامة مميزة، البناء…', rdPay: 'الدفع', rdCash: 'الزبون يدفع كل شيء للسائق (الطلب + التوصيل)', rdPre: 'الطلب مدفوع مسبقاً: السائق يحصّل رسوم التوصيل فقط', rdDist: 'المسافة', rdFee: 'التوصيل', rdCollect: 'يحصّل السائق من الزبون', rdSend: 'أرسل إلى السائقين', rdCancel: 'إلغاء', rdBadC: 'اسم الزبون وهاتفه مطلوبان.', rdBadV: 'اكتب قيمة الطلب.', rdBadA: 'اكتب العنوان بالتفصيل.', rdFail: 'تعذّر الإرسال: تحقّق من الاتصال.', rdOk: n => `أُرسل الطلب رقم ${n} إلى السائقين، وهو يظهر في «قيد التحضير».`, rdItem: 'طلب عبر الهاتف / واتساب', payPre: f => `الطلب مدفوع مسبقاً: حصّل رسوم التوصيل فقط (${f}).` });
Object.assign(T.en, { rdBtn: 'Request a Speed courier', rdHow: 'For an order received by phone or WhatsApp: Speed prices the delivery and sends it to available couriers.', rdName: 'Customer name', rdPh: 'Customer phone', rdTo: 'Delivery village / area', rdVal: 'Order amount', rdAddr: 'Exact address', rdAddrPh: 'Street, landmark, building…', rdPay: 'Payment', rdCash: 'Customer pays everything to the courier (order + delivery)', rdPre: 'Order already paid: courier collects the delivery fee only', rdDist: 'Distance', rdFee: 'Delivery', rdCollect: 'Courier collects from the customer', rdSend: 'Send to couriers', rdCancel: 'Cancel', rdBadC: 'Customer name and phone are required.', rdBadV: 'Enter the order amount.', rdBadA: 'Enter the exact address.', rdFail: 'Could not send: check the connection.', rdOk: n => `Order no. ${n} sent to couriers: it shows under "Preparing".`, rdItem: 'Phone / WhatsApp order', payPre: f => `Order already paid: collect the delivery fee only (${f}).` });
Object.assign(T.fr, { admCallT: 'Une commande vous attend', admCallS: 'Il y a beaucoup de demandes : appuyez sur GO pour passer en ligne, puis acceptez ou refusez.' });
Object.assign(T.ar, { admCallT: 'طلب بانتظارك', admCallS: 'الطلبات كثيرة: اضغط «ابدأ» للاتصال، ثم اقبل الطلب أو ارفضه.' });
Object.assign(T.en, { admCallT: 'An order is waiting for you', admCallS: 'Demand is high: tap GO to go online, then accept or decline.' });
Object.assign(T.fr, { rnoteL: 'Allergies ou demande pour le restaurant', rnotePh: 'Ex. : allergie aux noix, sans oignon, peu épicé…', rnoteS: 'Le restaurant voit cette note sur votre commande.', rnoteR: 'Note du client (allergie / demande)', legalL: 'Conditions générales et confidentialité' });
Object.assign(T.ar, { rnoteL: 'حساسية أو طلب خاص للمطعم', rnotePh: 'مثلاً: حساسية من المكسرات، بدون بصل، قليل الحار…', rnoteS: 'يرى المطعم هذه الملاحظة على طلبك.', rnoteR: 'ملاحظة الزبون (حساسية / طلب)', legalL: 'الشروط العامة وسياسة الخصوصية' });
Object.assign(T.en, { rnoteL: 'Allergies or request for the restaurant', rnotePh: 'E.g. nut allergy, no onion, mild…', rnoteS: 'The restaurant sees this note on your order.', rnoteR: 'Customer note (allergy / request)', legalL: 'Terms and privacy' });
Object.assign(T.fr, { etaPick: 'Retrait', etaDrop: 'Livraison', etaDropN: n => `${n} livraisons`, etaTot: 'Total', etaMin: m => `~${m} min` });
Object.assign(T.ar, { etaPick: 'الاستلام', etaDrop: 'التوصيل', etaDropN: n => `${n} توصيلات`, etaTot: 'المجموع', etaMin: m => `~${m} د` });
Object.assign(T.en, { etaPick: 'Pick-up', etaDrop: 'Delivery', etaDropN: n => `${n} deliveries`, etaTot: 'Total', etaMin: m => `~${m} min` });
Object.assign(T.fr, { qrScanBtn: 'Scanner le QR du restaurant', qrScanT: 'Scannez le QR affiché par le restaurant', qrManPh: 'ou tapez le code (6 chiffres)', qrManOk: 'Valider', qrClose: 'Fermer', qrBad: 'Code incorrect.', qrOther: "Ce QR est celui d'une autre commande.", qrNoCam: 'Caméra indisponible : tapez le code affiché sous le QR.', hqrT: 'Le livreur scanne ce QR', hqrS: 'La commande passe « remise au livreur » toute seule.' });
Object.assign(T.ar, { qrScanBtn: 'امسح رمز QR من المطعم', qrScanT: 'امسح رمز QR المعروض لدى المطعم', qrManPh: 'أو اكتب الرمز (6 أرقام)', qrManOk: 'تأكيد', qrClose: 'إغلاق', qrBad: 'الرمز غير صحيح.', qrOther: 'هذا الرمز لطلب آخر.', qrNoCam: 'الكاميرا غير متاحة: اكتب الرمز المكتوب تحت QR.', hqrT: 'السائق يمسح هذا الرمز', hqrS: 'يتحوّل الطلب إلى «تم التسليم للسائق» تلقائياً.' });
Object.assign(T.en, { qrScanBtn: "Scan the restaurant's QR", qrScanT: 'Scan the QR shown by the restaurant', qrManPh: 'or type the code (6 digits)', qrManOk: 'Confirm', qrClose: 'Close', qrBad: 'Wrong code.', qrOther: 'This QR belongs to another order.', qrNoCam: 'Camera unavailable: type the code shown under the QR.', hqrT: 'The courier scans this QR', hqrS: 'The order switches to "handed to the courier" by itself.' });
Object.assign(T.fr, { trkPickT: m => `Au point de départ dans ~${m} min` }); Object.assign(T.ar, { trkPickT: m => `يصل إلى نقطة الانطلاق خلال ~${m} د` }); Object.assign(T.en, { trkPickT: m => `At the pick-up point in ~${m} min` });
document.addEventListener('click', e => { const b = e.target && e.target.closest ? e.target.closest('#txmore') : null; if (!b) return; const f = $('#cform'), on = !f.classList.contains('more'); f.classList.toggle('more', on); b.setAttribute('aria-expanded', String(on)); });
// Fiche véhicule VÉRIFIÉE par Speed Admin (vcard/{chauffeur}) : le chauffeur la recopie telle quelle sur la course qu'il vient d'accepter (ocard/{commande}) ;
// les règles Firebase refusent toute copie différente de la fiche validée, et seul le client de la course (et l'équipe autorisée) peut la lire.
// Inconnue ou plus valable (véhicule de flotte changé) : rien n'est affiché — jamais de plaque inventée.
const OCARD = {};
function vcardOf(o) {
  if (!o || !isRide(o.service) || !o.pid || !(o.status === 1 || o.status === 2 || o.status === 3) || o.cid !== UID) return null;
  let k = OCARD[o.id];
  if (!k || k.pid !== o.pid) k = OCARD[o.id] = { pid: o.pid, c: null, n: 0, at: 0, busy: false };
  if (!k.c && !k.busy && k.n < 6 && Date.now() - k.at > 6000 && o.status !== 3) { k.busy = true; k.n++; k.at = Date.now();
    store.get('ocard', o.id).then(d => { const c = d && d.c; if (c && c.uid === o.pid && OCARD[o.id] === k) { k.c = c; renderClient(); } }).catch(() => {}).finally(() => { k.busy = false; }); }
  return k.c;
}
const vcLine = c => [c.model, c.color].filter(Boolean).join(' · ');
let VCME = null;
async function attachCard(oid) {
  try { if (!VCME || Date.now() - VCME.at > 600000) VCME = { at: Date.now(), d: await store.get('vcard', UID) };
    const c = VCME.d && VCME.d.c; if (!c || c.uid !== UID || (c.fv || '') !== ((PROD && PROD.fleetVeh) || '')) return;
    await store.put('ocard', oid, { c }); } catch (e) { console.warn('ocard', e && e.code); }
}
const TXMOTO = '<svg class="txveh mtveh" viewBox="0 0 120 56" aria-hidden="true"><ellipse cx="60" cy="52" rx="46" ry="3.5" class="sh"/><circle class="wh" cx="27" cy="40" r="12"/><circle class="hb" cx="27" cy="40" r="5"/><circle class="wh" cx="93" cy="40" r="12"/><circle class="hb" cx="93" cy="40" r="5"/><path class="mb" d="M24 24c8-5 20-5 28-2l8 2 10-8 10 1 5 10c-7 1-10 5-12 12l-6 4H46c-2-9-9-14-19-13l-6-2z"/><path class="ms" d="M22 20c9-4 22-4 32 0l5 3c-11 2-24 2-36 1z"/><path class="mf" d="M76 12l17 28M70 12h10"/><circle class="lt" cx="84" cy="20" r="4"/></svg>';
const TXCAR = '<svg class="txveh" viewBox="0 0 120 56" aria-hidden="true"><ellipse cx="60" cy="51" rx="52" ry="4" class="sh"/><path class="bd" d="M8 38c0-6 3-9 9-10l14-3 13-11c3-2 6-3 10-3h22c4 0 7 1 10 4l11 10 10 2c6 1 9 5 9 11v4c0 2-1 3-3 3H11c-2 0-3-1-3-3z"/><path class="gl" d="M47 24l9-8c2-1 3-2 6-2h9v10zM75 14h8c3 0 5 1 7 3l7 7H75z"/><rect class="tp" x="54" y="4" width="18" height="6" rx="2"/><path class="ln" d="M12 34h96"/><circle class="wh" cx="31" cy="44" r="8"/><circle class="hb" cx="31" cy="44" r="3"/><circle class="wh" cx="91" cy="44" r="8"/><circle class="hb" cx="91" cy="44" r="3"/><rect class="lt" x="104" y="31" width="6" height="3" rx="1.5"/></svg>';
Object.assign(T.fr, { txMore: 'Options', txPlate: 'Plaque', txVer: 'vérifié par Speed' }); Object.assign(T.ar, { txMore: 'خيارات إضافية', txPlate: 'اللوحة', txVer: 'موثّق من Speed' }); Object.assign(T.en, { txMore: 'Options', txPlate: 'Plate', txVer: 'verified by Speed' });
Object.assign(T.fr, { txSum: 'Résumé de la course', txMin: 'min', txDrv: n => `${n} chauffeur${n > 1 ? 's' : ''} à proximité` });
Object.assign(T.ar, { txSum: 'ملخص الرحلة', txMin: 'د', txDrv: n => `${n} سائق قريب` });
Object.assign(T.en, { txSum: 'Trip summary', txMin: 'min', txDrv: n => `${n} driver${n > 1 ? 's' : ''} nearby` });
Object.assign(T.fr, { tripWhere: 'Où allez-vous ?', taxiName: 'Speed Taxi', taxiSub: (k, m) => `4 places · ${k} · ~${m} min`, sendTaxi: 'Commander Speed Taxi' });
Object.assign(T.ar, { tripWhere: 'إلى أين؟', taxiName: 'سبيد تكسي', taxiSub: (k, m) => `٤ مقاعد · ${k} · ~${m} د`, sendTaxi: 'اطلب سبيد تكسي' });
Object.assign(T.en, { tripWhere: 'Where to?', taxiName: 'Speed Taxi', taxiSub: (k, m) => `4 seats · ${k} · ~${m} min`, sendTaxi: 'Order Speed Taxi' });
Object.assign(T.fr, { pinWhat: 'Placer sur la carte :', pinFrom: 'Départ', pinTo: 'Arrivée', pinHint: "Touchez la carte à l'endroit exact (maison, magasin…). Le village se règle tout seul.", psq: 'Chercher un village, un quartier, un lieu…', pnote: "Repères pour trouver l'endroit", pnotePh: 'Ex. : à côté de la mosquée, portail vert', myPosNear: p => `📍 Point précis près de ${p}`, psNone: 'Aucun résultat.' });
Object.assign(T.ar, { pinWhat: 'حدّد على الخريطة:', pinFrom: 'الانطلاق', pinTo: 'الوصول', pinHint: 'المس الخريطة في المكان الدقيق (بيت، متجر…). تُضبط القرية تلقائياً.', psq: 'ابحث عن قرية، حي، مكان…', pnote: 'علامات للوصول إلى المكان', pnotePh: 'مثلاً: بجانب الجامع، بوابة خضراء', myPosNear: p => `📍 نقطة دقيقة قرب ${p}`, psNone: 'لا نتائج.' });
Object.assign(T.en, { pinWhat: 'Place on the map:', pinFrom: 'Pick-up', pinTo: 'Drop-off', pinHint: 'Tap the map at the exact spot (house, shop…). The village is set automatically.', psq: 'Search a village, district, place…', pnote: 'Landmarks to find the place', pnotePh: 'E.g. next to the mosque, green gate', myPosNear: p => `📍 Exact point near ${p}`, psNone: 'No results.' });
Object.assign(T.fr, { idLocked: "Nom et téléphone verrouillés après l'inscription. Seul l'administrateur peut les changer.", chAsk: 'Demander une modification', chPh: 'Ce qui doit changer (ex. nouveau numéro : 09…)', chSend: 'Envoyer la demande', chSent: "Demande envoyée à l'administrateur" });
Object.assign(T.ar, { idLocked: 'الاسم والهاتف مقفلان بعد التسجيل. فقط الإدارة يمكنها تغييرهما.', chAsk: 'طلب تعديل', chPh: 'ما الذي يجب تغييره (مثلاً رقم جديد: 09…)', chSend: 'إرسال الطلب', chSent: 'تم إرسال الطلب إلى الإدارة' });
Object.assign(T.en, { idLocked: 'Name and phone are locked after registration. Only the administrator can change them.', chAsk: 'Request a change', chPh: 'What should change (e.g. new number: 09…)', chSend: 'Send request', chSent: 'Request sent to the administrator' });
Object.assign(T.fr, { pickFrom: '📍 Départ exact sur la carte', pickTo: '📍 Arrivée exacte sur la carte', pickPlace: '📍 Lieu exact sur la carte', pickSet: p => `✓ ${p} · modifier`, pickOk: 'Confirmer ce point', pickTF: 'Déplacez la carte : le repère montre le départ', pickTT: "Déplacez la carte : le repère montre l'arrivée", pickTP: 'Déplacez la carte : le repère montre le lieu', nearP: p => `Près de ${p}`, pinHint: "Il n'y a pas d'adresses : indiquez l'endroit exact avec « sur la carte » et ajoutez des repères." });
Object.assign(T.ar, { pickFrom: '📍 نقطة الانطلاق على الخريطة', pickTo: '📍 نقطة الوصول على الخريطة', pickPlace: '📍 المكان على الخريطة', pickSet: p => `✓ ${p} · تعديل`, pickOk: 'تأكيد هذه النقطة', pickTF: 'حرّك الخريطة: العلامة تشير إلى الانطلاق', pickTT: 'حرّك الخريطة: العلامة تشير إلى الوصول', pickTP: 'حرّك الخريطة: العلامة تشير إلى المكان', nearP: p => `قرب ${p}`, pinHint: 'لا توجد عناوين: حدّد المكان الدقيق «على الخريطة» وأضف علامات.' });
Object.assign(T.en, { pickFrom: '📍 Exact pick-up on the map', pickTo: '📍 Exact drop-off on the map', pickPlace: '📍 Exact place on the map', pickSet: p => `✓ ${p} · change`, pickOk: 'Confirm this point', pickTF: 'Move the map: the pin shows the pick-up', pickTT: 'Move the map: the pin shows the drop-off', pickTP: 'Move the map: the pin shows the place', nearP: p => `Near ${p}`, pinHint: 'There are no street addresses: set the exact spot "on the map" and add landmarks.' });
Object.assign(T.fr, { goOnline: 'Passer en ligne', goOffline: 'Passer hors ligne', offTitle: 'Vous êtes hors ligne', offSub: 'Passez en ligne pour recevoir les courses près de vous.', seekTitle: 'Recherche de commandes…', seekSub: z => `Zone : ${z}`, jobsNear: n => `Demandes à prix libre près de vous (${n})`, stPickTaxi: 'Aller chercher le client', stPickFood: 'Aller au restaurant / magasin', stPickJob: 'Aller sur place', stDrop: 'Aller à la destination', stJobRun: 'Mission en cours', stepOf: (a, b) => `Étape ${a} sur ${b}`, navGo: 'Itinéraire', callC: 'Appeler', pickupL: 'Retrait', dropL: 'Arrivée', youEarn: 'Vous gagnez', toPickup: d => `${d} km jusqu'au retrait`, todayE: 'Aujourd’hui' });
Object.assign(T.ar, { goOnline: 'ابدأ العمل', goOffline: 'إيقاف العمل', offTitle: 'أنت غير متصل', offSub: 'اتصل لتصلك الرحلات القريبة منك.', seekTitle: 'جارٍ البحث عن طلبات…', seekSub: z => `المنطقة: ${z}`, jobsNear: n => `طلبات بسعر مفتوح قربك (${n})`, stPickTaxi: 'اذهب لإحضار الزبون', stPickFood: 'اذهب إلى المطعم / المتجر', stPickJob: 'اذهب إلى المكان', stDrop: 'اذهب إلى الوجهة', stJobRun: 'المهمة جارية', stepOf: (a, b) => `الخطوة ${a} من ${b}`, navGo: 'المسار', callC: 'اتصال', pickupL: 'الاستلام', dropL: 'الوصول', youEarn: 'ستربح', toPickup: d => `${d} كم حتى الاستلام`, todayE: 'اليوم' });
Object.assign(T.en, { goOnline: 'Go online', goOffline: 'Go offline', offTitle: 'You are offline', offSub: 'Go online to receive rides near you.', seekTitle: 'Looking for orders…', seekSub: z => `Area: ${z}`, jobsNear: n => `Open-price requests near you (${n})`, stPickTaxi: 'Pick up the client', stPickFood: 'Go to the restaurant / shop', stPickJob: 'Go to the place', stDrop: 'Go to the destination', stJobRun: 'Job in progress', stepOf: (a, b) => `Step ${a} of ${b}`, navGo: 'Directions', callC: 'Call', pickupL: 'Pick-up', dropL: 'Drop-off', youEarn: 'You earn', toPickup: d => `${d} km to pick-up`, todayE: 'Today' });
// ---- Repas façon Wolt / Uber Eats ----
const CUIS = { shawarma: '🌯', grill: '🍢', pizza: '🍕', burger: '🍔', sweets: '🍰', coffee: '☕', bakery: '🥐', other: '🥘' };
Object.assign(T.fr, { fHello: 'Une petite faim ? 😋', fDeliver: 'Livraison à', fSearch: 'Restaurant ou plat…', fNear: 'Restaurants près de vous', fClosed: 'Fermé', fEx: 'Exemple', fAll: 'Tout', fCart: (n, x) => `🛒 Voir le panier · ${n} · ${x}`, fCartT: 'Votre panier', fSub: 'Sous-total', fFee: 'Livraison', fEmpty: 'Aucun restaurant ne correspond.', fItems: n => n > 1 ? `${n} articles` : `${n} article`, fWhere: 'Où livrer ?', rCui: 'Type de cuisine',
  cui: { shawarma: 'Shawarma', grill: 'Grillades', pizza: 'Pizza', burger: 'Burgers', sweets: 'Douceurs', coffee: 'Café', bakery: 'Boulangerie', other: 'Cuisine maison' } });
Object.assign(T.ar, { fHello: 'جوعان؟ 😋', fDeliver: 'التوصيل إلى', fSearch: 'مطعم أو طبق…', fNear: 'مطاعم قريبة منك', fClosed: 'مغلق', fEx: 'مثال', fAll: 'الكل', fCart: (n, x) => `🛒 عرض السلة · ${n} · ${x}`, fCartT: 'سلتك', fSub: 'المجموع الفرعي', fFee: 'التوصيل', fEmpty: 'لا يوجد مطعم مطابق.', fItems: n => `${n} قطعة`, fWhere: 'إلى أين نوصل؟', rCui: 'نوع المطبخ',
  cui: { shawarma: 'شاورما', grill: 'مشاوي', pizza: 'بيتزا', burger: 'برغر', sweets: 'حلويات', coffee: 'قهوة', bakery: 'مخبوزات', other: 'أكل بيتي' } });
Object.assign(T.en, { fHello: 'Feeling hungry? 😋', fDeliver: 'Deliver to', fSearch: 'Restaurant or dish…', fNear: 'Restaurants near you', fClosed: 'Closed', fEx: 'Example', fAll: 'All', fCart: (n, x) => `🛒 View cart · ${n} · ${x}`, fCartT: 'Your cart', fSub: 'Subtotal', fFee: 'Delivery', fEmpty: 'No restaurant matches.', fItems: n => n > 1 ? `${n} items` : `${n} item`, fWhere: 'Where to deliver?', rCui: 'Cuisine',
  cui: { shawarma: 'Shawarma', grill: 'Grill', pizza: 'Pizza', burger: 'Burgers', sweets: 'Sweets', coffee: 'Coffee', bakery: 'Bakery', other: 'Home cooking' } });
const GRADS = ['linear-gradient(135deg,#ffb347,#ff5f6d)', 'linear-gradient(135deg,#f7d046,#f0932b)', 'linear-gradient(135deg,#7bd389,#2f9e6e)', 'linear-gradient(135deg,#6ec6ff,#3a6ff7)', 'linear-gradient(135deg,#f78fb3,#c44569)', 'linear-gradient(135deg,#d4a72c,#8a5a00)', 'linear-gradient(135deg,#b993ff,#6c5ce7)'];
const grad = s => GRADS[[...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % GRADS.length];
let fstep = 'list', fcat = 'all', fq = '';
// ---- Comptes (e-mail ou téléphone + mot de passe) et inscription chauffeur par étapes ----
Object.assign(T.fr, { auTitle: 'Bienvenue sur Speed 👋', auSub: 'Un seul compte pour commander, conduire ou gérer votre restaurant.', auUp: 'Créer un compte', auIn: 'Se connecter', auId: 'E-mail ou numéro de téléphone', auPw: 'Mot de passe (6 caractères minimum)', auPw2: 'Confirmer le mot de passe', auGo: 'Continuer', auErrId: 'E-mail ou numéro de téléphone invalide.', auErrPw: 'Mot de passe trop court (6 caractères minimum).', auErrPw2: 'Les deux mots de passe sont différents.', auErrExists: 'Ce compte existe déjà : choisissez « Se connecter ».', auErrBad: 'Identifiant ou mot de passe incorrect.', auErrProv: 'Connexion par e-mail désactivée dans Firebase (Authentication → Sign-in method).', auErrNet: 'Connexion impossible, réessayez.', accT: 'Mon compte', accAs: e => `Connecté : ${e}`, accOut: 'Se déconnecter',
  wzPrev: 'Retour', wzNext: 'Continuer', wzStep: (a, b) => `Étape ${a} sur ${b}`, wz1: 'Vos informations', wz2: 'Activités et véhicule', wz3: 'Photos obligatoires', wz4: 'Vérifier et envoyer',
  pdTitle: 'Dossier en cours de vérification', pd1: 'Compte créé', pd2: 'Informations, activités et véhicule', pd3: 'Photos envoyées', pd4: "Vérification par l'équipe Speed", pdAuto: "Dès que votre dossier est validé, l'appli s'ouvre toute seule : passez en ligne et commencez à gagner de l'argent." });
Object.assign(T.ar, { auTitle: 'أهلاً بك في Speed 👋', auSub: 'حساب واحد للطلب أو القيادة أو إدارة مطعمك.', auUp: 'إنشاء حساب', auIn: 'تسجيل الدخول', auId: 'البريد الإلكتروني أو رقم الهاتف', auPw: 'كلمة المرور (6 أحرف على الأقل)', auPw2: 'تأكيد كلمة المرور', auGo: 'متابعة', auErrId: 'بريد إلكتروني أو رقم هاتف غير صحيح.', auErrPw: 'كلمة المرور قصيرة جداً (6 أحرف على الأقل).', auErrPw2: 'كلمتا المرور غير متطابقتين.', auErrExists: 'الحساب موجود: اختر «تسجيل الدخول».', auErrBad: 'المعرّف أو كلمة المرور غير صحيحة.', auErrProv: 'تسجيل الدخول بالبريد معطّل في Firebase.', auErrNet: 'تعذّر الاتصال، أعد المحاولة.', accT: 'حسابي', accAs: e => `متصل: ${e}`, accOut: 'تسجيل الخروج',
  wzPrev: 'رجوع', wzNext: 'متابعة', wzStep: (a, b) => `الخطوة ${a} من ${b}`, wz1: 'معلوماتك', wz2: 'النشاطات والمركبة', wz3: 'الصور المطلوبة', wz4: 'المراجعة والإرسال',
  pdTitle: 'ملفك قيد التحقق', pd1: 'تم إنشاء الحساب', pd2: 'المعلومات والنشاطات والمركبة', pd3: 'تم إرسال الصور', pd4: 'التحقق من فريق Speed', pdAuto: 'عند الموافقة على ملفك يفتح التطبيق تلقائياً: ابدأ العمل واكسب المال.' });
Object.assign(T.en, { auTitle: 'Welcome to Speed 👋', auSub: 'One account to order, drive or run your restaurant.', auUp: 'Create account', auIn: 'Sign in', auId: 'E-mail or phone number', auPw: 'Password (at least 6 characters)', auPw2: 'Confirm password', auGo: 'Continue', auErrId: 'Invalid e-mail or phone number.', auErrPw: 'Password too short (at least 6 characters).', auErrPw2: 'The two passwords differ.', auErrExists: 'This account already exists: choose "Sign in".', auErrBad: 'Wrong login or password.', auErrProv: 'E-mail sign-in is disabled in Firebase.', auErrNet: 'Connection failed, try again.', accT: 'My account', accAs: e => `Signed in: ${e}`, accOut: 'Sign out',
  wzPrev: 'Back', wzNext: 'Continue', wzStep: (a, b) => `Step ${a} of ${b}`, wz1: 'Your details', wz2: 'Activities and vehicle', wz3: 'Required photos', wz4: 'Review and send',
  pdTitle: 'Your file is being checked', pd1: 'Account created', pd2: 'Details, activities and vehicle', pd3: 'Photos sent', pd4: 'Check by the Speed team', pdAuto: 'As soon as your file is approved, the app opens by itself: go online and start earning.' });
Object.assign(T.fr, { anonT: 'Vous n’êtes pas connecté', anonS: 'Regardez les restaurants librement. Le compte est demandé seulement pour commander.', anonB: 'Se connecter / Créer un compte' });
Object.assign(T.ar, { anonT: 'أنت غير مسجّل الدخول', anonS: 'تفرّج على المطاعم براحتك. الحساب بس لما تطلب.', anonB: 'تسجيل الدخول / إنشاء حساب' });
Object.assign(T.en, { anonT: 'You are not signed in', anonS: 'Browse restaurants freely. An account is only needed to order.', anonB: 'Sign in / Create account' });
Object.assign(T.fr, { howUse: 'Comment utiliser Speed ?' }); Object.assign(T.ar, { howUse: 'كيف أستخدم سبيد؟' }); Object.assign(T.en, { howUse: 'How to use Speed?' });
Object.assign(T.fr, { auForgot: 'Mot de passe oublié ?' }); Object.assign(T.ar, { auForgot: 'نسيت كلمة المرور؟' }); Object.assign(T.en, { auForgot: 'Forgot password?' });
const TELDOM = '@tel.speed-sy.app';
const telCanon = x => String(x).replace(/\D/g, '').replace(/^00/, '').replace(/^963/, '').replace(/^0/, '');
function idToEmail(id) {
  id = String(id || '').trim();
  if (id.includes('@')) return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(id) ? id.toLowerCase() : null;
  const c = telCanon(id); return c.length >= 8 && c.length <= 12 ? c + TELDOM : null;
}
const idShow = e => e && e.endsWith(TELDOM) ? '+963 ' + e.slice(0, -TELDOM.length) : (e || '');
function authHtml(m, role) {
  return `<div class="authbox"><div class="authlogo"><img src="icons/icon.svg" alt="" width="64" height="64"></div><h2>${esc(t('auTitle'))}</h2><p class="note">${esc(t('auSub'))}</p>
  <div class="seg wide"><button type="button" data-am="up" aria-pressed="${m === 'up'}">${esc(t('auUp'))}</button><button type="button" data-am="in" aria-pressed="${m === 'in'}">${esc(t('auIn'))}</button></div>
  <label><span>${esc(t('auId'))}</span><input data-au="id" autocomplete="username" inputmode="email" placeholder="exemple@mail.com / 09xx xxx xxx"></label>
  <label><span>${esc(t('auPw'))}</span><input data-au="pw" type="password" minlength="6" autocomplete="${m === 'up' ? 'new-password' : 'current-password'}"></label>${m === 'in' ? `<button type="button" class="linkb forgot" data-au="forgot">${esc(t('auForgot'))}</button>` : ''}
  ${m === 'up' ? `<label><span>${esc(t('auPw2'))}</span><input data-au="pw2" type="password" minlength="6" autocomplete="new-password"></label>` : ''}
  <p class="err" data-au="err" role="alert"></p>${role === 'pro' && m === 'up' ? `<div class="flbox"><label class="chk"><input type="checkbox" data-r="infl" data-au="infl"><span>🚖 ${esc(t('infl'))}</span></label><div data-r="fcw" hidden><label><span>${esc(t('fcode'))}</span><input data-au="fcode" maxlength="6" autocapitalize="characters" autocomplete="off" placeholder="K7P2QX" style="text-transform:uppercase;letter-spacing:.12em"></label><p class="note" style="margin:4px 0 0">${esc(t('fcodeH'))}</p></div></div>` : ''}<button class="pri" data-au="go" style="min-height:54px">${esc(t('auGo'))}</button></div>`;
}
const AUERR = { 'auth/email-already-in-use': 'auErrExists', 'auth/credential-already-in-use': 'auErrExists', 'auth/invalid-credential': 'auErrBad', 'auth/invalid-login-credentials': 'auErrBad', 'auth/wrong-password': 'auErrBad', 'auth/user-not-found': 'auErrBad', 'auth/invalid-email': 'auErrId', 'auth/weak-password': 'auErrPw', 'auth/operation-not-allowed': 'auErrProv' };
async function authGo(box, btn) {
  const g = k => (box.querySelector(`[data-au="${k}"]`) || {}).value || '', err = box.querySelector('[data-au="err"]'), m = box.dataset.amode || 'up';
  const em = idToEmail(g('id')), pw = g('pw');
  if (!em) { err.textContent = t('auErrId'); return; }
  if (pw.length < 6) { err.textContent = t('auErrPw'); return; }
  if (m === 'up' && pw !== g('pw2')) { err.textContent = t('auErrPw2'); return; }
  const flc = box.querySelector('[data-au="infl"]'), fcode = flc && flc.checked ? String(g('fcode')).toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
  if (flc && flc.checked && fcode.length !== 6) { err.textContent = t('errFcode'); return; }
  try { if (fcode) sessionStorage.setItem('osgo-fcode', fcode); else sessionStorage.removeItem('osgo-fcode'); } catch (x) {}
  btn.disabled = true; err.textContent = '';
  try {
    try { localStorage.setItem('osgo-known', '1'); } catch (e) {}
    // nouveau compte par e-mail : l'adresse devra être confirmée par un code à 6 chiffres (service « Speed Security »)
    if (m === 'up') { const nu = await store.userRegister(em, pw); if (!em.endsWith(TELDOM)) { ls.set('osgo-ev', nu); secGate(store, () => lang).catch(e => console.warn(e)); } if (nu && nu !== UID) { location.reload(); return; } const role = { spro: 'pro' }[box.id.slice(4)] || box.id.slice(4); if (!acctRole()) { acct = { ...(acct || {}), role }; delete acct.id; await store.put('private', UID, { role }, 'set').catch(e => console.warn(e)); } if (store.guest && role !== 'client') { location.reload(); return; } if (store.guest) { LC.watch(); CX.watch(); } box.dataset.k = ''; render(); }
    else { await store.userLogin(em, pw); location.reload(); }
  } catch (e) { console.warn(e); err.textContent = t(AUERR[e && e.code] || 'auErrNet'); }
  btn.disabled = false;
}
function wzShow(box, n) {
  n = Math.max(1, Math.min(4, n)); box.dataset.wz = n;
  box.querySelectorAll('section[data-step]').forEach(sx => { sx.hidden = +sx.dataset.step !== n; });
  const q = sel => box.querySelector(sel);
  q('[data-wzbar]').style.width = (n * 25) + '%'; q('[data-wzt]').textContent = t('wz' + n); q('[data-wzn]').textContent = t('wzStep', n, 4);
  q('[data-wz="-1"]').hidden = n === 1; q('[data-wz="1"]').hidden = n === 4; q('[data-r="go"]').hidden = n !== 4;
  if (n === 4) { const d = k => (q(`[data-r="${k}"]`) || {}).value || ''; const sk = [...box.querySelectorAll('[data-r="sk"]:checked')].map(i => T[lang].sk[i.value]).join(', ');
    q('[data-wzsum]').innerHTML = `<div class="card"><b>${esc(d('fn') + ' ' + d('ln'))}</b><span class="note">${esc(d('em'))} · ${esc(d('ph'))}</span><span class="note">${esc(sk)} · ${esc(T[lang].vehs[+d('veh')] || '')}${d('plate') ? ' · ' + esc(d('plate')) : ''}</span><span class="note">📷 ${Object.keys(regPhotos).length}</span></div>`; }
  window.scrollTo(0, 0);
}
function wzErrStep(msg) {
  const m = { [t('errReq')]: 1, [t('errEm')]: 1, [t('errPh')]: 1, [t('errFcode')]: 1, [t('errSk')]: 2, [t('errVehNeeded')]: 2, [t('errTaxiVeh')]: 2, [t('errPlate')]: 2, [t('errConsent')]: 4 };
  return m[msg] || 3;
}
Object.assign(T.fr, { tJobs: 'Demandes', jobsT: 'Demandes à prix libre', jobsSub: 'Colis, déménagements, travaux… Envoyez votre prix : le client accepte ou négocie.', jobsGo: n => `📦 ${n} demande${n > 1 ? 's' : ''} à prix libre · voir`, jobsNone: 'Aucune demande pour vos activités dans votre zone pour le moment.', negoBtn: 'Proposer un autre prix', negoPh: 'Votre prix', negoSend: 'Envoyer', negoWait: p => `Vous proposez ${p} · en attente de réponse`, negoFrom: p => `Le client propose ${p}`, negoOk: p => `Accepter ${p}`, negoNo: 'Garder mon prix', negoNew: p => `Nouveau prix : ${p}` });
Object.assign(T.ar, { tJobs: 'الطلبات', jobsT: 'طلبات بسعر مفتوح', jobsSub: 'طرود، نقل أثاث، أعمال… أرسل سعرك: الزبون يقبل أو يفاوض.', jobsGo: n => `📦 ${n} طلب بسعر مفتوح · عرض`, jobsNone: 'لا توجد طلبات لنشاطاتك في منطقتك حالياً.', negoBtn: 'اقتراح سعر آخر', negoPh: 'سعرك', negoSend: 'إرسال', negoWait: p => `اقترحت ${p} · بانتظار الرد`, negoFrom: p => `الزبون يقترح ${p}`, negoOk: p => `قبول ${p}`, negoNo: 'الإبقاء على سعري', negoNew: p => `السعر الجديد: ${p}` });
Object.assign(T.en, { tJobs: 'Requests', jobsT: 'Open-price requests', jobsSub: 'Parcels, moving, jobs… Send your price: the client accepts or negotiates.', jobsGo: n => `📦 ${n} open-price request${n > 1 ? 's' : ''} · view`, jobsNone: 'No requests for your activities in your area right now.', negoBtn: 'Suggest another price', negoPh: 'Your price', negoSend: 'Send', negoWait: p => `You suggest ${p} · waiting for an answer`, negoFrom: p => `The client suggests ${p}`, negoOk: p => `Accept ${p}`, negoNo: 'Keep my price', negoNew: p => `New price: ${p}` });
// ---- Un compte = un seul rôle (client, chauffeur/prestataire ou restaurant) ----
Object.assign(T.fr, { roleN: { client: 'client', pro: 'chauffeur / prestataire', resto: 'restaurant / magasin' , fleet: 'propriétaire de flotte' }, wrongT: 'Ce compte ne peut pas être utilisé ici', wrongS: (a, b) => `Ce compte est un compte ${a}. Chaque e-mail ou numéro ne sert qu’à une seule plateforme (Speed Go, Speed Driver ou Speed Store) : pour l’appli ${b}, créez un autre compte avec un autre e-mail ou numéro.`, wrongA: 'Ce compte ne peut pas être utilisé dans les applis Speed. Utilisez un autre e-mail ou numéro.', wrongOut: 'Se déconnecter et créer un autre compte' });
Object.assign(T.ar, { roleN: { client: 'زبون', pro: 'سائق / مقدّم خدمة', resto: 'مطعم / متجر' , fleet: 'صاحب أسطول' }, wrongT: 'لا يمكن استخدام هذا الحساب هنا', wrongS: (a, b) => `هذا حساب ${a}. كل بريد أو رقم يُستخدم في منصة واحدة فقط (Speed Go أو Speed Driver أو Speed Store): لتطبيق ${b} أنشئ حساباً آخر ببريد أو رقم مختلف.`, wrongA: 'لا يمكن استخدام هذا الحساب في تطبيقات Speed. استخدم بريداً أو رقماً آخر.', wrongOut: 'تسجيل الخروج وإنشاء حساب آخر' });
Object.assign(T.en, { roleN: { client: 'client', pro: 'driver / provider', resto: 'restaurant / shop' , fleet: 'fleet owner' }, wrongT: 'This account cannot be used here', wrongS: (a, b) => `This is a ${a} account. Each e-mail or number works on one platform only (Speed Go, Speed Driver or Speed Store): for the ${b} app, create another account with another e-mail or number.`, wrongA: 'This account cannot be used in the Speed apps. Use another e-mail or number.', wrongOut: 'Sign out and create another account' });
const acctRole = () => acct ? (acct.role || ['pro', 'resto', 'fleet', 'client'].find(r => acct[r]) || null) : null;
// l'appli client est ouverte à tous les comptes (un chauffeur ou un restaurant peut aussi commander) ; chauffeur et restaurant restent séparés
// Un e-mail (ou numéro) = une seule plateforme : Speed Go, Speed Driver OU Speed Store. Le compte administrateur ne sert à aucune.
const roleOk = role => !acctRole() || acctRole() === role || (role === 'resto' && acctRole() === 'staff') || (role === 'fleet' && acctRole() === 'fstaff');
const isAdmPg = () => location.hash.replace('#', '') === ADMIN_ROUTE;
const LANGS_ALL = ['fr', 'ar', 'en'], LOC = { fr: 'fr-FR', ar: 'ar-SY', en: 'en-GB' };
const langs = () => ['ar', 'en', 'fr']; // arabe à l'ouverture, puis anglais, puis français
if (!langs().includes(lang)) lang = 'ar';
const t = (k, ...a) => { const v = T[lang][k] ?? T.fr[k] ?? ''; return typeof v === 'function' ? v(...a) : v && typeof v === 'object' ? v : String(v).replace('{c}', sym()); };
// Monnaie : tous les montants sont enregistrés en dollars, et affichés en livres syriennes (ANCIENNE livre) au taux choisi par l'admin
// Affichage en ANCIENNE livre syrienne (choix du propriétaire) : 1 nouvelle livre = 100 anciennes.
// cfg.rate reste enregistré en nouvelles livres pour 1 $ ; tous les montants affichés ou saisis en livres sont en anciennes.
const OLD = 100;
const R = () => cfg.cur === 'SYP' ? (+cfg.rate || 1) * OLD : 1;
const sym = () => cfg.cur === 'SYP' ? (lang === 'ar' ? 'ل.س' : 'SYP') : '$';
const eur2 = n => Math.round((+n || 0) * (+cfg.rate || 1) * OLD).toLocaleString('fr-FR') + ' ' + (lang === 'ar' ? 'ل.س' : 'SYP') + ' · $' + (Math.round((+n || 0) * 100) / 100).toFixed(2);
const eur = n => cfg.cur === 'SYP' ? Math.round((+n || 0) * R()).toLocaleString('fr-FR') + ' ' + sym() : (Math.round((+n || 0) * 100) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' $';
const dispV = n => +((+n || 0) * R()).toFixed(cfg.cur === 'SYP' ? 0 : 2);
const fd = d => { const x = new Date(d + 'T12:00'); return isNaN(x) ? d : x.toLocaleDateString(LOC[lang], { weekday: 'short', day: 'numeric', month: 'short' }); };
const newId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const kmf = d => (+d).toFixed(1).replace('.', ',');

// ---------- lieux ----------
const PL = PLD.map(([id, n, a, lat, lon, g]) => ({ id, n, a, lat, lon, g }));
const P = Object.fromEntries(PL.map(p => [p.id, p]));
const nm = id => P[id] ? (lang === 'ar' ? P[id].a : P[id].n) : '';
// Zones interdites (villages de l'ouest occupés) : aucune commande vers ou depuis ces villages.
// Une tentative de commande ou une inscription depuis l'un d'eux crée une alerte pour l'admin (collection alerts).
// Liste réglable par l'admin (cfg.blk, noms arabes) ; sinon la liste par défaut ci-dessous.
const BLK_DEF = ['ولغا', 'المزرعة', 'الطيرة', 'الثعلة', 'سميع', 'الدور', 'قراصة', 'تعارة', 'الدويرة', 'حران', 'لبين', 'جرين', 'داما', 'أم الزيتون', 'السومرية', 'المتونة', 'عمرة', 'الهيات', 'الخالدية', 'لاهثة', 'رضيمة اللوا', 'السالمية', 'الصورة الصغيرة', 'خلخلة', 'أم حارتين', 'الصورة الكبيرة', 'الحقف', 'ذكير', 'وقم', 'صميد', 'البثينة', 'عراجي', 'دوما', 'تيما', 'براق'];
const nAr = x => String(x || '').replace(/\(.*?\)/g, '').replace(/[\u064B-\u065F\u0640\u200E\u200F]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ء$/, '').replace(/\s+/g, ' ').trim().split(' ').map(w => w.replace(/^ال(?=..)/, '')).join(' ');
const blkList = () => Array.isArray(cfg.blk) ? cfg.blk : BLK_DEF;
const isBlk = id => { const p = P[id]; if (!p) return false; const s = new Set(blkList().map(nAr).filter(Boolean)); return s.has(nAr(p.a)); };
async function blkAlert(kind, vil, extra) {
  if (!store || !UID || !vil) return;
  try { await store.put('alerts', newId('al'), { kind, uid: UID, vil, vname: (P[vil] || {}).a || vil, seen: false, at: Date.now(), ...extra }); } catch (e) { console.warn(e); }
}
const nearest = (lat, lon) => PL.reduce((b, p) => { const d = haversine({ lat, lon }, p); return d < b.d ? { p, d } : b; }, { p: PL[0], d: 1e9 }).p;
// Point d'une commande : position GPS exacte si fournie, sinon le centre du lieu choisi
// ---- taxi à plusieurs arrêts, attente et changement de destination ----
let tstops = []; // arrêts choisis dans le formulaire : [{ v, lat, lon }]
let dchgFor = null, dchgPt = null; // changement de destination en cours (client)
const stopPt = (s, i) => s ? { lat: s.lat, lon: s.lon, label: t('stopN', i + 1) + ' · ' + nm(s.v) } : null;
const nextStop = o => o && isRide(o.service) && Array.isArray(o.stops) && (o.si || 0) < o.stops.length ? (o.si || 0) : -1;
const legsRoute = (pts, cb) => pts.slice(1).reduce((acc, p, i) => { const r = route(pts[i], p, cb); acc.km += r.km; acc.min += r.min; acc.line = acc.line.concat(r.line || []); acc.real = acc.real && r.real; return acc; }, { km: 0, min: 0, line: [], real: true });
const WFREE = () => cfg.wf != null && cfg.wf !== '' ? Math.max(0, +cfg.wf) : 3, WRATE = o => o && isMoto(o.service) ? motoCfg(cfg).wm : Math.max(0, +cfg.wm || 0);
const waitMin = (from, to) => Math.max(0, Math.floor(((to || Date.now()) - from) / 60e3));
const waitPay = wl => Math.min(60, (wl || []).reduce((a, x) => a + Math.max(0, (+x.m || 0) - WFREE()), 0)); // minutes payantes (60 max)
const navKey = o => o.status + ':' + (o.si || 0) + ':' + (o.dchg || 0);
const pt = (o, w) => { const g = o[w + 'Pos'], id = o[w]; if (g) return { lat: g.lat, lon: g.lon, label: t('myPosNear', nm(id)), l0: t('myPosNear', nm(id)), s: '📍 ' + nm(id) }; return P[id] ? { lat: P[id].lat, lon: P[id].lon, label: nm(id) } : null; };
const placeLabel = (o, w) => o[w + 'Pos'] ? t('myPosNear', nm(o[w])) : nm(o[w]);
const gmap = p => p ? `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}` : '#';

const ICO = { moto: MOTO_ICO, plumb: '<path d="M12 3v6M8 9h8v4a4 4 0 0 1-8 0zM12 17v4"/>', elec: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>', paint: '<path d="M4 4h12v5H4zM16 6h3v6h-8v3M11 15v6"/>', ac: '<path d="M12 2v20M4 6l16 12M20 6L4 18"/>', taxi: '<path d="M5 16h14l-2-6H7zM9 10V7h6v3"/><circle cx="8" cy="17" r="2"/><circle cx="16" cy="17" r="2"/>', food: '<path d="M4 11h16a8 8 0 0 1-16 0zM8 4v4M12 3v5M16 4v4"/>', parcel: '<path d="M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10"/>', move: '<path d="M2 16h12V6H2zM14 10h4l3 3v3h-7"/><circle cx="6" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>', handy: '<path d="M14 6l4 4-9 9H5v-4zM13 7l4 4"/>', clean: '<path d="M12 3v8M7 21l2-10h6l2 10zM9 15h6"/>', garden: '<path d="M12 21V11M12 11c0-4 3-7 7-7 0 4-3 7-7 7zM12 14c0-3-2-5-6-5 0 3 2 5 6 5z"/>', biz: '<path d="M4 21V8l8-4 8 4v13M9 21v-6h6v6M8 11h2M14 11h2"/>', mech: '<path d="M14 7a4 4 0 0 0-5 5l-6 6 2 2 6-6a4 4 0 0 0 5-5l-2 2-2-2z"/>', other: '<circle cx="6" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="18" cy="12" r="1.5"/>' };
const SV = { taxi: { k: 'now', s: ['taxi'] }, moto: { k: 'now', s: ['taxi'] }, food: { k: 'now', s: ['food'] }, parcel: { k: 'job', s: ['parcel', 'move', 'taxi'] }, move: { k: 'job', s: ['move'] }, handy: { k: 'job', s: ['handy'] }, clean: { k: 'job', s: ['clean'] }, garden: { k: 'job', s: ['garden'] }, plumb: { k: 'job', s: ['plumb'] }, elec: { k: 'job', s: ['elec'] }, paint: { k: 'job', s: ['paint'] }, ac: { k: 'job', s: ['ac'] }, biz: { k: 'job', s: ['parcel', 'move'] }, mech: { k: 'job', s: ['mech'] }, other: { k: 'job', s: ['handy', 'clean', 'garden', 'move', 'mech'] } };
const ROUTED = s => s === 'move' || s === 'parcel' || s === 'biz';
const VEHQ = s => ROUTED(s); // demandes où l'on choisit le véhicule (camionnette jusqu'à 2 t…)
const VEH_OK = { 1: [0, 3, 4], 2: [3, 4], 3: [4] }; // véhicule demandé -> véhicules de chauffeur qui conviennent
const vehOk = (p, o) => !o ? true : isMoto(o.service) ? motoVeh(p, o.service) : !o.nveh || (VEH_OK[o.nveh] || []).includes(+p.veh); // demandes avec un départ et une arrivée
const SKS = ['taxi', 'food', 'parcel', 'move', 'handy', 'clean', 'garden', 'mech', 'plumb', 'elec', 'paint', 'ac'];
// Restaurants d'exemple : affichés seulement tant qu'aucun vrai restaurant ne s'est inscrit dans l'appli Restaurant
const SAMPLES = [
  { id: 'r1', cui: 'shawarma', n: ['Shawarma du centre', 'شاورما المركز'], at: 'soueida-centre', m: [[['Sandwich shawarma', 'سندويشة شاورما'], 2], [['Assiette shawarma', 'صحن شاورما'], 4.5], [['Jus frais', 'عصير طازج'], 1]] },
  { id: 'r2', cui: 'other', n: ['Falafel Atil', 'فلافل عتيل'], at: 'atil', m: [[['Sandwich falafel', 'سندويشة فلافل'], 1], [['Assiette houmous', 'صحن حمص'], 2], [['Fattouch', 'فتوش'], 1.5]] },
  { id: 'r3', cui: 'grill', n: ['Grillades Shahba', 'مشاوي شهبا'], at: 'shahba', m: [[['Kebab (assiette)', 'صحن كباب'], 5], [['Chich taouk', 'شيش طاووق'], 4], [['Mezzé mixte', 'مازة مشكّلة'], 3.5]] },
  { id: 'r4', cui: 'sweets', n: ['Mansaf maison', 'منسف بيتي'], at: 'soueida-hay-al-mashfa', m: [[['Mansaf (1 pers.)', 'منسف (شخص واحد)'], 6], [['Kebbé', 'كبة'], 3], [['Knafeh', 'كنافة'], 2]] }];
const L_ = a => a[lang === 'ar' ? 1 : 0];
let restos = [], CONSO = 0; // CONSO : protection des dépenses Firebase (config/conso, écrite par le serveur) : 0 normal, 1 économie, 2 visiteurs sans lecture directe
// Restaurant ouvert dans Speed Go : sa fiche est suivie EN DIRECT (prix, plats, ouvert / fermé), la liste vient du catalogue gardé par Cloudflare.
const RLV = { id: '', stop: null, d: undefined }, RFULL = new Map(); // RFULL : fiches complètes lues dans Firebase (taux propre au restaurant, absent du catalogue)
const putIn = (L, id, d) => { const ok = d && d.status === 'approved', i = L.findIndex(r => r.id === id); return i < 0 ? (ok ? [...L, d] : L) : ok ? L.map(r => r.id === id ? d : r) : L.filter(r => r.id !== id); }; // même place dans la liste
const liveIn = L => RLV.d === undefined ? L : putIn(L, RLV.id, RLV.d);
let catR = [], CATSTOP = null, catLeave = () => {};
function liveResto(id) { if (!CATON || !store || !id || isSample(id) || RLV.id === id) return; if (RLV.stop) RLV.stop(); RLV.id = id; RLV.d = undefined;
  RLV.stop = store.watchDoc('restos', id, d => { if (RLV.id !== id) return; RLV.d = d; if (d) RFULL.set(id, d); restos = liveIn(catR); render(); }); }
const liveSync = () => { if (view() !== 'client' || svc !== 'food') return; if (['menu', 'cart'].includes(fstep)) { const r = $('#resto').value; if (r) liveResto(r); } else if (RLV.id) { if (RLV.stop) RLV.stop(); RLV.id = ''; RLV.stop = null; RLV.d = undefined; } };
/** fiche complète et à jour, lue sur le serveur (avant d'envoyer une commande, avant un paiement) */
async function fullResto(id) { if (!CATON || !id || isSample(id)) return null; const d = await store.fresh('restos', id); if (d) RFULL.set(id, d); return d; }
let acct = null, proSt = (() => { try { return localStorage.getItem('osgo-prost') || null; } catch (e) { return null; } })(), restoSt = null; const restoStC = (() => { try { return localStorage.getItem('osgo-restost') || null; } catch (e) { return null; } })(); const fleetTag = new Set();
// un restaurant déjà enregistré (fiche restos existante) n'a pas à refaire l'inscription, même si sa fiche privée est incomplète
// ---- employés de restaurant : un compte « staff » travaille pour le restaurant rid, avec des droits séparés
let FST = (() => { try { return JSON.parse(localStorage.getItem('osgo-fstaff') || 'null'); } catch (e) { return null; } })();
let STF = (() => { try { return JSON.parse(localStorage.getItem('osgo-staff') || 'null'); } catch (e) { return null; } })();
const rid0 = () => STF && STF.rid ? STF.rid : UID;
const sp = p => !STF || (STF.perms || []).includes(p);
const SPERMS = ['orders', 'menu', 'stats'];
const isReg = role => !!(acct && acct[role]) || (role === 'resto' && (restoSt !== null || !!STF));
// Infos d'inscription verrouillées (chauffeur, restaurant) : seul l'administrateur peut les modifier, sur demande
const lockedId = role => { const p = acct && acct[role]; if (!p) return null; return { name: role === 'resto' ? (p.rn || '') : ((p.fn || '') + ' ' + (p.ln || '')).trim(), phone: p.ph || '' }; };
let chreq = null;
function lockBox(role) {
  const host = $(role === 'pro' ? '#pphone' : '#rph').closest('label'); let el = $('#idlock-' + role);
  if (!el) { el = document.createElement('div'); el.id = 'idlock-' + role; el.className = 'idlock'; host.after(el); }
  const on = isReg(role); el.hidden = !on; [role === 'pro' ? '#pname' : '#rnm', role === 'pro' ? '#pphone' : '#rph'].forEach(q => { $(q).readOnly = on; $(q).classList.toggle('ro', on); });
  if (!on) return;
  const L = lockedId(role); if (!L) { el.hidden = true; return; } $(role === 'pro' ? '#pname' : '#rnm').value = L.name; $(role === 'pro' ? '#pphone' : '#rph').value = L.phone;
  const k = lang + (chreq ? chreq.at + (chreq.done ? 'd' : '') : '') + (el.dataset.open || '');
  if (el.dataset.k === k) return; el.dataset.k = k;
  el.innerHTML = `<div class="note">🔒 ${esc(t('idLocked'))}</div>` + (chreq && !chreq.done ? `<div class="banner">⏳ ${esc(t('chSent'))}<br><span class="note">${esc(chreq.msg)}</span></div>`
    : el.dataset.open ? `<textarea id="chmsg-${role}" maxlength="400" rows="3" placeholder="${esc(t('chPh'))}"></textarea><div class="row"><button class="pri" data-chsend="${role}">${esc(t('chSend'))}</button><button data-chopen="">${esc(t('cancel'))}</button></div>`
    : `<button data-chopen="1" data-role="${role}">✏️ ${esc(t('chAsk'))}</button>`);
}
document.addEventListener('click', async e => {
  const df = e.target.closest('[data-dfl]'); if (df) { df.disabled = true; try { const r = await driverFleetAction(df.dataset.dfl, store, UID, me, lang); if (r) { Object.assign(me, r); ls.set('osgo-pro', JSON.stringify(me)); render(); } } catch (x) { console.warn(x); const er = document.getElementById('dflerr'); if (er) er.textContent = t('refused') + (x && x.code ? ' (' + x.code + ')' : ''); } df.disabled = false; return; }
  const o = e.target.closest('[data-chopen]'); if (o) { const el = o.closest('.idlock'); el.dataset.open = o.dataset.chopen; lockBox(el.id.slice(7)); return; }
  const b = e.target.closest('[data-chsend]'); if (!b) return; const role = b.dataset.chsend, ta = $('#chmsg-' + role), msg = ta.value.trim().slice(0, 400);
  if (!msg) { ta.focus(); return; } b.disabled = true;
  const L = lockedId(role);
  try { await store.put('chreq', UID, { uid: UID, role, msg, name: L.name, phone: L.phone, at: Date.now(), done: false }); chreq = { msg, at: Date.now(), done: false }; const el = $('#idlock-' + role); el.dataset.open = ''; lockBox(role); }
  catch (x) { console.warn(x); b.disabled = false; b.textContent = t('refused'); }
});
let pSync = false, STAFF = [], SINV = []; const RW = { rid: null, stop: [] };
let RSW = null, RSET = []; // règlements du restaurant (déclarés tôt : le rendu peut arriver avant la fin du chargement)
let rme = JSON.parse(ls.get('osgo-resto') || 'null') || { name: '', phone: '', at: 'soueida-centre', open: false, menu: [] };
// ---- Options des plats : tailles (une seule) et suppléments (plusieurs) ; panier « rid:mid|s1|x0.2 » ----
// et ingrédients retirés (« r » + identifiants, voir js/ingr.js) : sans effet sur le prix
const hasOpt = m => !!((m.sz && m.sz.length) || (m.x && m.x.length) || (m.ing && m.ing.length));
function cartLines(r) {
  if (!r) return [];
  return Object.entries(cart).filter(([k, q]) => q > 0 && k.startsWith(r.id + ':')).map(([k, q]) => {
    const [base, ...code] = k.slice(r.id.length + 1).split('|'), m = r.menu.find(x => x.id === base); if (!m) return null;
    let si = null, xs = [], rm = []; code.forEach(c => { if (c[0] === 'r') rm = removed(m, c.slice(1)).map(g => g.n); if (c[0] === 's') si = +c.slice(1); if (c[0] === 'x') xs = c.slice(1).split('.').filter(Boolean).map(Number); });
    const S = si != null && m.sz ? m.sz[si] : null, X = xs.map(i => (m.x || [])[i]).filter(Boolean);
    const unit = (+m.p || 0) + (S ? +S.p || 0 : 0) + X.reduce((a, x) => a + (+x.p || 0), 0);
    return { k, m, q, unit, code: code.join('|'), bn: m.n + (S ? ' · ' + S.n : ''), ad: X.map(x => x.n), no: rm, label: m.n + (S ? ' · ' + S.n : '') + (X.length ? ' + ' + X.map(x => x.n).join(', ') : '') + (rm.length ? ' (' + rm.map(n => ING.T('without') + ' ' + n).join('، ') + ')' : '') };
  }).filter(Boolean);
}
function optOpen(r, m) { ING.open(r, m); }
// ---- Réglages du restaurant : horaires par jour, minimum de commande, mode débordé, promotion ----
// hours = { 0..6 (dimanche = 0): ['HH:MM', 'HH:MM'] ou null (fermé) } ; absent = pas d'horaire (ouvert quand le restaurant le décide)
const hm = s => { const [h, m] = String(s || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
function inHours(r, d = new Date()) {
  const H = r && r.hours; if (!H || typeof H !== 'object' || !Object.keys(H).length) return true;
  const day = H[d.getDay()]; if (!day) return false; const n = d.getHours() * 60 + d.getMinutes(), a = hm(day[0]), b = hm(day[1]);
  return b > a ? n >= a && n < b : n >= a || n < b; // ouvert après minuit
}
const busyAdd = r => r && r.busy && +r.busy.until > Date.now() ? Math.min(60, +r.busy.add || 0) : 0;
const promoOf = r => r && r.promo && +r.promo.pct > 0 && (!r.promo.until || +r.promo.until > Date.now()) ? { pct: Math.min(50, +r.promo.pct), min: +r.promo.min || 0 } : null;
const promoCut = (r, sub) => { const p = r && r.promo; return p && sub >= p.min ? sub * p.pct / 100 : 0; };
// fiche d'un restaurant à plusieurs branches : la branche ouverte la plus proche du client prépare la commande
function brFor(r) {
  const L = [{ bid: '', at: r.at }, ...(r.branches || []).filter(b => b && b.on !== false && P[b.at]).map(b => ({ bid: b.id, at: b.at }))];
  if (L.length === 1) return L[0]; const to = toPin || P[$('#to') && $('#to').value] || P[$('#from') && $('#from').value]; if (!to) return L[0];
  return L.reduce((a, b) => haversine(P[b.at], to) < haversine(P[a.at], to) ? b : a);
}
function restoList() {
  const okR = restos.filter(r => r.status === 'approved');
  if (okR.length) return okR.filter(r => r.open && inHours(r) && P[r.at] && (r.menu || []).some(m => m.av !== false)).map(r => ({ id: r.id, name: r.name, ...brFor(r), cui: r.cui || 'other', open: true, sample: false, menu: (r.menu || []).filter(m => m.av !== false), minOrd: +r.minOrd || 0, busy: busyAdd(r), promo: promoOf(r), rav: +r.rav || 0, rcnt: +r.rcnt || 0, cov: okH(r.cov) ? r.cov : '' }));
  // restaurants d'exemple : seulement en mode démo (jamais dans la version réelle)
  if (!store || store.mode !== 'demo') return [];
  return SAMPLES.map(r => ({ id: r.id, name: L_(r.n), at: r.at, cui: r.cui || 'other', open: true, sample: true, menu: r.m.map(([n, p], i) => ({ id: 'm' + i, n: L_(n), p })) }));
}
// toutes les cartes de l'accueil repas : ouverts, puis fermés (grisés)
function restoCards() {
  const okR = restos.filter(r => r.status === 'approved' && P[r.at]);
  if (!okR.length) return restoList();
  return [...restoList(), ...okR.filter(r => !restoList().some(x => x.id === r.id)).map(r => ({ id: r.id, name: r.name, at: r.at, cui: r.cui || 'other', open: false, menu: r.menu || [], rav: +r.rav || 0, rcnt: +r.rcnt || 0, cov: okH(r.cov) ? r.cov : '' }))];
}
const curResto = () => { const l = restoList(); return l.find(r => r.id === $('#resto').value) || l[0] || null; };
const short = id => nm(id).replace(/^(Soueïda|السويداء) – /, '');
function fillRestoSel() { const rv = $('#resto').value, l = restoList(), html = l.map(r => `<option value="${esc(r.id)}">${esc(r.name)} · ${esc(short(r.at))}${r.sample ? ' (' + esc(t('exampleTag')) + ')' : ''}</option>`).join(''); if ($('#resto').dataset.h === html) return; $('#resto').dataset.h = html; $('#resto').innerHTML = html; if (rv && l.some(r => r.id === rv)) $('#resto').value = rv; }

// ---------- état ----------
let RC = {}, RD = {}, myAv = '', avTry = false, lastInc = null; const dphDone = new Set();
let cstep = 'pick', toPin = null, pinT = 'to', mapHooked = false, pinFrozen = false, viewKey = '';
let store, UID, svc = 'taxi', cart = {}, sel = null, myPos = null, gpsWatch = null, lastSent = null, live = null, liveAt = 0;
let openStop = null, offStop = null, openKey = "", openAll = false;
const W = { mine: [], open: [], pro: [], all: [], act: [], resto: [], fleet: [], offd: [] }; let orders = [], offers = [], offA = [], offB = [], pros = [];
let comm = +(ls.get('osgo-comm') || COMMISSION);
// commission sur les restaurants (sur le prix des plats) : réglage à part, par défaut la même que la commission générale
const rcomm = rid => { if (rid) { const r = (typeof restos !== 'undefined' ? restos : []).find(x => x.id === rid); if (r && r.comm != null && r.comm !== '' && !isNaN(+r.comm)) return Math.min(50, Math.max(0, +r.comm)); } return cfg && cfg.rcomm != null ? +cfg.rcomm : comm; };
let cfg = { ...TARIFS };
let me = JSON.parse(ls.get('osgo-pro') || 'null') || { name: '', phone: '', skills: [], at: 'soueida-centre', rad: 10, veh: 0, online: false };
if (!P[me.at]) me.at = 'soueida-centre';
const maps = {};
const getMap = id => maps[id] || (maps[id] = makeMap(document.getElementById(id)));
// Position GPS prise en compte seulement dans le gouvernorat de Soueïda ; ailleurs (téléphone de test à l'étranger, GPS faux), on prend le village choisi
const inZone = q => q && q.lat > 32.2 && q.lat < 33.25 && q.lon > 36.1 && q.lon < 37.25;
const proPos = () => { if (inZone(live)) return live; const V = P[me.at] || P['soueida-centre']; return { lat: V.lat, lon: V.lon }; };
// ---- économie Firebase : position précise dans pos/{uid} (lue seulement par le client de la course, la flotte et l'équipe) ;
// dans pros/{uid}, seulement une position approchée (≈ 200 m) et la case géographique « ogh » quand le chauffeur est en ligne
const GH32 = '0123456789bcdefghjkmnpqrstuvwxyz';
function geohash(lat, lon, n) { let a = [-90, 90], o = [-180, 180], h = '', bit = 0, ch = 0, even = true;
  while (h.length < n) { const r = even ? o : a, v = even ? lon : lat, m = (r[0] + r[1]) / 2; if (v >= m) { ch |= 16 >> bit; r[0] = m; } else r[1] = m; even = !even; if (bit < 4) bit++; else { h += GH32[ch]; bit = 0; ch = 0; } } return h; }
// cases de 4 caractères (≈ 39 × 20 km) qui couvrent un rayon de km autour d'un point
const nearCells = (pt, km) => { const dl = km / 111, dn = km / (111 * Math.cos(pt.lat * Math.PI / 180)), S = new Set();
  for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) S.add(geohash(pt.lat + a * dl, pt.lon + b * dn, 4)); return [...S].sort(); };
const coarse = v => Math.round(v * 250) / 250; // ≈ 400 m
const prosPos = p => p.cl && p.cl.lat != null && inZone(p.cl) ? { lat: p.cl.lat, lon: p.cl.lon } : p.lat != null && inZone(p) ? { lat: p.lat, lon: p.lon } : P[p.at] ? { lat: P[p.at].lat, lon: P[p.at].lon } : null;

function mergeOrders() {
  orders = mergeLists([W.all, W.act, W.open, W.offd, W.mine, W.job, W.pro, W.rcur, W.resto, W.fleet], o => !!P[o.from]).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  // (supprimé : un seul client sans chauffeur pendant 90 s déclenchait « heure de pointe : beaucoup de clients attendent » chez tous
  //  les chauffeurs. Seule l'équipe peut maintenant envoyer ce signal)
  orders.forEach(o => { if (o.cid === UID && o.pay === 'wallet' && o.paid !== 'wallet' && o.pid && [1, 2, 3].includes(o.status) && o.total && !autoPaid.has(o.id)) { autoPaid.add(o.id); WAL.payNow(o); } });
  const f = new Map();[...offA, ...offB].forEach(o => f.set(o.id, o)); offers = [...f.values()];
  render();
}

// ---------- langue ----------
// ---- Mode sombre / clair (bouton 🌙 / ☀️, choix mémorisé ; sinon réglage du téléphone) ----
Object.assign(T.fr, { thDark: 'Mode sombre', thLight: 'Mode clair' }); Object.assign(T.ar, { thDark: 'الوضع الداكن', thLight: 'الوضع الفاتح' }); Object.assign(T.en, { thDark: 'Dark mode', thLight: 'Light mode' });
// Speed Go garde son identité bleu encre par défaut ; le mode clair seulement quand la personne le choisit
const isDark = () => { const th = ls.get('osgo-theme'); let v = ''; try { v = view(); } catch (e) {} if (v === 'client') return th !== 'light'; return th ? th === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };
function applyTheme() {
  const th = ls.get('osgo-theme'); if (th) document.documentElement.dataset.theme = th; else delete document.documentElement.dataset.theme;
  $$('[data-theme-tog]').forEach(b => { const n = b.nextElementSibling; if (!n || n.tagName !== 'BUTTON' || !('lang' in n.dataset)) b.remove(); }); // boutons posés par erreur avant les sections admin (data-lang)
  $$('button[data-lang]').forEach(l => { let b = l.previousElementSibling; if (!b || !('themeTog' in b.dataset)) { b = document.createElement('button'); b.type = 'button'; b.className = 'lang thtog'; b.dataset.themeTog = ''; l.before(b); } });
  const dk = isDark(); $$('[data-theme-tog]').forEach(b => { b.textContent = dk ? '☀️' : '🌙'; b.setAttribute('aria-label', t(dk ? 'thLight' : 'thDark')); b.title = t(dk ? 'thLight' : 'thDark'); });
}
document.addEventListener('click', e => { const ax = e.target.closest('[data-annx]'); if (ax) { ls.set('osgo-annx', ax.dataset.annx); $('#annb').hidden = true; } });
document.addEventListener('click', e => { if (e.target.closest('[data-theme-tog]')) { ls.set('osgo-theme', isDark() ? 'light' : 'dark'); applyTheme(); } });
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme); } catch (e) {}
function applyLang() {
  renderSupport(); applyTheme();
  document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  $$('[data-i]').forEach(e => e.textContent = t(e.dataset.i)); $$('[data-ip]').forEach(e => e.placeholder = t(e.dataset.ip)); $$('button[data-lang]').forEach(b => { /* boutons seulement : Speed Admin pose aussi data-lang sur l'écran ouvert, qui était effacé à chaque changement de réglage */ const LL = langs(), nx = LL[(LL.indexOf(lang) + 1) % LL.length]; b.textContent = { ar: 'العربية', en: 'English', fr: 'Français' }[nx]; });
  const opts = Object.entries(T[lang].grp).map(([g, l]) => `<optgroup label="${esc(l)}">${PL.filter(p => p.g === g).sort((a, b) => nm(a.id).localeCompare(nm(b.id), lang)).map(p => `<option value="${p.id}">${esc(nm(p.id))}</option>`).join('')}</optgroup>`).join('');
  ['#from', '#to', '#pat'].forEach(s => { const v = $(s).value; $(s).innerHTML = opts; if (v) $(s).value = v; });
  fillRestoSel(); $('#rat').innerHTML = opts; $('#rat').value = rme.at;
  $('#pskills').innerHTML = SKS.map(k => `<label><input type="checkbox" value="${k}" ${me.skills.includes(k) ? 'checked' : ''}>${esc(T[lang].sk[k])}</label>`).join('');
  { const cv = rme.cui || 'other'; $('#rcui').innerHTML = Object.keys(CUIS).map(k => `<option value="${k}">${CUIS[k]} ${esc(T[lang].cui[k])}</option>`).join(''); $('#rcui').value = cv; }
  { const bv = $('#bizs').value, nv = $('#nveh').value;
    $('#bizs').innerHTML = t('bizSecs').map((x, i) => `<option value="${i}">${esc(x)}</option>`).join(''); $('#nveh').innerHTML = t('nvehs').map((x, i) => `<option value="${i}">${esc(x)}</option>`).join('');
    const bz = JSON.parse(ls.get('osgo-biz') || 'null'); $('#bizs').value = bv || (bz ? String(bz.sec) : '0'); $('#nveh').value = nv || '0'; if (bz && !$('#bizn').value) $('#bizn').value = bz.n || ''; }
  $('#pveh').innerHTML = T[lang].vehs.map((v, i) => `<option value="${i}">${esc(v)}</option>`).join(''); $('#pveh').value = String(me.veh);
  renderHome();
  // page d'accueil : services, villages, captures dans la bonne langue
  $('#hsvc').innerHTML = Object.keys(SV).filter(k => !isMoto(k) || motoOn(cfg)).map(k => `<a href="#client" class="st"><span class="se" style="background:${SVG_BG[k]}">${EMO[k]}</span><b>${esc(T[lang].svc[k])}</b></a>`).join('');
  if ($('#htowns')) $('#htowns').innerHTML = MAJ_TOWNS.map(id => `<span>${esc(nm(id))}</span>`).join('') + `<span>+ 160</span>`;
  $$('img[data-img]').forEach(i => { i.src = `img/shot-${i.dataset.img}-${lang}.webp`; i.alt = t('appClient'); });
  syncTxt(); renderMenu(); render();
}
const MAJ_TOWNS = ['soueida-centre', 'shahba', 'salkhad', 'qanawat', 'al-kafr', 'al-qurayya', 'shaqqa', 'ariqah', 'al-mazraa', 'thaala', 'ira', 'ar-raha', 'atil', 'urman', 'dhibin', 'al-ghariyah'];
document.addEventListener('click', e => { const g = e.target.closest('[data-goto]'); if (g) { const el = document.getElementById(g.dataset.goto); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } });

// ---------- client ----------
// tarifs propres à une ville (config/cities, réglés dans l'admin) : sinon le tarif général
let CITIES = {};
const ct = (k, place) => { const c = CITIES[place]; return c && c[k] != null && c[k] !== '' && !isNaN(+c[k]) ? +c[k] : cfg[k]; };
// mode maintenance (config/maint) : message plein écran pour l'appli concernée ; l'administration reste ouverte
function maint(M) { let el = $('#maintov'); const on = M && !(store && store.isAdmin) && view() !== 'admin' && (M.all || (APP && M[APP]));
  if (!on) { if (el) el.hidden = true; return; }
  if (!el) { el = document.createElement('div'); el.id = 'maintov'; el.className = 'sosm'; document.body.appendChild(el); }
  el.hidden = false; el.innerHTML = `<div class="sosp"><h2>🛠️ ${esc(t('mntT'))}</h2><p>${esc(M.msg || t('mntS'))}</p></div>`; }
function quote() {
  const S = SV[svc], r = curResto();
  const f = svc === 'food' ? (r ? r.at : 'soueida-centre') : $('#from').value, to = S.k === 'job' && !ROUTED(svc) ? f : $('#to').value;
  const a = svc !== 'food' && myPos ? myPos : P[f], b = toPin && to !== f || toPin && (ROUTED(svc) || S.k === 'now') ? toPin : P[to];
  const rt = isRide(svc) && tstops.length ? legsRoute([a, ...tstops, b], renderClientForm) : (ROUTED(svc) || S.k === 'now') && (f !== to || toPin || (myPos && svc !== 'food')) ? route(a, b, renderClientForm) : { km: 0, min: 0, line: null };
  let sub = 0, fee = 0, det = '';
  if (isMoto(svc)) { const m = motoCfg(cfg); fee = motoFee(cfg, rt.km); det = t('detTaxi', eur(m.tb || 0), eur(m.tk || 0)) + (m.min ? ' · min ' + eur(m.min) : '') + (tstops.length ? ' · ' + t('stopsN', tstops.length) : ''); }
  else if (isRide(svc)) { fee = ct('tb', f) + ct('tk', f) * rt.km; det = t('detTaxi', eur(cfg.tb), eur(cfg.tk)) + (tstops.length ? ' · ' + t('stopsN', tstops.length) : ''); }
  const sur = surPct(f, to); if (sur && (isRide(svc) || svc === 'food')) fee = fee * (1 + sur / 100);
  let cut = 0;
  if (svc === 'food') { sub = cartLines(r).reduce((a, l) => a + l.unit * l.q, 0); cut = promoCut(r, sub); sub -= cut; fee = (ct('fb', f) + ct('fk', f) * rt.km) * (1 + surPct(f, to) / 100); det = t('detFood', eur(sub), eur(fee)); }
  if (S.k === 'job') { sub = (+$('#jbud').value || 0) / R(); if (svc === 'parcel' && !sub) sub = cfg.pb + cfg.pk * rt.km; det = t('detJob'); }
  let cdisc = 0;
  if (cpn && (cpn.svc === 'all' || cpn.svc === svc) && (!cpn.rid || (svc === 'food' && r && r.id === cpn.rid)) && sub + fee >= (cpn.min || 0)) cdisc = Math.min(+cpn.max || 0, cpn.pct ? (sub + fee) * cpn.pct / 100 : +cpn.max || 0, sub + fee);
  // pourboire choisi par le client (taxi et repas) : 100 % pour le chauffeur, sans commission
  const tip = (isRide(svc) || svc === 'food') && tipP > 0 ? Math.round((sub + fee - cdisc) * tipP) / 100 : 0;
  return { from: f, to, a, b, rt, sub, total: sub + fee - cdisc + tip, det, cut, cdisc, tip };
}
const fresh = p => Date.now() - Math.max(+p.seen || 0, +p.gpsAt || 0, +p.updatedAt || 0) < 10 * 60e3; // signe de vie toutes les 2 min (la date la plus récente compte)
// commande immédiate restée sans chauffeur depuis plus de 3 h : ancienne commande oubliée, elle ne compte plus comme une demande réelle (l'équipe la voit toujours)
const oldReq = o => o.status === 0 && Date.now() - Math.max(+o.createdAt || 0, +o.sched || 0, +o.prepAt || 0) > 3 * 3600e3;
const liveReq = o => o.status === 0 && SV[o.service]?.k === 'now' && !oldReq(o) && foodDue(o, Date.now(), leadMin());
const nearFrom = (L, at, skills) => L.filter(p => p.online && p.status === 'approved' && fresh(p) && p.skills && p.skills.some(s => skills.includes(s)) && prosPos(p) && haversine(prosPos(p), at) <= (+p.rad || 5));
const nearPros = (at, skills) => pros.filter(p => p.online && p.status === 'approved' && fresh(p) && p.skills && p.skills.some(s => skills.includes(s)) && prosPos(p) && haversine(prosPos(p), at) <= (+p.rad || 5));
// « vers la maison » : le chauffeur ne reçoit que les courses qui le rapprochent de chez lui
// domicile privé : pour un autre chauffeur qui rentre chez lui, seul le serveur (et son propre téléphone) sait décider
const homeOk = (p, o) => !p.homeOn || !o ? true : p.id === UID && !P[me.home] ? true : !P[p.id === UID ? me.home : p.home] ? false : (() => { const H = P[p.id === UID ? me.home : p.home], A = pt(o, 'from'), B = dropPt(o) || A; return A && B && haversine(B, H) < haversine(A, H) + 0.5; })();
// catégories du menu, dans l'ordre où le restaurant les a créées (plats sans catégorie en premier)
const byCat = menu => { const m = new Map([['', []]]); (menu || []).forEach(x => { const c = x.cat || ''; if (!m.has(c)) m.set(c, []); m.get(c).push(x); }); return [...m.entries()].filter(([, L]) => L.length); };
function renderMenu() { const r = curResto(); $('#menu').innerHTML = !r ? `<div class="empty">${esc(t('noResto'))}</div>` : r.menu.map(m => { const k = r.id + ':' + m.id; return `<div class="item"><span>${esc(m.n)} <span class="note">${eur(m.p)}</span></span><span class="qty"><button data-q="${esc(k)}" data-d="-1" aria-label="−">−</button><b>${cart[k] || 0}</b><button data-q="${esc(k)}" data-d="1" aria-label="+">+</button></span></div>`; }).join(''); $('#cfood .note').hidden = !(r && r.sample); }
function renderClientForm() {
  if (view() !== 'client') return; if (isMoto(svc) && !motoOn(cfg)) { svc = 'taxi'; if (cstep === 'form') { cstep = 'pick'; if (GUIDE) GUIDE.toast(motoT(lang, 'off')); } } // service arrêté pendant la commande
  GH.nav();
  const S = SV[svc], q = quote(), job = S.k === 'job';
  { const m = $('#cblk'); if (m && !isBlk(q.from) && !isBlk(q.to)) m.hidden = true; }
  $$('#cgrid button').forEach(b => b.setAttribute('aria-pressed', b.dataset.s === svc));
  $('#cfood').hidden = true; $('#cjob').hidden = !job; $('#lfrom').hidden = svc === 'food'; $('#lto').hidden = job && !ROUTED(svc);
  const food = svc === 'food'; $('#fui').hidden = !food; $('#cgen').hidden = food && fstep !== 'cart'; $('#cnear').hidden = food;
  if (food) renderFood(q);
  $('#lfromt').textContent = (job && !ROUTED(svc) ? t('place') : t('from')) + (myPos && svc !== 'food' ? ' · ' + t('myPos') : '');
  $('#jhint').textContent = T[lang].hint[svc] || '';
  $('#cpick').hidden = cstep !== 'pick'; $('#cform').hidden = cstep === 'pick';
  $('#cfsvc').innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICO[svc]}</svg>${esc(T[lang].svc[svc])}`;
  const onlyFrom = job && !ROUTED(svc), onlyTo = svc === 'food';
  if (onlyFrom) pinT = 'from'; else if (onlyTo) pinT = 'to';
  const pb = $$('.pickb'); pb[0].hidden = onlyTo; pb[1].hidden = onlyFrom;
  pb[0].textContent = myPos ? t('pickSet', t('nearP', nm($('#from').value))) : onlyFrom ? t('pickPlace') : t('pickFrom');
  pb[1].textContent = toPin ? t('pickSet', t('nearP', nm($('#to').value))) : t('pickTo');
  pb[0].classList.toggle('set', !!myPos); pb[1].classList.toggle('set', !!toPin);
  if (!mapHooked) { mapHooked = true; getMap('cmap').m.on('click', e => setPin(e.latlng.lat, e.latlng.lng)); }
  $('#cbiz').hidden = svc !== 'biz'; $('#cveh').hidden = !VEHQ(svc);
  const np = nearPros(q.a, S.s).filter(p => vehOk(p, { service: svc, nveh: VEHQ(svc) ? +$('#nveh').value : 0 })), n = np.length;
  const gst = !!(store && store.guest && store.anon); // visiteur sans compte : les chauffeurs ne lui sont pas lisibles, on n'affirme pas « aucun chauffeur »
  $('#cnear').hidden = gst; $('#cnear').innerHTML = `<span class="dot ${n ? 'on' : ''}"></span><span>${esc(n ? t('nearN', n, nm(q.from)) : t('nearNone'))}</span>`;
  $('#pdist').textContent = q.rt.km ? `${nm(q.from)} → ${nm(q.to)} · ${t('eta', kmf(q.rt.km), q.rt.min)}` : nm(q.from);
  $('#pdet').textContent = q.det; { const pt2 = job && !q.sub ? t('quote') : eur2(q.total), [a1, a2] = pt2.split(' · '); $('#ptot').innerHTML = esc(a1) + (a2 ? `<small>${esc(a2)}</small>` : ''); if (q.cdisc) $('#ptot').innerHTML += `<small class="cpnl">🏷️ −${esc(eur(q.cdisc))}</small>`; if (q.tip) $('#ptot').innerHTML += `<small class="cpnl">🙏 +${esc(eur(q.tip))}</small>`; }
  { const xo = $('#xopts'); if (xo) { xo.hidden = SV[svc].k !== 'now'; $('#xfor').hidden = !isRide(svc); const xt = $('#xtip'); if (xt) xt.hidden = !(isRide(svc) || svc === 'food'); } }
  { const tx = isRide(svc); $('#cform').classList.toggle('taxi', tx); $('#cform').classList.toggle('moto', isMoto(svc)); if (isMoto(svc) && !$('#cform .mtveh')) $('#cform .card.price .txveh').insertAdjacentHTML('afterend', TXMOTO); $('#ctrip').hidden = !tx; $('#ptico').hidden = !tx; $('#ptname').hidden = !tx;
    if (tx) { $('#ctstops').innerHTML = tstops.map((x, i) => `<div class="tstop"><button type="button" class="trow" data-trip="s${i}"><small>${esc(t('stopN', i + 1))}</small><b>${esc(nm(x.v))}</b></button><button type="button" class="stx" data-stx="${i}" aria-label="${esc(t('stopDel'))}">×</button></div>`).join('')
      + ((q.to !== q.from || toPin) && tstops.length < 3 ? `<button type="button" class="tadd" data-trip="s${tstops.length}">＋ ${esc(t('stopAdd'))}</button>` : '');
      $('#ctf').textContent = myPos ? t('nearP', nm(q.from)) : nm(q.from); const has = q.to !== q.from || toPin; $('#ctt').textContent = has ? (toPin ? t('nearP', nm(q.to)) : nm(q.to)) : t('tripWhere'); $('#ctt').classList.toggle('ph', !has);
      $('#ptname').textContent = isMoto(svc) ? motoT(lang, 'name') : t('taxiName'); if (q.rt.km) $('#pdist').textContent = isMoto(svc) ? motoT(lang, 'meta', kmf(q.rt.km), q.rt.min) : t('taxiSub', kmf(q.rt.km), q.rt.min);
      // taxi : durée, distance, places et chauffeurs proches en pastilles (le texte long reste pour les lecteurs d'écran)
      { const m = $('#txmeta'); if (m) m.innerHTML = (q.rt.km ? `<span>📏 ${esc(kmf(q.rt.km))}</span><span>⏱ ~${esc(String(q.rt.min))} ${esc(t('txMin'))}</span>` : '') + (isMoto(svc) ? `<span>⛑️ ${esc(motoT(lang, 'safe'))}</span>` + (gst ? '' : `<span class="${n ? 'on' : ''}">🏍️ ${esc(n ? motoT(lang, 'drv', n) : motoT(lang, 'none'))}</span>`) : `<span>👤 4</span>` + (gst ? '' : `<span class="${n ? 'on' : ''}">🚕 ${esc(n ? t('txDrv', n) : t('nearNone'))}</span>`)); }
      // options secondaires regroupées : remarque, code promo, pourboire, course programmée, pour une autre personne
      { const b = $('#txmore'), k = [($('#pnote') || {}).value, cpn, q.tip, ($('#schat') || {}).value, ($('#forn') || {}).value].filter(Boolean).length; b.hidden = false; $('#txmoren').textContent = k ? String(k) : ''; } }
    else { const m = $('#txmeta'); if (m) m.innerHTML = ''; $('#txmore').hidden = true; } }
  { const rc = $('#crecap'), fd = svc === 'food' && fstep === 'cart' && q.sub > 0; $('#cform .card.price').hidden = svc === 'food';
    if (rc) { rc.hidden = !fd; if (fd) { const fee = q.total - q.sub + (q.cdisc || 0) - (q.tip || 0), r = curResto(), row = (l, v, c) => `<div class="sumrow${c ? ' ' + c : ''}"><span>${l}</span><b>${v}</b></div>`;
      rc.innerHTML = `<b class="rct">${esc(t('rcT'))}</b>` + row(esc(t('rcItems')), eurH(q.sub + (q.cut || 0)))
        + (q.cut ? row('🏷️ ' + esc(t('promoL', r && r.promo ? r.promo.pct : '')), '−' + eurH(q.cut), 'promo') : '') + row(esc(t('fFee')), eurH(fee))
        + (q.cdisc ? row('🏷️ ' + esc(cpn ? cpn.code : ''), '−' + eurH(q.cdisc), 'promo') : '') + (q.tip ? row(esc(t('rcTip')), eurH(q.tip)) : '')
        + row(esc(t('rcTot')), eurH(q.total), 'tot'); } } }
  $('#csend').textContent = job ? t('publish') : isMoto(svc) ? motoT(lang, 'send') : isRide(svc) ? t('sendTaxi') : svc === 'food' ? t('rcSend') : t('send');
  { const need = Math.round((+q.total || 0) * 100), b = WAL.bal(), low = b < need || !(need > 0); if (payM === 'wallet' && low) payM = 'cash';
    $('#cpay').hidden = job && !q.sub;
    $('#cpay').innerHTML = `<b>${esc(t('payT'))}</b><div class="seg wide"><button type="button" data-pay="cash" aria-pressed="${payM === 'cash'}">${esc(t('payCash'))}</button><button type="button" data-pay="wallet" aria-pressed="${payM === 'wallet'}" ${low ? 'disabled' : ''}>${esc(t('payWal', '$' + (b / 100).toFixed(2)))}</button></div><p class="note">${esc(low && need > 0 ? t('payLow') : payM === 'wallet' ? t('payWalN') : '')}</p>`; }
  $('#csend').disabled = (svc === 'food' && !q.sub) || (!job && svc !== 'food' && q.from === q.to && !myPos && !toPin) || (job && !$('#jtitle').value.trim()) || (svc === 'biz' && !$('#bizn').value.trim());
  const lab = (p, id, gps) => ({ lat: p.lat, lon: p.lon, label: gps ? '📍 ' + nm(id) : nm(id) });
  draw(getMap('cmap'), { from: lab(q.a, q.from, myPos && svc !== 'food'), to: q.to !== q.from || (toPin && q.b === toPin) ? lab(q.b, q.to, q.b === toPin) : null, route: q.rt.line, dots: np.map(prosPos), fitPad: [50, 30, 30, 30] }, (pinFrozen ? viewKey : (viewKey = [svc, q.from, q.to, myPos && myPos.lat, q.rt.real].join('|'))));
  GH.nav();
}
const avImg = (src, name) => typeof src === 'string' && src.startsWith('data:image/') ? `<img class="av" src="${esc(src)}" alt="">` : `<span class="av" aria-hidden="true">${esc((name || '?').trim().charAt(0).toUpperCase())}</span>`;
// Speed Connect : appels et messages dans l'appli (config/connect : on = appels actifs, hidePh = numéros masqués entre utilisateurs)
let CXC = {}, CX = null;
const CXON = () => CXC.on === true;
// démarrer un appel : jamais de bouton qui ne fait rien (appels désactivés ou service pas prêt → message clair)
function cxStart(a) { if (!CX) { alert(t('cxNotReady')); return; } if (!CXON()) { CX.say(CX.U('off')); return; } CX.call(a); }
// Numéros de téléphone (appliqué aussi dans Firebase) : chauffeur ↔ client JAMAIS (Speed Connect seulement) ;
// le restaurant voit le numéro du client et du chauffeur ; le chauffeur et le client voient le numéro professionnel du restaurant.
const telOf = ph => String(ph || '').replace(/[^+0-9]/g, '');
const restoPh = o => { if (!o.rid || isSample(o.rid)) return ''; const r = restos.find(x => x.id === o.rid) || {}, b = o.bid && (r.branches || []).find(x => x.id === o.bid); return telOf((b && b.ph) || r.phone); };
// boutons « 📞 اتصال » et « 💬 مراسلة » vers une personne de la commande (w : c client, p chauffeur, r restaurant) ;
// tel : appel téléphonique direct, seulement là où il est permis (restaurant ↔ chauffeur, client → restaurant, restaurant → client)
const cxBtns = (o, w, who, tel) => { if (![0, 1, 2].includes(o.status)) return ''; const lbl = who ? ' · ' + who : ''; tel = telOf(tel);
  return `<div class="cxrow" data-cxw="${w}">${tel ? `<a class="cxbtn tel" data-tel="${w}" href="tel:${esc(tel)}">☎️ ${esc(tel)}</a>` : ''}${CXON() ? `<button type="button" class="cxbtn call" data-a="cxcall" data-id="${esc(o.id)}" data-w="${w}">📞 ${esc(t('cxCall'))}<small>${esc(lbl)}</small></button>` : ''}<button type="button" class="cxbtn msg" data-a="cxmsg" data-id="${esc(o.id)}" data-w="${w}">💬 ${esc(t('cxMsg'))}<small>${esc(lbl)}</small>${cxUnread(o, w) ? ' <i class="badge">●</i>' : ''}</button></div>`; };
// conversation de la commande avec la personne w, vue depuis mon rôle
function cxChat(o, w) {
  const me = o.cid === UID ? 'c' : o.pid === UID ? 'p' : 'r';
  if (me === 'c') return w === 'p' ? { pid: o.pid, r: 0, name: o.pname, av: o.pav } : { pid: o.rid, r: 'c', name: o.rname };
  if (me === 'p') return w === 'c' ? { pid: UID, r: 0, name: o.cname } : { pid: UID, r: 1, name: o.rname };
  return w === 'c' ? { pid: rid0(), r: 'c', name: o.cname } : { pid: o.pid, r: 1, name: o.pname };
}
const cxUnread = (o, w) => { try { const x = cxChat(o, w); return x.pid && CHAT.unread(o.id, x.pid, x.r); } catch (e) { return false; } };
Object.assign(T.fr, { cxSup: 'Speed Support', cxCall: 'Appeler', cxMsg: 'Écrire', chPhoto: 'Photo', chVoice: 'Message vocal', chLoc: 'Ma position', chTyping: 'écrit…', chClosed: 'Commande terminée : la conversation est fermée (historique conservé).', chBig: 'Fichier trop lourd.', chFail: 'Envoi impossible. Réessayez.', chMic: 'Autorisez le micro.', chNoLoc: 'Position indisponible.', cxWho: { c: 'Client', p: 'Chauffeur', r: 'Restaurant' }, cxNotReady: 'Appels pas encore prêts : rouvrez l’appli puis réessayez.' });
Object.assign(T.ar, { cxSup: 'دعم Speed', cxCall: 'اتصال', cxMsg: 'مراسلة', chPhoto: 'صورة', chVoice: 'رسالة صوتية', chLoc: 'موقعي', chTyping: 'عم يكتب…', chClosed: 'انتهى الطلب: المحادثة مغلقة (السجل محفوظ).', chBig: 'الملف كبير.', chFail: 'ما انبعتت. جرّب مرة تانية.', chMic: 'اسمح بالميكروفون.', chNoLoc: 'الموقع غير متاح.', cxWho: { c: 'الزبون', p: 'السائق', r: 'المطعم' }, cxNotReady: 'المكالمات مو جاهزة بعد: سكّر التطبيق وافتحه وجرّب مرة تانية.' });
Object.assign(T.en, { cxSup: 'Speed Support', cxCall: 'Call', cxMsg: 'Message', chPhoto: 'Photo', chVoice: 'Voice message', chLoc: 'My location', chTyping: 'typing…', chClosed: 'Order finished: the conversation is closed (history kept).', chBig: 'File too large.', chFail: 'Could not send. Try again.', chMic: 'Allow the microphone.', chNoLoc: 'Location unavailable.', cxWho: { c: 'Client', p: 'Driver', r: 'Restaurant' }, cxNotReady: 'Calls are not ready yet: reopen the app and try again.' });
const chatBtn = (oid, pid, r, label) => `<button data-a="chat" data-id="${esc(oid)}" data-p="${esc(pid)}"${r ? ' data-r="1"' : ''}>${esc(label || t('chat'))}${CHAT.unread(oid, pid, r) ? ' <span class="badge" aria-label="!">●</span>' : ''}</button>`;
const freeFor = o => { const A = pt(o, 'from'); return A ? nearFrom(nearFor(A), A, SV[o.service].s).filter(p => !p.busy && p.id !== o.cid && (!isMoto(o.service) || vehOk(p, o))).length : 0; };
const NO = () => noW(lang); // numéro de commande
// état d'une commande : un seul calcul partout (badge, étapes, historique). Repas : mêmes étapes que la barre ; taxi : termes du taxi.
const stText = o => { const L = T[lang] || T.ar; const c = stateText(o, lang, t('cancelled')); if (c !== null) return c; // mêmes mots que Speed Admin et Support
  return ((SV[o.service]?.k || 'now') === 'job' ? L.stJob : L.stNow)[o.status] || ''; };
function stHtml(o) { return `<span class="st ${o.status === -1 ? 's9' : 's' + o.status}">${esc(stText(o))}</span>`; }
// barre d'avancement ; pour un repas elle suit aussi le restaurant : reçue → préparation → prête → en route → livrée
const steps = o => { if (o.status < 0) return '';
  if (o.service === 'food' && o.rid) { const n = foodN(o), L = t('fsteps');
    return `<div class="steps s5">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= n ? 'on' : ''}${i === n && o.status < 3 ? ' cur' : ''}"></i>`).join('')}</div><div class="stepl">${L.map((x, i) => `<span class="${i + 1 === n ? 'on' : ''}">${esc(x)}</span>`).join('')}</div>`; }
  return `<div class="steps">${[0, 1, 2, 3].map(i => `<i class="${i <= o.status ? 'on' : ''}${i === o.status && o.status < 3 ? ' cur' : ''}"></i>`).join('')}</div>`; };
const where = o => o.to && (o.to !== o.from || o.toPos) ? `${esc(placeLabel(o, 'from'))} → ${(o.stops || []).map(x => esc(nm(x.v)) + ' → ').join('')}${esc(placeLabel(o, 'to'))}` : esc(placeLabel(o, 'from'));
const isSample = rid => SAMPLES.some(r => r.id === rid);
let SUP = {};
function renderAcc() {
  const h = store && !store.anon && store.email ? `<b>${esc(t('accT'))}</b><span class="note">${esc(t('accAs', idShow(store.email)))}</span>${CTR && CTR.has() ? `<button type="button" data-ctr="open">📄 ${esc(CTR.label())}</button>` : ''}<button type="button" data-acc-out>${esc(t('accOut'))}</button>` : '';
  $$('[data-acc]').forEach(x => { x.innerHTML = h; x.hidden = !h; });
}
function renderSupport() {
  renderAcc();
  const h = supInline();
  $$('[data-sup]').forEach(x => { x.innerHTML = h; });
  $$('[data-sc]').forEach(i => { if (document.activeElement !== i) i.value = SUP[i.dataset.sc] || ''; });
  const qv = $('#scqrv'); if (qv) qv.innerHTML = SUP.qr ? `<img src="${esc(SUP.qr)}" alt="QR" class="scqr">` : '';
}
function supInline() {
  const d = s => String(s || '').replace(/[^\d+]/g, ''), wa = d(SUP.wa).replace(/^\+/, '').replace(/^00/, '');
  const b = [SUP.ph ? `<a class="btn gold" href="tel:${esc(d(SUP.ph))}">📞 ${esc(t('supCall'))} · ${esc(SUP.ph)}</a>` : '',
    wa ? `<a class="btn light" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">WhatsApp</a>` : '',
    SUP.em ? `<a class="btn ghost" href="mailto:${esc(SUP.em)}">✉ ${esc(SUP.em)}</a>` : ''].join('');
  return (b || `<span class="note">${esc(t('supSoon'))}</span>`) + (SUP.hr ? `<span class="note suphr">${esc(SUP.hr)}</span>` : '');
}
// frais et délai affichés sur les cartes des restaurants : mêmes formules qu'avant, partagées avec l'accueil (aucun calcul changé)
const foodDest = () => toPin || P[$('#to').value] || P['soueida-centre'];
const foodKm = (r, d) => { const dest = d || foodDest(); return haversine(P[r.at] || dest, dest) * 1.3; };
const foodFee = (r, d) => cfg.fb + cfg.fk * foodKm(r, d), foodEta = (r, d) => { const m = 15 + (r.busy || 0) + Math.round(foodKm(r, d) * 2); return `${m}–${m + 10} ${lang === 'ar' ? 'د' : 'min'}`; };
const homeDest = () => (acct && acct.client && P[acct.client.vil]) || foodDest();
function renderFood(q) {
  const tov = $('#to').value;
  const fee = r => foodFee(r), eta = r => foodEta(r);
  const cuiN = k => (T[lang].cui || T.fr.cui)[k] || '';
  let h = '';
  if (fstep === 'list') {
    const nq = norm(fq), list = restoCards().filter(r => (fcat === 'all' || (fcat === 'fav' ? favR().includes(r.id) : r.cui === fcat)) && (!nq || norm(r.name).includes(nq) || r.menu.some(m => norm(m.n).includes(nq))));
    const x = { fee, eta, closed: t('fClosed'), ex: t('fEx'), busy: t('busyB'), pmin: x => t('promoMin', eur(x.promo.min)) };
    const cats = ['all', ...(favR().length ? ['fav'] : []), ...Object.keys(CUIS)].map(k => [k, k === 'all' ? t('fAll') : k === 'fav' ? t('favN') : cuiN(k)]);
    h = GH.foodList(list, { cats, cur: fcat, x, near: t('fNear'), empty: t('fEmpty') });
  } else {
    const r = curResto(); if (!r) { fstep = 'list'; return renderFood(q); }
    const CL = cartLines(r), n = CL.reduce((a, l) => a + l.q, 0);
    const lineRow = l => `<div class="mitem">${mImg(l.m) || `<span class="gph" aria-hidden="true">${CUIS[r.cui] || '🍽️'}</span>`}<div><b>${ING.itemHtml({ n: l.bn, bn: l.bn, no: l.no, ad: l.ad })}</b><span class="mp">${esc(eur(l.unit))}</span></div><div class="qty"><button type="button" data-q="${esc(l.k)}" data-d="-1" aria-label="−">−</button><b>${l.q}</b><button type="button" data-q="${esc(l.k)}" data-d="1" aria-label="+">+</button></div></div>`;
    const pic = m => mImg(m) || `<span class="gph" aria-hidden="true">${CUIS[r.cui] || '🍽️'}</span>`;
    const row = m => { const k = r.id + ':' + m.id, c = hasOpt(m) ? CL.filter(l => l.m.id === m.id).reduce((a, l) => a + l.q, 0) : cart[k] || 0;
      if (hasOpt(m)) return `<div class="mitem">${pic(m)}<div><b>${esc(m.n)}</b>${(m.combo || []).length ? `<small class="mcmb">🍱 ${esc(t('comboIn'))} : ${esc(m.combo.join(' + '))}</small>` : ''}<span class="mp">${esc(eur(m.p))}<small> · ${esc(t('optHas'))}</small></span></div>${c ? `<b class="optc">×${c}</b>` : ''}<button type="button" class="madd" data-opt="${esc(m.id)}" aria-label="+">+</button></div>`;
      return `<div class="mitem">${pic(m)}<div><b>${esc(m.n)}</b>${(m.combo || []).length ? `<small class="mcmb">🍱 ${esc(t('comboIn'))} : ${esc(m.combo.join(' + '))}</small>` : ''}<span class="mp">${esc(eur(m.p))}</span></div>${c ? `<div class="qty"><button type="button" data-q="${esc(k)}" data-d="-1" aria-label="−">−</button><b>${c}</b><button type="button" data-q="${esc(k)}" data-d="1" aria-label="+">+</button></div>` : `<button type="button" class="madd" data-q="${esc(k)}" data-d="1" aria-label="+">+</button>`}</div>`; };
    if (fstep === 'menu') {
      if (!n && fstep === 'cart') fstep = 'menu';
      const fv = favR().includes(r.id);
      h = `<div class="rtop">${GH.heroCover(r)}<div class="rhead"><h2>${esc(r.name)}${r.sample ? '' : ` <button type="button" class="favb${fv ? ' on' : ''}" data-a="fav" data-id="${esc(r.id)}" aria-pressed="${fv}" aria-label="${esc(t('favL'))}">${fv ? '♥' : '♡'}</button>`}</h2><div class="note">${esc(cuiN(r.cui))} · ${esc(short(r.at))}</div></div></div>${GH.facts(eta(r), eur(fee(r)), r)}
      <div class="mlist mgrid">${byCat(r.menu).map(([c, L]) => (c ? `<h3 class="mcat">${esc(c)}</h3>` : '') + L.map(row).join('')).join('')}</div>${n ? `<button type="button" class="cartbar" data-fc>${esc(t('fCart', t('fItems', n), eur2(q.sub)))}</button>` : ''}`;
    } else {
      if (!n) { fstep = 'menu'; return renderFood(q); }
      h = `<div class="mlist mcart">${CL.map(lineRow).join('')}<button type="button" class="gmoreb" data-fm>${GH.svgI('plus')}<span>${esc(GH.U('more'))}</span></button></div>
      
      ${r.minOrd && q.sub + q.cut < r.minOrd ? `<p class="err minord">${esc(t('minOrdE', eur(r.minOrd)))}</p>` : ''}
      <label class="rnotel"><span>⚠️ ${esc(t('rnoteL'))}</span><textarea id="rnote" maxlength="200" rows="2" placeholder="${esc(t('rnotePh'))}"></textarea><small class="note">${esc(t('rnoteS'))}</small></label><h3 class="fh3">${esc(t('fWhere'))}</h3>`;
    }
  }
  setKeep($('#fui'), GH.steps(fstep === 'list' ? 1 : fstep === 'menu' ? 2 : 3) + h);
}
// ---- Accueil de l'appli client : coloré et joyeux ----
const EMO = { moto: '🏍️', plumb: '🚰', elec: '💡', paint: '🎨', ac: '❄️', taxi: '🚕', food: '🍔', parcel: '📦', move: '🚚', handy: '🔨', clean: '🧽', garden: '🌿', biz: '🏢', mech: '🔧', other: '✨' };
const SVG_BG = { moto: 'linear-gradient(135deg,#38bdf8,#0369a1)', plumb: 'linear-gradient(135deg,#a5f3fc,#06b6d4)', elec: 'linear-gradient(135deg,#fef08a,#facc15)', paint: 'linear-gradient(135deg,#f5d0fe,#c084fc)', ac: 'linear-gradient(135deg,#bae6fd,#38bdf8)', taxi: 'linear-gradient(135deg,#ffd54a,#f5a400)', food: 'linear-gradient(135deg,#ff8a65,#ff3d6e)', parcel: 'linear-gradient(135deg,#ffe0a3,#f7c46c)', move: 'linear-gradient(135deg,#a5d8ff,#4dabf7)', handy: 'linear-gradient(135deg,#ffc9c9,#ff8787)', clean: 'linear-gradient(135deg,#c3fae8,#38d9a9)', garden: 'linear-gradient(135deg,#d8f5a2,#82c91e)', biz: 'linear-gradient(135deg,#d0bfff,#845ef7)', mech: 'linear-gradient(135deg,#dee2e6,#868e96)', other: 'linear-gradient(135deg,#fcc2d7,#f06595)' };
Object.assign(T.fr, { hHi: n => n ? `Salut ${n} 👋` : 'Salut 👋', hWhere: 'Où allez-vous ?', hTaxiS: 'Prix affiché avant de partir', hFoodS: 'Vos restos préférés, livrés chauds', hMore: 'Tout ce dont vous avez besoin', hPromo: '⚡ Rapide, local et sûr : des chauffeurs vérifiés partout à Soueïda.' });
Object.assign(T.ar, { hHi: n => n ? `أهلاً ${n} 👋` : 'أهلاً 👋', hWhere: 'إلى أين؟', hTaxiS: 'السعر يظهر قبل الانطلاق', hFoodS: 'مطاعمك المفضّلة، توصيل ساخن', hMore: 'كل ما تحتاجه', hPromo: '⚡ سريع، محلي وآمن: سائقون موثّقون في كل السويداء.' });
Object.assign(T.en, { hHi: n => n ? `Hi ${n} 👋` : 'Hi 👋', hWhere: 'Where to?', hTaxiS: 'Price shown before you go', hFoodS: 'Your favourite food, delivered hot', hMore: 'Everything you need', hPromo: '⚡ Fast, local and safe: verified drivers all over Sweida.' });
// bannières de l'équipe marketing (collection banners, seulement celles en ligne : une seule écoute, 10 au plus)
let BAN = [], banW = false, CATON = false; // CATON : catalogue public de Cloudflare (restaurants, bannières) au lieu d'écoutes Firebase
function banHtml() {
  if (!banW && store) { banW = true; if (!CATON) store.watch('banners', [['on', '==', true]], d => { BAN = d || []; if (view() === 'client') renderHome(); }, 10); }
  const now = Date.now(), city = ($('#from') && $('#from').value) || (acct && acct.client && acct.client.vil) || '';
  const L = BAN.filter(b => (!b.from || b.from <= now) && (!b.to || b.to >= now) && (!b.city || b.city === city)).slice(0, 5);
  return L.length ? `<div class="cban">${L.map(b => `<button type="button" class="cbn ${esc(b.col || 'cyan')}" ${b.svc && SV[b.svc] ? `data-s="${esc(b.svc)}"` : ''}><b>${esc(b.title)}</b>${b.txt ? `<span>${esc(b.txt)}</span>` : ''}</button>`).join('')}</div>` : '';
}
function renderHome() { GH.home(); }
function info(o, noNo) {
  const x = [];
  if (o.no && !noNo) x.push('<b>' + esc(t('orderNo', o.no)) + '</b>');
  if (o.appt) x.push('📅 ' + esc(t('spAppt')) + ' : <b>' + esc(new Date(o.appt).toLocaleString(LOC[lang], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) + '</b>');
  if (o.biz && o.biz.n) x.push('🏢 ' + esc(o.biz.n) + (o.biz.sec != null ? ' (' + esc(t('bizSecs')[o.biz.sec] || '') + ')' : ''));
  if (o.nveh) x.push(esc(t('nvehs')[o.nveh] || ''));
  if (o.kg) x.push(esc(o.kg + ' kg'));
  if (o.note) x.push('📍 ' + esc(o.note));
  return x.length ? `<div class="note">${x.join(' · ')}</div>` : '';
}
// noNo : le numéro de commande est déjà dans l'en-tête de la carte (pas de doublon)
function items(o, noNo) { if (!o.items || !o.items.length) return info(o, noNo); return info(o, noNo) + _items(o); }
function _items(o) { return `<div class="note">${o.rname ? '<b>' + esc(o.rname) + '</b> · ' : ''}${o.items.map(i => { if (i.n != null) return esc(i.q + '× ' + i.n); const r = SAMPLES.find(r => r.id === i.r); if (!r) return ''; return i.m == null ? esc(L_(r.n)) : esc(i.q + '× ' + L_(r.m[i.m][0])); }).join(', ')}</div>`; }
const rstLine = o => o.service === 'food' && o.rstatus && o.status >= 0 && o.status < 2 ? `<div class="note"><b>${esc(T[lang].rst[o.rstatus] || '')}</b>${o.rstatus === 'accepted' && o.prep ? ' · ' + esc(t('readyIn', readyLeft(o))) : ''}</div>` : '';
const sname = o => T[lang].svc[o.service] || '';
// code de livraison à 4 chiffres : le client le donne au chauffeur à la remise (le chauffeur ne peut pas le lire)
const DC = {}, dcAsk = new Set();
const needCode = o => !isRide(o.service) && o.src !== 'store'; // commande téléphone du restaurant : le client n'a pas l'appli, donc pas de code
function dcodeLine(o) {
  if (!needCode(o) || o.status < 0 || o.status > 2) return '';
  if (!DC[o.id]) { const l = ls.get('osgo-dc-' + o.id); if (l) DC[o.id] = l; else if (!dcAsk.has(o.id) && store) { dcAsk.add(o.id); store.get('dcodes', o.id).then(d => { if (d && d.c) { DC[o.id] = d.c; render(); } }).catch(() => {}); } }
  return DC[o.id] ? `<div class="dcode"><span>🔑 ${esc(t('dcT'))}</span><div class="dcd">${String(DC[o.id]).split('').map(d => `<b>${esc(d)}</b>`).join('')}</div><small>${esc(t('dcS'))}</small></div>` : '';
}
// ---- Commande accompagnée par Speed Support : l'employé la prépare, le client la vérifie et la confirme lui-même ----
let ASL = [], ASSIST = null, asStop = null;
function assistCard() {
  const box = $('#cassist'); if (!box) return;
  if (!asStop && store && !store.anon && !store.isAdmin && UID) asStop = store.watch('assist', [['uid', '==', UID]], d => { ASL = (d || []).filter(x => x.st === 'sent' || x.st === 'opened').sort((a, b) => b.at - a.at); assistCard(); });
  const x = ASL.find(y => !ASSIST || y.id !== ASSIST.id); if (!x) { box.innerHTML = ''; return; }
  const what = x.svc === 'food' ? `${x.rname || ''} · ${(x.items || []).map(i => i.q + '× ' + i.n).join('، ')}` : `${nm(x.from)} → ${nm(x.to)}`;
  box.innerHTML = `<div class="card asscard"><b>🙋 ${esc(t('asT', x.byName || 'Speed'))}</b><p>${esc((T[lang].svc || T.fr.svc)[x.svc] || x.svc)} · ${esc(what)}</p>${x.note ? `<p class="note">📍 ${esc(x.note)}</p>` : ''}<p class="note">${esc(t('asS'))}</p>
    <div class="acts"><button class="pri gbig" data-a="asopen" data-id="${esc(x.id)}">${esc(t('asOpen'))}</button><button class="gbig ghost" data-a="asno" data-id="${esc(x.id)}">${esc(t('asNo'))}</button></div></div>`;
}
Object.assign(T.fr, { rcT: 'Récapitulatif de la commande', rcItems: 'Articles', rcTip: 'Pourboire du chauffeur', rcTot: 'Total à payer', rcSend: 'Confirmer la commande' });
Object.assign(T.ar, { rcT: 'ملخص الطلب', rcItems: 'سعر الأطباق', rcTip: 'إكرامية السائق', rcTot: 'المجموع الكلي', rcSend: 'تأكيد الطلب' });
Object.assign(T.en, { rcT: 'Order summary', rcItems: 'Items', rcTip: 'Driver tip', rcTot: 'Total to pay', rcSend: 'Confirm order' });
Object.assign(T.fr, { asT: n => `${n}, de l’équipe Speed, a préparé une commande pour vous`, asS: 'Vérifiez-la et le prix total : elle n’est envoyée que si vous confirmez.', asOpen: 'Voir et confirmer', asNo: 'Non merci', asRev: 'Vérifiez la commande et le prix total, puis touchez Confirmer.' });
Object.assign(T.ar, { asT: n => `${n} من فريق Speed جهّزلك طلب`, asS: 'راجعه وشوف السعر الكامل: ما بينبعت إلا إذا أكّدت إنت.', asOpen: 'شوف الطلب وأكّد', asNo: 'لا شكراً', asRev: 'راجع الطلب والسعر الكامل، وإذا كل شي تمام اضغط تأكيد.' });
Object.assign(T.en, { asT: n => `${n} from the Speed team prepared an order for you`, asS: 'Check it and the total price: it is only sent if you confirm.', asOpen: 'See and confirm', asNo: 'No thanks', asRev: 'Check the order and the total price, then tap Confirm.' });
// « التواصل مع الدعم » dans chaque commande : conversation interne ouverte avec le numéro et les infos de la commande
const supBtn = o => `<button type="button" class="supo" data-a="supo" data-id="${esc(o.id)}">💬 ${esc(t('supO'))}<i class="supn">${LC && LC.unreadFor(o.id) || ''}</i></button>`;
// pastilles « non lu » sur les boutons « التواصل مع الدعم » de chaque commande
function supBadges() { if (!LC) return; $$('[data-a="supo"]').forEach(b => { let x = b.querySelector('.supn'); if (!x) { x = document.createElement('i'); x.className = 'supn'; b.appendChild(x); } const n = LC.unreadFor(b.dataset.id); x.textContent = n ? String(n) : ''; }); }
// en-tête de la conversation : la commande concernée (numéro, service, état, total, date)
function supOrd(oid) {
  const o = orders.find(x => x.id === oid); if (!o) return null; const k = SV[o.service]?.k || 'now';
  const what = o.service === 'food' ? [o.rname, (o.items || []).slice(0, 3).map(i => (i.q || 1) + '× ' + i.n).join('، ')].filter(Boolean).join(' · ') : [placeLabel(o, 'from'), o.to && o.to !== o.from ? placeLabel(o, 'to') : ''].filter(Boolean).join(' → ');
  return { no: o.no || '', svc: sname(o), what, st: stText(o), total: o.total ? eur(o.total) : '', when: new Date(o.createdAt || 0).toLocaleString(LOC[lang] || lang, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) };
}
Object.assign(T.fr, { rPrepCh: 'Modifier le temps :', rPrepAvg: m => `Votre temps réel moyen : ${m} min` }); Object.assign(T.ar, { rPrepCh: 'تعديل الوقت:', rPrepAvg: m => `متوسط وقت التحضير الفعلي عندك: ${m} د` }); Object.assign(T.en, { rPrepCh: 'Change time:', rPrepAvg: m => `Your real average: ${m} min` });
Object.assign(T.fr, { supO: 'Contacter le support' }); Object.assign(T.ar, { supO: 'التواصل مع الدعم' }); Object.assign(T.en, { supO: 'Contact support' });
function renderClient() {
  renderDelCard(); assistCard(); GH.observe(); GH.offers(); GH.nav();
  { const c = $('#canon'); if (c) c.hidden = !(store && store.anon && !store.isAdmin); }
  fillRestoSel(); renderMenu(); renderClientForm();
  walBox('#cwal', WAL.card(), WAL.key('c' + lang));
  { const w = $('#cwal .wtop b'); if (w && !w.querySelector('.usd')) { const [x, y] = w.textContent.split(' · '); if (y) w.innerHTML = `${esc(x)}<small class="usd">${esc(y)}</small>`; } } // livres d'abord, dollars en plus petit
  const mine = orders.filter(o => o.cid === UID), OT = ordTools('go', mine, CATS.go, lang);
  // « Mes commandes » : onglets par état (avec leur nombre), recherche par numéro, filtre par service ; actives d'abord
  { const el = $('#cmtools'); if (el) setKeep(el, mine.length ? OT.html : ''); }
  setKeep($('#cmine'), OT.items.length ? OT.items.map(o => {
    const S = SV[o.service] || {}, offs = offers.filter(f => f.oid === o.id); let x = '';
    if (S.k === 'job' && o.status === 0) x = offs.length ? `<div style="font-weight:700">${esc(t('offersN', offs.length))}</div>` + offs.map(f => `<div class="card" style="background:var(--bg)"><div class="who">${avImg(f.pav, f.pname)}<div><b>${esc(f.pname)}</b>${f.pro ? ' <span class="spbadge">Speed Pro ✓</span>' : ''}<div class="note">${f.plat != null ? esc(t('away', kmf(haversine({ lat: f.plat, lon: f.plon }, pt(o, 'from'))))) + ' · ' : ''}${esc(f.prate || t('newPro'))}</div></div><b>${eur(f.price)}</b></div>${f.msg ? `<div class="note">${esc(f.msg)}</div>` : ''}${f.when ? `<div class="note">📅 ${esc(t('spWhen'))} : <b>${esc(new Date(f.when).toLocaleString(LOC[lang], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</b></div>` : ''}<div class="acts"><button class="pri" data-a="choose" data-id="${esc(o.id)}" data-f="${esc(f.id)}">${esc(t('choose', eur(f.price)))}</button>${chatBtn(o.id, f.pid)}</div>${f.counter ? `<div class="note nego">${esc(t('negoWait', eur(f.counter)))}</div>` : `<details class="nego"><summary>${esc(t('negoBtn'))}</summary><div class="row"><input type="number" min="1" inputmode="decimal" id="nc-${esc(f.id)}" placeholder="${esc(t('negoPh'))} (${esc(sym())})"><button data-a="counter" data-f="${esc(f.id)}">${esc(t('negoSend'))}</button></div></details>`}</div>`).join('') : `<div class="note">${esc(t('waitingOffers'))}</div>`;
    if (S.k === 'now' && o.status === 0 && !(o.service === 'food' && o.rstatus && !['accepted', 'ready'].includes(o.rstatus))) x = (o.disp && o.disp.until > Date.now()) || freeFor(o) ? `<div class="note"><span class="dot on" style="display:inline-block"></span> ${esc(t('searching'))}</div>` : `<div class="note">${esc(t('noneFree'))}</div>${(o.tried || []).length ? `<button data-a="retry" data-id="${esc(o.id)}">${esc(t('retry'))}</button>` : ''}`;
    const live = o.pid && o.status >= 1 && o.status <= 2;
    const vc = vcardOf(o);
    const pro = vc ? `<div class="who">${avImg(vc.av || '', vc.name)}<div><span class="note">${esc(t(isRide(o.service) ? 'drvTaxi' : o.service === 'food' ? 'drvFood' : 'provider'))} · <span class="vok">✓ ${esc(t('txVer'))}</span></span><br><b>${esc(vc.name)}</b><div class="note">${esc(vcLine(vc))}${vc.plate ? ` <span class="plate" title="${esc(t('txPlate'))}">${esc(vc.plate)}</span>` : ''}</div></div></div>${live ? cxBtns(o, 'p', t('cxWho').p) : ''}` : o.pname ? `<div class="who">${avImg(o.pav, o.pname)}<div><span class="note">${esc(t(isRide(o.service) ? 'drvTaxi' : o.service === 'food' ? 'drvFood' : 'provider'))}</span><br><b>${esc(o.pname)}</b><div class="note">${o.pveh !== '' && o.pveh != null ? esc(T[lang].vehs[+o.pveh] ?? '') : ''}</div></div></div>${live ? cxBtns(o, 'p', t('cxWho').p) : ''}` : '';
    const rrate = o.status === 3 && o.service === 'food' && o.rid && !isSample(o.rid) ? `<div class="rateb"><b>${esc(t('rrateQ', o.rname || ''))}</b><div class="stars">${[1, 2, 3, 4, 5].map(i => `<button data-a="rrate" data-id="${esc(o.id)}" data-r="${i}" class="${i <= (o.rrate || 0) ? 'on' : ''}" aria-label="${i}">★</button>`).join('')}</div>${o.rrate && !o.rrev ? `<div class="row"><input data-rrv="${esc(o.id)}" maxlength="200" placeholder="${esc(t('rrevPh'))}"><button data-a="rrev" data-id="${esc(o.id)}">${esc(t('revSend'))}</button></div>` : o.rrev ? `<p class="note">✓ ${esc(t('revSent'))}</p>` : ''}</div>` : '';
    const rate = o.status === 3 && o.pid ? `<div class="rateb"><b>${esc(t('rateQ'))}</b><div class="stars" aria-label="${esc(t('rate'))}">${[1, 2, 3, 4, 5].map(i => `<button data-a="rate" data-id="${esc(o.id)}" data-r="${i}" class="${i <= (o.rating || 0) ? 'on' : ''}" aria-label="${i}">★</button>`).join('')}</div>
      ${o.rating ? (o.rev ? `<p class="note">✓ ${esc(t('revSent'))}</p>` : `<textarea id="rev-${esc(o.id)}" data-rev="${esc(o.id)}" maxlength="300" rows="2" placeholder="${esc(t('revPh'))}"></textarea><button data-a="rev" data-id="${esc(o.id)}">${esc(t('revSend'))}</button><p class="note">${esc(t('revPriv'))}</p>`) : ''}</div>` : '';
    const rjx = o.rstatus === 'rejected' && o.rreason ? `<p class="note err">🍽️ ${esc(t('rrShow', o.rname || '', o.rreason === 'other' && o.rrtxt ? o.rrtxt : t('rr_' + o.rreason)))}</p>` : '';
    const again = rjx + (o.status === 3 || o.status === -1 ? `<div class="acts"><button data-a="again" data-id="${esc(o.id)}">↻ ${esc(t('againB'))}</button></div>` : '');
    const sos = [1, 2].includes(o.status) && o.pid ? `${isRide(o.service) && o.paid !== 'wallet' && (o.dchg || 0) < 5 ? `<button class="shareb" data-a="dchg" data-id="${esc(o.id)}">📍 ${esc(t('dchgB'))}</button>` : ''}${o.wfee ? '' : ''}${isRide(o.service) ? `<button class="shareb" data-a="tshare" data-id="${esc(o.id)}">📡 ${esc(t('shT'))}</button>` : ''}` : '';
    const can = o.status === 0 ? `<div class="acts"><button data-a="cancel" data-id="${esc(o.id)}">${esc(t('cancel'))}</button></div>`
      : [1, 2].includes(o.status) ? `<div class="nocan"><p class="note">${esc(t('noCancel'))}</p>${sos}</div>` : again;
    const txc = isRide(o.service) && o.status >= 0 && o.status < 3 ? `<div class="txcar">${isMoto(o.service) ? TXMOTO : TXCAR}</div>` : '', txs = isRide(o.service) && o.status >= 0 ? `<div class="txstl">${T[lang].stTaxi.map((x, i) => `<span class="${i === o.status ? 'on' : i < o.status ? 'ok' : ''}">${esc(x)}</span>`).join('')}</div>` : '', txd = isRide(o.service) && o.status === 3 ? `<div class="txdone"><b>${esc(t('txSum'))}</b><span>${where(o)}</span><span>${o.total ? eur(o.total) : ''}${o.paid ? ' · ' + esc(o.paid === 'wallet' ? '💳 Speed' : t('payCash')) : ''}</span></div>` : '';
    return `<div class="card ocard os${o.status}${isRide(o.service) ? ' tx' : ''}"><div class="oh"><span>${esc(sname(o))}${o.title ? ' · ' + esc(o.title) : ''}${o.no ? ` <small class="ono">${NO()} <bdi dir="ltr">${esc(o.no)}</bdi></small>` : ''}</span>${stHtml(o)}</div><div>${where(o)} · <b>${o.total ? eur(o.total) : esc(t('quote'))}</b>${o.date ? ' · ' + esc(fd(o.date)) : ''}</div>${o.sched ? `<div class="note schl">⏰ ${esc(t('schOn', new Date(o.sched).toLocaleString(lang === 'ar' ? 'ar-SY' : lang, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })))}</div>` : ''}${dcodeLine(o)}${items(o, true)}${rstLine(o)}${txc}${pro}${o.rid && !isSample(o.rid) && o.service === 'food' ? cxBtns(o, 'r', t('cxWho').r, restoPh(o)) : ''}${steps(o)}${txs}${txd}${WAL.orderLine(o)}${x}${rate}${can}${supBtn(o)}</div>`;
  }).join('') : `<div class="empty">${esc(mine.length ? OT.empty : t('noReq'))}</div>`);
  // Suivi en direct du chauffeur sur la commande active
  const act = mine.find(o => (o.status === 1 || o.status === 2) && o.pid);
  // écoutes de position terminées (course finie) : on les ferme ; le partage de position s'arrête avec la course
  Object.keys(DRVW).forEach(k => { if (!act || act.pid !== k) { try { DRVW[k](); } catch (e) {} try { DRVL['w' + k] && DRVL['w' + k](); } catch (e) {} delete DRVW[k]; delete DRV[k]; delete DRVL[k]; delete DRVL['w' + k]; } });
  if (!act && TRK) { TRK.stop(); TRK = null; }
  $('#ctrackw').hidden = !act;
  if (act && $('#c-list').classList.contains('on')) {
    const dp0 = DRV[act.pid] && DRV[act.pid].lat != null ? DRV[act.pid] : null; if (dp0) { const h = DRVP[act.pid] || (DRVP[act.pid] = {}); if (!h.b || h.b.at !== +dp0.at) { h.a = h.b; h.b = { lat: dp0.lat, lon: dp0.lon, at: +dp0.at || 0 }; h.off = Math.min(h.off ?? Infinity, Date.now() - h.b.at); } }
    // entre deux envois : même estimation que le chauffeur (horloges différentes : décalage mesuré à la réception)
    const est = dp0 && DRVP[act.pid].a ? predict(DRVP[act.pid].a, DRVP[act.pid].b, Date.now() - (DRVP[act.pid].off || 0)) : null;
    const dp = est ? { ...dp0, ...est } : DRV[act.pid] && DRV[act.pid].lat != null ? DRV[act.pid] : DRVL[act.pid] && DRVL[act.pid].lat != null ? DRVL[act.pid] : null, car = dp && dp.lat != null && inZone(dp) ? { lat: dp.lat, lon: dp.lon, veh: +(act.pveh ?? dp.veh ?? 0) || 0, hd: +dp.hd || 0, at: +dp.at || +dp.gpsAt || 0 } : null;
    // position en direct (lisible seulement pendant la course) ; si elle n'est pas encore partagée, on réessaie toutes les 8 s
    // position précise pas encore partagée (ou chauffeur sans GPS) : position approchée (≈ 400 m) en attendant, signalée comme telle
    if (!DRVW[act.pid] && !document.hidden) { const k = act.pid, near = () => { if (!DRVL['w' + k]) DRVL['w' + k] = store.watchDoc('pros', k, d => { DRVL[k] = d; renderClient(); }); }; const w = store.watchDoc('pos', k, d => { DRV[k] = d; if (!d || d.lat == null) near(); renderClient(); }, () => { near(); setTimeout(() => { if (DRVW[k] === w) { delete DRVW[k]; renderClient(); } }, 8000); }); DRVW[k] = w; }
    const food = act.service === 'food' && act.rid, A = pt(act, 'from'), B = pt(act, 'to') || A, ns = act.status === 2 ? nextStop(act) : -1, target = act.status === 1 ? A : ns >= 0 ? stopPt(act.stops[ns], ns) : B;
    if (!TRK) { TRK = tracker(getMap('ctrack')); window.__speedTrk = TRK; }
    const r = target ? TRK.update({ padB: isRide(act.service) ? 150 : 46, id: act.id, phase: act.status === 1 ? 'pick' : 'drop', car, target, rest: food ? { ...A, label: '🍴 ' + (act.rname || A.label || '') } : act.status === 1 ? { ...A, label: A.s || A.label } : null, dest: act.to !== act.from || act.toPos ? { ...B, label: '🏠 ' + (B.s || B.label || '') } : null }, renderClient) : {};
    // état, distance restante et arrivée estimée (sur l'itinéraire réel)
    const age = car && car.at ? Date.now() - car.at : 0, st = act.status === 1 ? (food ? t('trkS1f', act.rname || '') : t('trkS1')) : isRide(act.service) ? t('trkS2t') : t('trkS2');
    let info = st;
    if (car && r.km != null) {
      const m1 = act.status === 1 && food ? Math.max(r.min, readyLeft(act) || 0) : r.min, m2 = act.status === 1 && B !== A && act.to !== act.from ? (route(A, B, renderClient).min || 0) + 2 : 0;
      info += ' · ' + t('trkKm', kmf(r.km)) + ' · ' + (act.status === 1 && m2 ? (food ? t('trkPick', act.rname || '', Math.round(m1)) : t('trkPickT', Math.round(m1))) + ' · ' + t('trkYou', Math.round(m1 + m2)) : t('trkYou', Math.round(m1)));
    } else if (!car) info += ' · ' + t('trkNoPos');
    // commande groupée : information simple, sans jamais rien dire de l'autre client
    if (act.stack || act.grp) info += ' · ' + t('trkBatch');
    if (car && age > 45000) info += ' · ' + t('trkLost', Math.max(1, Math.round(age / 60000)));
    if (typeof navigator !== 'undefined' && navigator.onLine === false) info += ' · ' + t('trkOff');
    if (act.wa) info = t('cWait', waitMin(act.wa), WFREE()) + (WRATE(act) ? ' · ' + t('wRate', eur(WRATE(act))) : '');
    else if (ns >= 0) info += ' · ' + t('stopN', ns + 1) + ' : ' + nm(act.stops[ns].v);
    $('#ctrackinfo').textContent = info;
    { const e = $('#ctrketa'); if (e) e.textContent = car && r.min != null && !act.wa ? `${Math.max(1, Math.round(r.min))} ${t('txMin')}` : ''; }
    $('#ctrackw').classList.toggle('tx', isRide(act.service));
    { const e = $('#ctrkdrv'), vc = vcardOf(act); if (e) e.innerHTML = !isRide(act.service) || !act.pname ? '' : vc ? `${avImg(vc.av || '', vc.name)}<span><b>${esc(vc.name)} <span class="vok">✓</span></b><small>${esc(vcLine(vc))}${vc.plate ? ` <span class="plate">${esc(vc.plate)}</span>` : ''}</small></span>` : `${avImg(act.pav, act.pname)}<span><b>${esc(act.pname)}</b><small>${act.pveh !== '' && act.pveh != null ? esc(T[lang].vehs[+act.pveh] ?? '') : ''}</small></span>`; }
    $('#ctrackw').classList.toggle('stale', !!(car && age > 45000));
  }
  if (GUIDE) GUIDE.tick();
}

// ---------- chauffeur / prestataire ----------
function proRate() { const r = orders.filter(o => o.pid === UID && o.rating); return r.length ? (r.reduce((s, o) => s + o.rating, 0) / r.length).toFixed(1).replace('.', ',') + ' ★ (' + r.length + ')' : ''; }
// commande « en plus sur le trajet » : le chauffeur reçoit un complément (stackPct % de sa part normale), pas le montant complet
const stackPct = () => Math.min(100, Math.max(10, +cfg.stackPct || 50));
const stackF = o => o.stack ? (+o.stackPct || stackPct()) / 100 : (o.disp && o.disp.stack && o.status === 0) ? (+o.disp.sp || stackPct()) / 100 : 1;
const tipOf = o => Math.max(0, +o.tip || 0), ofBase = o => o.service === 'food' && o.fee != null ? +o.fee : (+o.total || 0) + (+o.cdisc || 0) - tipOf(o);
const cAt = o => jobRate(o, comm, cfg), rcAt = o => restoRate(o, RFULL.get(o.rid) || restos.find(x => x.id === o.rid), cfg, comm); // commissions (chauffeur, restaurant) au moment de la commande
const net = o => ofBase(o) * (1 - cAt(o) / 100) * stackF(o) + tipOf(o); // la réduction d'un code promo est payée par Speed
// espèces à reverser à Speed : formule unique (js/money.js), la même dans Speed Admin, Speed Fleet et les relevés
const cashDue = o => dueOf(o, cAt(o), { from: +cfg.grpFrom || 0, sw: cfg.grpSw || [] }, stackPct()); // anciennes commandes : ancien montant de Speed Driver, inchangé
// Redessine une zone sans perdre ce que la personne est en train de taper (prix, message…)
function setKeep(el, html) {
  // rien n'a changé : on ne redessine pas (évite le clignotement) ; pendant un glissement, on attend la fin du geste
  if (el.__h === html || el.querySelector('.slide.drag')) return; el.__h = html;
  if (typingIn(el)) { morph(el, html); return; } // champ en cours de saisie : jamais recréé (curseur et clavier conservés)
  const v = {}, f = document.activeElement, fid = f && el.contains(f) ? f.id : null;
  el.querySelectorAll('input[id],textarea[id],select[id]').forEach(i => { if (i.dataset.typed) v[i.id] = i.value; });
  el.innerHTML = html;
  for (const [k, x] of Object.entries(v)) { const i = el.querySelector('#' + CSS.escape(k)); if (i) { i.value = x; i.dataset.typed = 1; } }
  if (fid) { const i = el.querySelector('#' + CSS.escape(fid)); if (i) { i.focus(); try { i.setSelectionRange(i.value.length, i.value.length); } catch (e) {} } }
}
document.addEventListener('input', e => { if (e.target.id && e.target.closest('#psheet, #rcur, #rwait, #fui, #cmine, #pjobs')) e.target.dataset.typed = 1; if (e.target.id === 'fq') { fq = e.target.value; renderClientForm(); } });
function ofVil(grp) {
  const A = [...new Set(grp.map(o => o.from).filter(Boolean))].map(nm), B = [...new Set(grp.map(o => o.to || o.from).filter(Boolean))].map(nm), sep = lang === 'ar' ? '، ' : ', ';
  return A.join(sep) + (lang === 'ar' ? '  ←  ' : '  →  ') + B.join(sep);
}
// temps estimé : retrait (route + préparation restante) puis livraisons dans l'ordre du trajet (≈ 35 km/h sur route, 2 min par remise)
function etaOf(grp, here) {
  const mn = (a, b) => a && b ? haversine(a, b) * 1.3 / 35 * 60 : 0, T = buildTasks(grp.map(o => ({ o })), here);
  let at = here, m = 0, pick = 0, kp = 0, kd = 0; const km = (a, b) => a && b ? haversine(a, b) * 1.3 : 0;
  T.forEach(x => { if (x.k === 'p') { const A = pt(x.o, 'from'); m += mn(at, A); kp += km(at, A); if (x.o.service === 'food' && x.o.rid) m = Math.max(m, readyLeft(x.o) || 0); at = A || at; pick = m; } else { const D = dropPt(x.o), one = grp.length === 1 && +x.o.km > 0 ? +x.o.km : 0; m += (one ? one / 35 * 60 : mn(at, D)) + 2; kd += one || km(at, D); at = D || at; } });
  return { pick: Math.max(1, Math.round(pick)), drop: Math.max(1, Math.round(m - pick)), tot: Math.max(1, Math.round(m)), kp, kd };
}
// offres de Smart Dispatch V2 (serveur) : écran et boutons dans offer2.js
let OF2 = null; const of2 = () => OF2 || (OF2 = initOffer2({ esc, t, lang: () => lang, net, eur, kmf, readyLeft: o => readyLeft(o), place: o => placeLabel(o, 'from'), stops: L => stopsOf(L), tasks: (L, h) => buildTasks(L, h), vil: g => ofVil(g), orders: () => orders, uid: () => UID, me: () => me, av: () => myAv, store: () => store,
  refAsk: () => refAsk, setRefAsk: id => { refAsk = id; }, markRefused: id => markRefused(id), put: (...a) => put(...a), pushEv: (...a) => pushEv(...a), render: () => renderPro(), penalty: () => { me.refAt = Date.now(); ls.set('osgo-pro', JSON.stringify(me)); if (store && isReg('pro')) put('pros', UID, { refAt: me.refAt }, true); } }));
function offerHtml(inc, here, grp) {
  grp = grp && grp.length ? grp : [inc]; if (isV2(inc)) return of2().html(inc, here, grp);
  const sec = Math.max(0, Math.ceil((inc.disp.until - Date.now()) / 1000)), stk = !!(inc.disp && inc.disp.stack && grp.length === 1);
  const total = grp.reduce((a, o) => a + net(o), 0), rn = [...new Set(grp.map(o => o.rname || placeLabel(o, 'from')))].join(', ');
  const taxi = isRide(inc.service), title = stk ? t('ofAddT') : taxi ? t('ofEarnTx') : t('ofEarnT'), from = grp.length > 1 ? t('ofFromN', grp.length) : stk ? t('ofFromX') : isRide(inc.service) ? t('ofFromTaxi') : t('ofFrom1');
  const btn = stk ? t('ofAddBtn') : t('accept');
  return `<div class="offer sheetoff simple">
    <div class="ofbar"><i id="cdr2"></i><span id="cdn" data-until="${inc.disp.until}" data-tot="${inc.disp.off ? 1200 : OFFER_MS / 1000}"></span></div>
    ${(() => { const E = etaOf(grp, here), kt = E.kp + E.kd, ic = { food: '🍔', taxi: '🚕', moto: '🏍️', parcel: '📦' }[inc.service] || EMO[inc.service] || '🛵';
      return `<div class="ofhd"><span class="ofic" aria-hidden="true">${ic}</span><b>${esc(grp.length > 1 ? t('ofFromN', grp.length) : sname(inc))}</b><span class="ofchips"><span>📍 ${esc(kmf(kt) + (lang === 'ar' ? ' كم' : ' km'))}</span><span>⏱ ${esc(t('etaMin', E.tot))}</span></span></div>`; })()}
    <b class="ofamt">${stk ? '+' : ''}${eur(total)}</b><p class="ofsub">${esc(title)}</p>
    ${(() => { const E = etaOf(grp, here); return `<div class="ofeta"><span><small>${esc(t(taxi ? 'etaPickT' : 'etaPick'))}</small><b>${esc(t('etaMin', E.pick))}</b></span><span><small>${esc(grp.length > 1 ? t('etaDropN', grp.length) : t(taxi ? 'etaDropT' : 'etaDrop'))}</small><b>${esc(t('etaMin', E.drop))}</b></span><span class="tot"><small>${esc(t('etaTot'))}</small><b>${esc(t('etaMin', E.tot))}</b></span></div>`; })()}
    ${(() => { const E = etaOf(grp, here), gross = grp.reduce((a, o) => a + ofBase(o) * stackF(o) + tipOf(o), 0), tips = grp.reduce((a, o) => a + tipOf(o), 0), kt = E.kp + E.kd, K = v => kmf(v) + (lang === 'ar' ? ' كم' : ' km');
      return `<details class="ofdet"><summary>${esc(t('ofDet'))} · ${esc(K(kt))} · ${esc(kt > 0.1 ? t('ofPerKm', eur(total / kt)) : '')}</summary><div class="ofgrid">
      <span>${esc(t('ofGross'))}</span><b>${esc(eur(gross))}</b><span>${esc(t('ofComm', isMoto(inc.service) ? cAt(inc) : comm))}</span><b>−${esc(eur(gross - total))}</b>${tips ? `<span>🙏 ${esc(t('tipT'))}</span><b>+${esc(eur(tips))}</b>` : ''}<span>${esc(t('ofNet'))}</span><b class="hi">${esc(eur(total))}</b>
      <span>${esc(t('ofKmP'))}</span><b>${esc(K(E.kp))}</b><span>${esc(t('ofKmD'))}</span><b>${esc(K(E.kd))}</b><span>${esc(t('ofKmT'))}</span><b>${esc(K(kt))}</b></div></details>`; })()}
    <div class="ofvil">${esc(ofVil(grp))}</div>
    <div class="ofline"><span>${esc(from)}</span><b>${esc(rn)}</b></div>
    ${inc.disp && inc.disp.adm ? `<div class="admoff">${esc(t('admOffer'))}</div>` : ''}
    ${refAsk === inc.id ? `<div class="refwarn"><p>⚠️ ${esc(t('refWarn'))}</p><div class="ofbtns"><button class="txtb" data-a="refNo">${esc(t('refNo'))}</button><button class="danger" data-a="refuse2" data-id="${esc(inc.id)}">${esc(t('refYes'))}</button></div></div>`
      : `<div class="ofrow"><button type="button" class="pri ofacc big" data-a="take" data-id="${esc(inc.id)}" data-grp="${esc(grp.map(o => o.id).join(','))}">${esc(btn)}</button><button type="button" class="ofno" data-a="refuse" data-id="${esc(inc.id)}" aria-label="${esc(t('refuse'))}">✕</button></div>`}</div>`;
}
let sheetTouched = false;
// panneau du bas : le chauffeur peut le glisser vers le bas (carte plus grande) ou vers le haut ; une offre l'ouvre toujours
let sheetMin = false;
const sheetAuto = () => {};
function restoHeat() {
  const open = orders.filter(o => o.service === 'food' && o.rid && waits([o], { lead: leadMin() }).food);
  return restos.filter(r => r.status === 'approved' && r.open !== false && (r.pos || P[r.at])).map(r => {
    const base = r.pos && r.pos.lat != null ? r.pos : P[r.at]; let hsh = 0; for (const ch of String(r.id)) hsh = (hsh * 31 + ch.charCodeAt(0)) | 0;
    const j = r.pos ? 0 : 1, lat = base.lat + j * ((hsh % 100) / 100 - .5) * .006, lon = base.lon + j * (((hsh >> 8) % 100) / 100 - .5) * .006;
    const n = open.filter(o => o.rid === r.id).length;
    return { lat, lon, lvl: n >= 2 ? 2 : n === 1 ? 1 : 0, label: r.name || '' };
  });
}
// ordre des étapes : d'abord les retraits (du plus proche), puis les livraisons de la plus proche à la plus lointaine
const dropPt = o => pt(o, (o.to !== o.from || o.toPos) ? 'to' : 'from');
function buildTasks(items, here) {
  const sv = seqTasks(items); if (sv) return sv; // tournée V2 : ordre optimisé par le serveur
  const L = [], dist = (a, b) => a && b ? haversine(a, b) : 0; let at = here;
  const picks = items.filter(x => !x.picked).sort((a, b) => dist(at, pt(a.o, 'from')) - dist(at, pt(b.o, 'from')) || (a.o.createdAt || 0) - (b.o.createdAt || 0));
  picks.forEach(x => { L.push({ o: x.o, k: 'p' }); at = pt(x.o, 'from') || at; });
  // livraisons dans l'ordre du chemin : on essaie tous les ordres possibles (5 au plus = 120) et on garde le trajet le plus court,
  // pour ne jamais traverser un village sans y livrer puis y revenir
  const rest = items.slice(), D = x => dropPt(x.o);
  let best = rest, bk = Infinity;
  const perm = (left, seq, km, cur) => { if (km >= bk) return; if (!left.length) { bk = km; best = seq; return; }
    left.forEach((x, i) => perm(left.filter((_, j) => j !== i), [...seq, x], km + dist(cur, D(x)) * (1 + 0.001 * seq.length), D(x) || cur)); };
  if (rest.length <= 6) perm(rest, [], 0, at);
  else { best = []; const r = rest.slice(); let c = at; while (r.length) { r.sort((a, b) => dist(c, D(a)) - dist(c, D(b))); const x = r.shift(); best.push(x); c = D(x) || c; } }
  best.forEach(x => L.push({ o: x.o, k: 'd' }));
  return L;
}
// points numérotés sur la carte : restaurants en bleu (1, 2… s'ils sont différents), clients en vert (1, 2, 3…)
function stopsOf(tasks) {
  const rids = [], st = []; let c = 0;
  tasks.forEach(x => { if (x.k === 'p') { const key = x.o.rid || ('p' + x.o.id); let i = rids.indexOf(key); if (i < 0) { rids.push(key); i = rids.length - 1; st.push({ ...pt(x.o, 'from'), kind: 'r', n: i + 1, label: x.o.service === 'food' && x.o.rid ? (x.o.rstatus === 'ready' ? t('ofReady') : t('ofColl', readyLeft(x.o) || 0)) : '' }); } }
    else { c++; const P = dropPt(x.o); if (P) st.push({ ...P, kind: 'c', n: c, label: '' }); } });
  const nr = rids.length; st.forEach(x => { if (x.kind === 'r' && nr < 2) x.n = ''; });
  return st.filter(x => x.lat != null);
}
function legsLine(here, stops, cb) { return multiRoute([here && { lat: +(+here.lat).toFixed(3), lon: +(+here.lon).toFixed(3) }, ...stops].filter(p => p && p.lat != null), cb); } // un seul itinéraire qui passe par 1, 2, 3… dans l'ordre
// courses en cours du chauffeur : dès qu'elles changent (course acceptée, client récupéré, livraison terminée),
// la position est renvoyée tout de suite avec la nouvelle liste de personnes autorisées (le client livré ne la voit plus)
let jobSig = '';
function jobSync() { if (!store || !UID) return; const s = orders.filter(o => o.pid === UID && (o.status === 1 || o.status === 2)).map(o => o.id + ':' + o.status).sort().join(','); if (s === jobSig) return; const was = jobSig; jobSig = s; if (live && me.online && (was || s)) { lastSent = { ...live, t: Date.now(), job: !!s }; sendPos(Date.now()); } }
// ---------- Taxi / Repas : préférences du chauffeur (comme Uber Driver) et autorisations (Speed Admin, flotte) ----------
function wsRecalc() {
  WST = PROD ? svcState({ skills: PROD.skills, fleet: PROD.fleet, pref: PROD.pref }, FPD, FDD) : null;
  // liste publiée (envoi des missions par les autres applis et le serveur) : réécrite seulement si elle change
  if (WST && PROD && PROD.status === 'approved') { const k = WST.on.join(); if (k !== (PROD.wsvc || []).join() && k !== wsPub) { wsPub = k; put('pros', UID, { wsvc: WST.on }, true); } }
}
function wsWatch(fl) {
  if (fl === wsFl) return; wsFl = fl; wsStop.forEach(f => { try { f && f(); } catch (e) {} }); wsStop = []; FPD = null; FDD = null;
  if (fl) { wsStop.push(store.watchDoc('fleetperm', fl, d => { FPD = d; wsRecalc(); if (view() === 'pro') renderPro(); }, () => {}));
    wsStop.push(store.watchDoc('fdsvc', UID, d => { FDD = d; wsRecalc(); if (view() === 'pro') renderPro(); }, () => {})); }
  wsRecalc();
}
function wsBtn() {
  let b = $('#ppref'); if (!b) { b = document.createElement('button'); b.type = 'button'; b.id = 'ppref'; b.className = 'rnd'; $('#ptog').insertAdjacentElement('afterend', b); b.addEventListener('click', wsOpen); }
  const on = WST ? WST.on : WS.filter(s => (me.skills || []).includes(s));
  b.hidden = proSt !== 'approved' || WEBPRO; b.classList.toggle('off', !on.length);
  b.setAttribute('aria-label', t('wsT')); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg><span class="wsb">${on.length ? on.map(x => WSI[x]).join('') : '⛔'}</span>`;
}
function wsOpen() {
  let m = $('#wsheet'); if (!m) { m = document.createElement('div'); m.id = 'wsheet'; m.className = 'wsheet'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); document.body.appendChild(m);
    m.addEventListener('click', async e => { if (e.target === m || e.target.closest('[data-ws="x"]')) { m.hidden = true; return; }
      const sw = e.target.closest('[data-wss]'); if (!sw || sw.disabled || !WST) return;
      const k = sw.dataset.wss, cur = WS.filter(s => WST[s].on), next = WST[k].on ? cur.filter(x => x !== k) : [...cur, k];
      // la préférence garde aussi un service bloqué aujourd'hui seulement s'il était déjà choisi (pour qu'il revienne si l'autorisation revient)
      const pref = WS.filter(s => next.includes(s) || (!WST[s].ok && (!PROD || !Array.isArray(PROD.pref) || PROD.pref.includes(s))));
      PROD = { ...(PROD || {}), pref }; wsRecalc(); wsRender(); renderPro();
      try { await put('pros', UID, { pref, wsvc: WST.on }, true); } catch (x) { console.warn(x); }
      // offres déjà reçues pour un service désactivé : rendues tout de suite
      wsDrop(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !m.hidden) m.hidden = true; }); }
  m.hidden = false; wsRender(); const f = m.querySelector('[data-wss]:not([disabled])') || m.querySelector('[data-ws="x"]'); if (f) f.focus();
}
function wsRender() {
  const m = $('#wsheet'); if (!m || m.hidden) return; const S = WST || svcState({ skills: me.skills, fleet: me.fleet }, null, null), cur = orders.some(o => o.pid === UID && (o.status === 1 || o.status === 2));
  const why = w => w === 'skill' ? t('wsWhySk') : w === 'admin' ? t('wsWhyAd') : w === 'fleet' ? t('wsWhyFl') : '';
  m.innerHTML = `<div class="wsbox"><div class="wsh"><b>${esc(t('wsT'))}</b><button type="button" class="wsx" data-ws="x" aria-label="${esc(t('wsX'))}">✕</button></div><p class="note">${esc(t('wsS'))}</p>
    ${WS.map(k => { const x = S[k]; return `<button type="button" class="wsrow ${x.on ? 'on' : ''} ${x.ok ? '' : 'lock'}" data-wss="${k}" role="switch" aria-checked="${x.on}" ${x.ok ? '' : 'disabled'}><span class="wsi">${WSI[k]}</span><span class="wst"><b>${esc(k === 'taxi' && motoVeh(me, 'moto') && motoOn(cfg) ? motoT(lang, 'ws') : t(k === 'taxi' ? 'wsTaxi' : 'wsFood'))}</b><small>${x.ok ? esc(t(x.on ? 'wsOn' : 'wsOff')) : '🔒 ' + esc(why(x.why))}</small></span><span class="wssw" aria-hidden="true"></span></button>`; }).join('')}
    ${S.on.length ? '' : `<p class="banner no">${esc(t('wsNone'))}</p>`}${cur ? `<p class="note">${esc(t('wsCur'))}</p>` : ''}</div>`;
}
// offre en attente pour un service que le chauffeur ne fait plus : rendue (jamais une mission déjà acceptée)
function wsDrop() { if (!WST) return; const now = Date.now();
  orders.filter(o => o.status === 0 && o.disp && o.disp.pid === UID && (o.disp.until || 0) > now && !wk(o.service)).forEach(o => { if (lastW['ws' + o.id]) return; lastW['ws' + o.id] = now; put('orders', o.id, { disp: null, tried: [...new Set([...(o.tried || []), UID])] }, true); }); }
Object.assign(T.fr, { wsT: 'Préférences de travail', wsS: 'Choisissez les missions que vous voulez recevoir.', wsTaxi: 'Taxi — تكسي', wsFood: 'Livraison de repas — توصيل الطعام', wsOn: 'Activé : vous recevez ces missions', wsOff: 'Désactivé', wsWhySk: 'Pas encore validé pour votre compte : contactez Speed', wsWhyAd: 'Non autorisé pour votre flotte par Speed', wsWhyFl: 'Non autorisé par le propriétaire de votre flotte', wsNone: 'Tout est désactivé : vous ne recevez plus de nouvelles missions.', wsCur: 'Votre mission en cours continue normalement.', wsX: 'Fermer' });
Object.assign(T.ar, { wsT: 'تفضيلات العمل', wsS: 'اختر الطلبات اللي بدك تستقبلها.', wsTaxi: 'تكسي', wsFood: 'توصيل الطعام', wsOn: 'مفعّل: بتوصلك هالطلبات', wsOff: 'متوقف', wsWhySk: 'غير مفعّل لحسابك بعد: تواصل مع Speed', wsWhyAd: 'Speed ما سمحت فيه لأسطولك', wsWhyFl: 'صاحب الأسطول ما سمح فيه', wsNone: 'كل الخدمات متوقفة: ما رح توصلك طلبات جديدة.', wsCur: 'المهمة الحالية بتكمل عادي.', wsX: 'إغلاق' });
Object.assign(T.en, { wsT: 'Work preferences', wsS: 'Choose which trips you want to receive.', wsTaxi: 'Taxi — تكسي', wsFood: 'Food delivery — توصيل الطعام', wsOn: 'On: you receive these trips', wsOff: 'Off', wsWhySk: 'Not yet approved for your account: contact Speed', wsWhyAd: 'Not allowed for your fleet by Speed', wsWhyFl: 'Not allowed by your fleet owner', wsNone: 'Everything is off: you will not receive new trips.', wsCur: 'Your current trip continues normally.', wsX: 'Close' });
let offHk = '', offOk = '';
let pmZone = null;
function renderPro() {
  jobSync();
  if (isReg('pro')) walBox('#pfleet', driverFleetHtml(lang, esc, me), 'f' + lang + (me.fleet || '') + (me.fleetName || ''));
  // course en cours sans flotte (ancienne appli, devis Speed Pro) : marquée pour sa flotte. Une course terminée ou déjà rattachée ne change jamais de flotte
  if (isReg('pro') && me.fleet) orders.filter(o => o.pid === UID && [1, 2].includes(o.status) && !o.fleet && !fleetTag.has(o.id)).forEach(o => { fleetTag.add(o.id); put('orders', o.id, { fleet: me.fleet }, true); });
  if (isReg('pro')) { const sk = 's' + lang + (cfg.rate || '') + STM.key() + orders.filter(o => o.pid === UID && o.status === 3).length; walBox('#pstm', STM.listHtml(UID, 'pro'), sk); walBox('#pstm2', STM.listHtml(UID, 'pro'), sk); }
  // réglé chaque semaine (interrupteur du propriétaire allumé) : montant dû, prochaine date, relevés ; éteint : carte du solde comme avant
  if (isReg('pro') && DSC.on && !DSET) loadDset().catch(() => {});
  if (isReg('pro') && DSC.on && DSET) { DSET.startDriver(UID); delete $('#pwal').dataset.k; setKeep($('#pwal'), DSET.driverHtml()); setKeep($('#ppay'), DSET.accHtml()); }
  else if (isReg('pro')) { if ($('#pwal').__h) $('#pwal').__h = ''; if ($('#ppay').firstChild) setKeep($('#ppay'), ''); walBox('#pwal', WAL.proCard(), 'p' + lang + WAL.bal() + JSON.stringify(WALk())); }
  // les relevés des semaines d'avant restent dans le profil ; ici, une seule liste
  if ($('#pstm')) { const h = !!(DSC.on && DSET); $('#pstm').hidden = h; $('#pstm').previousElementSibling.hidden = h; }
  const locked = isReg('pro'); $('#pskills').parentElement.hidden = locked; $('#pveh').closest('label').hidden = locked; let pl = $('#plock'); if (!pl) { pl = document.createElement('p'); pl.id = 'plock'; pl.className = 'note'; $('#pveh').closest('label').after(pl); } pl.hidden = !locked; pl.textContent = locked ? `${(me.skills || []).map(k => T[lang].sk[k]).join(', ')} · ${T[lang].vehs[me.veh] ?? ''}. ${t('vehLocked')}` : '';
  if (isReg('pro')) { const L = lockedId('pro'); if (L && L.name && (me.name !== L.name || me.phone !== L.phone)) { me.name = L.name; me.phone = L.phone; ls.set('osgo-pro', JSON.stringify(me)); } } lockBox('pro');
  if (!$('#pname').value) $('#pname').value = me.name; if (!$('#pphone').value) $('#pphone').value = me.phone; $('#pat').value = me.at; $('#prad').value = String(me.rad);
  const ready = me.name && me.skills.length, here = proPos();
  const cur = orders.filter(o => o.pid === UID && (o.status === 1 || o.status === 2));
  // occupé = en mission (ne reçoit pas de nouvelle course automatique)
  if (isReg('pro') && proSt === 'approved' && !!me.busy !== !!(cur.length || me.chkDue)) { me.busy = !!(cur.length || me.chkDue); saveMe(); }
  // coordonnées du client : lisibles seulement par le chauffeur accepté ; on lui donne aussi le numéro du chauffeur
  const cid0 = cur.length ? (cur.find(x => x.id === curSel) || cur[0]).id : null;
  // le restaurant de la commande peut appeler le chauffeur : son numéro est écrit dans dphone (jamais lisible par le client)
  { const ph = String(me.phone || (acct && acct.pro && acct.pro.ph) || '').slice(0, 30); if (ph) cur.forEach(x => { if (x.rid && !isSample(x.rid) && [1, 2].includes(x.status) && !dphDone.has(x.id)) { dphDone.add(x.id); store.put('dphone', x.id, { pid: UID, rid: x.rid, ph, at: Date.now() }).catch(() => dphDone.delete(x.id)); } }); }
  // (le numéro du chauffeur n'est plus écrit pour le client : appels et messages passent par Speed Connect)
  // course proposée automatiquement à ce chauffeur (taxi, repas)
  if (isReg('pro') && proSt === 'approved') countAccepted(cur);
  const inc = (cur.length < 5 && cur.every(x => x.service === 'food')) && !me.chkDue && me.online && proSt === 'approved' ? orders.find(o => o.status === 0 && SV[o.service]?.k === 'now' && o.disp && o.disp.pid === UID && o.disp.until > Date.now() && (!cur.length || (o.disp.stack && (cur.length === 1 || isV2(o)))) && !(o.disp.adm ? false : myRefused(o.id)) && wk(o.service)) : null;
  let incGrp = inc ? [inc] : [];
  if (isV2(inc)) incGrp = groupOf(inc, orders, UID); else if (inc && inc.disp.grp) { const g = orders.filter(x => x.status === 0 && x.disp && x.disp.pid === UID && x.disp.grp === inc.disp.grp && x.disp.until > Date.now()); const prim = g.find(x => x.id === inc.disp.grp) || g[0]; incGrp = [prim, ...g.filter(x => x !== prim)]; }
  const incM = incGrp[0] || null;
  if (SL && SL.setDriver && APP === 'driver') { const k = proSt + '|' + !!me.online + '|' + lang; if (k !== drvKey) { drvKey = k; SL.setDriver({ active: proSt === 'approved', online: !!me.online, lang, uid: UID }).catch(() => {}); } }
  $('#v-pro').classList.toggle('hasoffer', !!inc); ring(!!inc); try { wsBtn(); wsRender(); } catch (e) { console.warn(e); }
  { const rf = $('#prefuse'); rf.hidden = !inc || refAsk === (incM && incM.id); rf.dataset.id = incM ? incM.id : ''; rf.textContent = t('refuse'); }
  if (inc && inc.id !== ntInc) { ntInc = inc.id; if (SL && SL.alert && document.hidden) SL.alert({ id: 7001, title: t('ntNew'), body: t('ntNewB', sname(inc), eur(net(inc))) }).catch(() => {}); }
  if (inc && inc.id !== lastInc) { try { navigator.vibrate && navigator.vibrate([300, 150, 300]); } catch (e) {} } lastInc = inc ? inc.id : null;
  const av = orders.filter(o => o.status === 0 && o.cid !== UID && SV[o.service]?.k === 'job' && vehOk(me, o) && (o.service !== 'food' || !o.rstatus || ['accepted', 'ready'].includes(o.rstatus)) && (SV[o.service]?.s || []).some(s => me.skills.includes(s))).map(o => ({ o, d: haversine(here, pt(o, 'from')) })).filter(x => x.d <= me.rad).sort((a, b) => a.d - b.d);
  const done = orders.filter(o => o.pid === UID && o.status === 3);
  const today = new Date().toDateString(), dayE = done.filter(o => new Date(o.doneAt || 0).toDateString() === today).reduce((s, o) => s + net(o), 0);
  $('#ponl').textContent = me.online ? t('online') : t('offline'); $('#pdot').className = 'sdot' + (me.online ? ' on' : ''); { const pl = document.querySelector('#v-pro .drive>.pill'); if (pl) pl.classList.toggle('onl', !!me.online); }
  $('#pav').innerHTML = avImg(myAv, me.name);
  $('#pzone').innerHTML = esc(ready ? `${live ? t('gpsOn') : nm(me.at)} · ${t('radius', me.rad)}` : t('completeProfile'));
  $('#pday').textContent = eur(dayE);
  const okP = proSt === 'approved'; if (proSt && !okP && me.online) { me.online = false; gps(false); } // seulement si le statut est connu
  if (WEBPRO && me.online) { me.online = false; gps(false); }
  $('#ptog').textContent = t('goBtn'); $('#ptog').classList.toggle('lng', t('goBtn').length > 4); $('#ptog').setAttribute('aria-label', t('goOnline')); $('#ptog').hidden = WEBPRO || !!cur.length || me.online || !okP; { const ps = $('#pslide'); ps.hidden = $('#ptog').hidden; if (ps.dataset.l !== lang) { ps.innerHTML = slideBtn(t('slideOn'), 'goOn', '', 'goslide'); ps.dataset.l = lang; } } $('#pstop').textContent = t('stop'); $('#pstop').hidden = !me.online || !!cur.length;
  let h = '<div class="grab"></div>' + (me.online && !inc ? gpsBar() : '');
  // la voiture n'est dessinée qu'à une vraie position GPS (hors ligne ou sans GPS : pas de fausse voiture au centre du village)
  const meAt = live && inZone(live) ? here : null;
  const sheetH = () => $('#psheet').offsetHeight;
  // offre affichée : la carte est recadrée quand la hauteur du panneau est connue (sinon le trajet restait caché derrière le panneau)
  const offH = () => { const k = 'H' + Math.round(sheetH() / 40); return k + (offOk === (inc && inc.id) + k ? '.' : ''); };
  const chkCard = `<div class="card inc"><b>${esc(t('selfieT'))}</b><div class="note">${esc(t('chkBanner'))}</div><button class="pri" style="min-height:54px" data-a="chk">${esc(t('chkBtn'))}</button></div>`;
  if (cur.length && me.chkDue) h += `<p class="chknote">📸 ${esc(t('chkAfter'))}</p>`;
  { const cs = isReg('pro') && proSt === 'approved' ? cashState() : null; if (cs && cs.over && !cur.length) h += `<div class="banner no">💵 ${esc(t('cashOver', eur(cs.bal), eur(cs.lim)))}</div>`; }
  $('#psheet').classList.toggle('mini', sheetMin && !inc);
  if (cur.length) {
    if (inc) h += offerHtml(incM, here, incGrp);
    // ordre imposé (étapes bloquées) : d'abord tous les retraits, puis les livraisons de la plus proche à la plus lointaine
    const tasks = buildTasks(cur.map(x => ({ o: x, picked: x.status === 2 })), here);
    curSel = tasks[0].o.id;
    if (tasks.length > 1 && !inc) h += `<div class="stk seq">${tasks.map((x, i) => `<div class="sq ${i === 0 ? 'on' : 'lock'}"><i>${i === 0 ? '▶' : '🔒'}</i><span>${esc(t((x.k === 'p' ? 'sqPick' : 'sqDrop') + (isRide(x.o.service) ? 'T' : '')))} · ${NO()} <bdi dir="ltr">${esc(x.o.no || '')}</bdi></span><small>${esc(x.k === 'p' ? (x.o.rname || placeLabel(x.o, 'from')) : placeLabel(x.o, 'to'))}</small></div>`).join('')}</div>`;
    const o = cur.find(x => x.id === curSel) || cur[0], S = SV[o.service], A = pt(o, 'from'), B = o.to !== o.from || o.toPos ? pt(o, 'to') : null;
    const ns = o.status === 2 ? nextStop(o) : -1, SP = ns >= 0 ? stopPt(o.stops[ns], ns) : null;
    const target = o.status === 1 ? A : (SP || B || A), rt = route(here, target, renderPro, false);
    const nx = o.status === 1 ? (S.k === 'now' ? (isRide(o.service) ? t('onboard') : t('picked')) : t('start')) : t('finish');
    const tgt = o.status === 1 ? A : (SP || B || A), two = !!B;
    const title = SP ? t('stStop', ns + 1, o.stops.length) : o.status === 1 ? (S.k === 'job' ? t('stPickJob') : isRide(o.service) ? t('stPickTaxi') : o.service === 'food' ? t('stPickFood') : t('stPickJob')) : (B ? t('stDrop') : t('stJobRun'));
    const ico = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
    if (!inc) h += `<div class="task">
    <div class="tstep"><span class="note">${esc(two ? t('stepOf', o.status, 2) : sname(o))} · ${esc(sname(o))}${o.no ? ' · ' + NO() + ' <bdi dir="ltr">' + esc(o.no) + '</bdi>' : ''}</span><h3>${esc(title)}</h3><span class="note">${esc(t('eta', kmf(rt.km), rt.min))}</span></div>
    <div class="tplace"><span class="tdot ${o.status === 1 ? 'a' : 'b'}"></span><div><b>${esc(tgt.label || '')}</b>${o.note ? `<div class="note">📍 ${esc(o.note)}</div>` : ''}${o.status === 1 && o.rname ? `<div class="note">${esc(o.rname)}</div>` : ''}</div><b class="tearn">${eur(net(o))}</b></div>
    <div class="tacts">
      <button class="rbtn" data-a="nav" data-id="${esc(o.id)}">${ico('<path d="M3 11l18-8-8 18-2-8z"/>')}<span>${esc(t('navIn'))}</span></button>
      ${CXON() ? `<button class="rbtn" data-a="cxcall" data-id="${esc(o.id)}" data-w="c">${ico('<path d="M5 4h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>')}<span>${esc(t('cxCall'))} · ${esc(t('cxWho').c)}</span></button>` : ''}<button class="rbtn" data-a="cxmsg" data-id="${esc(o.id)}" data-w="c">${ico('<path d="M4 5h16v11H8l-4 4z"/>')}<span>${esc(t('cxMsg'))} · ${esc(t('cxWho').c)}${cxUnread(o, 'c') ? ' ●' : ''}</span></button>
      <button class="rbtn" data-a="supo" data-id="${esc(o.id)}">${ico('<path d="M4 13v-1a8 8 0 0 1 16 0v1"/><rect x="3" y="13" width="4" height="6" rx="1.5"/><rect x="17" y="13" width="4" height="6" rx="1.5"/>')}<span>${esc(t('supO'))}</span></button>
    </div>
    <div class="who"><span class="av" aria-hidden="true">${esc((o.cname || '?').charAt(0).toUpperCase())}</span><div><span class="note">${esc(t('client'))}</span><br><b>${esc(o.cname)}</b></div></div>
    ${o.rid && !isSample(o.rid) && o.status === 1 ? cxBtns(o, 'r', t('cxWho').r, restoPh(o)) : ''}
    ${o.dchgAt && Date.now() - o.dchgAt < 10 * 60e3 ? `<div class="dchgn">🔁 ${esc(t('dchgDrv', nm(o.to), eur(o.total)))}</div>` : ''}
    ${o.stops && o.stops.length ? `<div class="stl">${o.stops.map((x, i) => `<span class="${i < (o.si || 0) ? 'ok' : i === ns ? 'on' : ''}">${i < (o.si || 0) ? '✓' : i + 1} ${esc(nm(x.v))}${(o.wl || []).find(w => w.i === i) ? ' · ⏱ ' + esc(t('minS', o.wl.find(w => w.i === i).m)) : ''}</span>`).join('')}<span class="${ns < 0 && o.status === 2 ? 'on' : ''}">🏁 ${esc(nm(o.to))}</span></div>` : ''}
    ${o.title ? `<div><b>${esc(o.title)}</b></div>` : ''}${o.desc ? `<div class="note">${esc(o.desc)}</div>` : ''}${items(o, true)}
    ${o.prepaid ? `<div class="note"><b>${esc(t('payPre', eur(o.fee)))}</b></div>` : o.paid !== 'wallet' && o.service === 'food' && o.sub != null ? `<div class="note"><b>${esc(t('payResto', eur(o.sub), eur(o.total)))}</b></div>` : WAL.proLine(o)}${rstLine(o)}${o.status === 1 ? readyLine(o) : ''}

    ${o.wa ? `<div class="waitbox"><b data-since="${o.wa}">⏱ ${esc(t('minS', waitMin(o.wa)))}</b><span>${esc(t('wFree', WFREE()))}${WRATE(o) ? ' · ' + esc(t('wRate', eur(WRATE(o)))) : ''}</span></div>` : ''}
    ${isRide(o.service) && o.status === 1 && !o.wa ? `<button type="button" class="txtb arrb" data-a="pickArr" data-id="${esc(o.id)}">📍 ${esc(t('arrPick'))}</button>` : ''}
    ${SP ? slideBtn(t('slideGo', o.wa ? t('stopGo') : t('stopArr')), o.wa ? 'stopGo' : 'stopArr', o.id, 'tmain') : (o.service === 'food' && o.status === 1 && o.rstatus && !['ready', 'picked'].includes(o.rstatus) ? `<button disabled class="tmain">${esc(t('waitReady'))}</button>`
      : o.service === 'food' && o.status === 1 && o.rid && !isSample(o.rid) && o.rstatus !== 'picked' ? `<button type="button" class="pri tmain qrgo" data-a="scanqr" data-id="${esc(o.id)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4M4 12h16"/></svg>${esc(t('qrScanBtn'))}</button>` : (o.status === 2 && needCode(o) ? `<div class="dcin"><label>${esc(t('dcAsk'))}<input id="dc-${esc(o.id)}" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="••••"></label><button class="pri tmain" data-a="deliver" data-id="${esc(o.id)}">${esc(t('dcBtn'))}</button><p class="err" id="dce-${esc(o.id)}" role="alert"></p></div>` : slideBtn(t('slideGo', nx), 'next', o.id, 'tmain')))}</div>`;
    setKeep($('#psheet'), h);
    if (navOn && (navOn.oid !== o.id || navOn.st !== navKey(o))) { navOn = null; renderNav(); }
    if (navOn && navOn.r) { const mp = getMap('pmap'); draw(mp, { me: meAt, meVeh: +me.veh || 0, meHd: myHd, to: navOn.tgt, route: navOn.r.line }, 'nav' + navOn.at); mp.m.setView([here.lat, here.lon], 17, { animate: true }); }
    else if (cur.length > 1 || inc) { const all = buildTasks([...cur.map(x => ({ o: x, picked: x.status === 2 })), ...(inc ? incGrp.map(x => ({ o: x, picked: false })) : [])], here), st = stopsOf(all), lg = legsLine(here, st, renderPro);
      draw(getMap('pmap'), { me: meAt, meVeh: +me.veh || 0, meHd: myHd, stops: st, route: lg.line, fitPad: [132, 30, sheetH() + (inc ? 50 : innerHeight > 700 ? 80 : 20), 30], still: !!inc }, 'multi' + (meAt ? 'g' : '') + all.map(x => x.o.id + x.k).join('') + lg.real + (inc ? offH() : '')); }
    else draw(getMap('pmap'), { me: meAt, meVeh: +me.veh || 0, meHd: myHd, from: A && o.service === 'food' && o.rname && o.status === 1 ? { ...A, label: '🍴 ' + o.rname + ' · ' + (o.rstatus === 'ready' ? t('ofReady') : t('ofColl', readyLeft(o) || 0)) } : A, to: SP || B, route: rt.line, dots: cur.filter(x => x.id !== o.id).flatMap(x => [x.status === 1 ? pt(x, 'from') : null, pt(x, 'to')]).concat(SP ? [B] : [], (o.stops || []).slice(ns + 1).map(x => ({ lat: x.lat, lon: x.lon }))).filter(Boolean), fitPad: [innerHeight > 700 ? 132 : 100, 44, sheetH() + (innerHeight > 700 ? 80 : 20), 44] }, 'cur' + (meAt ? 'g' : '') + o.id + o.status + rt.real + cur.length);
  } else {
    if (WEBPRO) h += !okP ? stBanner(proSt) + (proSt === 'pending' ? `<div class="webapp"><p>${esc(t('webPend'))}</p>${webDlBtn()}</div>` : '') : `<div class="webapp ok"><b>${esc(t('webOk'))}</b><p>${esc(t('webOkS'))}</p>${webDlBtn()}</div>`;
    else if (!okP) h += stBanner(proSt);
    else if (!ready) h += `<div class="empty">${esc(t('goProfile'))}</div>`;
    else if (!me.online) h += (sheetAuto(), '') + `${admWait() ? `<div class="admcall"><b>📣 ${esc(t('admCallT'))}</b><span>${esc(t('admCallS'))}</span></div>` : ''}<div class="doff">${demandHtml()}${bonMini()}<div class="todayrow"><span>${esc(t('todayE'))}</span><b>${eur(dayE)}</b></div></div>`;
    else if (me.chkDue) h += chkCard;
    else if (inc) h += offerHtml(incM, here, incGrp);
    else if (!av.length) h += `${seekLine()}<div class="doff on">${demandHtml(true)}</div>${bonMini()}<div class="gooffw">${slideBtn(t('slideOff'), 'goOff', '', 'offslide')}</div>`;
    else h += `${seekLine()}<button class="jobsgo" data-a="jobsTab">${esc(t('jobsGo', av.length))}</button><div class="doff on">${demandHtml(true)}</div><div class="gooffw">${slideBtn(t('slideOff'), 'goOff', '', 'offslide')}</div>`;
    if (okP && ready && me.online && !inc && !me.chkDue && me.refAt && Date.now() - me.refAt < REF_MS && !busyNow()) h += `<p class="note refdone">${esc(t('refDone', Math.ceil((REF_MS - (Date.now() - me.refAt)) / 60e3)))}</p>`;
    setKeep($('#psheet'), h);
    const so = incM, A0 = so && pt(so, 'from'), B = so && (so.to !== so.from || so.toPos) ? pt(so, 'to') : null;
    const A = A0 && so.service === 'food' && so.rid ? { ...A0, label: so.rstatus === 'ready' ? t('ofReady') : t('ofColl', readyLeft(so) || 0) } : A0;
    const ost = inc ? stopsOf(buildTasks(incGrp.map(x => ({ o: x, picked: false })), here)) : [];
    const rt = inc ? legsLine(here, ost, renderPro) : null;
    // sans position GPS : la carte montre la zone du chauffeur (une seule fois par zone, il peut ensuite la déplacer)
    if (!meAt && here && pmZone !== me.at) { pmZone = me.at; getMap('pmap').m.setView([here.lat, here.lon], 14); }
    draw(getMap('pmap'), {
      me: meAt, meVeh: +me.veh || 0, meHd: myHd, stops: ost, route: rt && rt.line, still: !!inc,
      pins: me.online ? av.filter(x => x.o.id !== sel).map(({ o }) => ({ id: o.id, ...pt(o, 'from'), label: o.total ? eur(o.total) : t('quote') })) : [],
      heat: inc ? [] : restoHeat(), fitHeat: !inc, onPin: () => $('#v-pro .tabs [data-t="p-jobs"]').click(), fitPad: [132, 90, sheetH() + 110, 40], zoom: 16
    }, 'sel' + (meAt ? 'g' : '') + (inc ? 'i' + inc.id : sel || '') + (me.online ? 1 : 0) + (rt && rt.real) + ost.length + (inc ? offH() : '') + 'h' + restos.length + ($('#psheet').classList.contains('mini') ? 'm' : ''));
  }
  $('.drive').style.setProperty('--sheet', sheetH() + 'px');
  // panneau qui vient de changer de taille : un dernier cadrage, une fois l'animation de la carte terminée
  if (inc) { const k = inc.id + 'H' + Math.round(sheetH() / 40); if (offHk !== k) { offHk = k; setTimeout(() => { if (offHk === k) { offOk = k; renderPro(); } }, 450); } }
  $('#tjobsn').textContent = av.length ? String(av.length) : '';
  setKeep($('#pjobs'), !okP ? stBanner(proSt) : av.length ? av.map(({ o, d }) => {
    const mine = offers.find(f => f.oid === o.id && f.pid === UID);
    const act = mine ? `<div class="note"><b>${esc(t('yourOffer', eur(mine.price)))}</b></div>${mine.counter ? `<div class="nego on"><b>${esc(t('negoFrom', eur(mine.counter)))}</b><div class="acts"><button class="pri" data-a="nego-ok" data-f="${esc(mine.id)}">${esc(t('negoOk', eur(mine.counter)))}</button><button data-a="nego-no" data-f="${esc(mine.id)}">${esc(t('negoNo'))}</button></div></div>` : ''}<div class="acts"><button data-a="unoffer" data-f="${esc(mine.id)}">${esc(t('withdraw'))}</button>${chatBtn(o.id, UID)}</div>`
      : `<div class="row"><label>${esc(t('yourPrice'))}<input type="number" min="1" id="op-${esc(o.id)}" value="${o.total ? dispV(o.total) : ''}" inputmode="decimal"></label><label>${esc(t('msg'))}<input id="om-${esc(o.id)}" placeholder="${esc(t('msgPh'))}"></label></div><div class="acts"><button class="pri" data-a="offer" data-id="${esc(o.id)}">${esc(t('sendOffer'))}</button>${chatBtn(o.id, UID)}</div>`;
    return `<div class="card jobc"><div class="oh"><span><span class="tag">${esc(sname(o))}</span> ${o.title ? esc(o.title) : ''}</span><b>${o.total ? eur(o.total) : esc(t('quote'))}</b></div><div class="note">${where(o)} · ${esc(t('away', kmf(d)))}${o.date ? ' · ' + esc(fd(o.date)) : ''}</div>${o.desc ? `<div class="note">${esc(o.desc)}</div>` : ''}${items(o)}${act}</div>`;
  }).join('') : `<div class="empty">${esc(t('jobsNone'))}</div>`);
  $('#pearn').textContent = eur(done.reduce((s, o) => s + net(o), 0)); $('#pcount').textContent = t('doneN', done.length);
  $('#prate').textContent = proRate() || t('noRate');
  if (!$('#p-map').classList.contains('on')) renderDrvPages();
  const myJobs = orders.filter(o => o.pid === UID && o.status !== 0), HT = ordTools('driver', myJobs, CATS.driver, lang);
  { const el = $('#phtools'); if (el) setKeep(el, myJobs.length ? HT.html : ''); }
  const hrow = o => o.status !== 3 ? `<div class="drow hrow os${o.status}"><span>${esc(o.rname || sname(o))}${o.no ? ` <small class="ono">${NO()} <bdi dir="ltr">${esc(o.no)}</bdi></small>` : ''}<small>${where(o)} · ${esc(new Date(o.createdAt || 0).toLocaleDateString(lang === 'ar' ? 'ar' : lang, { day: 'numeric', month: 'short' }))}</small></span>${stHtml(o)}<div class="hsup">${supBtn(o)}</div></div>` : null;
  setKeep($('#phist'), HT.items.length ? HT.items.slice(0, 40).map(o => hrow(o) || `<div class="drow hrow os3"><span>${esc(o.rname || sname(o))}${o.no ? ` <small class="ono">${NO()} <bdi dir="ltr">${esc(o.no)}</bdi></small>` : ''}<small>${where(o)} · ${esc(new Date(o.doneAt || o.createdAt || 0).toLocaleDateString(lang === 'ar' ? 'ar' : lang, { day: 'numeric', month: 'short' }))}</small></span><b>${eur(net(o))}</b>
    <div class="crate"><span class="note">${esc(t('crQ'))}</span><span class="stars">${[1, 2, 3, 4, 5].map(i => `<button data-a="crate" data-id="${esc(o.id)}" data-r="${i}" class="${i <= (o.crate || 0) ? 'on' : ''}" aria-label="${i}">★</button>`).join('')}</span>
    ${o.crep ? `<small class="note">⚠️ ${esc(t('crSent'))}</small>` : `<details><summary class="note">⚠️ ${esc(t('crRep'))}</summary><textarea id="crep-${esc(o.id)}" maxlength="300" rows="2" placeholder="${esc(t('crPh'))}"></textarea><button data-a="crep" data-id="${esc(o.id)}">${esc(t('revSend'))}</button></details>`}</div><div class="hsup">${supBtn(o)}</div></div>`).join('') : `<p class="note">${esc(myJobs.length ? HT.empty : t('dNone'))}</p>`);
}

// GPS du chauffeur : actif seulement quand il est en ligne
// Appli Android (Capacitor) : module natif « SpeedLocation » = GPS sans services Google, continue écran verrouillé
const CAP = window.Capacitor, NATIVE = !!(CAP && CAP.isNativePlatform && CAP.isNativePlatform());
// Le site ne charge pas la bibliothèque @capacitor/core : on appelle la passerelle native directement
// Toutes les méthodes natives passent par la passerelle (appInfo, update, alert, setDriver, bgStart…) :
// l'ancienne liste fixe ne contenait que 5 méthodes → version installée lue « 0 » → mise à jour proposée en boucle
const SL = !NATIVE ? null : (() => {
  // iPhone (Speed Driver iOS, préparée) : même interface au-dessus du GPS d'arrière-plan d'iOS (@capacitor-community/background-geolocation)
  if (CAP.getPlatform && CAP.getPlatform() === 'ios') {
    const BG = CAP.registerPlugin ? CAP.registerPlugin('BackgroundGeolocation') : (CAP.Plugins || {}).BackgroundGeolocation, subs = new Set(); let wid = null, last = null;
    const ok = x => Promise.resolve(x);
    return { addListener: (ev, cb) => { if (ev === 'location') subs.add(cb); return ok({ remove: () => subs.delete(cb) }); },
      start: o => BG.addWatcher({ backgroundTitle: (o && o.title) || 'Speed', backgroundMessage: (o && o.text) || '', requestPermissions: true, stale: false, distanceFilter: (o && o.distance) || 4 },
        (l, e) => { if (e || !l) return; last = { lat: l.latitude, lon: l.longitude, acc: l.accuracy, speed: l.speed, heading: l.bearing, at: l.time }; subs.forEach(f => f(last)); }).then(id => { wid = id; }),
      stop: () => wid ? BG.removeWatcher({ id: wid }).then(() => { wid = null; }) : ok(), getCurrent: () => ok(last), isRunning: () => ok({ running: !!wid }),
      battery: () => ok({}), alert: () => ok(), setDriver: () => ok(), appInfo: () => ok({ version: 'ios' }), pushInfo: () => ok({ fcm: false, hms: false }) };
  }
  if (CAP.registerPlugin) { try { return CAP.registerPlugin('SpeedLocation'); } catch (e) {} }
  const P = CAP.Plugins && CAP.Plugins.SpeedLocation;
  return new Proxy({}, { get: (_, m) => {
    if (m === 'then') return undefined;
    if (m === 'addListener') return (ev, cb) => P && P.addListener ? P.addListener(ev, cb) : CAP.addListener('SpeedLocation', ev, cb);
    if (P && typeof P[m] === 'function') return o => P[m](o || {});
    return o => CAP.nativePromise('SpeedLocation', m, o || {});
  } });
})();
window.SpeedNative = SL; // utilisé aussi par le test automatique de l'appli Android
let slHandle = null;
let myHd = +ls.get('osgo-hd') || 0, gpsDenied = false, posTry = 0, posMin = false, askAt = 0;
const bearing = (a, b) => { const r = Math.PI / 180, y = Math.sin((b.lon - a.lon) * r) * Math.cos(b.lat * r), x = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lon - a.lon) * r); return (Math.atan2(y, x) / r + 360) % 360; };
function onPos(lat, lon, x) {
  const now = Date.now();
  // position imprécise (> 80 m, réseau) alors qu'une bonne position GPS est récente : ignorée (évite les sauts de la voiture)
  if (x && +x.acc > 80 && live && live.acc != null && live.acc <= 80 && now - liveAt < 20000) return;
  // sens de la voiture : cap donné par le GPS quand le véhicule roule, sinon direction entre deux positions
  if (x && x.heading != null && +x.speed > 1.2) { myHd = Math.round(+x.heading); ls.set('osgo-hd', String(myHd)); }
  else if (live && haversine(live, { lat, lon }) * 1000 > 8) { myHd = Math.round(bearing(live, { lat, lon })); ls.set('osgo-hd', String(myHd)); }
  if (!isFinite(lat) || !isFinite(lon) || (!lat && !lon)) return; // position invalide
  gpsDenied = false; live = { lat, lon, acc: x && x.acc != null ? +x.acc : null }; liveAt = now;
  const onJob = orders.some(o => o.pid === UID && (o.status === 1 || o.status === 2));
  // Fréquence d'envoi adaptée (chaque envoi = 1 écriture + 1 lecture chez le client qui suit) :
  //  en course, rapide (≥ 29 km/h) : toutes les 4 s ; en ville (7–29 km/h) : 6 s ; au pas ou arrêté : 15 s si ≥ 15 m, signe de vie 30 s ;
  //  à moins de 250 m du restaurant ou du client : toutes les 4 s (arrivée suivie de près) ;
  //  en attente de commande : 45 s (100 m mini), immobile : une fois toutes les 3 min ; hors ligne : rien.
  const spd = x && x.speed != null && +x.speed >= 0 ? +x.speed : lastSent && now > lastSent.t ? haversine(lastSent, live) * 1000 / ((now - lastSent.t) / 1000) : 0;
  let every = 45e3, minM = GPS_MIN_M, beat = 3 * 60e3;
  if (onJob) {
    const near = orders.some(o => { if (o.pid !== UID || (o.status !== 1 && o.status !== 2)) return false; const T0 = pt(o, o.status === 1 ? 'from' : (o.to !== o.from || o.toPos ? 'to' : 'from')); return T0 && haversine(live, T0) < 0.25; });
    if (near || spd >= 8) { every = GPS_JOB_MS; minM = near ? 4 : 10; } else if (spd >= 2) { every = 6e3; minM = 10; } else { every = 15e3; minM = 15; }
    beat = 30e3; }
  // en course, loin de l'arrivée : position que le client sait déjà calculer à 12 m près → pas d'envoi (js/gpspred.js)
  const skip = onJob && lastSent && lastSent.job && minM !== 4 && known(prevSent, lastSent.p, live, now), fix = onJob && lastSent && lastSent.job && wrong(prevSent, lastSent.p, live, now);
  if (me.online && store && (!lastSent || fix || (!skip && now - lastSent.t >= every && haversine(lastSent, live) * 1000 > minM) || now - lastSent.t > beat || (onJob && !lastSent.job))) {
    prevSent = lastSent && lastSent.job && onJob ? lastSent.p : null; lastSent = { ...live, t: now, job: onJob, p: { lat: +live.lat.toFixed(6), lon: +live.lon.toFixed(6), at: now } }; sendPos(now);
  }
  // heures réelles : arrivée du chauffeur au restaurant (ts.arr) et chez le client (ts.arc), enregistrées une fois
  if (store && me.online) orders.filter(o => o.pid === UID && (o.status === 1 || o.status === 2)).forEach(o => { const k = o.status === 1 ? 'arr' : 'arc', P0 = pt(o, o.status === 1 ? 'from' : (o.to !== o.from || o.toPos ? 'to' : 'from')); if (!P0 || (o.ts && o.ts[k]) || ARR[o.id + k] || haversine(live, P0) > 0.12) return; ARR[o.id + k] = 1; put('orders', o.id, { ts: { ...(o.ts || {}), [k]: Date.now() } }, true); });
  if (navOn) navTick();
  if (view() === 'pro') renderPro();
}
const ARR = {}; let prevSent = null; // avant-dernière position envoyée (même calcul que chez le client)
let lastPros = null, SHR = [], shrStop = null, POSOK = null;
// espèces : commission due à Speed sur les courses payées en espèces, moins les versements enregistrés par l'équipe ; au-delà de la limite, plus de nouvelles courses
let CASHS = [], RESP = [], myCashMax = null;
function cashState() { const due = orders.filter(o => o.pid === UID).reduce((a, o) => a + cashDue(o), 0), paid = CASHS.reduce((a, x) => a + (+x.amt || 0), 0) - RESP.reduce((a, x) => a + (+x.amtC || 0) / 100, 0), lim = myCashMax != null ? myCashMax : +(cfg.cashMax || 0), bal = due - paid; return { bal, lim, over: lim > 0 && bal > lim }; }
function sendPos(now) {
  const L = live; if (!L) return;
  const act = orders.filter(o => o.pid === UID && (o.status === 1 || o.status === 2)), vis = [...new Set([...act.map(o => o.cid), ...act.map(o => o.rid && o.status === 1 ? o.rid : null)].filter(Boolean))].slice(0, 6); // les clients d'abord
  // Avant : UN seul refus (réseau, règles en cours de publication) coupait l'envoi dans « pos » jusqu'au redémarrage de l'appli :
  // le chauffeur se voyait sur sa carte, le client ne recevait plus rien. Maintenant : nouvel essai toutes les 20 s.
  if (POSOK !== false || now - posTry > 20e3) { posTry = now;
    const d = { lat: +L.lat.toFixed(6), lon: +L.lon.toFixed(6), hd: myHd, at: now, on: true, veh: +me.veh || 0, fleet: me.fleet || '', vis, ...(WST && !posMin ? { svc: WST.on } : {}) };
    const ok = () => { const was = POSOK; POSOK = true; if (was === false) renderPro(); }, ko = e => { console.warn('pos', e); POSOK = false; renderPro(); };
    store.put('pos', UID, d, 'set').then(ok).catch(e => { if (d.fleet) { d.fleet = ''; return store.put('pos', UID, d, 'set').then(ok).catch(ko); } if (!('svc' in d)) return ko(e); // règles plus anciennes que l'appli : même position, sans le champ ajouté depuis
      const { svc: _, ...m } = d; return store.put('pos', UID, m, 'set').then(() => { posMin = true; ok(); }).catch(ko); }); }
  // secours (« pos » refusé) : position aussi dans la fiche du chauffeur, seulement pendant une course
  // pros : position approchée (≈ 400 m) au plus une fois par minute, ou signe de vie toutes les 2 min
  const Z = proPos(), g = geohash(Z.lat, Z.lon, 6), cl = { lat: coarse(Z.lat), lon: coarse(Z.lon) }; // hors de la zone Speed : village choisi, comme sur la carte du chauffeur
  if (!lastPros || ((lastPros.g !== g || lastPros.cl.lat !== cl.lat || lastPros.cl.lon !== cl.lon) && now - lastPros.t >= 60e3) || now - lastPros.t > 2 * 60e3) { lastPros = { g, cl, t: now }; lastBeat = now; store.put('pros', UID, { ogh: g, cl, seen: now, approx: false }, true).catch(() => saveMe()); }
  // partage de la course en direct (lien envoyé par le client) : la position va aussi dans le partage
  SHR.filter(x => x.exp > now && act.some(o => o.id === x.oid)).forEach(x => store.put('shares', x.id, { lat: +L.lat.toFixed(5), lon: +L.lon.toFixed(5), hd: myHd, at: now }, true).catch(() => {}));
}
window.__speedPos = (lat, lon, x) => onPos(lat, lon, x); // tests de charge (position simulée)
// GPS du chauffeur : actif seulement quand il est en ligne
function approxPos() {
  if (!me.online || live || proSt !== 'approved' || !store) return; const V = P[me.at]; if (!V) return;
  const now = Date.now(), g = geohash(V.lat, V.lon, 6), cl = { lat: coarse(V.lat), lon: coarse(V.lon) };
  lastPros = { g, cl, t: now }; lastBeat = now; store.put('pros', UID, { ogh: g, cl, seen: now, approx: true }, true).catch(() => {});
}
let gpsOnAt = 0;
function gps(on) {
  if (on && !gpsWatch) {
    gpsOnAt = Date.now(); gpsDenied = false; POSOK = null; lastSent = null;
    if (SL) {
      gpsWatch = 'native';
      Promise.resolve(SL.addListener('location', p => onPos(p.lat, p.lon, p))).then(h => { slHandle = h; });
      // service Android au premier plan : la position continue écran verrouillé et appli en arrière-plan (Huawei compris, sans Google)
      SL.start({ title: 'Speed', text: t('gpsNotif'), interval: 3000, distance: 4 }).catch(e => { if (/permission|denied/i.test(String(e && (e.message || e)))) gpsDenied = true; renderPro(); });
      if (!ls.get('osgo-batt')) { ls.set('osgo-batt', '1'); SL.battery({ ask: true }).catch(() => {}); } // Huawei : ne pas couper l'appli
      // première position tout de suite (dernière connue du téléphone), puis secours si le GPS ne répond pas (intérieur, Huawei sans Google)
      Promise.resolve(SL.getCurrent({})).then(p => { if (p && p.lat != null && !live) onPos(p.lat, p.lon); }).catch(() => {});
      setTimeout(() => { if (me.online && !live && navigator.geolocation) try { navigator.geolocation.getCurrentPosition(p => { if (!live) onPos(p.coords.latitude, p.coords.longitude); }, () => {}, { enableHighAccuracy: false, maximumAge: 600000, timeout: 15000 }); } catch (e) {} }, 4000);
    } else if (navigator.geolocation) {
      gpsWatch = navigator.geolocation.watchPosition(p => onPos(p.coords.latitude, p.coords.longitude, { acc: p.coords.accuracy, heading: p.coords.heading, speed: p.coords.speed }), e => { if (e && e.code === 1) { gpsDenied = true; live = null; } renderPro(); }, { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 }); // délai dépassé : la dernière vraie position est gardée
    }
    // toujours pas de position après 25 s : position approximative = centre du village choisi dans le profil,
    // pour que le chauffeur reçoive quand même les commandes (corrigée dès que le GPS répond)
    setTimeout(approxPos, 25000);
  }
  if (!on && gpsWatch != null) {
    if (gpsWatch === 'native') { SL.stop().catch(() => {}); if (slHandle) slHandle.remove(); slHandle = null; }
    else navigator.geolocation.clearWatch(gpsWatch);
    gpsWatch = null; live = null;
    // hors ligne : plus personne ne voit la position (liste des clients autorisés vidée)
    if (store && POSOK !== false) store.put('pos', UID, { on: false, vis: [], at: Date.now() }, 'set').catch(() => {});
  }
}

// Voiture à l'arrêt : Android n'envoie plus rien tant qu'on n'a pas bougé de 4 m, et le client lisait « signal perdu ».
// On redemande alors une vraie position au téléphone (jamais une ancienne position présentée comme neuve).
function gpsPulse() {
  if (!me.online || gpsWatch == null || !store || proSt !== 'approved') return;
  const now = Date.now(), job = orders.some(o => o.pid === UID && (o.status === 1 || o.status === 2)), every = job ? 31e3 : 182e3; // juste après l'échéance du signe de vie (30 s en course, 3 min en attente)
  if (now - Math.max(liveAt, lastSent ? lastSent.t : 0) < every && live) return; if (now - askAt < 10e3) return; askAt = now;
  const got = (la, lo, x) => { if (me.online) onPos(la, lo, x); };
  if (SL) Promise.resolve(SL.getCurrent({})).then(p => { if (p && p.lat != null) got(p.lat, p.lon, p); }).catch(() => {});
  else if (navigator.geolocation) navigator.geolocation.getCurrentPosition(p => got(p.coords.latitude, p.coords.longitude, { acc: p.coords.accuracy, heading: p.coords.heading, speed: p.coords.speed }), e => { if (e && e.code === 1 && !gpsDenied) { gpsDenied = true; live = null; renderPro(); } }, { enableHighAccuracy: true, maximumAge: 60000, timeout: 10000 }); // dernière position confirmée par le téléphone il y a moins d'une minute, ou une nouvelle
}
setInterval(gpsPulse, 5000);
// état du GPS, dit clairement : avant, le chauffeur voyait sa voiture au centre de son village alors qu'aucune position n'existait
const gpsState = () => !me.online ? '' : gpsDenied ? 'gpsDen' : !live ? 'gpsNo' : !inZone(live) ? 'gpsOut' : POSOK === false ? 'gpsBad' : '';
const gpsBar = () => { const k = gpsState(); return k && !(k === 'gpsNo' && Date.now() - gpsOnAt < 6000) ? `<div class="gpsw" role="status"><span>📍 ${esc(t(k))}</span>${k === 'gpsOut' ? '' : `<button type="button" data-a="gpsTry">${esc(t('gpsTry'))}</button>`}</div>` : ''; };

// ---------- administration ----------
function renderAdmin() {
  const okA = !!(store && store.isAdmin); $('#alog').hidden = okA || !store; $('#adminbody').hidden = !okA; $('#aacc').hidden = !okA; if (!okA) $('#amenu').hidden = true;
  if (!okA) return;
  { const n = (store.admin && store.admin.name) || store.email || 'A'; $('#aacc').textContent = n.trim().charAt(0).toUpperCase(); $('#aacc').title = t('acct'); }
  $('#awho').textContent = t('aWho', store.email || '') + (store.admin && store.admin.job ? ' · ' + store.admin.job : '');
  ADMIN.render();
}
// ---------- restaurant ----------
Object.assign(T.fr, { rsCan: 'Annulées', rqPh: '🔎 N° de commande' }); Object.assign(T.ar, { rsCan: 'الملغاة', rqPh: '🔎 رقم الطلب' }); Object.assign(T.en, { rsCan: 'Cancelled', rqPh: '🔎 Order number' });
Object.assign(T.fr, { rHome: 'Accueil' }); Object.assign(T.ar, { rHome: 'الرئيسية' }); Object.assign(T.en, { rHome: 'Home' });
Object.assign(T.fr, { gMorn: n => n ? `Bonjour ${n}` : 'Bonjour', gEve: n => n ? `Bonsoir ${n}` : 'Bonsoir', gSub: 'Que voulez-vous aujourd’hui ?', gFeat: 'Restaurants à la une', gNow: 'Commander' });
Object.assign(T.ar, { gMorn: n => n ? `صباح الخير، ${n}` : 'صباح الخير', gEve: n => n ? `مساء الخير، ${n}` : 'مساء الخير', gSub: 'ماذا تريد اليوم؟', gFeat: 'مطاعم مميزة', gNow: 'اطلب الآن' });
Object.assign(T.en, { gMorn: n => n ? `Good morning, ${n}` : 'Good morning', gEve: n => n ? `Good evening, ${n}` : 'Good evening', gSub: 'What do you need today?', gFeat: 'Featured restaurants', gNow: 'Order now' });
Object.assign(T.fr, { pbHome: 'Accueil', pbEarn: 'Gains', pbMore: 'Plus' });
Object.assign(T.ar, { pbHome: 'الرئيسية', pbEarn: 'الأرباح', pbMore: 'المزيد' });
Object.assign(T.en, { pbHome: 'Home', pbEarn: 'Earnings', pbMore: 'More' });
Object.assign(T.fr, { hFoodT: 'Livraison de repas', hAll: 'Voir tout' });
Object.assign(T.ar, { hFoodT: 'توصيل الطعام', hAll: 'عرض الكل' });
Object.assign(T.en, { hFoodT: 'Food delivery', hAll: 'See all' });
Object.assign(T.fr, { rMinAgo: m => `il y a ${m} min`, rsNew: "Nouvelles", rsCur: "Préparation", rsWait: "Prêtes", rsDone: "Terminées", rStats: "Statistiques", rStatsT: "Statistiques", rP1: "Aujourd’hui", rP7: "7 jours", rP30: "30 jours", rJustNow: "à l’instant", rSub: "Sous-total", rDrvRole: "Livreur Speed", rPrepQ: "Accepter — prête dans :", rMin: "min", rkSales: "Ventes", rkOrders: "Commandes", rkAvg: "Panier moyen", rkPrep: "Préparation moy.", rkCom: "Commission Speed", rTop: "Plats les plus vendus", rHours: "Commandes par heure", rNoData: "Pas encore de ventes sur cette période." });
Object.assign(T.ar, { rMinAgo: m => `قبل ${m} د`, rsNew: "جديدة", rsCur: "تحضير", rsWait: "جاهزة", rsDone: "منجزة", rStats: "الإحصائيات", rStatsT: "الإحصائيات", rP1: "اليوم", rP7: "7 أيام", rP30: "30 يوماً", rJustNow: "الآن", rSub: "المجموع الفرعي", rDrvRole: "موصّل Speed", rPrepQ: "قبول — جاهز خلال:", rMin: "د", rkSales: "المبيعات", rkOrders: "الطلبات", rkAvg: "متوسط الطلب", rkPrep: "متوسط التحضير", rkCom: "عمولة Speed", rTop: "الأطباق الأكثر مبيعاً", rHours: "الطلبات حسب الساعة", rNoData: "لا مبيعات بعد في هذه الفترة." });
Object.assign(T.en, { rMinAgo: m => `${m} min ago`, rsNew: "New", rsCur: "Preparing", rsWait: "Ready", rsDone: "Done", rStats: "Statistics", rStatsT: "Statistics", rP1: "Today", rP7: "7 days", rP30: "30 days", rJustNow: "just now", rSub: "Subtotal", rDrvRole: "Speed courier", rPrepQ: "Accept — ready in:", rMin: "min", rkSales: "Sales", rkOrders: "Orders", rkAvg: "Average order", rkPrep: "Avg. preparation", rkCom: "Speed commission", rTop: "Best-selling dishes", rHours: "Orders by hour", rNoData: "No sales in this period yet." });
let rfTouched = false, rPer = 1;
// ---- QR de retrait : le restaurant l'affiche, le livreur le scanne ----
const HC = {}, hcChk = {}, hcBusy = new Set();
const libs = {};
const loadLib = (src, g) => window[g] ? Promise.resolve(window[g]) : (libs[src] = libs[src] || new Promise((ok, ko) => { const sc = document.createElement('script'); sc.src = src; sc.onload = () => ok(window[g]); sc.onerror = ko; document.head.appendChild(sc); }));
function hcEnsure(oid) {
  if (hcBusy.has(oid) || (HC[oid] && Date.now() - (hcChk[oid] || 0) < 4000)) return; hcBusy.add(oid); hcChk[oid] = Date.now();
  (async () => { let d = null; try { d = await store.get('hcodes', oid); } catch (e) {}
    if (!d) { const a = new Uint32Array(1); crypto.getRandomValues(a); const c = HC[oid] || String(100000 + a[0] % 900000); if (await put('hcodes', oid, { rid: rid0(), c })) d = { c }; }
    if (!d) { try { d = await store.get('hcodes', oid); } catch (e) {} } // code créé au même instant par un autre téléphone du restaurant : on prend le sien
    hcBusy.delete(oid); if (d && HC[oid] !== d.c) { HC[oid] = d.c; renderResto(); } else if (!d && !HC[oid]) setTimeout(renderResto, 4500); /* réseau coupé : nouvel essai seul, sans attendre un autre changement */ })();
}
function qrSvg(txt) {
  if (!window.qrcode) { loadLib('js/vendor/qrcode.js', 'qrcode').then(() => renderResto()).catch(() => {}); return ''; }
  const q = window.qrcode(0, 'M'); q.addData(txt); q.make(); return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
}
async function scanQR(oid) {
  const ov = document.createElement('div'); ov.className = 'qrscan';
  ov.innerHTML = `<div class="qrvw"><video playsinline autoplay muted></video><div class="qrfr"></div><pre class="qrdiag" hidden></pre></div>
    <div class="qrtools"><button type="button" class="qrlens">📷 <span></span></button><div class="qrzw" hidden><span class="qrzmin"></span><input type="range" class="qrz" aria-label="zoom"><b class="qrzv"></b></div><button type="button" class="qrtorch" hidden>🔦</button><button type="button" class="qrinfo">ℹ️</button></div>
    <div class="qrbot"><b>${esc(t('qrScanT'))}</b><p class="note">${esc(t('qrTip'))}</p><p class="note qrerr" role="alert"></p><div class="qrman"><input inputmode="numeric" maxlength="6" autocomplete="off" placeholder="${esc(t('qrManPh'))}"><button class="pri" type="button" data-k="ok">${esc(t('qrManOk'))}</button></div><button type="button" class="txtb" data-k="x">${esc(t('qrClose'))}</button></div>`;
  document.body.appendChild(ov);
  const v = ov.querySelector('video'), err = ov.querySelector('.qrerr'), dg = ov.querySelector('.qrdiag'); let st = null, live = true, tr = null, n = 0, cams = [], ci = -1;
  const stop = () => { if (st) st.getTracks().forEach(x => x.stop()); st = null; };
  const close = () => { live = false; stop(); ov.remove(); };
  const submit = async c => { c = String(c || '').replace(/[٠-٩]/g, x => '٠١٢٣٤٥٦٧٨٩'.indexOf(x)).trim(); /* code tapé avec un clavier arabe */ if (!/^[0-9]{6}$/.test(c)) { err.textContent = t('qrBad'); return; }
    live = false; const o0 = orders.find(x => x.id === oid) || {}; const ok = await put('orders', oid, { rstatus: 'picked', hc: c, ts: { ...(o0.ts || {}), pk: Date.now() } }, true);
    if (ok) { try { navigator.vibrate && navigator.vibrate(60); } catch (e) {} close(); renderPro(); } else { err.textContent = t('qrBad'); live = true; loop(); } };
  ov.querySelector('[data-k="x"]').onclick = close;
  ov.querySelector('[data-k="ok"]').onclick = () => submit(ov.querySelector('.qrman input').value);
  const read = txt => { const m = /^SPD:([^:]+):([0-9]{6})$/.exec(String(txt || '').trim()); if (!m) return false; if (m[1] !== oid) { err.textContent = t('qrOther'); return false; } submit(m[2]); return true; };
  let det = null; const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
  // analyse : image entière, puis (une fois sur deux) le centre agrandi en mémoire — l'image affichée n'est jamais agrandie
  const frame = center => { const W = v.videoWidth, H = v.videoHeight, f = center ? 2 : 1, sw = W / f, sh = H / f, sx = (W - sw) / 2, sy = (H - sh) / 2, out = Math.min(1280, Math.round(center ? sw * 2 : sw));
    cv.width = out; cv.height = Math.round(sh * out / sw); cx.drawImage(v, sx, sy, sw, sh, 0, 0, cv.width, cv.height); return cv; };
  const loop = async () => { if (!live) return;
    try { if (v.readyState >= 2 && v.videoWidth) { const c = n++ % 2 === 1;
      if (det) { const r = await det.detect(c ? frame(true) : v); if (r[0] && read(r[0].rawValue)) return; }
      else if (window.jsQR) { const f = frame(c), r = window.jsQR(cx.getImageData(0, 0, f.width, f.height).data, f.width, f.height, { inversionAttempts: 'dontInvert' }); if (r && read(r.data)) return; } } } catch (e) {}
    setTimeout(loop, 140); };
  const fx = x => (+x).toFixed(2).replace(/\.?0+$/, '');
  function diag() { if (!tr) return; const S = tr.getSettings ? tr.getSettings() : {}, C = tr.getCapabilities ? tr.getCapabilities() : {}, cam = cams[ci] || {};
    dg.textContent = [`Speed ${(document.querySelector('script[src*="app.js"]') || {}).src?.split('v=')[1] || '?'} · SW ${navigator.serviceWorker && navigator.serviceWorker.controller ? 'oui' : 'non'}`,
      `${t('qrdLens')} : ${tr.label || cam.label || '?'} (${ci + 1}/${cams.length})`, `facingMode : ${S.facingMode || '?'} · resizeMode : ${S.resizeMode || '?'}`,
      `${t('qrdRes')} : ${S.width}×${S.height} (vidéo ${v.videoWidth}×${v.videoHeight}) · max ${C.width ? C.width.max : '?'}×${C.height ? C.height.max : '?'}`,
      `zoom : ${S.zoom != null ? fx(S.zoom) : '—'} (min ${C.zoom ? fx(C.zoom.min) : '—'} · max ${C.zoom ? fx(C.zoom.max) : '—'})`, `focus : ${S.focusMode || '—'} · ${(C.focusMode || []).join('/') || '—'}`,
      `${t('qrdCams')} : ${cams.map((d, k) => (k === ci ? '▶ ' : '') + (d.label || 'caméra ' + (k + 1))).join(' | ')}`].join('\n'); }
  async function open(devId) {
    stop(); err.textContent = '';
    st = await rearStream('environment', true, devId); if (!live) { stop(); return; } v.srcObject = st; v.play && v.play().catch(() => {});
    tr = st.getVideoTracks()[0]; const cp = tr.getCapabilities ? tr.getCapabilities() : {}, S = tr.getSettings ? tr.getSettings() : {};
    cams = await cameras(); ci = cams.findIndex(d => d.deviceId === S.deviceId);
    ov.querySelector('.qrlens span').textContent = `${ci + 1}/${cams.length}`;
    const w = ov.querySelector('.qrzw'), z = ov.querySelector('.qrz'), zv = ov.querySelector('.qrzv');
    if (cp.zoom && cp.zoom.max > cp.zoom.min) { w.hidden = false; z.min = cp.zoom.min; z.max = Math.min(cp.zoom.max, 8); z.step = cp.zoom.step || 0.1; z.value = S.zoom != null ? S.zoom : cp.zoom.min;
      ov.querySelector('.qrzmin').textContent = fx(cp.zoom.min) + '×'; zv.textContent = fx(z.value) + '×';
      z.oninput = () => { zv.textContent = fx(z.value) + '×'; tr.applyConstraints({ advanced: [{ zoom: +z.value }] }).then(diag).catch(() => {}); }; } else w.hidden = true;
    const tb = ov.querySelector('.qrtorch'); tb.hidden = !cp.torch; let on = false; tb.onclick = () => { on = !on; tb.classList.toggle('on', on); tr.applyConstraints({ advanced: [{ torch: on }] }).catch(() => {}); };
    v.onclick = () => { if (cp.focusMode && cp.focusMode.includes('single-shot')) tr.applyConstraints({ advanced: [{ focusMode: 'single-shot' }] }).then(() => setTimeout(() => tr.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {}), 1500)).catch(() => {}); };
    v.onloadedmetadata = diag; setTimeout(diag, 800); diag();
  }
  // changer d'objectif : toutes les caméras du téléphone, l'une après l'autre (le choix est gardé pour la prochaine fois)
  // choix du chauffeur gardé (identifiant + nom de la caméra : retrouvé même si l'identifiant change après une mise à jour)
  const keep = () => { const c = cams[ci]; if (c) ls.set('osgo-qrcam', JSON.stringify({ id: c.deviceId, label: c.label || '' })); };
  ov.querySelector('.qrlens').onclick = async () => { if (!cams.length) return; const k = (ci + 1) % cams.length; try { await open(cams[k].deviceId); keep(); } catch (e) { err.textContent = t('qrNoCam') + ' (' + (e.name || e) + ')'; } };
  ov.querySelector('.qrinfo').onclick = () => { dg.hidden = !dg.hidden; diag(); };
  try {
    if ('BarcodeDetector' in window) { try { const f = await BarcodeDetector.getSupportedFormats(); if (f.includes('qr_code')) det = new BarcodeDetector({ formats: ['qr_code'] }); } catch (e) {} }
    if (!det) await loadLib('js/vendor/jsQR.js', 'jsQR');
    // 1) le choix gardé du chauffeur ; 2) sinon la caméra arrière principale : « camera2 0, facing back » (Android, Huawei), « Back Camera » (iPhone)
    let sv = null; try { sv = JSON.parse(ls.get('osgo-qrcam') || 'null'); } catch (e) { sv = null; } if (typeof sv === 'string') sv = { id: sv };
    let ok = false; if (sv && sv.id) { try { await open(sv.id); ok = true; } catch (e) {} }
    if (!ok) { await open(null); }
    const want = sv && sv.label ? cams.find(d => d.label === sv.label) : cams.find(d => /^camera2? 0\b.*back/i.test(d.label || '')) || cams.find(d => /^back camera$/i.test((d.label || '').trim()));
    if (want && cams[ci] && want.deviceId !== cams[ci].deviceId) { try { await open(want.deviceId); } catch (e) {} }
    loop();
  } catch (e) { err.textContent = t('qrNoCam') + ' (' + (e.name || e) + ')'; }
}
Object.assign(T.fr, { qrdLens: 'Objectif', qrdRes: 'Résolution', qrdCams: 'Caméras' }); Object.assign(T.ar, { qrdLens: 'العدسة', qrdRes: 'الدقة', qrdCams: 'الكاميرات' }); Object.assign(T.en, { qrdLens: 'Lens', qrdRes: 'Resolution', qrdCams: 'Cameras' });
Object.assign(T.fr, { qrTip: 'Tenez le téléphone à 15–30 cm du code. 📷 change d’objectif, ℹ️ affiche les réglages de la caméra.' });
Object.assign(T.ar, { qrTip: 'أمسك الهاتف على بعد 15–30 سم من الرمز. 📷 لتغيير العدسة، ℹ️ لعرض إعدادات الكاميرا.' });
Object.assign(T.en, { qrTip: 'Hold the phone 15–30 cm from the code. 📷 switches lens, ℹ️ shows the camera settings.' });
function renderRStats(mine) {
  const since = Date.now() - rPer * 864e5, L = (mine || orders.filter(o => o.rid === rid0())).filter(o => (o.createdAt || 0) >= since && o.status >= 0 && ['accepted', 'ready', 'picked'].includes(o.rstatus));
  const sales = L.reduce((a, o) => a + (+o.sub || 0), 0), dishes = {};
  L.forEach(o => (o.items || []).forEach(i => { const k = i.bn || i.n || '?'; dishes[k] = dishes[k] || { q: 0, v: 0 }; dishes[k].q += +i.q || 1; dishes[k].v += (+i.p || 0) * (+i.q || 1); }));
  const top = Object.entries(dishes).sort((a, b) => b[1].q - a[1].q).slice(0, 6), mx = top.length ? top[0][1].q : 1;
  const hrs = Array.from({ length: 24 }, (_, h) => L.filter(o => new Date(o.createdAt).getHours() === h).length), hm = Math.max(1, ...hrs);
  $$('#rsper [data-rp]').forEach(b => b.classList.toggle('on', +b.dataset.rp === rPer));
  setKeep($('#rstats'), `<div class="rkpi">${[[t('rkSales'), eur(sales)], [t('rkOrders'), String(L.length)], [t('rkAvg'), L.length ? eur(sales / L.length) : '—'], [t('rkCom'), eur(L.reduce((a, o) => a + (+o.sub || 0) * rcAt(o) / 100, 0))]].map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>
    <section class="rbox"><h3>${esc(t('rTop'))}</h3>${top.length ? top.map(([n, d]) => `<div class="rbar"><span>${esc(n)}</span><i style="width:${Math.round(d.q / mx * 100)}%"></i><b>${d.q}×</b></div>`).join('') : `<p class="note">${esc(t('rNoData'))}</p>`}</section>
    <section class="rbox"><h3>${esc(t('rHours'))}</h3><div class="rhrs">${hrs.map((v, h) => `<span title="${h}h" style="height:${Math.max(3, Math.round(v / hm * 100))}%"></span>`).join('')}</div><div class="dax"><span>0h</span><span>6h</span><span>12h</span><span>18h</span><span>23h</span></div></section>`);
}
// ---- Centre d'aide : réclamations suivies (client, chauffeur, restaurant) ; l'équipe répond dans l'administration ----
let TK = [], tkStop = null, tkOpen = '';
function tkStart() { if (tkStop || !store || !UID) return; tkStop = store.watch('tickets', [['uid', '==', UID]], d => { TK = (d || []).sort((a, b) => (b.upd || b.at) - (a.upd || a.at)); renderTickets(); }); }
function renderTickets() {
  // l'ancien formulaire de réclamation est remplacé par la messagerie Speed Support ; les anciennes réclamations restent consultables
  $$('[data-tk]').forEach(el => {
    const n = LC ? LC.unread() : 0, nc = LC ? LC.convs().length : 0;
    el.innerHTML = `<b>🎧 ${esc(t('tkT2'))}</b><p class="note">${esc(t('tkS2'))}</p>
      <div class="acts"><button class="pri gbig" data-a="supnew">💬 ${esc(t('tkChat'))}</button>${nc ? `<button class="gbig ghost" data-a="suphist">☰ ${esc(t('tkHist'))}${n ? ` <i class="supn">${n}</i>` : ''}</button>` : ''}</div>
      <p class="note tkalt">${esc(t('tkAlt'))} <a href="mailto:${esc(SUP.em || SUP_EMAIL)}" dir="ltr">✉ ${esc(SUP.em || SUP_EMAIL)}</a></p>
      ${TK.length ? `<h4 class="tkoldh">${esc(t('tkOld'))}</h4><div class="tklist">${TK.map(k => `<details class="tk ${k.st}" ${tkOpen === k.id ? 'open' : ''} data-tkid="${esc(k.id)}"><summary><b>${esc(t('tkC_' + k.cat) || '')}</b> · <span class="tkst ${k.st}">${esc(t('tkSt_' + k.st))}</span>${(k.msgs || []).slice(-1)[0] && (k.msgs || []).slice(-1)[0].by === 'a' ? ' 💬' : ''}</summary>
      <div class="tkth">${(k.msgs || []).map(m => `<div class="tkm ${m.by}"><small>${esc(m.by === 'a' ? t('tkTeam') : t('tkMe'))} · ${esc(new Date(m.at).toLocaleString(lang === 'ar' ? 'ar-SY' : lang, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</small><p>${esc(m.txt)}</p></div>`).join('')}</div>
      ${k.st !== 'closed' ? `<div class="row"><input class="tkrep" maxlength="600" placeholder="${esc(t('tkReply'))}"><button data-a="tkRep" data-id="${esc(k.id)}">${esc(t('tkSend'))}</button></div>` : ''}</details>`).join('')}</div>` : ''}`;
  });
}
const SUP_EMAIL = 'support@speedsweida.com'; // contact secondaire (l'admin peut le changer dans Réglages › Support)
Object.assign(T.fr, { tkAlt: 'Autre moyen de contact :', tkT2: 'Speed Support', tkS2: 'Une question, un problème ? Écrivez-nous directement : un employé Speed vous répond ici, en direct.', tkChat: 'Écrire au support', tkHist: 'Mes conversations', tkOld: 'Réclamations précédentes' });
Object.assign(T.ar, { tkAlt: 'طريقة تواصل أخرى:', tkT2: 'دعم Speed', tkS2: 'عندك سؤال أو مشكلة؟ اكتب لنا مباشرة: موظف من Speed بيرد عليك هون مباشرة.', tkChat: 'راسل الدعم', tkHist: 'محادثاتي', tkOld: 'شكاوى سابقة' });
Object.assign(T.en, { tkAlt: 'Other way to contact us:', tkT2: 'Speed Support', tkS2: 'A question or a problem? Write to us directly: a Speed agent answers you here, live.', tkChat: 'Write to support', tkHist: 'My conversations', tkOld: 'Previous complaints' });
// ---- Speed Go : favoris, adresses enregistrées, recommander, SOS, suppression du compte ----
const SOSN = { police: '112', amb: '110', fire: '113' }; // Syrie : police 112, ambulance 110, pompiers 113
const favR = () => (acct && Array.isArray(acct.favR) ? acct.favR : []);
const addrs = () => (acct && acct.addrs) || {};
const savePriv = d => { acct = { ...(acct || {}), ...d }; return put('private', UID, d, true); };
function renderMpSaved() {
  const A = addrs(), el = $('#mpsv'); if (!el) return;
  el.innerHTML = ['home', 'work'].filter(k => A[k]).map(k => `<button type="button" data-go="${k}">${k === 'home' ? '🏠' : '💼'} ${esc(t(k === 'home' ? 'adHome' : 'adWork'))}</button>`).join('');
  $$('.mpsave [data-sv]').forEach(b => { b.textContent = (b.dataset.sv === 'home' ? '🏠 ' : '💼 ') + t(b.dataset.sv === 'home' ? 'adSaveH' : 'adSaveW'); });
}
function renderDelCard() {
  const el = $('#cdel'); if (!el) return; const r = acct && acct.delReq;
  el.innerHTML = r ? `<b>${esc(t('delT'))}</b><p class="note">${esc(t('delSent', new Date(r).toLocaleDateString(lang === 'ar' ? 'ar-SY' : lang)))}</p><button data-a="delUndo">${esc(t('delUndo'))}</button>`
    : `<b>${esc(t('delT'))}</b><p class="note">${esc(t('delS'))}</p><button class="danger" data-a="delAsk">${esc(t('delBtn'))}</button>`;
}
function sosOpen(o) {
  let el = $('#sosm'); if (!el) { el = document.createElement('div'); el.id = 'sosm'; el.className = 'sosm'; document.body.appendChild(el); }
  const here = myPos || (gpsLast && { lat: gpsLast.lat, lon: gpsLast.lon }) || null;
  el.hidden = false;
  el.innerHTML = `<div class="sosp" role="dialog" aria-modal="true"><h2>🆘 ${esc(t('sosT'))}</h2><p class="note">${esc(t('sosS'))}</p>
    <a class="sosb red" href="tel:${SOSN.police}">👮 ${esc(t('sosPol'))} · ${SOSN.police}</a><a class="sosb red" href="tel:${SOSN.amb}">🚑 ${esc(t('sosAmb'))} · ${SOSN.amb}</a><a class="sosb red" href="tel:${SOSN.fire}">🚒 ${esc(t('sosFire'))} · ${SOSN.fire}</a>
    <button class="sosb" data-a="sosShare" data-id="${esc(o ? o.id : '')}">📍 ${esc(t('sosShare'))}</button><button class="sosb" data-a="sosSpeed" data-id="${esc(o ? o.id : '')}">📣 ${esc(t('sosSpeed'))}</button>
    <p class="note" id="sosmsg" aria-live="polite"></p><button class="txtb" data-a="sosX">${esc(t('qrClose'))}</button></div>`;
}
// suivi : état « signal perdu » / « hors connexion » mis à jour même sans nouvelle position
const DRVP = {}; setInterval(() => { if (TRK && !document.hidden) renderClient(); }, 3000);
// écran éteint ou autre appli : on n'écoute plus la position (chaque envoi était lu pour rien) ; reprise immédiate au retour
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (TRK) renderClient(); return; } Object.keys(DRVW).forEach(k => { try { DRVW[k](); } catch (e) {} delete DRVW[k]; delete DRVP[k]; }); }); window.addEventListener('online', () => { if (TRK) renderClient(); }); window.addEventListener('offline', () => { if (TRK) renderClient(); });
const DRVL = {}; let TRK = null; let HELP = null, GUIDE = null, LC = null, DISPC = null;
// conseils : suivent l'étape en cours sans tout redessiner
setInterval(() => { if (GUIDE) GUIDE.tick(); }, 1000);
let gpsLast = null; let tipP = 0; /* pourboire en % */ let cpn = null; /* code promo appliqué */ const DRV = {}, DRVW = {};
const sosPos = () => new Promise(ok => { try { navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lon: p.coords.longitude }), () => ok(gpsLast || myPos || null), { enableHighAccuracy: true, timeout: 8000 }); } catch (e) { ok(gpsLast || myPos || null); } });
function againOrder(o) {
  $$('#v-client .tabs button')[0].click();
  if (isMoto(o.service) && !motoOn(cfg)) { if (GUIDE) GUIDE.toast(motoT(lang, 'off')); return; }
  svc = o.service; pinFrozen = false; toPin = o.toPos || null; myPos = o.service !== 'food' && o.fromPos ? o.fromPos : null; fq = ''; cart = {};
  if (o.from && P[o.from]) $('#from').value = o.from; if (o.to && P[o.to]) $('#to').value = o.to;
  if (o.service === 'food' && o.rid) { $('#resto').value = o.rid; const r = curResto();
    if (r && r.id === o.rid) { (o.items || []).forEach(it => { const m = r.menu.find(x => (it.mid ? x.id === it.mid : x.n === it.n) && x.av !== false); if (m) { const c = it.no ? againCode(m, it) : { code: it.opt || '' }; if (c.lost) setTimeout(() => GUIDE && GUIDE.toast(ING.T('changed')), 600); cart[r.id + ':' + m.id + (c.code ? '|' + c.code : '')] = it.q || 1; } }); fstep = Object.keys(cart).length ? 'cart' : 'menu'; } else fstep = 'list'; }
  cstep = 'form';
  renderMenu(); renderClientForm(); window.scrollTo(0, 0);
}
// ---- Le restaurant demande un livreur Speed pour une commande reçue par téléphone ou WhatsApp ----
let rdOpen = false, rdMsg = '';
function rdQuote() {
  const to = ($('#rdto') || {}).value || rme.at, A = P[rme.at], B = P[to], rt = A && B && to !== rme.at ? route(A, B, renderRdlv) : { km: 0, min: 0 };
  const sub = Math.max(0, (+(($('#rdval') || {}).value) || 0) / R()), fee = cfg.fb + cfg.fk * (+rt.km || 0);
  const pre = ($('[name=rdpay]:checked') || {}).value === 'pre';
  return { to, rt, sub, fee, total: sub + fee, pre, collect: pre ? fee : sub + fee };
}
function renderRset() {
  const el = $('#rset'); if (!el) return;
  if (el.dataset.done !== lang) { el.dataset.done = lang;
    const days = { fr: ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'], ar: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'], en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] }[lang] || [], H = rme.hours || {};
    el.innerHTML = `<div class="card rsetc"><b>⚙️ ${esc(t('rsT'))}</b>
      <h4>🕒 ${esc(t('rsHours'))}</h4><p class="note">${esc(t('rsHoursS'))}</p>
      <label class="tgl"><input type="checkbox" id="rshon" ${Object.keys(H).length ? 'checked' : ''}> ${esc(t('rsHoursOn'))}</label>
      <div class="rshrs">${[6, 0, 1, 2, 3, 4, 5].map(d => `<div class="rshr"><label><input type="checkbox" data-hd="${d}" ${H[d] || !Object.keys(H).length ? 'checked' : ''}> ${esc(days[d])}</label><input type="time" data-ha="${d}" value="${esc((H[d] || [])[0] || '10:00')}"><input type="time" data-hb="${d}" value="${esc((H[d] || [])[1] || '23:00')}"></div>`).join('')}</div>
      <h4>💵 ${esc(t('rsMin'))}</h4><label><span>${esc(t('rsMinL'))} (${esc(cfg.cur === 'SYP' ? 'ل.س' : '$')})</span><input id="rsmin" type="number" min="0" step="any" inputmode="decimal" value="${rme.minOrd ? +(rme.minOrd * R()).toFixed(2) : ''}"></label>
      <h4>🏷️ ${esc(t('rsPromo'))}</h4><div class="row"><label><span>${esc(t('rsPct'))}</span><input id="rspct" type="number" min="0" max="50" step="1" value="${rme.promo && rme.promo.pct || ''}"></label><label><span>${esc(t('rsPMin'))}</span><input id="rspmin" type="number" min="0" step="any" value="${rme.promo && rme.promo.min ? +(rme.promo.min * R()).toFixed(2) : ''}"></label></div>
      <h4>🏬 ${esc(t('brT'))}</h4><p class="note">${esc(t('brS'))}</p><div id="rsbr">${brRows()}</div><button type="button" class="txtb" data-a="rs-badd">＋ ${esc(t('brAdd'))}</button>
      <button class="pri" data-a="rs-save">${esc(t('save'))}</button><p class="note" id="rsmsg" aria-live="polite"></p></div>`; brDraw();
  }
  const bz = $('#rbusy'); if (bz) { const a = busyAdd(rme); bz.innerHTML = a ? `<div class="busyon">⏳ ${esc(t('rsBusyOn', a, Math.max(1, Math.round((rme.busy.until - Date.now()) / 60e3))))} <button data-a="rs-busy" data-m="0">${esc(t('rsBusyOff'))}</button></div>` : `<div class="busyoff"><span>${esc(t('rsBusyQ'))}</span><button data-a="rs-busy" data-m="10">+10 ${esc(t('rMin'))}</button><button data-a="rs-busy" data-m="20">+20 ${esc(t('rMin'))}</button></div>`; }
}
let RBR = null; // branches en cours de modification
function brRows() { if (!RBR) RBR = (rme.branches || []).map(b => ({ ...b })); return RBR.map((b, i) => `<div class="brrow"><select data-bra="${i}">${placeOptsHtml()}</select><input data-brp="${i}" type="tel" maxlength="20" placeholder="${esc(t('phone'))}" value="${esc(b.ph || '')}"><label class="tgl"><input type="checkbox" data-bro="${i}" ${b.on !== false ? 'checked' : ''}> ${esc(t('brOn'))}</label><button type="button" class="stx" data-a="rs-bdel" data-bi="${i}" aria-label="×">×</button></div>`).join('') || `<p class="note">${esc(t('brNone'))}</p>`; }
function brRead() { (RBR || []).forEach((b, i) => { const a = $(`[data-bra="${i}"]`), ph = $(`[data-brp="${i}"]`), on = $(`[data-bro="${i}"]`); if (a) b.at = a.value; if (ph) b.ph = ph.value.trim().slice(0, 20); if (on) b.on = on.checked; }); }
function brDraw() { const el = $('#rsbr'); if (!el) return; el.innerHTML = brRows(); (RBR || []).forEach((b, i) => { const a = $(`[data-bra="${i}"]`); if (a) a.value = b.at; }); }
function rsSave() {
  brRead(); rme.branches = (RBR || []).filter(b => P[b.at]).slice(0, 5).map(b => ({ id: b.id || newId('b'), at: b.at, ph: b.ph || '', on: b.on !== false })); RBR = null;
  const H = {}; if ($('#rshon').checked) $$('[data-hd]').forEach(c => { const d = c.dataset.hd; H[d] = c.checked ? [$(`[data-ha="${d}"]`).value || '10:00', $(`[data-hb="${d}"]`).value || '23:00'] : null; });
  rme.hours = H; rme.minOrd = Math.max(0, (+$('#rsmin').value || 0) / R());
  const pct = Math.min(50, Math.max(0, Math.round(+$('#rspct').value || 0))); rme.promo = pct ? { pct, min: Math.max(0, (+$('#rspmin').value || 0) / R()) } : null;
  saveResto(); $('#rsmsg').textContent = '✓ ' + t('rsSaved'); brDraw();
}
function renderRdlv() {
  const el = $('#rdlv'); if (!el) return;
  if (restoSt !== 'approved') { el.innerHTML = ''; return; }
  if (!rdOpen) { el.innerHTML = `<button class="pri rdgo" data-a="rd-open">🛵 ${esc(t('rdBtn'))}</button>${rdMsg ? `<p class="note ok">${esc(rdMsg)}</p>` : ''}`; return; }
  if (!el.querySelector('#rdval')) {
    const vs = Object.keys(P).sort((a, b) => nm(a).localeCompare(nm(b), lang)).map(id => `<option value="${esc(id)}"${id === rme.at ? ' selected' : ''}>${esc(nm(id))}</option>`).join('');
    el.innerHTML = `<div class="card rdcard"><b>🛵 ${esc(t('rdBtn'))}</b><p class="note">${esc(t('rdHow'))}</p>
      <div class="row"><label><span>${esc(t('rdName'))}</span><input id="rdnm" maxlength="60" autocomplete="off"></label><label><span>${esc(t('rdPh'))}</span><input id="rdph" type="tel" inputmode="tel" maxlength="20" autocomplete="off"></label></div>
      <div class="row"><label><span>${esc(t('rdTo'))}</span><select id="rdto">${vs}</select></label><label><span>${esc(t('rdVal'))} (${esc(cfg.cur === 'SYP' ? 'ل.س' : '$')})</span><input id="rdval" type="number" inputmode="decimal" min="0" step="any"></label></div>
      <label><span>${esc(t('rdAddr'))}</span><input id="rdaddr" maxlength="120" placeholder="${esc(t('rdAddrPh'))}"></label>
      <fieldset class="rdpay"><legend>${esc(t('rdPay'))}</legend><label><input type="radio" name="rdpay" value="cash" checked> ${esc(t('rdCash'))}</label><label><input type="radio" name="rdpay" value="pre"> ${esc(t('rdPre'))}</label></fieldset>
      <div class="rdsum" id="rdsum"></div><p class="err" id="rderr" role="alert"></p>
      <div class="acts"><button class="pri" data-a="rd-send">${esc(t('rdSend'))}</button><button data-a="rd-close">${esc(t('rdCancel'))}</button></div></div>`;
    el.querySelectorAll('input,select').forEach(i => i.addEventListener('input', renderRdlv));
  }
  const q = rdQuote();
  $('#rdsum').innerHTML = `<div class="sumrow"><span>${esc(t('rdDist'))}</span><b>${esc(q.rt.km ? kmf(q.rt.km) + (lang === 'ar' ? ' كم' : ' km') : '—')}</b></div><div class="sumrow"><span>${esc(t('rdFee'))}</span><b>${esc(eur(q.fee))}</b></div><div class="sumrow tot"><span>${esc(t('rdCollect'))}</span><b>${esc(eur(q.collect))}</b></div>`;
}
async function rdSend(b) {
  const nmv = $('#rdnm').value.trim(), ph = $('#rdph').value.trim(), q = rdQuote(), err = $('#rderr');
  if (!nmv || !/^[+0-9 ]{6,20}$/.test(ph)) { err.textContent = t('rdBadC'); return; }
  if (!(q.sub > 0) && !q.pre) { err.textContent = t('rdBadV'); return; }
  if (q.to === rme.at && !$('#rdaddr').value.trim()) { err.textContent = t('rdBadA'); return; }
  if (b.disabled) return; b.disabled = true; err.textContent = '';
  const o = { service: 'food', src: 'store', pay: 'cash', cid: UID, cname: nmv, rid: rid0(), rname: rme.name || '', from: rme.at, to: q.to, km: +(+q.rt.km || 0).toFixed(1),
    items: [{ n: t('rdItem'), p: +q.sub.toFixed(4), q: 1 }], sub: +q.sub.toFixed(4), fee: +q.fee.toFixed(4), total: +(q.sub + q.fee).toFixed(4), status: 0, rstatus: 'accepted', prep: 10, prepAt: Date.now(), createdAt: Date.now(), tried: [] };
  if (q.pre) o.prepaid = true;
  const ad = $('#rdaddr').value.trim().slice(0, 120); if (ad) o.note = ad;
  // numéro du compteur du restaurant (comme les commandes de Speed Go), sinon numéro global
  const oid = newId('o'); let ok = true; try { await writeOrder(o, [['orders', oid, o]]); pushEv('order', oid); } catch (e) { console.warn(e); ok = false; }
  if (!ok) { err.textContent = t('rdFail'); b.disabled = false; return; }
  await put('contacts', oid, { cid: UID, cphone: ph, rid: rid0() });
  rdOpen = false; rdMsg = t('rdOk', o.no); renderRdlv(); renderResto();
}
function renderStaff() {
  const me2 = $('#rstfme'), box = $('#rstaff'), v = $('#v-resto'); if (!box || !me2 || !v) return;
  v.classList.toggle('stf', !!STF); SPERMS.forEach(p => v.classList.toggle('stf-no' + p, !!STF && !sp(p)));
  if (STF) { const r = restos.find(x => x.id === STF.rid); setKeep(me2, `<div class="card stfme"><b>👤 ${esc(t('sjMe', (r && r.name) || ''))}</b><p class="note">${esc(t('stPerms'))}: ${(STF.perms || []).map(p => esc(t('sp_' + p))).join(' · ')}</p></div>`); box.innerHTML = ''; return; }
  me2.innerHTML = ''; if (restoSt !== 'approved') { box.innerHTML = ''; return; }
  const ck = (p, on, at) => `<label class="tgl"><input type="checkbox" ${at} ${on ? 'checked' : ''}> ${esc(t('sp_' + p))}</label>`;
  setKeep(box, `<div class="card stfc"><b>👥 ${esc(t('stT'))}</b><p class="note">${esc(t('stS'))}</p>
    ${STAFF.length ? STAFF.map(x => `<div class="stfrow"><div><b>${esc(x.name || '—')}</b><div class="stfp">${SPERMS.map(p => ck(p, (x.perms || []).includes(p), `data-stp="${esc(x.id)}" value="${p}"`)).join('')}</div></div><button type="button" class="txtb danger" data-a="st-del" data-id="${esc(x.id)}">${esc(t('stDel'))}</button></div>`).join('') : `<p class="note">${esc(t('stNone'))}</p>`}
    ${SINV.length ? `<h4>${esc(t('stInv'))}</h4>` + SINV.map(x => `<div class="stfrow"><div><b>${esc(x.name || '—')}</b> · <code>${esc(x.id)}</code><div class="note">${(x.perms || []).map(p => esc(t('sp_' + p))).join(' · ')}</div></div><span><a class="txtb" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(t('stWa', rme.name || '', x.id))}">WhatsApp</a><button type="button" class="txtb" data-a="si-del" data-id="${esc(x.id)}">×</button></span></div>`).join('') : ''}
    <h4>＋ ${esc(t('stNew'))}</h4><label><span>${esc(t('stName'))}</span><input id="stnm" maxlength="40"></label><div class="stfp">${SPERMS.map(p => ck(p, p === 'orders', `data-snp value="${p}"`)).join('')}</div>
    <button type="button" class="pri" data-a="st-inv">${esc(t('stInvB'))}</button><p class="note" id="stmsg" aria-live="polite"></p></div>`);
}
function renderResto() {
  renderCov();
  renderRdlv(); renderRset(); renderPrn(); renderRevs(); renderRSett();
  if (isReg('resto') && sp('stats')) walBox('#rstm', STM.listHtml(rid0(), 'resto'), 's' + lang + STM.key() + orders.filter(o => o.rid === rid0() && o.status === 3).length);
  if (isReg('resto') && !STF) { const W = WAL.wds ? WAL.wds() : [];
    walBox('#rwal', INVC.storeHtml(rid0()) + (W.length ? `<details class="card"><summary>${esc(INVC.t('oldWd'))}</summary><div class="note">${W.slice(0, 12).map(x => `${new Date(x.at).toLocaleDateString(LOC[lang])} · ${esc(eur2(x.amt / 100))} · ${esc(x.status)}`).join('<br>')}</div></details>` : ''),
      'r' + lang + WAL.bal() + JSON.stringify(WALk()) + INVC.key() + orders.filter(o => o.rid === rid0() && o.status === 3).length + rcomm(rid0())); }
  renderStaff();
  if (isReg('resto') && !STF) { const L = lockedId('resto'); if (L && L.name && (rme.name !== L.name || rme.phone !== L.phone)) { rme.name = L.name; rme.phone = L.phone; ls.set('osgo-resto', JSON.stringify(rme)); } } lockBox('resto');
  if (!$('#rnm').value) $('#rnm').value = rme.name; if (!$('#rph').value) $('#rph').value = rme.phone; $('#rat').value = rme.at;
  const ready = rme.name && rme.menu.length;
  const okRs = restoSt === 'approved'; if (restoSt && !okRs) rme.open = false; // seulement si le statut est connu
  const stShow = restoSt !== null ? restoSt : restoStC; // pendant le chargement : le dernier statut connu (pas « en attente » pendant une minute)
  $('#rstate').textContent = okRs ? (rme.open ? t('rOpen') : t('rClosed')) : stShow === 'approved' ? (rme.open ? t('rOpen') : t('rClosed')) : stShow === null ? '…' : t(stShow === 'suspended' ? 'restoSuspended' : stShow === 'rejected' ? 'rejected' : 'restoNotOk');
  // visible dans Speed Go ? (mêmes conditions que la liste des restaurants de Speed Go) : la raison exacte sinon
  if (restoSt !== null) { const why = !okRs ? 'gvPend' : !P[rme.at] ? 'gvPlace' : !rme.open ? 'gvClosed' : !inHours(rme) ? 'gvHours' : !(rme.menu || []).some(m => m.av !== false) ? 'gvMenu' : '';
    let el = $('#rgovis'); if (!el) { el = document.createElement('div'); el.id = 'rgovis'; const v = $('#rvenue'); if (v) v.after(el); }
    el.className = 'rgovis ' + (why ? 'no' : 'ok'); el.textContent = why ? '👁️ ' + t('gvNo') + ' — ' + t(why) : '👁️ ' + t('gvYes'); } $('#rname2').textContent = rme.name ? `${rme.name} · ${nm(rme.at)}` : '';
  $('#ropen').hidden = !okRs; $('#ropen').textContent = rme.open ? t('rCloseBtn') : t('rOpenBtn'); $('#ropen').className = 'rstog' + (rme.open ? ' on' : ''); $('#ropen').setAttribute('role', 'switch'); $('#ropen').setAttribute('aria-checked', String(!!rme.open)); $('#rneed').hidden = !!ready;
  const rq = (($('#rq') || {}).value || '').trim().replace(/^(#|n°|رقم)\s*/i, ''), mine = orders.filter(o => o.rid === rid0() && (!rq || String(o.no ?? '').includes(rq))), today = new Date().toDateString(), isToday = o => new Date(o.createdAt || 0).toDateString() === today;
  const hand = o => o.pid && o.status === 1 && ['accepted', 'ready'].includes(o.rstatus) ? (hcEnsure(o.id), HC[o.id] ? `<div class="hqr"><div class="qrbox">${qrSvg('SPD:' + o.id + ':' + HC[o.id])}</div><div><b>${esc(t('hqrT'))}</b><small>${esc(t('hqrS'))}</small><span class="hqc">${esc(HC[o.id])}</span></div></div>` : `<p class="note">…</p>`) : o.rstatus === 'picked' ? `<div class="note"><b>${esc(t('handed'))}</b></div>` : '';
  const ago = o => { const m = Math.max(0, Math.round((Date.now() - (o.createdAt || 0)) / 60e3)); return m < 1 ? t('rJustNow') : m < 60 ? t('rMinAgo', m) : new Date(o.createdAt).toLocaleTimeString(LOC[lang], { hour: '2-digit', minute: '2-digit' }); };
  const card = (o, act, st) => `<article class="rord ${st || ''}">${o.sched ? `<div class="schl">⏰ ${esc(t('schOn', new Date(o.sched).toLocaleString(lang === 'ar' ? 'ar-SY' : lang, { weekday: 'short', hour: '2-digit', minute: '2-digit' })))}</div>` : ''}<header><b class="rno">${o.no ? NO() + ' <bdi dir="ltr">' + esc(o.no) + '</bdi>' : ''}</b><span class="rago">${esc(ago(o))}</span><span class="rcli">${esc((o.cname || '').split(' ')[0])}</span></header>
    <ul class="ritems">${(o.items || []).map(i => `<li><b>${esc(String(i.q || 1))}×</b><span>${ING.itemHtml(i)}</span>${i.p != null ? `<em>${eur((+i.p || 0) * (i.q || 1))}</em>` : ''}</li>`).join('')}</ul>
    <div class="rsum"><span>${esc(t('rSub'))}</span><b>${eur(o.sub ?? o.total)}</b></div>${o.rnote ? `<div class="ralg"><b>⚠️ ${esc(t('rnoteR'))}</b><span>${esc(o.rnote)}</span></div>` : ''}${o.note ? `<div class="rnote">📝 ${esc(o.note)}</div>` : ''}
    <div class="rto">📍 ${esc(placeLabel(o, 'to'))}</div>${WAL.restoLine(o)}
    ${o.status >= 1 && o.pname ? `<div class="rdrv"><span class="av" aria-hidden="true">${esc(o.pname.charAt(0).toUpperCase())}</span><div><b>${esc(o.pname)}</b><span class="note">${esc(t('rDrvRole'))}</span></div></div>${o.status <= 2 ? cxBtns(o, 'p', t('cxWho').p, RD[o.id] && RD[o.id].pid === o.pid ? RD[o.id].ph : '') : ''}` : o.status === 0 && o.rstatus !== 'new' ? `<div class="rnodrv">${esc(t('noDriver'))}${o.disp && o.disp.until > Date.now() ? ' · ' + esc(t('dgOffered')) : ''}${window.__wrej && window.__wrej.c === 'orders' && Date.now() - window.__wrej.at < 3 * 60e3 ? `<br><b>⚠️ ${esc(t('dgRej', window.__wrej.code + ' · ' + window.__wrej.keys))}</b>` : ''}<br><small>${esc(t('dgNear', (() => { const A = pt(o, 'from'); try { return A ? nearFrom(nearFor(A), A, SV[o.service].s).filter(p => !isMoto(o.service) || vehOk(p, o)).length : 0; } catch (e) { return 0; } })()))}</small></div>` : ''}
    ${o.status >= 1 && o.status <= 2 && o.pid ? courierLine(o) : ''}${act || ''}${hand(o)}<button class="rprn" data-a="rprint" data-id="${esc(o.id)}" title="${esc(t('prnRe'))}">🖨️ ${esc(t('prnRe'))}</button>${o.src !== 'store' && o.cid !== rid0() ? cxBtns(o, 'c', t('cxWho').c, RC[o.id] && RC[o.id].cphone) : RC[o.id] && RC[o.id].cphone && [0, 1, 2].includes(o.status) ? `<div class="cxrow" data-cxw="c"><a class="cxbtn tel" data-tel="c" href="tel:${esc(telOf(RC[o.id].cphone))}">☎️ ${esc(t('cxWho').c)} · ${esc(telOf(RC[o.id].cphone))}</a></div>` : ''}${supBtn(o)}</article>`;
  const empty = `<div class="rempty">${esc(t('rNone'))}</div>`;
  // apprentissage : temps de préparation réel (accepté → « prêt ») des 30 dernières commandes ; retard moyen enregistré pour Smart Dispatch
  const PL = mine.filter(o => o.ts && o.ts.rdy && o.prepAt && o.prep).slice(-30).map(o => ({ real: (o.ts.rdy - o.prepAt) / 60e3, ann: o.prep })).filter(x => x.real > 0 && x.real < 120);
  const prepAvg = PL.length >= 3 ? PL.reduce((a, x) => a + x.real, 0) / PL.length : null, lateAvg = PL.length >= 3 ? PL.reduce((a, x) => a + (x.real - x.ann), 0) / PL.length : 0;
  if (PL.length >= 3 && rme && rid0() && Math.round(lateAvg) !== (rme.pLate ?? null)) { rme.pLate = Math.round(lateAvg); put('restos', rid0(), { pLate: Math.round(lateAvg), pAvg: Math.round(prepAvg) }, true); }
  const sugg = prepAvg ? [10, 15, 20, 30, 45].reduce((a, m) => Math.abs(m - prepAvg) < Math.abs(a - prepAvg) ? m : a, 15) : null;
  const nw = mine.filter(o => o.rstatus === 'new' && o.status === 0);
  setKeep($('#rnew'), nw.length ? nw.map(o => card(o, `<div class="racc"><span>${esc(t('rPrepQ'))}</span>${prepAvg ? `<span class="note">📊 ${esc(t('rPrepAvg', Math.round(prepAvg)))}</span>` : ''}<div class="prep">${[10, 15, 20, 30, 45].map(m => `<button class="pri ${sugg === m ? 'sugg' : ''}" data-a="racc" data-id="${esc(o.id)}" data-m="${m}">${m} ${esc(t('rMin'))}${sugg === m ? ' ★' : ''}</button>`).join('')}</div>${rejAsk === o.id ? `<div class="rrejw"><b>${esc(t('rrWhy'))}</b>${['busy', 'out', 'closing', 'other'].map(k => `<button data-a="rrej2" data-id="${esc(o.id)}" data-k="${k}">${esc(t('rr_' + k))}</button>`).join('')}</div>` : ''}<button class="rrej" data-a="rrej" data-id="${esc(o.id)}">${esc(t('reject'))}</button></div>`, 'is-new')).join('') : empty);
  const cu = mine.filter(o => o.rstatus === 'accepted' && o.status >= 0 && o.status < 2);
  setKeep($('#rcur'), cu.length ? cu.map(o => card(o, `${readyLine(o) || `<div class="note">${esc(t('prepIn', o.prep || 15))}</div>`}<div class="rprep"><span>${esc(t('rPrepCh'))}</span><button data-a="rprep" data-id="${esc(o.id)}" data-d="-5">−5 ${esc(t('rMin'))}</button><button data-a="rprep" data-id="${esc(o.id)}" data-d="5">+5 ${esc(t('rMin'))}</button><button data-a="rprep" data-id="${esc(o.id)}" data-d="10">+10 ${esc(t('rMin'))}</button></div><button class="pri rreadyb" data-a="rready" data-id="${esc(o.id)}">✓ ${esc(t('readyBtn'))}</button>`, 'is-cur')).join('') : empty); cdTick();
  const wt = mine.filter(o => o.rstatus === 'ready' && o.status >= 0 && o.status < 2);
  setKeep($('#rwait'), wt.length ? wt.map(o => card(o, '', 'is-wait')).join('') : empty);
  const dn = mine.filter(o => (o.status >= 2 || o.rstatus === 'picked') && isToday(o)).sort((a, b) => (b.doneAt || b.createdAt || 0) - (a.doneAt || a.createdAt || 0));
  const cx = mine.filter(o => o.status === -1 && isToday(o)).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  { const el = $('#rcan'); if (el) setKeep(el, cx.length ? cx.map(o => card(o, o.rstatus === 'rejected' && o.rreason ? `<p class="note err">${esc(t('rr_' + o.rreason) || '')}</p>` : '', 'is-can')).join('') : empty); const n = $('#rcx'); if (n) { n.textContent = cx.length || ''; n.classList.add('neutral'); } }
  setKeep($('#rdone'), dn.length ? dn.map(o => card(o, '', 'is-done')).join('') : empty);
  $('#rcn').textContent = nw.length || ''; $('#rcc').textContent = cu.length || ''; $('#rcw').textContent = wt.length || ''; $('#rcd').textContent = dn.length || ''; $('#rcd').classList.add('neutral');
  if (!rfTouched) { const f0 = nw.length ? 'new' : cu.length ? 'cur' : wt.length ? 'wait' : 'new'; $('#rboard').dataset.f = f0; $$('#rseg [data-rf]').forEach(b => b.classList.toggle('on', b.dataset.rf === f0)); }
  if (nw.length && rfTouched && nw.length > lastNew) { rfTouched = false; $('#rboard').dataset.f = 'new'; $$('#rseg [data-rf]').forEach(b => b.classList.toggle('on', b.dataset.rf === 'new')); }
  { const td = mine.filter(o => isToday(o) && o.status >= 0 && ['accepted', 'ready', 'picked'].includes(o.rstatus)), sales = td.reduce((a, o) => a + (+o.sub || 0), 0), pr = td.filter(o => o.prep).map(o => +o.prep);
    $('#rkpi').innerHTML = [[t('rkSales'), eur(sales)], [t('rkOrders'), String(td.length)], [t('rkAvg'), td.length ? eur(sales / td.length) : '—'], [t('rkPrep'), pr.length ? Math.round(pr.reduce((a, b) => a + b, 0) / pr.length) + ' ' + t('rMin') : '—']].map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join(''); }
  $('#rsav').textContent = CUIS[rme.cui] || '🍽️';
  $('#v-resto').classList.toggle('isopen', !!(okRs && rme.open));
  renderRStats(mine);
  // Speed Store : accueil, mode cuisine, notifications, outils du catalogue (aucune lecture en plus)
  { const nwAll = orders.filter(o => o.rid === rid0() && o.rstatus === 'new' && o.status === 0).length, onHome = $('#r-home') && $('#r-home').classList.contains('on');
    // onglet d'ouverture choisi une fois les commandes du restaurant reçues (pas sur une liste encore vide)
    if (!SHinit && W.restoAt) { SHinit = true; if (!nwAll && !orders.some(o => o.rid === rid0() && o.status >= 0 && o.status <= 2 && o.rstatus !== 'rejected')) goRTab('r-home'); } // commandes en cours → on reste sur Commandes
    else if (onHome && nwAll > SHnew) goRTab('r-orders');
    SHnew = nwAll; setTimeout(() => SH.render(), 0); } // après le reste du rendu (le menu est redessiné plus bas)
  $('#rsales').textContent = eur(mine.filter(o => isToday(o) && o.status >= 0 && ['accepted', 'ready', 'picked'].includes(o.rstatus)).reduce((s, o) => s + (+o.sub || 0), 0));
  $('#rbadge').innerHTML = nw.length ? `<span class="tag">${nw.length}</span>` : '';
  if (nw.length > lastNew) { try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) {} if (SL && SL.alert && document.hidden) SL.alert({ id: 7003, title: t('ntResto'), body: t('ntRestoB') }).catch(() => {}); } lastNew = nw.length;
  rring(view() === 'resto' && nw.length > 0 && sp('orders')); // sonnerie continue jusqu'à l'acceptation ou au refus
  setKeep($('#rmenu'), `<datalist id="mcats">${[...new Set(rme.menu.map(x => x.cat).filter(Boolean))].map(c => `<option value="${esc(c)}">`).join('')}</datalist>` + (rme.menu.length ? byCat(rme.menu).map(([c, L]) => (c ? `<h3 class="mcat">${esc(c)} <span class="note">${L.length}</span></h3>` : '') + L.map(m => `<div class="card mi ${m.av === false ? 'off' : ''}">${hasImg(m) ? mImg(m, false) : `<label class="mimg nop"><input type="file" accept="image/*" hidden data-mph="${esc(m.id)}">📷</label>`}<span><b>${esc(m.n)}</b><span class="note">${eur(m.p)}</span>${hasImg(m) ? '' : `<small class="err">${esc(t('noPhotoWarn'))}</small>`}</span><button type="button" class="mingr${hasOpt(m) ? ' on' : ''}" data-a="mingr" data-id="${esc(m.id)}">🥗 ${esc(ING.T('btn'))}${hasOpt(m) ? `<small>${esc(ING.sum(m))}</small>` : ''}</button><details class="mopt"><summary>⚙️ ${esc(t('optEdit'))}${m.stock != null && m.stock !== '' ? ` · 📦 ${esc(String(m.stock))}` : ''}</summary><div class="row"><label><span>${esc(t('mCat'))}</span><input data-mcat="${esc(m.id)}" maxlength="30" value="${esc(m.cat || '')}" list="mcats"></label><label><span>${esc(t('mStock'))}</span><input data-mstk="${esc(m.id)}" type="number" min="0" step="1" value="${m.stock ?? ''}" placeholder="∞"></label></div><label><span>🍱 ${esc(t('mCombo'))}</span><input data-mcmb="${esc(m.id)}" maxlength="160" value="${esc((m.combo || []).join(', '))}" placeholder="${esc(t('mComboPh'))}"></label><button data-a="mopt" data-id="${esc(m.id)}">${esc(t('save'))}</button></details><button data-a="mav" data-id="${esc(m.id)}">${esc(m.av === false ? t('soldOut') : t('avail'))}</button><button data-a="mdel" data-id="${esc(m.id)}" aria-label="${esc(t('remove'))}">×</button></div>`).join('')).join('') : `<div class="empty">${esc(t('menuEmpty'))}</div>`));
}
let lastNew = 0;
// ---------- Speed Store : accueil, mode cuisine, notifications, catalogue (js/storehome.js) ----------
let ANNC = null, SHinit = false, SHnew = 0;
const goRTab = id => { const tb = document.querySelector(`#v-resto .tabs [data-t="${id}"]`); if (tb && tb.getAttribute('aria-selected') !== 'true') tb.click(); };
const goTab = id => { const b = document.querySelector(`#v-client .tabs [data-t="${id}"]`); if (b && b.getAttribute('aria-selected') !== 'true') b.click(); };
const goFood = () => { goTab('c-new'); fcat = 'all'; const f = document.querySelector('#cgrid [data-s="food"]'); if (f) f.click(); };
const ING = initIngr({ lang: () => lang, esc, eur: x => eur(x), R: () => R(), sym: () => sym(), grad: x => grad(x), hasImg: m => hasImg(m), img: m => mImg(m, false), CUIS, storeEl: () => $('#v-resto'), menuItem: id => rme.menu.find(x => x.id === id),
  saveOpts: (id, o) => { if (STF && !sp('menu')) return; const m = rme.menu.find(x => x.id === id); if (!m) return; ['ing', 'x', 'sz'].forEach(k => { if (o[k].length) m[k] = o[k]; else delete m[k]; }); saveResto(); renderResto(); } });
const GH = initGoHome({ lang: () => lang, esc, eur: x => eur(x), restos: () => restoCards(), CUIS, cuiN: k => (T[lang].cui || T.fr.cui)[k] || '', grad: x => grad(x), hasImg: m => hasImg(m), img: m => mImg(m), short: x => short(x),
  etaOf: r => foodEta(r, homeDest()), feeOf: r => foodFee(r, homeDest()), SVG_BG, ICO, stText: o => (o.service === 'food' && o.rstatus && o.status >= 0 && o.status < 2 && T[lang].rst[o.rstatus]) || ((SV[o.service] || {}).k === 'job' ? T[lang].stJob : T[lang].stNow)[o.status] || '', bal: () => eur(WAL.bal() / 100), step: () => [cstep, svc, fstep], resto: () => curResto(), addr: () => { const v = $('#to').value; return toPin ? t('nearP', nm(v)) : nm(v); }, svcName: k => T[lang].svc[k] || '', svcKeys: () => Object.keys(SV), motoOn: () => motoOn(cfg), banners: () => banHtml(), orders: () => orders, uid: () => UID, acct: () => acct, goTab,
  openFood: goFood,
  openCat: k => { goFood(); fcat = k; renderClientForm(); },
  openResto: id => { goFood(); fcat = 'all'; $('#resto').value = id; liveResto(id); Object.keys(cart).forEach(k => { if (!k.startsWith(id + ':')) delete cart[k]; }); fstep = 'menu'; renderMenu(); renderClientForm(); window.scrollTo(0, 0); },
  cartN: () => Object.values(cart).reduce((a, n) => a + (n > 0 ? n : 0), 0),
  openCart: () => { const k = Object.keys(cart).find(x => cart[x] > 0), rid = k && k.split(':')[0]; goTab('c-new'); svc = 'food'; cstep = 'form'; pinFrozen = false; if (rid) $('#resto').value = rid; fstep = 'cart'; renderMenu(); renderClientForm(); window.scrollTo(0, 0); },
  again: id => { const o = orders.find(x => x.id === id); if (o) againOrder(o); },
  toast: m => GUIDE && GUIDE.toast(m) });
const eurH = n => { const [a, b] = eur2(n).split(' · '); return esc(a) + (b ? `<small class="usd">${esc(b)}</small>` : ''); };
let SH = { render: () => {} };
const loadSH = () => lazyMod('sh', () => import('./storehome.js?v=__V__'), m => { SH = m.initStoreHome({ itemHtml: i => ING.itemHtml(i), extra: () => INVC.events(), lang: () => lang, esc, eur: x => eur(x), rid: () => rid0(), orders: () => orders, rcomm: () => rcomm(rid0()), rcommOf: o => rcAt(o), view: () => view(), loc: () => LOC[lang],
  resto: () => ({ ...(restos.find(r => r.id === rid0()) || {}), ...rme }), rmenu: () => rme.menu, status: () => restoSt, announce: () => ANNC, mImg: m => mImg(m),
  owner: () => (acct && acct.resto && acct.resto.fn) || '', toLocal: p => (+p || 0) * R(), go: id => goRTab(id),
  setPrice: (id, v) => { if (STF && !sp('menu')) return; const m = rme.menu.find(x => x.id === id); if (!m || !(v > 0)) return; m.p = +(v / R()).toFixed(4); saveResto(); renderResto(); },
  dupItem: (id, suf) => { if (STF && !sp('menu')) return; const m = rme.menu.find(x => x.id === id); if (!m || rme.menu.length >= 50) return; rme.menu.push({ ...JSON.parse(JSON.stringify(m)), id: newId('m'), n: (m.n + suf).slice(0, 60) }); saveResto(); renderResto(); } }); });
function saveResto(create) { if (STF && !sp('menu')) return; rme.updatedAt = Date.now(); ls.set('osgo-resto', JSON.stringify(rme));
  // photos encore dans la fiche : envoyées à part (mimg), puis la fiche est réenregistrée avec leurs seules empreintes
  if (!create && store && isReg('resto') && (rme.menu || []).some(m => okImg(m.ph))) menuImgsOut().then(ch => { if (ch) saveResto(); }).catch(() => {});
  if (rme.name && store && isReg('resto')) put('restos', rid0(), { ...(create ? { status: 'pending' } : {}), ...(!STF && acct && acct.resto ? { owner: acct.resto.fn + ' ' + acct.resto.ln, name: rme.name, phone: rme.phone } : {}), at: rme.at, cui: rme.cui || 'other', ...(restoSt === 'approved' ? { open: rme.open } : create || restoSt ? { open: false } : {}), menu: rme.menu, hours: rme.hours || {}, minOrd: +rme.minOrd || 0, busy: rme.busy || null, promo: rme.promo || null, branches: rme.branches || [], cov: okH(rme.cov) ? rme.cov : '', updatedAt: rme.updatedAt }, !create); }
// L'administration n'a pas de lien : seulement l'adresse secrète ADMIN_ROUTE (voir config.js)
// 3 plateformes : Speed Go (clients), Speed Driver (chauffeurs), Speed Store (restaurants, commerces).
// /driver/ et /store/ (ou ?app=… dans les applis Android) ouvrent directement la bonne appli, sans passer par l'accueil.
const APPV = { go: 'client', driver: 'pro', store: 'resto', fleet: 'fleet', pro: 'spro' }, APPN = { go: 'Speed Go', driver: 'Speed Driver', store: 'Speed Store', fleet: 'Speed Fleet', pro: 'Speed Pro' };
const APP = (() => { const q = new URLSearchParams(location.search).get('app'); const a = window.SPEED_APP || q || (/^pro\./.test(location.hostname) ? 'pro' : null); return APPV[a] ? a : null; })();
if (APP) { document.documentElement.dataset.app = APP; document.title = APPN[APP] + ' – Soueïda'; }
// page /driver/ ou /store/ : les liens « #… » restent sur la même page (la balise <base> les enverrait vers l'accueil)
if (document.querySelector('base')) document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (a) { e.preventDefault(); location.hash = a.getAttribute('href').slice(1); } });
// Sur le web, Speed Driver et Speed Store ne sont que des pages de présentation (« Devenir partenaire ») :
// recevoir des courses ou des commandes se fait seulement dans les applis Android (sauf en test local).
const APPONLY = !NATIVE && !['localhost', '127.0.0.1'].includes(location.hostname);
const PAGE = window.SPEED_PAGE || null;
const WEBPRO = APPONLY; // sur le web, le chauffeur ne peut pas passer en ligne
const DRV_APK = 'apk/SpeedDriver.apk';
Object.assign(T.fr, { flHint: 'Vous travaillez pour une flotte ? Créez votre compte : à l’étape suivante, cochez « Je fais partie d’une flotte » et tapez le code donné par votre propriétaire.' });
Object.assign(T.ar, { flHint: 'تعمل ضمن أسطول؟ أنشئ حسابك: في الخطوة التالية اختر «أنا أعمل ضمن أسطول» واكتب الرمز الذي أعطاك إياه صاحب الأسطول.' });
Object.assign(T.en, { flHint: 'Working for a fleet? Create your account: at the next step, tick “I am part of a fleet” and type the code your fleet owner gave you.' });
Object.assign(T.fr, { itemPhoto: 'Photo du plat (obligatoire)', takePhotoBtn: '📷 Prendre une photo', galleryBtn: '🖼️ Galerie', itemPhotoChange: 'Changer la photo', errItemPhoto: 'Ajoutez une photo du plat avant de l’ajouter au menu.', errItemName: 'Écrivez le nom du plat.', errItemPrice: 'Indiquez un prix valide.', menuFull: 'Menu plein (50 plats maximum).', addPhoto: '📷 Ajouter une photo', noPhotoWarn: 'Sans photo : ajoutez-en une pour ce plat.' });
Object.assign(T.ar, { itemPhoto: 'صورة الطبق (إلزامية)', takePhotoBtn: '📷 التقاط صورة', galleryBtn: '🖼️ المعرض', itemPhotoChange: 'تغيير الصورة', errItemPhoto: 'أضف صورة للطبق قبل إضافته إلى القائمة.', errItemName: 'اكتب اسم الطبق.', errItemPrice: 'أدخل سعراً صحيحاً.', menuFull: 'القائمة ممتلئة (50 طبقاً كحد أقصى).', addPhoto: '📷 إضافة صورة', noPhotoWarn: 'بدون صورة: أضف صورة لهذا الطبق.' });
Object.assign(T.en, { itemPhoto: 'Dish photo (required)', takePhotoBtn: '📷 Take a photo', galleryBtn: '🖼️ Gallery', itemPhotoChange: 'Change photo', errItemPhoto: 'Add a photo of the dish before adding it to the menu.', errItemName: 'Write the dish name.', errItemPrice: 'Enter a valid price.', menuFull: 'Menu full (50 dishes max).', addPhoto: '📷 Add a photo', noPhotoWarn: 'No photo: add one for this dish.' });
const okImg = x => typeof x === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(x);
// ---- photos des plats hors de la fiche restaurant (économie) : document mimg/{empreinte SHA-256 du contenu}, jamais modifié ----
// La fiche ne garde que l'empreinte (phk) : le catalogue en direct reste léger. Une photo n'est lue qu'une fois, quand elle devient
// visible à l'écran, puis gardée dans le téléphone (même empreinte = même photo, pour toujours). Anciennes fiches (ph) : affichées comme avant.
const okH = h => typeof h === 'string' && /^[0-9a-f]{64}$/.test(h);
const sha256 = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const IMGC = new Map();
function imgGet(h) {
  if (IMGC.has(h)) return IMGC.get(h);
  const p = (async () => { let c = null;
    try { c = await caches.open('speed-mimg-v1'); const r = await c.match('/mimg/' + h); if (r) { const v = await r.text(); if (okImg(v)) return v; } } catch (e) {}
    const d = store ? await (store.img ? store.img(h) : store.get('mimg', h).then(x => x && x.d)).catch(() => '') : '', v = okImg(d) ? d : '';
    if (v && c) c.put('/mimg/' + h, new Response(v)).catch(() => {});
    return v; })();
  IMGC.set(h, p); p.then(v => { if (!v) IMGC.delete(h); }); return p;
}
async function imgPut(ph) {
  if (!okImg(ph) || !store) return ''; const h = await sha256(ph);
  try { if (!(await store.get('mimg', h).catch(() => null))) await store.put('mimg', h, { d: ph, rid: rid0(), at: Date.now() }); }
  catch (e) { console.warn('mimg', e && e.code); return ''; } // règles pas encore publiées : la photo reste dans la fiche, comme avant
  IMGC.set(h, Promise.resolve(ph)); try { caches.open('speed-mimg-v1').then(c => c.put('/mimg/' + h, new Response(ph))).catch(() => {}); } catch (e) {}
  return h;
}
const hasImg = m => okH(m.phk) || okImg(m.ph);
const mImg = (m, lazy = true) => okH(m.phk) ? `<img class="mimg" data-phk="${m.phk}" alt="">` : okImg(m.ph) ? `<img class="mimg" src="${esc(m.ph)}" alt=""${lazy ? ' loading="lazy"' : ''}>` : '';
{ let io = null; const look = i => { if (!i.dataset.phk || i.dataset.ld) return; i.dataset.ld = '1'; imgGet(i.dataset.phk).then(v => { if (v) i.src = v; else delete i.dataset.ld; }); };
  const watchImgs = root => root.querySelectorAll && root.querySelectorAll('img[data-phk]:not([data-ld])').forEach(i => { if (!('IntersectionObserver' in window)) return look(i);
    io = io || new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); look(e.target); } }), { rootMargin: '300px' }); io.observe(i); });
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => n.nodeType === 1 && (n.matches && n.matches('img[data-phk]') ? watchImgs(n.parentNode || n) : watchImgs(n))))).observe(document.documentElement, { childList: true, subtree: true });
  setTimeout(() => watchImgs(document), 0); }
// envoie les photos encore dans la fiche vers mimg (une fois), puis la fiche ne garde que leur empreinte
let imgMig = null, imgMigT = null;
function menuImgsOut() {
  if (imgMig) return imgMig; const L = (rme.menu || []).filter(m => okImg(m.ph)); if (!L.length) return Promise.resolve(false);
  imgMig = (async () => { let n = 0; for (const m of L) { const h = await imgPut(m.ph); if (h && okImg(m.ph)) { m.phk = h; delete m.ph; n++; } } imgMig = null; return n > 0; })(); return imgMig;
}
let mPhoto = '';
Object.assign(T.fr, { payT: 'Paiement', payCash: '💵 Espèces', payWal: b => `💳 Solde Speed (${b})`, payLow: 'Solde insuffisant : rechargez votre solde ou payez en espèces.', payWalN: 'Payé automatiquement avec votre solde dès qu’un chauffeur accepte.' });
Object.assign(T.ar, { payT: 'الدفع', payCash: '💵 نقداً', payWal: b => `💳 رصيد Speed (${b})`, payLow: 'الرصيد غير كافٍ: اشحن رصيدك أو ادفع نقداً.', payWalN: 'يُدفع تلقائياً من رصيدك عند قبول السائق للطلب.' });
Object.assign(T.en, { payT: 'Payment', payCash: '💵 Cash', payWal: b => `💳 Speed balance (${b})`, payLow: 'Balance too low: top up or pay in cash.', payWalN: 'Paid automatically from your balance once a driver accepts.' });
let payM = ls.get('osgo-pay') === 'wallet' ? 'wallet' : 'cash'; const autoPaid = new Set();
Object.assign(T.fr, { readyIn: m => m > 0 ? `🍳 Prête dans ${m} min` : '🍳 Prête maintenant', readyNow: '✅ Commande prête au restaurant', noCancel: 'Un chauffeur a déjà pris votre commande : pour l’annuler, contactez le support Speed.', supT2: 'Contacter le support', admOffer: '📣 Proposée par l’équipe Speed' });
Object.assign(T.ar, { readyIn: m => m > 0 ? `🍳 جاهزة خلال ${m} د` : '🍳 جاهزة الآن', readyNow: '✅ الطلب جاهز في المطعم', noCancel: 'استلم سائق طلبك: لإلغائه تواصل مع دعم Speed.', supT2: 'تواصل مع الدعم', admOffer: '📣 اقتراح من فريق Speed' });
Object.assign(T.en, { readyIn: m => m > 0 ? `🍳 Ready in ${m} min` : '🍳 Ready now', readyNow: '✅ Order ready at the restaurant', noCancel: 'A driver has taken your order: to cancel it, contact Speed support.', supT2: 'Contact support', admOffer: '📣 Offered by the Speed team' });
// repas : minutes restantes avant que la commande soit prête (le restaurant a donné son temps de préparation)
const readyLeft = o => o.rstatus === 'ready' ? 0 : o.prepAt && o.prep ? Math.max(0, Math.ceil((o.prepAt + o.prep * 60e3 - Date.now()) / 60e3)) : (o.prep || null);
const readyLine = o => o.service === 'food' && o.rid && ['accepted', 'ready'].includes(o.rstatus) ? `<div class="readyl">${esc(o.rstatus === 'ready' ? t('readyNow') : t('readyIn', readyLeft(o)))}</div>` : '';
Object.assign(T.fr, { ntNew: 'Nouvelle course pour vous', ntNewB: (s, a) => `${s} · ${a} — ouvrez Speed Driver pour accepter`, ntResto: 'Nouvelle commande', ntRestoB: 'Un client vient de commander : ouvrez Speed Store pour l’accepter.', rushBtn: '📣 Alerter les chauffeurs (heure de pointe)', rushDone: 'Alerte envoyée aux chauffeurs hors ligne.' });
Object.assign(T.ar, { ntNew: 'طلب جديد لك', ntNewB: (s, a) => `${s} · ${a} — افتح Speed Driver للقبول`, ntResto: 'طلب جديد', ntRestoB: 'زبون طلب الآن: افتح Speed Store لقبول الطلب.', rushBtn: '📣 تنبيه السائقين (وقت الذروة)', rushDone: 'تم إرسال التنبيه للسائقين غير المتصلين.' });
Object.assign(T.en, { ntNew: 'New trip for you', ntNewB: (s, a) => `${s} · ${a} — open Speed Driver to accept`, ntResto: 'New order', ntRestoB: 'A client just ordered: open Speed Store to accept.', rushBtn: '📣 Alert drivers (rush hour)', rushDone: 'Alert sent to offline drivers.' });
Object.assign(T.fr, { stTaxi: ['Recherche d’un chauffeur', 'Chauffeur en route', 'En course', 'Terminée'], trkS2t: 'En route vers la destination' });
Object.assign(T.ar, { stTaxi: ['جارٍ البحث عن سائق', 'السائق في الطريق', 'في الرحلة', 'انتهت الرحلة'], trkS2t: 'في الطريق إلى الوجهة' });
Object.assign(T.en, { stTaxi: ['Looking for a driver', 'Driver on the way', 'On the trip', 'Completed'], trkS2t: 'On the way to the destination' });
Object.assign(T.fr, { dcT: "Code de livraison", dcS: "Donnez ce code au livreur seulement quand vous recevez votre commande.", dcAsk: "Code du client (4 chiffres)", dcBtn: "Valider la livraison", dcBad: "Entrez les 4 chiffres du code.", dcWrong: "Code incorrect : demandez-le au client.", ofFromN: n => `${n} livraisons à partir de`, ofColl: m => `Collecte ${m} min`, ofEarnT: "Revenus estimés pour la livraison complète", ofAddT: "Ajouter à vos livraisons en cours", ofFrom1: "Livraison à partir de", ofFromTaxi: "Course à partir de", ofFromX: "Livraison supplémentaire à partir de", ofAddBtn: "Ajouter au trajet", ofReady: "Prêt(e)", sqPick: 'Récupérer', sqDrop: 'Livrer', chkAfter: 'Contrôle selfie demandé : vous prendrez la photo quand vous aurez terminé vos courses en cours.', fsteps: ['Reçue', 'Préparation', 'Prête', 'En route', 'Livrée'], accept: 'Accepter', dBell: 'Cloche', goBtn: 'Démarrer', dFin: "Finances", dGross: "Gains nets", dReports: "Relevés", dStats: "Statistiques", dToday: "Aujourd’hui", dWeek: "Semaine", dMonth: "Mois", dAll: "Tout", dLast: "Dernières courses", dDel: "Paramètres de livraison", dProf: "Profil", dPers: "Informations personnelles", dRepS: "Vos relevés hebdomadaires de gains, à télécharger en PDF.", dSet: "Réglages", dHelp: "Assistance", dLow: "Faible", dMid: "Moyenne", dHigh: "Forte", dCalm: "C’est calme en ce moment", dNorm: "Activité normale", dBusy: "Beaucoup de commandes", dDemand: "Demande de livraison", dNow: "Maintenant", dLegF: "Demande habituelle", dLegP: "Heures fortes", dNoData: "Les prévisions apparaîtront après les premières commandes.", dRushT: "Heure de pointe", dRushS: v => v ? `Beaucoup de clients attendent à ${v} : passez en ligne.` : 'Beaucoup de clients attendent : passez en ligne.', dQuick: "Liens rapides", dLastT: "Dernières courses", dDone: "Courses terminées", dKm: "Distance des courses", dRev: "Revenus nets", dTips: "Pourboires", dFull: "Nom complet", dMail: "Adresse e-mail", dId: "ID du chauffeur", dSince: "Inscrit le", dNavT: "Navigation", dNavApp: "Application de navigation", dShow: "Affichage", dLook: "Apparence", dDark: "Sombre", dLight: "Clair", dLang: "Langue", dSnd: "Son de la course", dSndS: "Le son joué quand une nouvelle course arrive", dShort: "Court", dLong: "Long", dMute: "Muet (vibration seulement)", dFreqS: "Quand jouer le son", dRep: "Répéter jusqu’à ma réponse", dOnce: "Une seule fois à la réception", dComm: "Communication", dNotif: "Notifications et batterie", dHi: "Bonjour", dHowHelp: "Comment pouvons-nous vous aider ?", dRecent: "Courses récentes", dNone: "Aucune course pour le moment.", dFq1: "Je ne reçois pas de courses, pourquoi ?", dAq1: "Vérifiez que vous êtes « En ligne », que le GPS est activé et que vous êtes dans votre zone. Les courses vont au chauffeur libre le plus proche. Sur Huawei, autorisez Speed à fonctionner en arrière-plan (Réglages → Notifications et batterie).", dFq2: "Comment suis-je payé ?", dAq2: "En espèces, le client paie à la livraison. Avec le solde Speed, l’argent arrive sur votre solde à la fin de la course ; Speed vous le verse tous les 7 jours.", dFq3: "Comment changer mon nom ou mon téléphone ?", dAq3: "Après la validation, ces informations sont verrouillées pour la sécurité. Contactez l’assistance ci-dessous pour les modifier.", dFq4: "Que se passe-t-il si je refuse une course ?", dAq4: "Vous pouvez refuser, mais vous serez moins prioritaire pour les courses suivantes. Quand il y a beaucoup de commandes, vous les recevez normalement.", dFq5: "Comment rejoindre une flotte ?", dAq5: "Dans Paramètres de livraison, entrez le code d’invitation donné par le propriétaire de la flotte." });
Object.assign(T.ar, { dcT: "رمز التسليم", dcS: "أعطِ هذا الرمز للموصّل فقط عند استلام طلبك.", dcAsk: "رمز الزبون (4 أرقام)", dcBtn: "تأكيد التسليم", dcBad: "أدخل أرقام الرمز الأربعة.", dcWrong: "رمز غير صحيح: اطلبه من الزبون.", ofFromN: n => `${n} توصيلات من`, ofColl: m => `الاستلام خلال ${m} د`, ofEarnT: "الأرباح المقدّرة للتوصيل الكامل", ofAddT: "إضافة إلى توصيلاتك الحالية", ofFrom1: "توصيل من", ofFromTaxi: "رحلة من", ofFromX: "توصيل إضافي من", ofAddBtn: "إضافة إلى المسار", ofReady: "جاهز", sqPick: 'استلام', sqDrop: 'تسليم', chkAfter: 'مطلوب سيلفي للتحقق: ستلتقط الصورة بعد إنهاء رحلاتك الحالية.', fsteps: ['استُلم', 'تحضير', 'جاهز', 'في الطريق', 'تم التوصيل'], accept: 'قبول', dBell: 'جرس', goBtn: 'ابدأ', dFin: "المالية", dGross: "صافي الأرباح", dReports: "الكشوفات", dStats: "الإحصائيات", dToday: "اليوم", dWeek: "الأسبوع", dMonth: "الشهر", dAll: "الكل", dLast: "آخر الرحلات", dDel: "إعدادات التوصيل", dProf: "الملف الشخصي", dPers: "المعلومات الشخصية", dRepS: "كشوفات أرباحك الأسبوعية، للتنزيل بصيغة PDF.", dSet: "الإعدادات", dHelp: "المساعدة", dLow: "منخفض", dMid: "متوسط", dHigh: "مرتفع", dCalm: "الوضع هادئ الآن", dNorm: "نشاط عادي", dBusy: "طلبات كثيرة", dDemand: "الطلب على التوصيل", dNow: "الآن", dLegF: "الطلب المعتاد", dLegP: "ساعات الذروة", dNoData: "ستظهر التوقعات بعد أول الطلبات.", dRushT: "ساعة الذروة", dRushS: v => v ? `زبائن كثيرون ينتظرون في ${v}: اتصل الآن.` : 'زبائن كثيرون ينتظرون: اتصل الآن.', dQuick: "روابط سريعة", dLastT: "آخر الرحلات", dDone: "رحلات مكتملة", dKm: "مسافة الرحلات", dRev: "صافي الدخل", dTips: "الإكراميات", dFull: "الاسم الكامل", dMail: "البريد الإلكتروني", dId: "رقم السائق", dSince: "تاريخ التسجيل", dNavT: "الملاحة", dNavApp: "تطبيق الملاحة", dShow: "العرض", dLook: "المظهر", dDark: "داكن", dLight: "فاتح", dLang: "اللغة", dSnd: "صوت الطلب", dSndS: "الصوت عند وصول طلب جديد", dShort: "قصير", dLong: "طويل", dMute: "صامت (اهتزاز فقط)", dFreqS: "متى يُشغَّل الصوت", dRep: "تكرار حتى أرد", dOnce: "مرة واحدة عند الاستلام", dComm: "التواصل", dNotif: "الإشعارات والبطارية", dHi: "مرحباً", dHowHelp: "كيف يمكننا مساعدتك؟", dRecent: "رحلات حديثة", dNone: "لا توجد رحلات بعد.", dFq1: "لا تصلني طلبات، لماذا؟", dAq1: "تأكد أنك «متصل» وأن GPS مفعّل وأنك داخل منطقتك. تذهب الطلبات لأقرب سائق متاح. على هواوي اسمح لـ Speed بالعمل في الخلفية (الإعدادات ← الإشعارات والبطارية).", dFq2: "كيف أحصل على أجري؟", dAq2: "نقداً: يدفع الزبون عند التسليم. برصيد Speed: يصل المبلغ لرصيدك عند انتهاء الرحلة وتدفعه لك Speed كل 7 أيام.", dFq3: "كيف أغيّر اسمي أو رقمي؟", dAq3: "بعد القبول تُقفل هذه المعلومات للأمان. تواصل مع المساعدة أدناه لتعديلها.", dFq4: "ماذا يحدث إذا رفضت طلباً؟", dAq4: "يمكنك الرفض، لكن ستصبح أولويتك أقل في الطلبات التالية. عند كثرة الطلبات تصلك بشكل عادي.", dFq5: "كيف أنضم إلى أسطول؟", dAq5: "في إعدادات التوصيل أدخل رمز الدعوة من صاحب الأسطول." });
Object.assign(T.en, { dcT: "Delivery code", dcS: "Give this code to the courier only when you receive your order.", dcAsk: "Client code (4 digits)", dcBtn: "Confirm delivery", dcBad: "Enter the 4 digits of the code.", dcWrong: "Wrong code: ask the client.", ofFromN: n => `${n} deliveries from`, ofColl: m => `Pickup ${m} min`, ofEarnT: "Estimated earnings for the full delivery", ofAddT: "Add to your current deliveries", ofFrom1: "Delivery from", ofFromTaxi: "Trip from", ofFromX: "Extra delivery from", ofAddBtn: "Add to route", ofReady: "Ready", sqPick: 'Pick up', sqDrop: 'Deliver', chkAfter: 'Selfie check requested: you will take the photo once your current trips are finished.', fsteps: ['Received', 'Preparing', 'Ready', 'On the way', 'Delivered'], accept: 'Accept', dBell: 'Bell', goBtn: 'GO', dFin: "Finances", dGross: "Net earnings", dReports: "Statements", dStats: "Statistics", dToday: "Today", dWeek: "Week", dMonth: "Month", dAll: "All", dLast: "Latest trips", dDel: "Delivery settings", dProf: "Profile", dPers: "Personal information", dRepS: "Your weekly earnings statements, as PDF.", dSet: "Settings", dHelp: "Support", dLow: "Low", dMid: "Medium", dHigh: "High", dCalm: "It’s quiet right now", dNorm: "Normal activity", dBusy: "Lots of orders", dDemand: "Delivery demand", dNow: "Now", dLegF: "Usual demand", dLegP: "Peak hours", dNoData: "Forecasts appear after the first orders.", dRushT: "Rush hour", dRushS: v => v ? `Many clients are waiting in ${v}: go online.` : 'Many clients are waiting: go online.', dQuick: "Quick links", dLastT: "Latest trips", dDone: "Completed trips", dKm: "Trip distance", dRev: "Net income", dTips: "Tips", dFull: "Full name", dMail: "E-mail", dId: "Driver ID", dSince: "Joined", dNavT: "Navigation", dNavApp: "Navigation app", dShow: "Display", dLook: "Appearance", dDark: "Dark", dLight: "Light", dLang: "Language", dSnd: "Trip sound", dSndS: "Sound played when a new trip arrives", dShort: "Short", dLong: "Long", dMute: "Silent (vibrate only)", dFreqS: "When to play it", dRep: "Repeat until I answer", dOnce: "Once when received", dComm: "Communication", dNotif: "Notifications & battery", dHi: "Hello", dHowHelp: "How can we help?", dRecent: "Recent trips", dNone: "No trips yet.", dFq1: "I don’t get trips — why?", dAq1: "Make sure you are Online, GPS is on and you are in your zone. Trips go to the nearest free driver. On Huawei, allow Speed to run in the background (Settings → Notifications & battery).", dFq2: "How am I paid?", dAq2: "Cash: the client pays on delivery. Speed balance: the money reaches your balance when the trip ends; Speed pays it out every 7 days.", dFq3: "How do I change my name or phone?", dAq3: "After approval this info is locked for safety. Contact support below to change it.", dFq4: "What if I refuse a trip?", dAq4: "You can refuse, but you get lower priority for the next trips. When there are many orders, you receive them normally.", dFq5: "How do I join a fleet?", dAq5: "In Delivery settings, enter the invite code from the fleet owner." });
// demande réelle, taxi et repas séparés ; états du GPS ; mots d'une course de taxi (remplacent les textes plus haut)
Object.assign(T.fr, { dCalm: "Aucune commande en attente près de vous", dWait: "En attente d’un chauffeur près de vous", dLow: "Aucune", dNoData: "Les heures habituelles s’afficheront après assez de commandes réelles.", dLegF: "Commandes réelles par heure", dRushT: "Forte demande", dRushS: (s, n) => `${n} ${s === 'taxi' ? 'courses de taxi' : 'repas'} attendent un chauffeur près de vous.`, dTeamT: "L’équipe Speed cherche des chauffeurs", dTeamS: n => `${n} commande${n > 1 ? 's' : ''} en attente : passez en ligne.`, svTaxi: "Taxi", svFood: "Repas", ofEarnTx: "Votre gain pour cette course", etaPickT: "Jusqu’au client", etaDropT: "Durée de la course", sqPickT: "Prendre le client", sqDropT: "Déposer le client", dDel: "Paramètres de travail", gpsNo: "Position GPS pas encore reçue : les clients ne vous voient pas sur la carte.", gpsDen: "Localisation refusée : autorisez-la dans les réglages du téléphone pour recevoir des courses.", gpsOut: "Votre GPS vous situe hors du gouvernorat de Soueïda : les clients ne voient pas votre position.", gpsBad: "Position non envoyée au serveur : nouvel essai automatique…", gpsTry: "Réessayer" });
Object.assign(T.ar, { dCalm: "ما في طلبات بانتظار سائق قربك", dWait: "بانتظار سائق قربك", dLow: "لا يوجد", dNoData: "رح تظهر الساعات المعتادة بعد عدد كافٍ من الطلبات الفعلية.", dLegF: "الطلبات الفعلية حسب الساعة", dRushT: "طلب مرتفع", dRushS: (s, n) => `${n} ${s === 'taxi' ? 'رحلات تكسي' : 'طلبات طعام'} بانتظار سائق قربك.`, dTeamT: "فريق Speed بحاجة لسائقين", dTeamS: n => `${n} ${n > 1 ? 'طلبات' : 'طلب'} بالانتظار: اتصل الآن.`, svTaxi: "تكسي", svFood: "طعام", ofEarnTx: "ربحك من هذه الرحلة", etaPickT: "الوصول للزبون", etaDropT: "مدة الرحلة", sqPickT: "اصطحاب الزبون", sqDropT: "إيصال الزبون", dDel: "إعدادات العمل", gpsNo: "لم يصل موقع GPS بعد: الزبائن لا يرونك على الخريطة.", gpsDen: "الموقع مرفوض: اسمح به من إعدادات الهاتف لتصلك الرحلات.", gpsOut: "موقعك خارج محافظة السويداء: الزبائن لا يرون موقعك.", gpsBad: "لم يُرسل موقعك إلى الخادم: إعادة المحاولة تلقائياً…", gpsTry: "إعادة المحاولة" });
Object.assign(T.en, { dCalm: "No order waiting near you", dWait: "Waiting for a driver near you", dLow: "None", dNoData: "Usual hours appear once there are enough real orders.", dLegF: "Real orders per hour", dRushT: "High demand", dRushS: (s, n) => `${n} ${s === 'taxi' ? 'taxi rides' : 'food orders'} are waiting for a driver near you.`, dTeamT: "The Speed team needs drivers", dTeamS: n => `${n} order${n > 1 ? 's' : ''} waiting: go online.`, svTaxi: "Taxi", svFood: "Food", ofEarnTx: "Your earnings for this ride", etaPickT: "To the client", etaDropT: "Ride time", sqPickT: "Pick up the client", sqDropT: "Drop off the client", dDel: "Work settings", gpsNo: "GPS position not received yet: clients cannot see you on the map.", gpsDen: "Location refused: allow it in the phone settings to receive rides.", gpsOut: "Your GPS places you outside Sweida governorate: clients cannot see your position.", gpsBad: "Position not sent to the server: retrying automatically…", gpsTry: "Try again" });
Object.assign(T.fr, { drvTaxi: 'Chauffeur', drvFood: 'Livreur' }); Object.assign(T.ar, { drvTaxi: 'السائق', drvFood: 'الموصّل' }); Object.assign(T.en, { drvTaxi: 'Driver', drvFood: 'Courier' });
let ntInc = '', drvKey = '', admRung = '';
// commande proposée par l'admin alors que le chauffeur est hors ligne (appli ouverte) : bandeau + sonnerie une fois
const admWait = () => { if (me.online || proSt !== 'approved') return null; const o = orders.find(x => x.status === 0 && x.disp && x.disp.adm && x.disp.pid === UID && x.disp.until > Date.now());
  if (o && admRung !== o.id) { admRung = o.id; try { beep(true); } catch (e) {} } return o || null; };
// Sonnerie de nouvelle course / commande (comme les applis de livraison) : bips répétés tant que l'offre attend
let actx = null, ringT = null;
// son d'une nouvelle course : créations Speed (sounds/*.wav) ; répété jusqu'à la réponse ou une seule fois
const SNDS = ['speed', 'marimba', 'cloche', 'court'], SNDL = { speed: 3600, marimba: 3000, cloche: 3600, court: 2200 };
const sndName = () => { const v = ls.get('osgo-sndt'); return v === 'off' ? 'off' : SNDS.includes(v) ? v : v === 'short' ? 'court' : 'speed'; };
const sndCache = {};
const beep = (force) => { try { const n = force || sndName(); navigator.vibrate && navigator.vibrate([400, 150, 400, 150, 400]); if (n === 'off') return;
  const a = sndCache[n] || (sndCache[n] = new Audio('sounds/' + n + '.wav')); a.currentTime = 0; a.volume = 1; const pr = a.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {} };
// sonnerie du restaurant : répétée toutes les 4 s tant qu'une nouvelle commande attend
let rringT = null; const rring = on => { if (on && !rringT) { beep(); rringT = setInterval(beep, 4000); } else if (!on && rringT) { clearInterval(rringT); rringT = null; } };
const ring = on => { const once = ls.get('osgo-sndf') === 'once'; if (on && !ringT) { beep(); ringT = once ? -1 : setInterval(beep, SNDL[sndName()] || 3000); } else if (!on && ringT) { if (ringT !== -1) clearInterval(ringT); ringT = null; } };
document.addEventListener('pointerdown', () => { try { const n = sndName(); if (n !== 'off') { const a = sndCache[n] || (sndCache[n] = new Audio('sounds/' + n + '.wav')); a.muted = true; a.play().then(() => { a.pause(); a.muted = false; a.currentTime = 0; }).catch(() => { a.muted = false; }); } } catch (e) {} }, { once: true });
document.addEventListener('pointerdown', () => { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) {} }, { once: true });
Object.assign(T.fr, { updT: 'Nouvelle version disponible', updS: 'Touchez « Mettre à jour », puis « Installer » : l’appli se met à jour sans la désinstaller, vos données restent.', updBtn: 'Mettre à jour', updLater: 'Plus tard', updDl: 'Téléchargement…', updPerm: 'Autorisez Speed puis touchez à nouveau', ver: 'Version' });
Object.assign(T.ar, { updT: 'إصدار جديد متوفر', updS: 'اضغط «تحديث» ثم «تثبيت»: يتحدّث التطبيق بدون حذفه وتبقى بياناتك.', updBtn: 'تحديث', updLater: 'لاحقاً', updDl: 'جارٍ التنزيل…', updPerm: 'اسمح لـ Speed ثم اضغط مجدداً', ver: 'الإصدار' });
Object.assign(T.en, { updT: 'New version available', updS: 'Tap “Update”, then “Install”: the app updates without uninstalling, your data stays.', updBtn: 'Update', updLater: 'Later', updDl: 'Downloading…', updPerm: 'Allow Speed, then tap again', ver: 'Version' });
Object.assign(T.fr, { slideOn: 'Glisser pour passer en ligne', slideOff: 'Glisser pour arrêter le travail', mapCr: 'Cartes : Leaflet · © Esri · © OpenStreetMap', slideAcc: 'Glisser pour accepter', slideGo: l => `Glisser : ${l}`, wkT: 'Cette semaine', wkTrips: n => `${n} course${n > 1 ? 's' : ''}` });
Object.assign(T.ar, { slideOn: 'اسحب لبدء العمل', slideOff: 'اسحب لإيقاف العمل', mapCr: 'الخرائط: Leaflet · © Esri · © OpenStreetMap', slideAcc: 'اسحب للقبول', slideGo: l => `اسحب: ${l}`, wkT: 'هذا الأسبوع', wkTrips: n => `${n} رحلة` });
Object.assign(T.en, { slideOn: 'Slide to go online', slideOff: 'Slide to stop working', mapCr: 'Maps: Leaflet · © Esri · © OpenStreetMap', slideAcc: 'Slide to accept', slideGo: l => `Slide: ${l}`, wkT: 'This week', wkTrips: n => `${n} trip${n > 1 ? 's' : ''}` });
// Bouton à glisser (comme les applis de livraison) : évite les touches par erreur ; au bout, il « clique » le bouton caché
const slideBtn = (label, a, id, cls) => `<div class="slide ${cls || ''}" role="button" aria-label="${esc(label)}"><span class="slt">${esc(label)}</span><i class="slk" aria-hidden="true"><bdi dir="ltr">›</bdi></i><button hidden data-a="${esc(a)}" data-id="${esc(id || '')}"></button></div>`;
(() => { let sl = null, x0 = 0, w = 0;
  const rtl = () => document.documentElement.dir === 'rtl';
  const pos = (e) => (e.touches ? e.touches[0].clientX : e.clientX);
  document.addEventListener('pointerdown', e => { const k = e.target.closest('.slide .slk'); if (!k) return; sl = k.closest('.slide'); x0 = pos(e); w = sl.clientWidth - k.offsetWidth - 8; sl.classList.add('drag'); try { k.setPointerCapture(e.pointerId); } catch (x) {} });
  document.addEventListener('pointermove', e => { if (!sl) return; let d = (pos(e) - x0) * (rtl() ? -1 : 1); d = Math.max(0, Math.min(w, d)); sl.style.setProperty('--sx', d + 'px'); sl.style.setProperty('--sp', (d / w).toFixed(3)); });
  const end = () => { if (!sl) return; const p = +getComputedStyle(sl).getPropertyValue('--sp') || 0, s2 = sl; sl = null; s2.classList.remove('drag');
    if (p > .85) { s2.style.setProperty('--sx', w + 'px'); s2.classList.add('done'); const b = s2.querySelector('button[hidden]'); setTimeout(() => { if (b && b.dataset.a === 'goOn') $('#ptog').click(); else if (b) b.click(); setTimeout(() => { s2.classList.remove('done'); s2.style.setProperty('--sx', '0px'); s2.style.setProperty('--sp', '0'); }, 600); }, 120); }
    else { s2.style.setProperty('--sx', '0px'); s2.style.setProperty('--sp', '0'); } };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
})();
Object.assign(T.fr, { rateQ: 'Comment s’est passée votre commande ? Notez le chauffeur', revPh: 'Un commentaire ? (facultatif)', revSend: 'Envoyer le commentaire', revSent: 'Merci, votre avis a été envoyé.', revPriv: 'Votre commentaire est lu seulement par l’équipe Speed (et le propriétaire de flotte du chauffeur).' });
Object.assign(T.ar, { rateQ: 'كيف كان طلبك؟ قيّم السائق', revPh: 'تعليق؟ (اختياري)', revSend: 'إرسال التعليق', revSent: 'شكراً، تم إرسال رأيك.', revPriv: 'يقرأ تعليقك فريق Speed فقط (وصاحب أسطول السائق).' });
Object.assign(T.en, { rateQ: 'How was your order? Rate the driver', revPh: 'A comment? (optional)', revSend: 'Send comment', revSent: 'Thanks, your review was sent.', revPriv: 'Your comment is read only by the Speed team (and the driver’s fleet owner).' });
Object.assign(T.fr, { navIn: 'Naviguer', navExt: 'Google Maps', navQuit: 'Quitter', navCalc: 'Calcul de l’itinéraire…', navArr: 'Vous êtes arrivé', navLeft: (km, m) => `${km} · ${m} min`,
  mv: { left: 'Tournez à gauche', right: 'Tournez à droite', 'slight left': 'Légèrement à gauche', 'slight right': 'Légèrement à droite', 'sharp left': 'Tournez franchement à gauche', 'sharp right': 'Tournez franchement à droite', straight: 'Continuez tout droit', uturn: 'Faites demi-tour', depart: 'Partez', arrive: 'Arrivée', round: n => `Au rond-point, prenez la ${n}e sortie` } });
Object.assign(T.ar, { navIn: 'ملاحة', navExt: 'خرائط Google', navQuit: 'إنهاء', navCalc: 'جارٍ حساب الطريق…', navArr: 'لقد وصلت', navLeft: (km, m) => `${km} · ${m} د`,
  mv: { left: 'انعطف يساراً', right: 'انعطف يميناً', 'slight left': 'انعطف قليلاً لليسار', 'slight right': 'انعطف قليلاً لليمين', 'sharp left': 'انعطف حاداً لليسار', 'sharp right': 'انعطف حاداً لليمين', straight: 'تابع مباشرة', uturn: 'استدر للخلف', depart: 'انطلق', arrive: 'الوصول', round: n => `في الدوّار، خذ المخرج ${n}` } });
Object.assign(T.en, { navIn: 'Navigate', navExt: 'Google Maps', navQuit: 'Exit', navCalc: 'Calculating route…', navArr: 'You have arrived', navLeft: (km, m) => `${km} · ${m} min`,
  mv: { left: 'Turn left', right: 'Turn right', 'slight left': 'Keep slightly left', 'slight right': 'Keep slightly right', 'sharp left': 'Turn sharp left', 'sharp right': 'Turn sharp right', straight: 'Continue straight', uturn: 'Make a U-turn', depart: 'Head out', arrive: 'Arrival', round: n => `At the roundabout, take exit ${n}` } });
// ---- Navigation dans Speed Driver (sans quitter l'appli) ----
let navOn = null; // { oid, st, tgt, r, i, at, busy }
const MVA = { left: '⬅', right: '➡', 'slight left': '⬉', 'slight right': '⬈', 'sharp left': '⬅', 'sharp right': '➡', straight: '⬆', uturn: '↩' };
const mvText = st => { const M = (T[lang] || T.fr).mv; if (!st) return ''; if (st.type === 'arrive') return t('navArr'); if (st.type === 'roundabout' || st.type === 'rotary' || st.type === 'roundabout turn') return M.round(st.exit || 1); if (st.type === 'depart') return M.depart; return M[st.mod] || M.straight; };
const mvIcon = st => !st ? '⬆' : st.type === 'arrive' ? '🏁' : (st.type === 'roundabout' || st.type === 'rotary') ? '⟳' : MVA[st.mod] || '⬆';
const fmtD = km => km < 1 ? Math.max(10, Math.round(km * 100) * 10) + ' m' : km.toFixed(1).replace('.', ',') + ' km';
async function navStart(o) {
  const ns = o.status === 2 ? nextStop(o) : -1, here = proPos(), tgt = ns >= 0 ? stopPt(o.stops[ns], ns) : pt(o, o.status === 1 ? 'from' : (o.to !== o.from || o.toPos ? 'to' : 'from')); if (!here || !tgt) return;
  navOn = { oid: o.id, st: navKey(o), tgt, r: null, i: 1, at: 0, busy: false }; renderNav(); await navReroute();
}
async function navReroute() {
  if (!navOn || navOn.busy) return; navOn.busy = true;
  try { navOn.r = await navRoute(proPos(), navOn.tgt); navOn.i = Math.min(1, navOn.r.steps.length - 1); navOn.at = Date.now(); } catch (e) { console.warn(e); }
  navOn && (navOn.busy = false); renderNav(); if (view() === 'pro') renderPro();
}
function navTick() {
  if (!navOn || !navOn.r) return renderNav();
  const here = proPos(), S2 = navOn.r.steps;
  // manœuvre passée (à moins de 25 m) → la suivante
  while (navOn.i < S2.length - 1 && haversine(here, S2[navOn.i]) * 1000 < 25) navOn.i++;
  // sorti de l'itinéraire (> 80 m de la ligne) ou itinéraire vieux de 2 min → recalcul
  const off = Math.min(...navOn.r.line.filter((_, k) => k % 3 === 0).map(p => haversine(here, { lat: p[0], lon: p[1] }))) * 1000;
  if ((off > 80 || Date.now() - navOn.at > 120e3) && !navOn.busy) navReroute();
  renderNav();
}
function renderNav() {
  let bar = document.getElementById('navbar');
  if (!navOn) { if (bar) bar.remove(); $('#v-pro').classList.remove('naving'); return; }
  if (!bar) { bar = document.createElement('div'); bar.id = 'navbar'; $('#v-pro .drive').appendChild(bar); }
  $('#v-pro').classList.add('naving');
  const here = proPos(), r = navOn.r, st = r && r.steps[navOn.i], left = haversine(here, navOn.tgt);
  bar.innerHTML = !r ? `<div class="nvtop"><b>${esc(t('navCalc'))}</b></div><button class="nvq" data-a="navq">${esc(t('navQuit'))}</button>`
    : `<div class="nvtop"><span class="nva">${mvIcon(st)}</span><div><b class="nvd">${esc(fmtD(st ? haversine(here, st) : 0))}</b><span class="nvt">${esc(mvText(st))}${st && st.name ? ' · ' + esc(st.name) : ''}</span></div></div>
      <div class="nvbot"><span>${esc(t('navLeft', fmtD(left * 1.25), Math.max(1, Math.round(left * 1.25 * 1.6 + 1))))}</span><button class="nvq" data-a="navq">${esc(t('navQuit'))}</button></div>`;
}
Object.assign(T.fr, { stkT: '➕ Commande en plus sur votre trajet', stkS: k => `Payée pour le trajet entre votre 1re livraison et celle-ci (~${k} km).`, stkN: n => `${n} commandes en cours`, stkPick: 'à récupérer', stkDrop: 'à livrer' });
Object.assign(T.ar, { stkT: '➕ طلب إضافي على طريقك', stkS: k => `مدفوعة حسب المسافة من توصيلك الأول إلى هذا (~${k} كم).`, stkN: n => `${n} طلبات جارية`, stkPick: 'للاستلام', stkDrop: 'للتسليم' });
Object.assign(T.en, { stkT: '➕ Extra order on your route', stkS: k => `Paid for the trip from your 1st delivery to this one (~${k} km).`, stkN: n => `${n} orders in progress`, stkPick: 'to pick up', stkDrop: 'to deliver' });
let curSel = null;
const S_k = o => (SV[o.service] || {}).k;
Object.assign(T.fr, { stackL: 'Commande groupée : part du livreur (% de la livraison normale)', stackH: 'Quand un livreur prend une 2e commande sur son trajet, il reçoit ce pourcentage de sa part habituelle ; le reste revient à Speed.' });
Object.assign(T.ar, { stackL: 'الطلبات المجمّعة: حصة السائق (٪ من أجرة التوصيل العادية)', stackH: 'عندما يأخذ السائق طلباً ثانياً على طريقه، يحصل على هذه النسبة من حصته المعتادة، والباقي لـ Speed.' });
Object.assign(T.en, { stackL: 'Stacked order: driver share (% of normal delivery pay)', stackH: 'When a driver takes a 2nd order on the way, they get this percentage of their usual share; the rest goes to Speed.' });
Object.assign(T.fr, { webOk: 'Votre compte est validé ✓', webOkS: 'Pour recevoir des courses et commencer à travailler, installez l’application Speed Driver et connectez-vous avec le même compte.', webPend: 'En attendant la validation, vous pouvez déjà installer l’application Speed Driver : vous y travaillerez une fois le compte validé.', webDl: 'Télécharger Speed Driver (Android)', webOnly: 'Sur le site : inscription, documents et suivi du dossier. Le travail se fait uniquement dans l’application.' });
Object.assign(T.ar, { webOk: 'تم توثيق حسابك ✓', webOkS: 'لتصلك الطلبات وتبدأ العمل، ثبّت تطبيق Speed Driver وسجّل الدخول بنفس الحساب.', webPend: 'بانتظار التوثيق، يمكنك تثبيت تطبيق Speed Driver من الآن: ستعمل من خلاله بعد توثيق الحساب.', webDl: 'تحميل Speed Driver (أندرويد)', webOnly: 'على الموقع: التسجيل والوثائق ومتابعة الملف. العمل يتم فقط من خلال التطبيق.' });
Object.assign(T.en, { webOk: 'Your account is approved ✓', webOkS: 'To receive trips and start working, install the Speed Driver app and sign in with the same account.', webPend: 'While you wait for approval, you can already install the Speed Driver app: you will work in it once the account is approved.', webDl: 'Download Speed Driver (Android)', webOnly: 'On the website: sign-up, documents and file tracking. Work is done only in the app.' });
const webDlBtn = () => `<a class="btn gold webdl" href="${DRV_APK}" download="SpeedDriver.apk" rel="noopener">⬇️ ${esc(t('webDl'))}</a>`;
let ptnKind = PAGE || 'driver';
const view = () => {
  const h = location.hash.slice(1); if (h === ADMIN_ROUTE) return 'admin';
  // Speed Driver sur le web : inscription et suivi du dossier possibles (#pro), mais pas de travail (seulement dans l'appli)
  // Speed Store sur le web : le restaurant / magasin utilise son compte complet (#resto), comme dans l'appli
  if (PAGE) { ptnKind = PAGE; return PAGE === 'driver' && h === 'pro' ? 'pro' : PAGE === 'store' && h === 'resto' ? 'resto' : 'partner'; }
  const v = APP ? APPV[APP] : ['client', 'pro', 'resto', 'fleet', 'spro'].includes(h) ? h : 'home';
  return v;
};
function renderPartner() {
  $('#ptn').innerHTML = partnerHtml(ptnKind, lang, esc, comm, rcomm(), './');
  $('#ptnlogo').src = `icons/${ptnKind}.svg`; $('#ptnname').textContent = ptnKind === 'store' ? 'Store' : 'Driver';
  document.title = (ptnKind === 'store' ? 'Speed Store' : 'Speed Driver') + ' – ' + (lang === 'ar' ? 'السويداء' : 'Soueïda');
}
// ---------- portail d'administration ----------
let ADMIN = { can: () => false, canR: () => false, people: () => [], render: () => {}, watch: () => {} };
const loadAdmin = () => lazyMod('admin', () => Promise.all([import('./admin.js?v=__V__'), import('./admin-i18n.js?v=__V__'), loadInvc(), loadDset()]).then(([m, A]) => { Object.assign(T.fr, A.ADM.fr); Object.assign(T.ar, A.ADM.ar); Object.assign(T.en, A.ADM.en); $$('#v-admin [data-i]').forEach(e => e.textContent = t(e.dataset.i)); $$('#v-admin [data-ip]').forEach(e => e.placeholder = t(e.dataset.ip)); return m; }), m => { ADMIN = m.initAdmin({ inv: () => INVC, dset: () => DSET, connect: () => ({ on: () => CXON(), call: (id, name) => CX && CX.call({ sup: id, name }), cfg: () => CXC }), cfg: () => cfg, R: () => R(), sym: () => sym(), uid: () => UID, $, $$, esc, t, eur, nm, T, P, SV, SKS, lang: () => lang, store: () => store, comm: () => comm, rcomm, rcommOf: o => rcAt(o), stm: () => STM, orders: () => orders, pros: () => pros, restos: () => restos, put, rerender: () => { if (view() === 'admin') renderAdmin(); } }); if (SESSION) ADMIN.watch(store); });
const WAL = initWallet({ $, esc, eur2: n => eur2(n), lang: () => lang, store: () => store, comm: () => comm, commOf: o => cAt(o), rcommOf: o => rcAt(o), needResto: async o => { for (let i = 0; ; i++) try { return await fullResto(o.rid); } catch (e) { if (i >= 5) throw e; await new Promise(z => setTimeout(z, 1500 * 2 ** i)); } }, isSample: r => isSample(r), orders: () => orders, SUP: () => SUP, view: () => view(),
  clientName: () => { const c = (acct && acct.client) || {}; return ((c.fn || '') + ' ' + (c.ln || '')).trim() || (lockedId('pro') || lockedId('resto') || {}).name || ''; },
  clientPhone: () => ((acct && acct.client) || {}).ph || (lockedId('pro') || lockedId('resto') || {}).phone || (store && store.email && store.email.endsWith(TELDOM) ? '0' + store.email.slice(0, -TELDOM.length) : (store && store.email) || ''),
  myName: () => (view() === 'resto' ? (lockedId('resto') || {}).name : (lockedId('pro') || {}).name) || '', rerender: () => { if (['client', 'pro', 'resto'].includes(view())) render(); } });
// carte du solde : redessinée seulement si le solde ou les retraits changent (garde la saisie et l'état ouvert)
const STM = initStatements({ esc, lang: () => lang, store: () => store, comm: () => comm, commOf: o => cAt(o), rcommOf: o => rcAt(o), rcomm, orders: () => orders, money: n => eur2(n), svName: k => ((T[lang] || T.fr).svc || {})[k] || k,
  native: () => NATIVE ? o => CAP.nativePromise('SpeedLocation', 'savePdf', o) : null, canFreeze: () => store && store.isAdmin && ADMIN.can('finance'), people: () => ADMIN.people(),
  info: (uid, role, fz) => fz && fz.name ? { name: fz.name, phone: fz.phone } : uid === UID && lockedId(role) ? lockedId(role) : (ADMIN.people().find(p => p.id === uid) || {}),
  rerender: () => { if (['pro', 'resto'].includes(view())) render(); else if (view() === 'admin') renderAdmin(); } });
// Speed Pro : professionnels (même compte « pro », mêmes commandes, devis = offres, mêmes règles)
let SPRO = { render: () => {} };
const loadSpro = () => lazyMod('spro', () => import('./spro.js?v=__V__'), m => { SPRO = m.initSpro({ $, esc, t, lang: () => lang, loc: () => LOC[lang], me: () => me, uid: () => UID, orders: () => orders, offers: () => offers, money: n => eur2(n), rate: () => R(), sym, put,
  isJob: o => (SV[o.service] || {}).k === 'job', svcSkills: s => (SV[s] || {}).s || [], svcName: k => (T[lang].svc || {})[k] || k, skName: k => (T[lang].sk || {})[k] || (T[lang].svc || {})[k] || k, emo: k => EMO[k] || '✨',
  dist: o => { const a = P[me.at] || P['soueida-centre'], b = pt(o, 'from'); return a && b ? haversine(a, b) : 0; }, km: d => kmf(d) + ' km', where: o => placeLabel(o, 'from'),
  net: o => net(o), commOf: o => split(o, cAt(o)).speed, chatBtn: (oid, pid, l) => chatBtn(oid, pid, false, l),
  contact: o => cxBtns(o, 'c', t('cxWho').c),
  placeOpts: v => placeOptsHtml().replace(`value="${v || me.at}"`, `value="${v || me.at}" selected`),
  photo: (title, facing) => takePhoto({ title, hint: '', facing, txt: { shot: t('takePhoto'), retake: t('retake'), use: t('usePhoto'), close: t('closeCam'), camErr: t('camErr') } }),
  state: () => { if (!store || acct === null) return 'auth'; if (store.anon && !store.isAdmin) return 'auth'; if (store.isAdmin || !roleOk('pro')) return 'wrong'; if (!isReg('pro')) return 'form'; return proSt === 'approved' ? 'ok' : (proSt || 'pending'); },
  authHtml: am => authHtml(am), wrongHtml: () => `<div class="pend"><div class="pendico">🔒</div><h2>${esc(t('wrongT'))}</h2><p class="note">${esc(t('wrongS', (T[lang].roleN || T.fr.roleN)[acctRole()], 'Speed Pro'))}</p><button class="pri" data-acc-out style="min-height:54px">${esc(t('wrongOut'))}</button></div>`,
  async register(d, tr, ph) { const now = Date.now(), priv = { ...(acct || {}), role: 'pro', pro: { fn: d.fn, ln: d.ln, ph: d.ph, em: (store && store.email) || '', kind: 'spro', exp: d.exp, at: now } }; delete priv.id;
    await store.put('private', UID, priv, 'set');
    const keys = Object.keys(ph).filter(k => ph[k]); for (const k of keys) await store.put('ids/' + UID + '/photos', k, { img: ph[k], at: now });
    const av = await thumb(ph.selfie);
    me = { ...me, name: (d.fn + ' ' + d.ln).trim(), phone: d.ph, skills: tr, at: P[d.at] ? d.at : me.at, rad: d.rad, kind: 'spro', bio: d.bio, docs: keys, av, online: false, veh: 0 };
    await store.put('pros', UID, { status: 'pending', kind: 'spro', name: me.name, phone: '', skills: tr, at: me.at, rad: me.rad, bio: d.bio, yexp: d.exp, docs: keys, av, online: false, busy: false, veh: 0, seen: now, updatedAt: now });
    acct = priv; proSt = 'pending'; ls.set('osgo-pro', JSON.stringify(me)); render(); },
  quote: (o, price, msg, when) => put('offers', newId('f'), { oid: o.id, cid: o.cid, pid: UID, pname: me.name, pav: myAv || '', prate: proRate(), price, msg, ...(when ? { when } : {}), pro: true, createdAt: Date.now() }),
  saveProf: async p => { me = { ...me, ...p, atSet: true, radSet: true }; ls.set('osgo-pro', JSON.stringify(me)); await put('pros', UID, { skills: p.skills, at: p.at, rad: p.rad, bio: p.bio, updatedAt: Date.now() }, true); },
  afterEarn: () => {}, afterProfile: () => { try { renderSupport(); renderTickets(); } catch (e) {} } }); });
// (Speed Pro : l'ancien appel téléphonique du client est remplacé par Speed Connect)
let FLEET = { render: () => {}, start: () => {} };
const loadFleet = () => lazyMod('fleet', () => import('./fleet.js?v=__V__'), m => { driverFleetHtml = m.driverFleetHtml; driverFleetAction = m.driverFleetAction; FLEET = m.initFleet({ dset: () => { if (!DSC.on) return null; if (!DSET) loadDset().catch(() => {}); return DSET; }, secUrl: SEC_URL, ctrBtn: () => CTR && CTR.has() ? `<button type="button" class="fghost" data-ctr="open">📄 ${esc(CTR.label())}</button>` : '', rate: () => R(), $, esc, t, native: NATIVE, lang: () => lang, store: () => store, orders: () => orders, money: n => eur2(n), net: o => net(o), where: o => placeLabel(o, 'from') + (o.to ? ' → ' + placeLabel(o, 'to') : ''),
  weekStart: ts => STM.weekStart(ts), reg: () => isReg('fleet') || !!FST, fstaff: () => FST, setFstaff: n => { FST = n; ls.set('osgo-fstaff', JSON.stringify(n)); location.reload(); }, due: o => cashDue(o), rerender: () => { if (view() === 'fleet') FLEET.render(); },
  state: () => { if (!store || acct === null) return 'auth'; if (store.anon && !store.isAdmin) return 'auth'; return store.isAdmin || !roleOk('fleet') ? 'wrong' : 'ok'; },
  authHtml: am => authHtml(am), stmHtml: people => STM.adminHtml(people),
  wrongHtml: () => `<div class="pend"><div class="pendico">🔒</div><h2>${esc(t('wrongT'))}</h2><p class="note">${esc(store && store.isAdmin ? t('wrongA') : t('wrongS', (T[lang].roleN || T.fr.roleN)[acctRole()], (T[lang].roleN || T.fr.roleN).fleet))}</p>${store && store.isAdmin ? '' : `<div class="note">${esc(idShow(store && store.email))}</div>`}<button class="pri" data-acc-out style="min-height:54px">${esc(t('wrongOut'))}</button></div>` }); if (fleetStartId) FLEET.start(fleetStartId); });
// Contrats électroniques (documents, signature, activation par le serveur) : chargé seulement si le propriétaire l'a mis en service
// (config/contracts.on) et pour un restaurant, un chauffeur ou une flotte connecté ; sinon, rien ne change.
function ctrSync() {
  if (CTRC.on !== true || !store || store.anon || store.isAdmin || !acct) return;
  if (CTR) { CTR.sync(); return; } if (STF || FST || !['pro', 'resto', 'fleet'].includes(acctRole()) || !acct[acctRole()] || Date.now() - ctrTry < 15000) return; ctrTry = Date.now();
  lazyMod('ctr', () => import('./contracts.js?v=__V__'), m => { CTR = m.initContracts({ esc, lang: () => lang, store: () => store, conf: () => CTRC, kind: () => STF || FST || !acct || !acct[acctRole()] ? null : ['pro', 'resto', 'fleet'].find(k => k === acctRole()) || null, visible: () => ['pro', 'resto', 'fleet'].includes(view()),
    native: () => NATIVE ? o => CAP.nativePromise('SpeedLocation', 'savePdf', o) : null, rerender: () => render(), changed: () => { try { renderAcc(); } catch (e) {} const f = $('#fleetbody'); if (f && view() === 'fleet') { f.dataset.k = ''; render(); } },
    photo: (k, title) => takePhoto({ title, hint: (T[lang] || {})['hint_' + k] || '', facing: PHOTO_FACING[k] || 'environment', txt: { shot: t('takePhoto'), retake: t('retake'), use: t('usePhoto'), close: t('closeCam'), camErr: t('camErr') } }) }); }).catch(() => {});
}
// Facturation hebdomadaire (Speed Store › Finances et Speed Admin › Facturation hebdomadaire) : un seul module, un seul calcul
let INVC = { events: () => [], key: () => '', storeHtml: () => '', t: () => '' };
const loadInvc = () => lazyMod('invc', () => import('./invoices.js?v=__V__'), m => { INVC = m.initInvoices({ esc, lang: () => lang, store: () => store, money: n => eur2(n), moneyDoc: n => eur2(n).replace('ل.س', 'SYP'), syp: n => Math.round((+n || 0) * (+cfg.rate || 1) * OLD).toLocaleString('fr-FR') + ' SYP', usd: n => '$' + (Math.round((+n || 0) * 100) / 100).toFixed(2), orders: () => orders, rate: () => rcomm(rid0()), rateOf: o => rcAt(o), balC: () => WAL.bal(),
  native: () => NATIVE ? o => CAP.nativePromise('SpeedLocation', 'savePdf', o) : null, uid: () => UID, name: () => (store && store.admin && (store.admin.name || store.admin.em)) || '',
  can: p => !!(store && store.isAdmin && ADMIN.can(p)), restos: () => restos, priv: id => ADMIN.priv ? ADMIN.priv(id) : {}, place: id => id ? nm(id) : '', tarifs: () => cfg || {},
  resp: () => ADMIN.resp ? ADMIN.resp() : [], wals: () => ADMIN.wals ? ADMIN.wals() : [], wds: () => ADMIN.wdsAll ? ADMIN.wdsAll() : [], cash: () => ADMIN.cashAll ? ADMIN.cashAll() : [],
  billing: () => ADMIN.billing ? ADMIN.billing() : null, ordersFrom: () => ADMIN.ordersFrom ? ADMIN.ordersFrom() : 0, walC: rid => ADMIN.walC ? ADMIN.walC(rid) : 0,
  walFresh: async rid => { const w = await store.get('wallets', rid).catch(() => null); return (w && +w.bal) || 0; }, push: (type, id) => pushEv(type, id), pdfStub: !!window.__pdfStub,
  rerender: () => { if (view() === 'resto') { renderResto(); try { SH.render(); } catch (e) {} } else if (view() === 'admin') renderAdmin(); } }); });
// Règlement hebdomadaire des chauffeurs (js/drvset.js) : seulement dans Speed Driver / Pro, Speed Fleet et Speed Admin
let DSET = null, DSC = {};
const loadDset = () => lazyMod('dset', () => import('./drvset.js?v=__V__'), m => { DSET = m.initDrvset({ esc, lang: () => lang, store: () => store, uid: () => UID, orders: () => orders, cfg: () => cfg, fx: () => (+cfg.rate || 1) * OLD, on: () => !!DSC.on, debt: () => cashState().bal, wds: () => WAL.wds(), wdSt: k => WAL.wdSt(k),
  native: () => NATIVE ? o => CAP.nativePromise('SpeedLocation', 'savePdf', o) : null, can: p => !!(store && store.isAdmin && ADMIN.can(p)), isOwner: () => !!(store && store.isAdmin && ADMIN.isOwner && ADMIN.isOwner()), name: () => (store && store.admin && (store.admin.name || store.admin.em)) || (store && store.email) || '',
  myFleet: () => ({ id: me.fleet || '', name: me.fleetName || '' }), api: async (p, b) => { const r = await fetch(SEC_URL + p, { method: 'POST', headers: { Authorization: 'Bearer ' + await store.token(), 'Content-Type': 'application/json' }, body: JSON.stringify(b) }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(r.status + ' ' + (j.err || '')); return j; },
  fleetName: id => (ADMIN.fleetName ? ADMIN.fleetName(id) : ''), push: (type, id) => pushEv(type, id), openAcc: () => { goPage('p-prof'); setTimeout(() => { const i = $('#dsacc'); if (i) i.scrollIntoView({ block: 'center' }); }, 60); },
  audit: act => store.put('adminlog', 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), { by: UID, em: store.email || '', act, c: 'config', id: 'dset', v: '{}', at: Date.now() }).catch(() => {}),
  rerender: () => { if (['pro', 'fleet'].includes(view())) render(); else if (view() === 'admin') renderAdmin(); } }); if (store && UID && isReg('pro') && !store.isAdmin) DSET.startDriver(UID); });
const WALk_ = 0; const WALk = () => (WAL.wds ? WAL.wds() : []).map(x => x.status);
function walBox(id, html, key) {
  const el = $(id); if (!el || el.dataset.k === key) return;
  const open = [...el.querySelectorAll('details')].map(d => d.open), msg = [...el.querySelectorAll('[aria-live]')].map(m => [m.id, m.textContent, m.className]);
  el.innerHTML = html; el.dataset.k = key;
  el.querySelectorAll('details').forEach((d, i) => { if (open[i]) d.open = true; });
  msg.forEach(([i, txt, cl]) => { const m = el.querySelector('#' + i); if (m && txt) { m.textContent = txt; m.className = cl; } });
}
const CHAT = initChat({ store: () => store, uid: () => UID, t: (k, ...x) => t(k, ...x), esc, avImg: (s, n) => avImg(s, n), order: id => orders.find(o => o.id === id), onChange: () => { if (['client', 'pro', 'resto'].includes(view())) render(); },
  toast: m => GUIDE && GUIDE.toast(m), canCall: () => CXON(), call: (o, w, name) => cxStart({ oid: o.id, with: w, name }) });
$('#amyacc').addEventListener('click', () => { $('#amy').hidden = !$('#amy').hidden; $('#amenu').hidden = true; });
$('#aacc').addEventListener('click', e => { e.stopPropagation(); $('#amenu').hidden = !$('#amenu').hidden; });
document.addEventListener('click', e => { const m = $('#amenu'); if (m && !m.hidden && !e.target.closest('#amenu,#aacc')) m.hidden = true; });
$('#achpw').addEventListener('click', async () => { const pw = $('#anewpw').value; if (pw.length < 10) { $('#apwmsg').textContent = t('team_errPw'); return; } try { await store.changePassword(pw); $('#apwmsg').textContent = t('pwChanged'); $('#anewpw').value = ''; } catch (e) { $('#apwmsg').textContent = t('pwRelogin'); } });
// ---------- inscriptions ----------
const placeOptsHtml = () => Object.entries(T[lang].grp).map(([g, l]) => `<optgroup label="${esc(l)}">${PL.filter(p => p.g === g).sort((a, b) => nm(a.id).localeCompare(nm(b.id), lang)).map(p => `<option value="${p.id}">${esc(nm(p.id))}</option>`).join('')}</optgroup>`).join('');
let clientRegOpen = false;
// WebP quand le téléphone sait l'écrire (≈ 30 à 40 % plus léger que JPEG à qualité égale), sinon JPEG
const WEBP = (() => { try { const c = document.createElement('canvas'); c.width = c.height = 1; return c.toDataURL('image/webp').startsWith('data:image/webp'); } catch (e) { return false; } })();
const thumb = (src, n = 96) => new Promise(res => { if (!src) return res(''); const i = new Image(); i.onload = () => { const c = document.createElement('canvas'), m = Math.min(i.width, i.height); c.width = c.height = n; c.getContext('2d').drawImage(i, (i.width - m) / 2, (i.height - m) / 2, m, m, 0, 0, n, n); res(c.toDataURL(WEBP ? 'image/webp' : 'image/jpeg', WEBP ? .7 : .72)); }; i.onerror = () => res(''); i.src = src; });
const regPhotos = {}; // photos prises en direct pendant l'inscription chauffeur
function renderSlots(box) {
  const skills = [...box.querySelectorAll('[data-r="sk"]:checked')].map(i => i.value), veh = +box.querySelector('[data-r="veh"]').value;
  box.querySelector('[data-r="platew"]').hidden = !MOTOR.includes(veh);
  box.querySelector('[data-r="slots"]').innerHTML = requiredPhotos(skills, veh).map(k => `<div class="slot ${regPhotos[k] ? 'ok' : ''}">
    ${regPhotos[k] ? `<img src="${regPhotos[k]}" alt="">` : '<i></i>'}<div><b>${esc(t('ph_' + k))}</b><div class="note">${regPhotos[k] ? '✓ ' + esc(t('photoOk')) : esc(t('hint_' + k))}</div></div>
    <button type="button" data-shot="${k}" class="${regPhotos[k] ? '' : 'pri'}">${esc(regPhotos[k] ? t('retake') : t('takePhoto'))}</button></div>`).join('');
}
document.addEventListener('change', e => { const b = e.target.closest('#reg-pro [data-r="sk"],#reg-pro [data-r="veh"]'); if (b) renderSlots(b.closest('.reg')); });
document.addEventListener('click', async e => {
  const b = e.target.closest('button[data-shot]'); if (!b) return;
  const k = b.dataset.shot;
  const img = await takePhoto({ title: t('ph_' + k), hint: t('hint_' + k), facing: PHOTO_FACING[k] || 'environment', txt: { shot: t('takePhoto'), retake: t('retake'), use: t('usePhoto'), close: t('closeCam'), camErr: t('camErr') } });
  if (img) { regPhotos[k] = img; renderSlots($('#reg-pro')); }
});
function renderReg(role) {
  const app = $('#v-' + role), box = $('#reg-' + role);
  // Speed Go : on regarde les restaurants et les prix sans compte ; le compte n'est demandé qu'au moment de commander
  // l'écran de connexion / création de compte ne dépend PAS de la fiche du compte (une session anonyme n'en a pas encore,
  // et sa lecture peut tarder, par ex. sur iPhone juste après une déconnexion) : le bouton « تسجيل الدخول » marche toujours
  const ready = !!store && acct !== null, authNeed = !!store && store.anon && !store.isAdmin && (role !== 'client' || clientRegOpen), wrong = ready && !authNeed && (store.isAdmin || !roleOk(role));
  // Client : formulaire seulement quand il veut commander. Chauffeur : bloqué tant que l'admin n'a pas activé le compte.
  // Sur le web, Speed Driver ne montre jamais l'écran de travail : seulement compte, inscription et état du dossier
  const need = authNeed || wrong || (role === 'pro' && WEBPRO && !!store) || ready && (role === 'client' ? clientRegOpen && !isReg('client') : role === 'pro' ? (!isReg('pro') || (proSt !== null && proSt !== 'approved')) : !isReg('resto'));
  app.classList.toggle('needreg', need); box.hidden = !need;
  if (!need) { box.innerHTML = ''; box.dataset.k = ''; return false; }
  const mode = authNeed ? 'auth' : !ready ? 'wait' : wrong ? 'wrong' : role === 'pro' && isReg('pro') ? (WEBPRO && proSt === 'approved' ? 'webok' : 'lock') : 'form', k = mode + lang + (proSt || '') + (box.dataset.amode || '') + ((store && store.email) || '') + (me.fleet || '');
  if (box.dataset.k !== k) {
    const accL = store && !store.anon && store.email ? `<div class="accl"><span class="note">${esc(t('accAs', idShow(store.email)))}</span><button type="button" data-acc-out>${esc(t('accOut'))}</button></div>` : '';
    if (mode === 'wait') box.innerHTML = `<div class="pend"><div class="pendico">⏳</div></div>`;
    else if (mode === 'webok') box.innerHTML = `<div class="pend"><div class="pendico">✅</div><h2>${esc(t('webOk'))}</h2><p class="note">${esc(t('webOkS'))}</p>${webDlBtn()}${accL}</div>`;
    else if (mode === 'auth') box.innerHTML = authHtml(box.dataset.amode || (ls.get('osgo-known') ? 'in' : 'up'), role);
    else if (mode === 'wrong') box.innerHTML = `<div class="pend"><div class="pendico">🔒</div><h2>${esc(t('wrongT'))}</h2><p class="note">${esc(store.isAdmin ? t('wrongA') : t('wrongS', (T[lang].roleN || T.fr.roleN)[acctRole()], (T[lang].roleN || T.fr.roleN)[role]))}</p>${store.isAdmin ? '' : `<div class="note">${esc(idShow(store.email))}</div>`}<button class="pri" data-acc-out style="min-height:54px">${esc(t('wrongOut'))}</button></div>`;
    else if (mode === 'lock') {
      const pv = acct.pro, rej = proSt === 'rejected' || proSt === 'suspended';
      box.innerHTML = rej ? `<div class="card" style="gap:14px;margin-top:20px"><h2 style="font-size:24px">${esc(t('lockTitle'))}</h2><div class="banner no">${esc(t(proSt === 'suspended' ? 'lockSuspended' : 'lockRejected'))}</div><div class="note">${esc(pv.fn + ' ' + pv.ln)} · ${esc(pv.ph)} · ${esc(pv.em)}</div></div>`
        : `<div class="pend"><div class="pendico">⏳</div><h2>${esc(t('pdTitle'))}</h2><ol class="pendl"><li class="ok">${esc(t('pd1'))}</li><li class="ok">${esc(t('pd2'))}</li><li class="ok">${esc(t('pd3'))}</li><li class="wait">${esc(t('pd4'))}</li></ol><p class="note">${esc(t('pdAuto'))}</p><div class="note">${esc(pv.fn + ' ' + pv.ln)} · ${esc(pv.ph)}</div>${driverFleetHtml(lang, esc, me)}${WEBPRO ? `<p class="note">${esc(t('webPend'))}</p>` + webDlBtn() : ''}${accL}</div>`;
    } else {
      const vals = {}; box.querySelectorAll('[data-r]').forEach(e => { if (e.type !== 'file' && e.type !== 'checkbox' && e.value) vals[e.dataset.r] = e.value; });
      const keep = role === 'pro' ? { sk: [...box.querySelectorAll('[data-r="sk"]:checked')].map(i => i.value), veh: (box.querySelector('[data-r="veh"]') || {}).value } : null;
      box.innerHTML = (role === 'client' ? `<div class="banner">${esc(t('regNeeded'))}</div>` : '') + (role === 'resto' ? `<div class="card sjoin"><b>👤 ${esc(t('sjT'))}</b><p class="note">${esc(t('sjS'))}</p><div class="row"><input id="sjcode" maxlength="8" autocapitalize="characters" autocomplete="off" placeholder="ABCD2345"><button type="button" class="pri" data-a="sjoin">${esc(t('sjB'))}</button></div><p class="err" id="sjerr" role="alert"></p></div>` : '') + regForm(role, { t, esc, placeOpts: placeOptsHtml(), values: vals, skills: SKS.map(k => [k, T[lang].sk[k]]), vehs: T[lang].vehs })
        + (role === 'client' ? `<button data-r="cancel">${esc(t('cancel'))}</button>` : '');
      if (role === 'pro') { let fc0 = ''; try { fc0 = sessionStorage.getItem('osgo-fcode') || ''; } catch (x) {} const ci = box.querySelector('[data-r="infl"]'), fi = box.querySelector('[data-r="fcode"]'); if (fc0 && ci && fi && !fi.value) { ci.checked = true; fi.value = fc0; box.querySelector('[data-r="fcw"]').hidden = false; } }
      if (keep) { keep.sk.forEach(k => { const i = box.querySelector(`[data-r="sk"][value="${k}"]`); if (i) i.checked = true; }); if (keep.veh != null) box.querySelector('[data-r="veh"]').value = keep.veh; renderSlots(box); }
      // identifiant du compte déjà connu : e-mail ou téléphone pré-remplis
      if (store.email) { const em = box.querySelector('[data-r="em"]'), ph = box.querySelector('[data-r="ph"]'); if (store.email.endsWith(TELDOM)) { if (ph && !ph.value) ph.value = '0' + store.email.slice(0, -TELDOM.length); } else if (em && !em.value) em.value = store.email; }
      if (role === 'pro') wzShow(box, +box.dataset.wz || 1);
      const sel = box.querySelector('[data-r="vil"],[data-r="ra"]'); if (sel) sel.value = vals.vil || vals.ra || (role === 'client' ? $('#from').value : 'soueida-centre') || 'soueida-centre';
    }
    box.dataset.k = k;
  }
  return true;
}
async function submitReg(role, box, btn) {
  const r = readForm(box, role, t, regPhotos), err = box.querySelector('[data-r="err"]');
  if (!r.ok) { if (role === 'pro') wzShow(box, wzErrStep(r.err)); err.textContent = r.err; return; }
  err.textContent = ''; btn.disabled = true; btn.textContent = t('sending');
  const d = r.data, now = Date.now();
  try {
    let fc = null; // code de flotte : vérifié avant d'envoyer le dossier
    if (role === 'pro' && d.fcode) { fc = await store.get('fleetcodes', d.fcode).catch(() => null); if (!fc) { err.textContent = t('errFcode'); wzShow(box, 1); return; } }
    if (role === 'pro') { for (const k of d.need) await store.put('ids/' + UID + '/photos', k, { img: regPhotos[k], at: now }); }
    const priv = { ...(acct || {}) }; delete priv.id;
    priv.role = priv.role || role;
    priv[role] = { fn: d.fn, ln: d.ln, em: d.em, ph: d.ph, ...(role === 'pro' ? { plate: d.plate || '' } : {}), ...(d.vil ? { vil: d.vil } : {}), ...(d.rn ? { rn: d.rn, ra: d.ra } : {}), at: now };
    await store.put('private', UID, priv);
    acct = priv;
    { const rv = role === 'client' ? d.vil : role === 'resto' ? d.ra : role === 'pro' ? (() => { try { const q = proPos(); return nearest(q.lat, q.lon).id; } catch (e) { return me.at; } })() : null;
      if (isBlk(rv)) blkAlert('reg', rv, { role, name: ((d.fn || '') + ' ' + (d.ln || '')).trim() + (d.rn ? ' · ' + d.rn : ''), ph: d.ph || '' }); }
    if (role === 'client') { $('#cname').value = d.fn; $('#cphone').value = d.ph; ls.set('osgo-cn', d.fn); ls.set('osgo-cp', d.ph); if (!clientRegOpen) $('#from').value = d.vil; }
    if (role === 'pro') { me.av = await thumb(regPhotos.selfie); me = { ...me, name: d.fn + ' ' + d.ln, phone: d.ph, skills: d.skills, veh: d.veh, docs: d.need }; proSt = 'pending'; saveMe(true);
      if (fc) { me.fleet = fc.fleet; me.fleetName = fc.name || ''; ls.set('osgo-pro', JSON.stringify(me)); for (let i = 0; i < 6; i++) { await new Promise(r => setTimeout(r, 700)); try { await joinFleet(store, UID, fc.fleet, fc.name || '', d.fcode); break; } catch (e) { console.warn(e); } } } $$('#pskills input').forEach(i => i.checked = d.skills.includes(i.value)); $('#pveh').value = String(d.veh); $('#pname').value = me.name; $('#pphone').value = me.phone; }
    // nouveau restaurant : menu vide (jamais celui d'un ancien compte)
    if (role === 'resto') { rme = { name: d.rn, phone: d.ph, at: d.ra, open: false, menu: [] }; restoSt = 'pending'; saveResto(true); $('#rnm').value = rme.name; $('#rph').value = rme.phone; }
    const resume = role === 'client' && clientRegOpen; clientRegOpen = false;
    render();
    if (resume) setTimeout(() => $('#csend').click(), 0); // la commande commencée part automatiquement
  } catch (e) { console.warn(e); err.textContent = t('refused'); }
  finally { btn.disabled = false; btn.textContent = t('register'); }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-pay]'); if (b && !b.disabled) { payM = b.dataset.pay; ls.set('osgo-pay', payM); renderClientForm(); } });
document.addEventListener('change', e => { const c = e.target.closest('[data-r="infl"]'); if (c) { const w = c.closest('.flbox').querySelector('[data-r="fcw"]'); w.hidden = !c.checked; if (c.checked) w.querySelector('input').focus(); } });
document.addEventListener('click', e => {
  const am = e.target.closest('button[data-am]'); if (am) { const box = am.closest('.reg'); box.dataset.amode = am.dataset.am; box.dataset.k = ''; render(); return; }
  const ag = e.target.closest('[data-au="go"]'); if (ag) { authGo(ag.closest('.reg'), ag); return; }
  const fg = e.target.closest('[data-au="forgot"]'); if (fg) { const v = ((fg.closest('.reg') || document).querySelector('[data-au="id"]') || {}).value || ''; secForgot(store, () => lang, idToEmail(v) || v); return; }
  const wz = e.target.closest('button[data-wz]'); if (wz) { const box = wz.closest('.reg'), n = +box.dataset.wz || 1, dir = +wz.dataset.wz;
    if (dir < 0) { wzShow(box, n - 1); return; }
    const r = readForm(box, 'pro', t, regPhotos), err = box.querySelector('[data-r="err"]');
    if (r.err && wzErrStep(r.err) <= n) { err.textContent = r.err; return; }
    err.textContent = ''; wzShow(box, n + 1); return; }
  const lo = e.target.closest('[data-acc-out]'); if (lo) { store.userLogout().then(() => { ls.set('osgo-pro', ''); location.reload(); }); return; }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.closest('.authbox input')) { const r = e.target.closest('.reg'), b = r && r.querySelector('[data-au="go"]'); if (b) b.click(); } }); // sans .reg : écrans de security.js, qui gère lui-même Entrée
document.addEventListener('click', e => { if (e.target.closest('[data-r="cancel"]')) { clientRegOpen = false; render(); return; } const b = e.target.closest('[data-r="go"]'); if (b) { const box = b.closest('.reg'); submitReg(box.id.slice(4), box, b); } });
const stBanner = st => st === 'approved' || st == null || st === '' ? '' : `<div class="banner ${st === 'rejected' ? 'no' : ''}">${esc(t(st === 'rejected' ? 'rejected' : 'pending'))}</div>`;
function needMods(v) {
  if (v === 'admin' || (store && store.isAdmin)) loadAdmin().catch(() => {});
  if (v === 'resto') { loadSH().catch(() => {}); loadInvc().catch(() => {}); }
  if (v === 'fleet' || v === 'pro') loadFleet().catch(() => {});
  if (v === 'spro') loadSpro().catch(() => {});
}
function render() { const v = view(); needMods(v); ctrSync(); if (v === 'partner') { renderPartner(); return; } if (v === 'fleet') { FLEET.render(); return; } if (v === 'spro') { SPRO.render(); return; } if (['client', 'pro', 'resto'].includes(v) && renderReg(v)) return; if (v === 'client') renderClient(); if (v === 'resto') renderResto(); if (v === 'pro') renderPro(); if (v === 'admin') renderAdmin(); }
function route_() { const v = view(); $$('body>[id^=v-]').forEach(e => e.hidden = e.id !== 'v-' + v); window.scrollTo(0, 0); render(); }
window.addEventListener('hashchange', route_);
// Speed Admin, clavier Android ouvert ou fermé (seule la hauteur change) : pas de redessin, il effaçait un texte pas encore enregistré
let rz, rzW = innerWidth; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { Object.values(maps).forEach(m => m.m.invalidateSize()); if (innerWidth !== rzW || view() !== 'admin') { rzW = innerWidth; render(); } }, 150); });

// ---------- données ----------
let syncState = 'connecting', syncOn = false;
const sync = (on, k) => { syncOn = on; syncState = k; syncTxt(); };
function syncTxt() { $$('.top .dot').forEach(d => d.classList.toggle('on', syncOn)); $$('.stx').forEach(s => s.textContent = t(syncState)); }
// notification push : l'appli signale l'événement, le serveur vérifie et choisit les destinataires (une seule fois)
let srvAt = 0, srvNo = false; // dernière réponse de l'envoi automatique du serveur : actif (srvAt) ou arrêté / injoignable (srvNo)
function pushEv(type, id) { try { if (!store || store.mode !== 'firebase' || store.anon) return; store.token().then(tk => fetch(SEC_URL + '/push/ev', { method: 'POST', headers: { Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' }, body: JSON.stringify({ type, id }), keepalive: true })).then(r => r.json()).then(j => { if (type !== 'order' || !j) return; if (j.auto === 'on') { srvAt = Date.now(); srvNo = false; } else if (j.auto === 'off') srvNo = true; }).catch(() => { if (type === 'order') srvNo = true; }); } catch (e) {} }
// ---------- numéros de commande ----------
// Repas : compteur propre à chaque restaurant (0001, 0002…) ; taxi : compteur propre aux courses de taxi. Attribués dans la même
// transaction que la commande (règles Firebase : « ancien + 1 », lié à cette commande) → jamais de doublon, jamais réutilisé
// (une commande annulée garde son numéro). Autres services et cas de secours (hors connexion, règles pas encore publiées) :
// l'ancien numéro global à 4 chiffres. L'identifiant unique de chaque commande reste son identifiant Firebase.
const seqKey = o => o.service === 'food' && o.rid && !/^sample/.test(o.rid) ? 'r_' + o.rid : isRide(o.service) ? 'taxi' : null;
async function globalNo() { let no; try { no = await Promise.race([store.nextNo(), new Promise((_, ko) => setTimeout(() => ko(new Error('slow')), 3000))]); } catch (e) { console.warn(e); no = Math.floor(Math.random() * 10000); } return String(no).padStart(4, '0'); }
// règles Firebase v27 publiées ? (marqueur lisible seulement avec elles ; vérifié une fois, à la première commande)
let SEQR = null;
async function seqRules() { if (SEQR !== null) return SEQR; try { await store.get('rulesv', 'v27-2026-12-14'); SEQR = true; } catch (e) { if (/permission/i.test(String(e && (e.code || e.message)))) SEQR = false; else return false; } return SEQR; }
// écrit la commande ops[0] (et les documents liés) avec son numéro ; o est l'objet commande (ops[0][2])
// Réponse perdue (réseau coupé juste après l'enregistrement) : avant de réécrire, on demande au serveur si la commande existe déjà.
// Ainsi jamais deux commandes, et jamais « refusée » alors qu'elle est bien partie. Charge passagère : nouveaux essais espacés pendant ≈ 1 min.
async function writeOrder(o, ops) {
  const k = seqKey(o), fb = store.mode === 'firebase', seen = async () => { if (!fb || !store.sent) return false; const x = await store.sent(o.cid, o.createdAt); if (x && x.no) o.no = x.no; return !!x; };
  let tried = false, err = null;
  if (k && store.seqBatch && navigator.onLine !== false && await seqRules()) {
    // compteur très demandé au même instant : la transaction peut être refusée (le compteur a avancé entre-temps) → on relit et on réessaie
    for (let i = 0; i < 6; i++) {
      try { const n = await store.seqBatch(k, k === 'taxi' ? 'tno' : 'rno', ops, 0); o[k === 'taxi' ? 'tno' : 'rno'] = n; o.no = String(n).padStart(4, '0'); return; }
      catch (e) { console.warn('numéro séquentiel', i, e && (e.code || e.message)); err = e; tried = true; if (navigator.onLine === false) break; if (await seen().catch(() => false)) return; await new Promise(r => setTimeout(r, isBusy(e) ? backoff(i, 600, 8000) : 150 + Math.random() * 400 * (i + 1))); }
    }
  }
  if (!o.no) o.no = await globalNo();
  // hors connexion dès le départ : gardée par le téléphone et envoyée au retour du réseau, comme avant
  if (!fb || !store.now || (navigator.onLine === false && !tried)) { await store.batch(ops); return; }
  for (let i = 0; i < 6; i++) {
    try { if (tried && await seen()) return; await store.now(ops); return; }
    catch (e) { err = e; tried = true; if (!isBusy(e)) { if (await seen().catch(() => false)) return; throw e; } await new Promise(r => setTimeout(r, backoff(i, 1000, 15000))); }
  }
  if (await seen().catch(() => false)) return; throw err;
}
async function put(c, id, data, merge) { try { await store.put(c, id, data, merge); if (c === 'orders' && data && ('disp' in data || 'status' in data || 'rstatus' in data)) pushEv('order', id); return true; } catch (e) { console.warn(e); window.__wrej = { c, at: Date.now(), code: (e && e.code) || String(e), keys: Object.keys(data || {}).join(',') }; if (window.__repErr && !/unavailable|network/i.test(window.__wrej.code)) window.__repErr('write-refused ' + c + ' ' + window.__wrej.code + ' [' + window.__wrej.keys + ']', 'put:' + c); sync(false, 'refused'); setTimeout(() => sync(true, store.mode === 'demo' ? 'demo' : 'syncFb'), 3000); return false; } }
// case géographique publiée : toujours présente quand le chauffeur est en ligne (avant, un GPS coupé un instant l'effaçait et plus personne ne le trouvait)
const prosCell = () => { const Z = proPos(); return { ogh: geohash(Z.lat, Z.lon, 6), cl: { lat: coarse(Z.lat), lon: coarse(Z.lon) } }; };
function saveMe(create) { let w = null; ls.set('osgo-pro', JSON.stringify(me)); if (me.name && store && isReg('pro')) w = put('pros', UID, { ...(create ? { status: 'pending', docs: me.docs || [], av: me.av || '' } : {}), name: me.name, phone: '', busy: !!me.busy, seen: Date.now(), skills: proSt === 'approved' && PROD && Array.isArray(PROD.skills) ? PROD.skills : me.skills, at: me.at, rad: me.rad, online: me.online, veh: proSt === 'approved' && PROD && PROD.veh != null ? PROD.veh : me.veh, updatedAt: (me.updatedAt = Date.now()), ...(me.online ? prosCell() : { ogh: null }) }, !create); if (!create && store && isReg('pro') && !me.online) put('pos', UID, { on: false, vis: [], at: Date.now() }, 'set'); return w; }

// ---------- événements ----------
document.addEventListener('click', async e => {
  const card = e.target.closest('[data-sel]'); if (card && !e.target.closest('button,input,a,label')) { sel = card.dataset.sel; renderPro(); return; }
  const b = e.target.closest('button'); if (!b) return;
  if ('lang' in b.dataset) { const LL = langs(); lang = LL[(LL.indexOf(lang) + 1) % LL.length]; ls.set('osgo-lang', lang); applyLang(); return; }
  if ('back' in b.dataset && view() === 'client' && cstep === 'form' && !$('#c-new').hidden && $('#c-new').classList.contains('on')) { $('#cfback').click(); return; }
  if ('back' in b.dataset) { const app = b.closest('.app'), first = app.querySelector('.tabs button'); if (first && first.getAttribute('aria-selected') !== 'true') first.click(); else location.hash = 'accueil'; return; }
  if (b.dataset.gt) { const tb = document.querySelector(`#v-resto .tabs [data-t="${b.dataset.gt}"]`); if (tb) tb.click(); return; }
  if (b.dataset.t) { const nav = b.closest('.tabs'); nav.querySelectorAll('button').forEach(x => x.setAttribute('aria-selected', x === b)); (nav.closest('.top') ? nav.closest('.app') : nav.parentElement).querySelectorAll('.pane').forEach(p => p.classList.toggle('on', p.id === b.dataset.t)); window.scrollTo(0, 0); render(); return; }
  if ('fa' in b.dataset) { openPicker('to'); return; }
  if ('gall' in b.dataset) { const m = document.getElementById('gmore'); if (m) m.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if ('where' in b.dataset) { svc = 'taxi'; cstep = 'form'; toPin = null; myPos = null; pinFrozen = false; renderClientForm(); openPicker('to'); return; }
  if (b.dataset.fcat) { fcat = b.dataset.fcat; renderClientForm(); return; }
  // accueil Speed Go : un restaurant de la rangée « Livraison de repas » ouvre directement son menu (même parcours qu'avant : service Repas, puis le restaurant)
  if (b.dataset.hfr) { const id = b.dataset.hfr, f = document.querySelector('#cgrid [data-s="food"]'); if (f) f.click(); setTimeout(() => { const x = document.querySelector(`[data-fr="${CSS.escape(id)}"]`); if (x) x.click(); }, 60); return; }
  if (b.dataset.fr) { $('#resto').value = b.dataset.fr; liveResto(b.dataset.fr); Object.keys(cart).forEach(k => { if (!k.startsWith(b.dataset.fr + ':')) delete cart[k]; }); fstep = 'menu'; renderMenu(); renderClientForm(); window.scrollTo(0, 0); return; }
  if ('fm' in b.dataset) { fstep = 'menu'; renderClientForm(); window.scrollTo(0, 0); return; }
  if ('fc' in b.dataset) { fstep = 'cart'; renderClientForm(); window.scrollTo(0, 0); return; }
  if (isMoto(b.dataset.s) && !motoOn(cfg)) { if (GUIDE) GUIDE.toast(motoT(lang, 'off')); renderClientForm(); return; }
  if (b.dataset.s) { svc = b.dataset.s; pinFrozen = false; cstep = 'form'; toPin = null; myPos = null; fstep = 'list'; fq = ''; fcat = 'all'; if (svc === 'food' && acct && acct.client && P[acct.client.vil]) $('#to').value = acct.client.vil; renderClientForm(); window.scrollTo(0, 0); const bd = b.closest('.body'); if (bd) bd.scrollTop = 0; return; }
  if (b.dataset.opt) { const r = curResto(), m = r && r.menu.find(x => x.id === b.dataset.opt); if (m) optOpen(r, m); return; }
  if (b.dataset.q) { cart[b.dataset.q] = Math.max(0, (cart[b.dataset.q] || 0) + +b.dataset.d); renderMenu(); renderClientForm(); return; }
  const a = b.dataset.a, id = b.dataset.id; if (!a) return;
  if (a === 'cancel') { const o = orders.find(x => x.id === id); if (o && o.status === 0) put('orders', id, { status: -1 }, true); }
  if (a === 'racc' || a === 'rready') { const f = a === 'racc' ? 'cur' : 'wait'; rfTouched = true; $('#rboard').dataset.f = f; $$('#rseg [data-rf]').forEach(x => x.classList.toggle('on', x.dataset.rf === f)); }
  if (a === 'racc') { const o = orders.find(x => x.id === id); const short = o && (o.items || []).filter(i => { const m = rme.menu.find(x => x.id === i.mid); return m && m.stock != null && m.stock !== '' && +m.stock < (+i.q || 1); });
    if (short && short.length) { alert(t('stockShort', short.map(i => i.n).join(', '))); rejAsk = id; renderResto(); return; } put('orders', id, { rstatus: 'accepted', prep: Math.min(90, Math.max(5, (+b.dataset.m || 15) + busyAdd(rme))), prepAt: Date.now() }, true);
    if (o) { stockTake(o); if (prnCfg().auto) doPrint(o).catch(e => console.warn('print', e)); } }
  if (a === 'rrej') { rejAsk = rejAsk === id ? null : id; renderResto(); return; }
  if (a === 'rrej2') { const k = b.dataset.k, txt = k === 'other' ? (prompt(t('rrOtherQ')) || '').trim().slice(0, 120) : ''; if (k === 'other' && !txt) return; rejAsk = null;
    const o = orders.find(x => x.id === id) || {}; put('orders', id, { rstatus: 'rejected', status: -1, rreason: k, ...(txt ? { rrtxt: txt } : {}), ts: { ...(o.ts || {}), cx: Date.now() } }, true); return; }
  if (a === 'rprint') { const o = orders.find(x => x.id === id); if (o) doPrint(o).catch(e => alert(t('prnErr') + ' ' + (e.message || e))); return; }
  if (a === 'rready') { const o = orders.find(x => x.id === id); put('orders', id, { rstatus: 'ready', ts: { ...((o && o.ts) || {}), rdy: Date.now() } }, true); }
  // le restaurant modifie son temps de préparation après acceptation (± 5 min) : Smart Dispatch recalcule l'heure de recherche
  if (a === 'rprep') { const o = orders.find(x => x.id === id); if (o) { const left = readyLeft(o), np = Math.min(45, Math.max(1, Math.round((Date.now() - (o.prepAt || Date.now())) / 60e3) + Math.max(0, left + (+b.dataset.d || 0)))); put('orders', id, { prep: np, ts: { ...(o.ts || {}), pc: Date.now(), pc0: o.ts && o.ts.pc0 != null ? o.ts.pc0 : (o.prep || 15) } }, true); } }
  if (a === 'mopt') { const m = rme.menu.find(x => x.id === id); if (m) { const cat = ($(`[data-mcat="${id}"]`) || {}).value, stk = ($(`[data-mstk="${id}"]`) || {}).value; m.cat = String(cat || '').trim().slice(0, 30); if (!m.cat) delete m.cat; { const cb = String(($(`[data-mcmb="${id}"]`) || {}).value || '').split(/[,،\n]/).map(x => x.trim()).filter(Boolean).slice(0, 8); if (cb.length) m.combo = cb; else delete m.combo; } if (stk === '' || stk == null) delete m.stock; else { m.stock = Math.max(0, Math.round(+stk)); if (m.stock > 0 && m.av === false) m.av = true; if (m.stock === 0) m.av = false; } saveResto(); renderResto(); } return; }
  if (a === 'mingr') { ING.edit(id); return; }
  if (a === 'mav') { const m = rme.menu.find(x => x.id === id); if (m) { m.av = m.av === false; saveResto(); renderResto(); } }
  if (a === 'mdel') { rme.menu = rme.menu.filter(x => x.id !== id); saveResto(); renderResto(); }
  if (a === 'rrate') { const o = orders.find(x => x.id === id); if (o && o.status === 3) put('orders', id, { rrate: Math.min(5, Math.max(1, +b.dataset.r | 0)) }, true); return; }
  if (a === 'rrev') { const v = ($(`[data-rrv="${CSS.escape(id)}"]`) || {}).value || ''; if (v.trim()) put('orders', id, { rrev: v.trim().slice(0, 200) }, true); return; }
  if (a === 'rate') { const o = orders.find(x => x.id === id); if (o && o.status === 3) put('orders', id, { rating: Math.min(5, Math.max(1, +b.dataset.r | 0)) }, true); }
  if (a === 'rev') { const o = orders.find(x => x.id === id), ta = document.querySelector(`[data-rev="${CSS.escape(id)}"]`), txt = ta ? ta.value.trim().slice(0, 300) : '';
    if (o && o.rating && txt) { b.disabled = true; const ok = await put('reviews', id, { oid: id, cid: UID, pid: o.pid, pname: o.pname || '', fleet: o.fleet || '', stars: o.rating, txt, at: Date.now() }); if (ok) put('orders', id, { rev: true }, true); else b.disabled = false; } }
  if (a === 'del') { try { await store.del('orders', id); } catch (e) {} }
  if (a === 'choose') { const f = offers.find(x => x.id === b.dataset.f); if (f) put('orders', id, { status: 1, pid: f.pid, pname: f.pname, pveh: f.pveh ?? '', pav: f.pav || '', total: f.price, offer: f.id, ...(f.when ? { appt: f.when } : {}) }, true); }
  if (a === 'take') { b.disabled = true; let ok = false; const ids = (b.dataset.grp || id).split(',').filter(Boolean);
    for (const tid of ids) { try { const o0 = orders.find(x => x.id === tid), stk = !!(o0 && o0.disp && o0.disp.stack); const r = await store.take(tid, { ts: { ...((o0 && o0.ts) || {}), s1: Date.now() }, status: 1, pid: UID, pname: me.name, pveh: me.veh, pav: myAv || '', ...(me.fleet ? { fleet: me.fleet } : {}), ...(stk ? { stack: true, stackPct: Math.min(100, Math.max(10, Math.round(+o0.disp.sp || stackPct()))) } : {}) }); if (r) { pushEv('order', tid); if (o0 && isRide(o0.service)) attachCard(tid); } if (tid === ids[0]) ok = r; }
      catch (e) { console.warn(e); window.__takeErr = { id: tid, code: (e && e.code) || String(e), at: Date.now() };
        // réseau coupé pendant l'acceptation : la commande est peut-être déjà à moi
        try { const d = await store.get('orders', tid); if (d && d.pid === UID && d.status >= 1) { if (tid === ids[0]) ok = true; window.__takeErr = null; } } catch (x) {} } }
    if (!ok) { const er = window.__takeErr; b.textContent = er && Date.now() - er.at < 10000 ? t('takeErr', er.code) : t('taken'); setTimeout(() => { b.disabled = false; renderPro(); }, 4000); } }
  if (a === 'rhand') {
    const v = ($('#hc-' + id).value || '').trim(), c = RC[id];
    if (!c || !c.pcode || v !== String(c.pcode)) { $('#he-' + id).textContent = t('badCode'); $('#hc-' + id).focus(); return; }
    // commande annulée entre-temps : ne jamais la marquer « remise au livreur » (évite les notifications contradictoires)
    const o0 = orders.find(x => x.id === id) || {}; if (o0.status === -1) { $('#he-' + id).textContent = t('cancelled'); return; }
    put('orders', id, { rstatus: 'picked', ts: { ...(o0.ts || {}), pk: Date.now() } }, true);
  }
  if (a === 'scanqr') { scanQR(id); return; }
  if (a === 'tshare') { const o = orders.find(x => x.id === id); if (!o) return; b.disabled = true;
    const sid = Array.from(crypto.getRandomValues(new Uint8Array(12)), x => x.toString(16).padStart(2, '0')).join(''), B = pt(o, 'to') || pt(o, 'from');
    const ok = await put('shares', sid, { cid: UID, oid: o.id, pid: o.pid, pname: o.pname || '', veh: +(o.pveh ?? 0) || 0, to: B ? { lat: +B.lat.toFixed(5), lon: +B.lon.toFixed(5) } : null, exp: Date.now() + 6 * 3600e3 });
    b.disabled = false; if (!ok) return;
    const url = 'https://speedsweida.com/share.html#' + sid; location.href = 'https://wa.me/?text=' + encodeURIComponent(t('shMsg', url)); return; }
  if (a === 'cpnTog') { const c = CPNS.find(x => x.id === id); if (c) put('coupons', id, { on: !c.on }, true); return; }
  if (a === 'cpnApply') { const code = ($('#cpnin').value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, ''), m = $('#cpnmsg'); if (!code) return;
    let c = null; try { c = await store.get('coupons', code); } catch (e) {}
    let used = null; try { used = await store.get('cpnuse', code + '_' + UID); } catch (e) {}
    if (!c || !c.on || !(c.until > Date.now())) { cpn = null; m.textContent = t('cpnBad'); }
    else if (used) { cpn = null; m.textContent = t('cpnUsed'); }
    else { cpn = { code, pct: +c.pct || 0, max: +c.max || 0, min: +c.min || 0, svc: c.svc || 'all', ...(c.rid ? { rid: c.rid } : {}) }; m.textContent = c.rid && (curResto() || {}).id !== c.rid ? t('cpnOnly', c.rname || '') : '✓ ' + t('cpnOk', c.pct ? c.pct + ' %' : eur(c.max), eur(c.max)) + (c.min ? ' · ' + t('cpnMin', eur(c.min)) : ''); }
    renderClientForm(); return; }
  if (a === 'tkNew') { const box = b.closest('[data-tk]'), txt = box.querySelector('.tktxt').value.trim().slice(0, 600), m = box.querySelector('.tkmsg'); if (txt.length < 5) { m.textContent = t('tkShort'); return; }
    b.disabled = true; const now = Date.now(), ok = await put('tickets', newId('k'), { uid: UID, role: view() === 'pro' ? 'pro' : view() === 'resto' ? 'resto' : 'client', name: (acct && ((acct.client && acct.client.fn) || (acct.pro && acct.pro.fn) || (acct.resto && acct.resto.rn))) || me.name || '', cat: box.querySelector('.tkcat').value, oid: box.querySelector('.tkord').value, st: 'open', at: now, upd: now, msgs: [{ by: 'u', txt, at: now }] });
    b.disabled = false; m.textContent = ok ? t('tkOk') : t('rdFail'); if (ok) box.querySelector('.tktxt').value = ''; return; }
  if (a === 'tkRep') { const k = TK.find(x => x.id === id), inp = b.closest('details').querySelector('.tkrep'), txt = inp.value.trim().slice(0, 600); if (!k || !txt) return; tkOpen = id;
    const now = Date.now(); await put('tickets', id, { msgs: [...(k.msgs || []), { by: 'u', txt, at: now }].slice(-40), upd: now, st: 'open' }, true); return; }
  if (a === 'optX') { $('#optm').hidden = true; return; }
  if (a === 'optAdd') { const el = $('#optm'), r = curResto(); if (!r || r.id !== el.dataset.r) { el.hidden = true; return; }
    const c = ING.choice(); cart[c.key] = (cart[c.key] || 0) + c.q; el.hidden = true; renderMenu(); renderClientForm(); return; }
  if (a === 'crate') { put('orders', id, { crate: Math.min(5, Math.max(1, +b.dataset.r | 0)) }, true); return; }
  if (a === 'crep') { const el = $('#crep-' + id), v = el ? el.value.trim().slice(0, 300) : ''; if (v) put('orders', id, { crep: v }, true); return; }
  if (a === 'fav') { const f = favR(), on = f.includes(id); savePriv({ favR: on ? f.filter(x => x !== id) : [...f, id].slice(-50) }); renderClientForm(); return; }
  // Speed Go sans compte : connexion ou création de compte à la demande (sinon seulement au moment de commander)
  if (a === 'supo') { const o = orders.find(x => x.id === id); if (LC) LC.open({ oid: id, ono: (o && o.no) || '' }); return; }
  if (a === 'supnew') { if (LC) LC.open({ human: true }); return; }
  if (a === 'suphist') { if (LC) { await LC.open({ human: true }); const h = document.querySelector('#lchat [data-lc="hist"]'); if (h) h.click(); } return; }
  if (a === 'asopen') { const x = ASL.find(y => y.id === id); if (x) { ASSIST = { id: x.id, by: x.by, svc: x.svc }; assistCard(); againOrder({ service: x.svc, from: x.from, to: x.to, rid: x.rid, items: x.items || [] }); if (x.note) $('#pnote').value = x.note; put('assist', x.id, { st: 'opened', upd: Date.now() }, true); if (GUIDE) GUIDE.toast('🙋 ' + t('asRev')); } return; }
  if (a === 'asno') { put('assist', id, { st: 'declined', upd: Date.now() }, true); if (ASSIST && ASSIST.id === id) ASSIST = null; return; }
  if (a === 'login') { clientRegOpen = true; $$('#v-client .tabs button')[0].click(); render(); window.scrollTo(0, 0); return; }
  if (a === 'again') { const o = orders.find(x => x.id === id); if (o) againOrder(o); return; }
  if (a === 'sos') { sosOpen(orders.find(x => x.id === id)); return; }
  if (a === 'sosX') { const m = $('#sosm'); if (m) m.hidden = true; return; }
  if (a === 'sosShare' || a === 'sosSpeed') { const o = orders.find(x => x.id === id), p = await sosPos(), m = $('#sosmsg');
    const url = p ? `https://maps.google.com/?q=${p.lat.toFixed(6)},${p.lon.toFixed(6)}` : '';
    if (a === 'sosShare') { const txt = t('sosMsg', url || '—', o ? (o.pname || o.cname || '') : '', o && o.no ? o.no : ''); location.href = 'https://wa.me/?text=' + encodeURIComponent(txt); }
    else { const ok = await put('sos', newId('s'), { uid: UID, role: view() === 'pro' ? 'pro' : 'client', oid: o ? o.id : '', no: o && o.no ? o.no : '', lat: p ? +p.lat.toFixed(6) : null, lon: p ? +p.lon.toFixed(6) : null, at: Date.now(), done: false }); if (m) m.textContent = ok ? t('sosSent') : t('rdFail'); }
    return; }
  if (a === 'delAsk') { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = t('delSure'); return; } await savePriv({ delReq: Date.now() }); renderDelCard(); return; }
  if (a === 'delUndo') { await savePriv({ delReq: null }); renderDelCard(); return; }
  if (a === 'rs-save') { rsSave(); return; }
  if (a === 'rs-busy') { const m = +b.dataset.m || 0; rme.busy = m ? { add: m, until: Date.now() + 60 * 60e3 } : null; saveResto(); renderRset(); return; }
  if (a === 'rd-open') { rdOpen = true; rdMsg = ''; renderRdlv(); return; }
  if (a === 'rd-close') { rdOpen = false; renderRdlv(); return; }
  if (a === 'rd-send') { rdSend(b); return; }
  if (a === 'chk') { runCheck(); return; }
  if (a === 'goOff') { $('#pstop').click(); return; }
  if (a === 'gpsTry') { gps(false); if (me.online) gps(true); askAt = 0; gpsPulse(); renderPro(); return; }
  if (a === 'refuse') { refAsk = id; renderPro(); return; }
  if (a === 'refNo') { refAsk = null; renderPro(); return; }
  if (a === 'cursel') { curSel = id; navOn = null; renderNav(); renderPro(); return; }
  if (a === 'nav') { const o = orders.find(x => x.id === id); if (!o) return;
    if (ls.get('osgo-nav') === 'gmaps') { const P = o.status === 1 ? pt(o, 'from') : (o.to && (o.to !== o.from || o.toPos) ? pt(o, 'to') : pt(o, 'from')); if (P) { location.href = `https://www.google.com/maps/dir/?api=1&destination=${P.lat},${P.lon}&travelmode=driving`; return; } }
    navStart(o); return; }
  if (a === 'navq') { navOn = null; renderNav(); renderPro(); return; }
  if (a === 'refuse2') { refAsk = null; markRefused(id); const o = orders.find(x => x.id === id); if (o) put('orders', id, { disp: null, tried: [...new Set([...(o.tried || []), UID])] }, true); me.refAt = Date.now(); ls.set('osgo-pro', JSON.stringify(me)); if (store && isReg('pro')) put('pros', UID, { refAt: me.refAt }, true); renderPro(); }
  if (a === 'retry') put('orders', id, { disp: null, tried: [] }, true);
  if (a === 'cxcall') { const o = orders.find(x => x.id === id); if (o) cxStart({ oid: id, with: b.dataset.w, name: (t('cxWho') || {})[b.dataset.w] + (o.no ? ' · ' + NO() + ' ' + o.no : '') }); return; }
  if (a === 'cxmsg') { const o = orders.find(x => x.id === id); if (!o) return; const x = cxChat(o, b.dataset.w); if (x.pid) CHAT.open({ o, ...x, w: b.dataset.w }); return; }
  if (a === 'chat' && b.dataset.r) { const o = orders.find(x => x.id === id); if (o) CHAT.open({ o, pid: b.dataset.p, r: true, name: o.rid === UID ? o.pname : o.rname }); return; }
  if (a === 'chat') { const o = orders.find(x => x.id === id); if (!o) return; const pid = b.dataset.p, f = offers.find(x => x.oid === id && x.pid === pid), isC = o.cid === UID;
    CHAT.open({ o, pid, name: isC ? (o.pid === pid ? o.pname : f && f.pname) : o.cname, av: isC ? (o.pid === pid ? o.pav : f && f.pav) : '' }); }
  if (a === 'deliver') { const inp = $('#dc-' + id), v = (inp && inp.value || '').replace(/\D/g, ''), er = $('#dce-' + id);
    if (v.length !== 4) { if (er) er.textContent = t('dcBad'); inp && inp.focus(); return; }
    b.disabled = true; const ok = await put('orders', id, { status: 3, doneAt: Date.now(), dc: v }, true); b.disabled = false;
    if (!ok) { const e2 = $('#dce-' + id); if (e2) e2.textContent = t('dcWrong'); } return; }
  if (a === 'rs-badd') { brRead(); if ((RBR || []).length < 5) RBR.push({ id: newId('b'), at: rme.at, ph: '', on: true }); brDraw(); return; }
  if (a === 'rs-bdel') { brRead(); RBR.splice(+b.dataset.bi, 1); brDraw(); return; }
  if (a === 'st-inv') { const nmv = ($('#stnm').value || '').trim().slice(0, 40), perms = $$('[data-snp]:checked').map(x => x.value); if (!nmv || !perms.length) { $('#stmsg').textContent = t('stNeed'); return; }
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', r = new Uint32Array(8); crypto.getRandomValues(r); const code = [...r].map(x => A[x % A.length]).join('');
    b.disabled = true; const ok = await put('sinv', code, { rid: UID, name: nmv, perms, used: false, at: Date.now(), until: Date.now() + 7 * 864e5 }); b.disabled = false;
    if (ok) { $('#stnm').value = ''; $('#stmsg').textContent = '✓ ' + t('stCode', code); } return; }
  if (a === 'si-del') { if (confirm(t('stDelQ'))) store.del('sinv', id).catch(e => alert(e.message || e)); return; }
  if (a === 'st-del') { if (confirm(t('stDelQ'))) store.del('staff', id).catch(e => alert(e.message || e)); return; }
  if (a === 'sjoin') { const code = ($('#sjcode').value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, ''), er = $('#sjerr'); er.textContent = '';
    const inv = code.length === 8 ? await store.get('sinv', code).catch(() => null) : null;
    if (!inv || inv.used || !(inv.until > Date.now())) { er.textContent = t('sjBad'); return; }
    b.disabled = true; const n = { rid: inv.rid, perms: inv.perms || [], name: inv.name || '' };
    const ok = await store.batch([['private', UID, { role: 'staff', staff: { rid: n.rid, name: n.name, at: Date.now() } }], ['staff', UID, { ...n, code, at: Date.now() }], ['sinv', code, { used: true, usedBy: UID, usedAt: Date.now() }]]).then(() => true).catch(e => { console.warn(e); return false; });
    b.disabled = false; if (!ok) { er.textContent = t('refused'); return; }
    STF = n; ls.set('osgo-staff', JSON.stringify(n)); location.reload(); return; }
  if (a === 'pickArr' || a === 'stopArr') { put('orders', id, { wa: Date.now() }, true); }
  if (a === 'stopGo') { const o = orders.find(x => x.id === id); if (o) { const wl = [...(o.wl || []), { i: o.si || 0, m: o.wa ? waitMin(o.wa) : 0 }]; put('orders', id, { si: (o.si || 0) + 1, wa: null, wl, wmin: waitPay(wl) }, true); } }
  if (a === 'next') { const o = orders.find(x => x.id === id); if (o) {
    if (o.status === 1) { const d = { status: 2, ts: { ...(o.ts || {}), s2: Date.now() } }; if (o.wa) { const wl = [...(o.wl || []), { i: -1, m: waitMin(o.wa) }]; Object.assign(d, { wa: null, wl, wmin: waitPay(wl) }); } put('orders', id, d, true); }
    else { const d = { status: 3, doneAt: Date.now() }, wm = isRide(o.service) ? waitPay(o.wl) : 0, fee = Math.round(wm * WRATE(o) * 1e4) / 1e4;
      // attente payante (au-delà des minutes gratuites, 60 min max), ajoutée au prix ; pas sur une course déjà payée par le solde
      if (fee > 0 && o.paid !== 'wallet' && !o.wfee) Object.assign(d, { wfee: fee, total: +((+o.total || 0) + fee).toFixed(4) });
      put('orders', id, d, true); } } }
  if (a === 'dchg') { dchgFor = id; dchgPt = null; openPicker('d'); }
  if (a === 'dchgNo') { dchgFor = null; dchgPt = null; const x = $('#dchgbox'); if (x) x.remove(); }
  if (a === 'dchgOk') { const o = orders.find(x => x.id === dchgFor), q = o && dchgQuote(o); if (q) { b.disabled = true; put('orders', o.id, { to: dchgPt.v, toPos: { lat: dchgPt.lat, lon: dchgPt.lon }, km: +q.km.toFixed(1), total: +q.total.toFixed(4), dchg: (o.dchg || 0) + 1, dchgAt: Date.now() }, true).then(() => { dchgFor = null; dchgPt = null; const x = $('#dchgbox'); if (x) x.remove(); }).catch(e => { b.disabled = false; alert(e.message || e); }); } }
  if (a === 'offer') { const p = (+$('#op-' + id).value) / R(); if (!(p > 0)) { $('#op-' + id).focus(); return; } const o = orders.find(x => x.id === id); const here = proPos(); put('offers', newId('f'), { oid: id, cid: o ? o.cid : '', pid: UID, pname: me.name, pav: myAv || '', pveh: me.veh, plat: here.lat, plon: here.lon, prate: proRate(), price: +p.toFixed(4), msg: $('#om-' + id).value.trim().slice(0, 140), createdAt: Date.now() }); }
  if (a === 'counter') { const inp = $('#nc-' + b.dataset.f), p = (+(inp && inp.value)) / R(); if (!(p > 0)) { inp && inp.focus(); return; } put('offers', b.dataset.f, { counter: +p.toFixed(4), cAt: Date.now() }, true); return; }
  if (a === 'nego-ok') { const f = offers.find(x => x.id === b.dataset.f); if (f && f.counter) put('offers', f.id, { price: f.counter, counter: null, nAt: Date.now() }, true); return; }
  if (a === 'nego-no') { put('offers', b.dataset.f, { counter: null, nAt: Date.now() }, true); return; }
  if (a === 'jobsTab') { $('#v-pro .tabs [data-t="p-jobs"]').click(); return; }
  if (a === 'unoffer') { try { await store.del('offers', b.dataset.f); } catch (e) {} }
});
$('#mypos').addEventListener('click', () => {
  const got = (lat, lon) => { myPos = { lat, lon }; $('#from').value = nearest(lat, lon).id; renderClientForm(); };
  if (SL) { SL.getCurrent({ timeout: 20000 }).then(p => got(p.lat, p.lon)).catch(alertNote); return; }
  if (!navigator.geolocation) return alertNote();
  navigator.geolocation.getCurrentPosition(p => {
    myPos = { lat: p.coords.latitude, lon: p.coords.longitude };
    $('#from').value = nearest(myPos.lat, myPos.lon).id; renderClientForm();
  }, alertNote, { enableHighAccuracy: true, timeout: 15000 });
});
function alertNote() { $('#cnear').textContent = t('gpsDenied'); }
$('#precenter').addEventListener('click', () => { const m = maps.pmap; if (m) { m.key = ''; renderPro(); } });
$('#iadd').addEventListener('click', () => { const n = $('#inm').value.trim(), p = (+$('#ipr').value) / R(), er = $('#ierr'); er.textContent = '';
  if (!n) { er.textContent = t('errItemName'); $('#inm').focus(); return; } if (!(p > 0)) { er.textContent = t('errItemPrice'); $('#ipr').focus(); return; }
  if (!okImg(mPhoto)) { er.textContent = t('errItemPhoto'); return; } if (rme.menu.length >= 50) { er.textContent = t('menuFull'); return; }
  const cat = ($('#icat') || {}).value ? $('#icat').value.trim().slice(0, 30) : ''; rme.menu.push({ id: newId('m'), n: n.slice(0, 60), p: +p.toFixed(4), av: true, ph: mPhoto, ...(cat ? { cat } : {}) }); $('#inm').value = ''; $('#ipr').value = ''; mPhoto = ''; showItemPhoto(); saveResto(); renderResto(); });
// photo du plat : carré compressé (≈ 15 Ko) pour garder la fiche du restaurant légère
const readImg = f => new Promise(res => { if (!f) return res(''); const r = new FileReader(); r.onload = () => thumb(r.result, 280).then(res); r.onerror = () => res(''); r.readAsDataURL(f); });
function showItemPhoto() { $('#iphv').innerHTML = okImg(mPhoto) ? `<img src="${esc(mPhoto)}" alt=""><b>${esc(t('itemPhotoChange'))}</b>` : `<span>📷</span><b>${esc(t('itemPhoto'))}</b>`; }
$('#iphg').addEventListener('change', async e => { mPhoto = await readImg(e.target.files[0]); e.target.value = ''; $('#ierr').textContent = ''; showItemPhoto(); });
$('#iph').addEventListener('change', async e => { mPhoto = await readImg(e.target.files[0]); e.target.value = ''; $('#ierr').textContent = ''; showItemPhoto(); });
document.addEventListener('change', async e => { const i = e.target.closest('input[data-mph]'); if (!i) return; const ph = await readImg(i.files[0]); const m = rme.menu.find(x => x.id === i.dataset.mph); if (m && okImg(ph)) { m.ph = ph; delete m.phk; saveResto(); renderResto(); } });
$('#rsave').addEventListener('click', () => { const L = isReg('resto') ? lockedId('resto') : null; rme = { ...rme, name: L ? L.name : $('#rnm').value.trim().slice(0, 60), phone: L ? L.phone : $('#rph').value.trim().slice(0, 30), at: $('#rat').value, cui: $('#rcui').value }; $('#rsaved').textContent = rme.name ? t('saved') : t('needName'); saveResto(); renderResto(); });
$('#rq').addEventListener('input', () => { if (view() === 'resto') renderResto(); });
const coverImg = f => new Promise(res => { if (!f) return res(''); const fr = new FileReader(); fr.onerror = () => res('');
  fr.onload = () => { const i = new Image(); i.onerror = () => res(''); i.onload = () => { const W = 800, H = 400, c = document.createElement('canvas'); c.width = W; c.height = H; const k = Math.max(W / i.width, H / i.height), w = i.width * k, h = i.height * k;
    c.getContext('2d').drawImage(i, (W - w) / 2, (H - h) / 2, w, h); let q = .72, d = ''; do { d = c.toDataURL(WEBP ? 'image/webp' : 'image/jpeg', q); q -= .08; } while (d.length > 190000 && q > .3); res(d.length <= 195000 ? d : ''); }; i.src = fr.result; }; fr.readAsDataURL(f); });
function renderCov() { const v = $('#rcovv'); if (!v) return; const h = okH(rme.cov) ? rme.cov : ''; $('#rcovdel').hidden = !h;
  if (v.dataset.h === h) return; v.dataset.h = h; v.innerHTML = h ? `<img class="rcovi" data-phk="${h}" alt="">` : `<span>🖼️</span>`; }
$('#rcovin').addEventListener('change', async e => { const m = $('#rcovmsg'), f = e.target.files[0]; e.target.value = ''; if (!f) return; m.className = 'note'; m.textContent = t('rCovUp');
  const d = await coverImg(f), h = d ? await imgPut(d) : ''; if (!h) { m.className = 'note err'; m.textContent = t('rCovErr'); return; } rme.cov = h; saveResto(); renderCov(); m.textContent = '✓ ' + t('rCovOk'); });
$('#rcovdel').addEventListener('click', () => { rme.cov = ''; saveResto(); renderCov(); $('#rcovmsg').textContent = ''; });
Object.assign(T.fr, { rCovT: 'Photo de couverture', rCovS: 'Une belle photo de votre restaurant ou de vos plats : elle apparaît en haut de votre page dans Speed Go. Format large conseillé (elle est réduite automatiquement pour les connexions lentes).', rCovB: '📷 Choisir une photo', rCovDel: 'Retirer', rCovUp: 'Envoi de la photo…', rCovOk: 'Photo de couverture enregistrée', rCovErr: 'Photo impossible à envoyer. Essayez une autre photo.' });
Object.assign(T.ar, { rCovT: 'صورة الغلاف', rCovS: 'صورة حلوة لمطعمك أو أطباقك: بتطلع بأول صفحتك بتطبيق Speed Go. الأفضل صورة عريضة.', rCovB: '📷 اختر صورة', rCovDel: 'إزالة', rCovUp: 'عم نرفع الصورة…', rCovOk: 'انحفظت صورة الغلاف', rCovErr: 'ما قدرنا نرفع الصورة. جرّب صورة ثانية.' });
Object.assign(T.en, { rCovT: 'Cover photo', rCovS: 'A nice photo of your restaurant or dishes: it appears at the top of your page in Speed Go. Wide format recommended.', rCovB: '📷 Choose a photo', rCovDel: 'Remove', rCovUp: 'Uploading photo…', rCovOk: 'Cover photo saved', rCovErr: 'Could not upload the photo. Try another one.' });
$('#rseg').addEventListener('click', e => { const b = e.target.closest('[data-rf]'); if (!b) return; rfTouched = true; $('#rboard').dataset.f = b.dataset.rf; $$('#rseg [data-rf]').forEach(x => x.classList.toggle('on', x === b)); });
$('#rsper').addEventListener('click', e => { const b = e.target.closest('[data-rp]'); if (!b) return; rPer = +b.dataset.rp; renderRStats(); });
$('#ropen').addEventListener('click', () => { if (restoSt !== 'approved') return; if (!rme.name || !rme.menu.length) { $(`#v-resto .tabs [data-t="${rme.name ? 'r-menu' : 'r-me'}"]`).click(); return; } rme.open = !rme.open; saveResto(); renderResto(); });
$('#alog').addEventListener('submit', async e => {
  e.preventDefault(); if (!store) return;
  const b = $('#ago'); b.disabled = true; $('#aerr').textContent = '';
  try { await store.signIn($('#aem').value.trim(), $('#apw').value); location.reload(); }
  catch (x) { $('#aerr').textContent = x && x.message === 'not-admin' ? t('aNotAdmin') : t('aBad'); $('#apw').value = ''; }
  finally { b.disabled = false; }
});
$('#aout').addEventListener('click', async () => { await store.signOut(); location.hash = ''; location.reload(); });
Object.assign(T.fr, { prNew: 'Le restaurant vient de changer un prix ou ses horaires. Vérifiez votre commande, puis envoyez-la.' }); Object.assign(T.ar, { prNew: 'المطعم غيّر سعر أو وقت الدوام من شوي. راجع طلبك وبعدين ابعته.' }); Object.assign(T.en, { prNew: 'The restaurant has just changed a price or its hours. Check your order, then send it.' });
let sendBusy = false, lastSend = { sig: '', at: 0 };
$('#csend').addEventListener('click', async () => {
  if (!store || sendBusy) return; // double appui ou réseau lent : une seule commande
  sendBusy = true; $('#csend').disabled = true; try { await sendOrder(); } finally { sendBusy = false; $('#csend').disabled = false; }
});
async function sendOrder() {
  if (!isReg('client')) { clientRegOpen = true; render(); window.scrollTo(0, 0); return; } // inscription obligatoire avant de commander
  const n = $('#cname').value.trim() || acct.client.fn;
  if (!$('#cphone').value.trim()) $('#cphone').value = acct.client.ph;
  if (isMoto(svc) && !motoOn(cfg)) { renderClientForm(); return; }
  if (svc === 'food' && CATON && !(RLV.d && RLV.id === $('#resto').value)) { // fiche en direct pas encore reçue : jamais de commande sur un ancien prix ou un restaurant fermé
    const id = $('#resto').value, was = quote().total, d = await Promise.race([fullResto(id).catch(() => undefined), new Promise(z => setTimeout(() => z(undefined), 8000))]);
    if (d !== undefined) { catR = putIn(catR, id, d); restos = catR; render(); const r1 = curResto(); if (!r1 || r1.id !== id || Math.abs(quote().total - was) > 0.004) { renderClientForm(); const m = $('#cblk'); m.textContent = t('prNew'); m.hidden = false; return; } } }
  const S = SV[svc], q = quote(), r = curResto(); if (svc === 'food' && !r) return;
  if (svc === 'food' && r.minOrd && q.sub + (q.cut || 0) < r.minOrd) { const m = $('.minord'); if (m) m.scrollIntoView({ block: 'center' }); return; }
  const its = svc === 'food' ? cartLines(r).map(l => ({ n: l.label, p: +l.unit.toFixed(4), q: l.q, mid: l.m.id, ...(l.code ? { opt: l.code } : {}), ...(l.ad.length || l.no.length ? { bn: l.bn } : {}), ...(l.ad.length ? { ad: l.ad } : {}), ...(l.no.length ? { no: l.no } : {}) })) : [];
  const cph = $('#cphone').value.trim();
  { const bv = isBlk(q.from) ? q.from : isBlk(q.to) ? q.to : (CITIES[q.from] && CITIES[q.from].on === false) ? q.from : null; const m = $('#cblk');
    if (bv) { m.textContent = t('blkMsg', (P[bv] || {})[lang === 'ar' ? 'a' : 'n'] || bv); m.hidden = false; blkAlert('order', bv, { service: svc, from: q.from, to: q.to, name: n, ph: cph }); return; }
    m.hidden = true; }
  const o = { pay: payM === 'wallet' && WAL.bal() >= Math.round((+q.total || 0) * 100) ? 'wallet' : 'cash', service: svc, cid: UID, cname: n, from: q.from, to: q.to, km: +(+q.rt.km || 0).toFixed(1), total: +q.total.toFixed(4), items: its, status: 0, createdAt: Date.now() };
  if (svc === 'food') { o.rid = r.id; o.rname = r.name; if (r.bid) o.bid = r.bid; o.sub = +q.sub.toFixed(4); if (q.cut) o.disc = +q.cut.toFixed(4); o.fee = +(q.total + (q.cdisc || 0) - (q.tip || 0) - q.sub).toFixed(4); o.rstatus = r.sample ? 'ready' : 'new'; }
  if (toPin && q.b === toPin) o.toPos = { lat: +toPin.lat.toFixed(6), lon: +toPin.lon.toFixed(6) };
  if (isRide(svc) && tstops.length) o.stops = tstops.map(x => ({ v: x.v, lat: x.lat, lon: x.lon }));
  { const n = $('#pnote').value.trim().slice(0, 120); if (n) o.note = n; $('#pnote').value = ''; }
  if (svc === 'food') { const el = $('#rnote'), n = el ? el.value.trim().slice(0, 200) : ''; if (n) o.rnote = n; if (el) { el.value = ''; delete el.dataset.typed; } }
  if (myPos && svc !== 'food') o.fromPos = { lat: +myPos.lat.toFixed(6), lon: +myPos.lon.toFixed(6) };

  if (VEHQ(svc)) { o.nveh = +$('#nveh').value || 0; const kg = Math.round(+$('#kg').value || 0); if (kg > 0) o.kg = Math.min(kg, 99999); }
  if (svc === 'biz') { o.biz = { n: $('#bizn').value.trim().slice(0, 60), sec: +$('#bizs').value }; ls.set('osgo-biz', JSON.stringify(o.biz)); }
  if (S.k === 'job') { o.title = $('#jtitle').value.trim().slice(0, 90); o.desc = $('#jdesc').value.trim().slice(0, 600); o.date = $('#jdate').value; $('#jtitle').value = ''; $('#jdesc').value = ''; $('#jbud').value = ''; }
  if (S.k === 'now') o.tried = [];
  // commande programmée (taxi / repas) : envoyée aux chauffeurs 15 min avant l'heure choisie
  { const v = $('#schat') && $('#schat').value, at = v ? new Date(v).getTime() : 0; if (S.k === 'now' && at > Date.now() + 10 * 60e3 && at < Date.now() + 14 * 864e5) o.sched = at; if ($('#schat')) $('#schat').value = ''; }
  // taxi pour une autre personne : son nom et son téléphone (le téléphone reste privé jusqu'à l'acceptation)
  let forPh = ''; { const fn = ($('#forn') || {}).value || '', fp = ($('#forp') || {}).value || ''; if (isRide(svc) && fn.trim() && /^[+0-9 ]{6,20}$/.test(fp.trim())) { o.forN = fn.trim().slice(0, 40); o.cname = o.forN + ' (' + t('forBy', n) + ')'; forPh = fp.trim(); } if ($('#forn')) { $('#forn').value = ''; $('#forp').value = ''; } }
  // même commande renvoyée dans la minute (réseau coupé puis revenu, retour arrière) : on ne la recrée pas
  { const sig = JSON.stringify([o.service, o.from, o.to, o.stops || 0, o.items, o.total, o.rid || '', o.title || '']); if (sig === lastSend.sig && Date.now() - lastSend.at < 60e3) { $('#v-client .tabs [data-t="c-list"]').click(); return; } lastSend = { sig, at: Date.now() }; }
  if (!seqKey(o)) o.no = await globalNo(); // repas / taxi : numéro séquentiel attribué à l'envoi (sendOrder)
  cstep = 'pick'; toPin = null; myPos = null; pinFrozen = false; fstep = 'list'; tstops = [];
  if (q.tip > 0) o.tip = +q.tip.toFixed(4);
  if (q.cdisc > 0 && cpn) { o.cpn = cpn.code; if (cpn.rid) o.cdby = cpn.rid; /* réduction payée par ce restaurant */ o.cdisc = +q.cdisc.toFixed(4); o.total = +(o.total).toFixed(4); }
  const oid = newId('o'), usedCpn = o.cpn ? cpn : null;
  // commande préparée par Speed Support et confirmée par le client lui-même
  const asx = ASSIST && ASSIST.svc === o.service ? ASSIST : null; if (asx) { o.asst = asx.by; ASSIST = null; }
  // anti-abus : chaque commande inscrit son heure dans le compte (au plus une commande toutes les 20 s, vérifié par les règles)
  o.createdAt = Math.max(Date.now(), (+(acct && acct.lastOrd) || 0) + 20001); if (acct) acct.lastOrd = o.createdAt;
  const slow = setTimeout(() => busyBar('ord'), 4000);
  writeOrder(o, [['orders', oid, o], ['private', UID, { lastOrd: o.createdAt }], ...(usedCpn ? [['cpnuse', usedCpn.code + '_' + UID, { uid: UID, c: usedCpn.code, oid, at: Date.now() }]] : []), ...(asx ? [['assist', asx.id, { st: 'accepted', oid, upd: Date.now() }]] : [])]).then(() => { pushEv('order', oid); return true; }).catch(e => { console.warn(e); lastSend = { sig: '', at: 0 }; alert(isBusy(e) ? busyText('ko', lang) : t('refused')); return false; }).finally(() => { clearTimeout(slow); busyBar(''); }).then(ok => { if (ok && usedCpn) { cpn = null; const m = $('#cpnmsg'); if (m) m.textContent = ''; } { if (ok && needCode(o)) { const c = String(1000 + Math.floor(Math.random() * 9000)); ls.set('osgo-dc-' + oid, c); DC[oid] = c; put('dcodes', oid, { cid: UID, c }); } if (ok) put('contacts', oid, { cid: UID, cphone: forPh || cph, pcode: String(1000 + Math.floor(Math.random() * 9000)), ...(o.rid ? { rid: o.rid } : {}) }); } }); cart = {}; renderMenu();
  tipP = 0; $$('#xtip [data-tip]').forEach(x => x.classList.toggle('on', x.dataset.tip === '0'));
  { const x = $('#xcpn'); if (x) x.open = false; const ci = $('#cpnin'); if (ci) ci.value = ''; const cm = $('#cpnmsg'); if (cm) cm.textContent = ''; }
  $('#v-client .tabs [data-t="c-list"]').click();
}
['#to', '#resto', '#jbud', '#jtitle', '#bizn', '#nveh'].forEach(s => $(s).addEventListener('input', () => { if (s === '#resto') renderMenu(); renderClientForm(); }));
$('#from').addEventListener('input', () => { myPos = null; pinFrozen = false; renderClientForm(); });
$('#to').addEventListener('input', () => { toPin = null; pinFrozen = false; });
// Point exact touché sur la carte (ou choisi dans la recherche) ; le village le plus proche est choisi tout seul
function setPin(lat, lon, center) {
  const id = nearest(lat, lon).id; pinFrozen = true;
  if (pinT === 'from' && svc !== 'food') { myPos = { lat, lon }; $('#from').value = id; } else { toPin = { lat, lon }; $('#to').value = id; }
  renderClientForm();
  if (center) getMap('cmap').m.setView([lat, lon], 16);
}
$('#cfback').addEventListener('click', () => { if (svc === 'food' && fstep !== 'list') fstep = fstep === 'cart' ? 'menu' : 'list'; else cstep = 'pick'; renderClientForm(); window.scrollTo(0, 0); });
// ---- Sélecteur de point plein écran (comme Uber / Wolt) : on déplace la carte sous un repère fixe ----
let mp = null, mpW = 'to';
function mpLabel() { const c = mp.m.getCenter(); $('#mplab').textContent = t('nearP', nm(nearest(c.lat, c.lng).id)); }
function openPicker(w) {
  mpW = w; $('#mpick').hidden = false; renderMpSaved(); $('#mpq').value = ''; $('#mpr').innerHTML = '';
  const onlyFrom = SV[svc].k === 'job' && !ROUTED(svc);
  $('#mpt').textContent = /^s\d$/.test(w) ? t('pickTS', +w.slice(1) + 1) : w === 'd' ? t('dchgT') : w === 'from' ? (onlyFrom ? t('pickTP') : t('pickTF')) : t('pickTT');
  if (!mp) { mp = makeMap($('#mpmap')); mp.m.on('move', mpLabel); }
  const q = quote(), si = /^s\d$/.test(w) ? +w.slice(1) : -1, dO = w === 'd' && orders.find(x => x.id === dchgFor), c = dO ? pt(dO, 'to') || pt(dO, 'from') : si >= 0 ? (tstops[si] || toPin || q.b) : w === 'from' ? q.a : (toPin || q.b);
  setTimeout(() => { mp.m.invalidateSize(); mp.m.setView([c.lat, c.lon], toPin || myPos ? 17 : 15); mpLabel(); }, 30);
}
function closePicker() { $('#mpick').hidden = true; }
// changement de destination : tout le trajet est recalculé (départ → arrêts → nouvelle destination), le client voit le nouveau prix et confirme
function dchgQuote(o) {
  if (!dchgPt) return null; const A = pt(o, 'from'), rt = legsRoute([A, ...(o.stops || []), dchgPt], dchgShow);
  const base = (isMoto(o.service) ? motoFee(cfg, rt.km) : cfg.tb + cfg.tk * rt.km) * (1 + surPct(o.from, dchgPt.v) / 100), cd = Math.min(+o.cdisc || 0, base), tip = +o.tip || 0;
  return { km: rt.km, min: rt.min, total: Math.max(0, base - cd) + tip + (+o.wfee || 0) };
}
function dchgShow() {
  const o = orders.find(x => x.id === dchgFor), q = o && dchgQuote(o); if (!q) return;
  let x = $('#dchgbox'); if (!x) { x = document.createElement('div'); x.id = 'dchgbox'; x.className = 'dchgbox'; document.body.appendChild(x); }
  x.innerHTML = `<div class="dchgc" role="dialog" aria-modal="true"><b>${esc(t('dchgT'))}</b><p>${esc(placeLabel(o, 'from'))} → ${(o.stops || []).map(s => esc(nm(s.v)) + ' → ').join('')}<b>${esc(nm(dchgPt.v))}</b></p>
    <div class="dchgp"><span>${esc(t('dchgOld'))}<s>${esc(eur(o.total))}</s></span><span>${esc(t('dchgNew'))}<b>${esc(eur(q.total))}</b></span></div><p class="note">${esc(t('eta', kmf(q.km), q.min))}</p>
    <div class="ofbtns"><button class="txtb" data-a="dchgNo">${esc(t('cancel'))}</button><button class="pri" data-a="dchgOk">${esc(t('dchgOk'))}</button></div></div>`;
}
$$('.pickb').forEach(b => b.addEventListener('click', () => openPicker(b.dataset.pick)));
$$('[data-trip]').forEach(b => b.addEventListener('click', () => openPicker(b.dataset.trip)));
document.addEventListener('click', e => { const b = e.target.closest('#ctstops [data-trip]'); if (b) return openPicker(b.dataset.trip); const x = e.target.closest('#ctstops [data-stx]'); if (x) { tstops.splice(+x.dataset.stx, 1); renderClientForm(); } });
$('#mpx').addEventListener('click', closePicker);
$('#mpsv').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (!b) return; const A = addrs()[b.dataset.go]; if (A) mp.m.setView([A.lat, A.lon], 17); });
$$('.mpsave [data-sv]').forEach(b => b.addEventListener('click', async () => { const c = mp.m.getCenter(), A = { ...addrs(), [b.dataset.sv]: { lat: +c.lat.toFixed(6), lon: +c.lng.toFixed(6) } }; await savePriv({ addrs: A }); b.textContent = '✓ ' + t('adSaved'); renderMpSaved(); }));
$('#mpok').addEventListener('click', () => { const c = mp.m.getCenter();
  if (/^s\d$/.test(mpW)) { const i = Math.min(+mpW.slice(1), tstops.length); tstops[i] = { v: nearest(c.lat, c.lng).id, lat: +c.lat.toFixed(6), lon: +c.lng.toFixed(6) }; tstops = tstops.slice(0, 3); closePicker(); renderClientForm(); return; }
  if (mpW === 'd') { dchgPt = { v: nearest(c.lat, c.lng).id, lat: +c.lat.toFixed(6), lon: +c.lng.toFixed(6) }; closePicker(); dchgShow(); return; }
  pinT = mpW; setPin(c.lat, c.lng); pinFrozen = false; closePicker(); renderClientForm(); });
$('#mpme').addEventListener('click', () => {
  const go = (lat, lon) => mp.m.setView([lat, lon], 17);
  if (SL) { SL.getCurrent({ timeout: 20000 }).then(p => go(p.lat, p.lon)).catch(alertNote); return; }
  if (navigator.geolocation) navigator.geolocation.getCurrentPosition(p => go(p.coords.latitude, p.coords.longitude), alertNote, { enableHighAccuracy: true, timeout: 20000 });
});
// Recherche : villages (FR / AR) + lieux OpenStreetMap dans la région de Soueïda
const norm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[ـ]/g, '');
let psT = null, psSeq = 0, psItems = [];
function psShow(list) {
  psItems = list;
  $('#mpr').innerHTML = list.length ? list.map((r, i) => `<button type="button" role="option" data-psi="${i}"><b>${esc(r.n)}</b>${r.d ? `<span class="note">${esc(r.d)}</span>` : ''}</button>`).join('') : `<div class="note">${esc(t('psNone'))}</div>`;
}
$('#mpq').addEventListener('input', () => {
  const q = $('#mpq').value.trim(), nq = norm(q); clearTimeout(psT);
  if (q.length < 2) { $('#mpr').innerHTML = ''; return; }
  const loc = PL.filter(p => norm(p.n).includes(nq) || norm(p.a).includes(nq)).slice(0, 6).map(p => ({ n: nm(p.id), lat: p.lat, lon: p.lon }));
  psShow(loc);
  if (q.length < 3) return;
  const my = ++psSeq;
  psT = setTimeout(async () => {
    try {
      const u = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&bounded=1&viewbox=36.25,33.10,37.10,32.30&accept-language=' + lang + '&q=' + encodeURIComponent(q);
      const r = await (await fetch(u, { headers: { Accept: 'application/json' } })).json();
      if (my !== psSeq) return;
      const osm = r.map(x => ({ n: x.name || x.display_name.split(',')[0], d: x.display_name.split(',').slice(1, 3).join(',').trim(), lat: +x.lat, lon: +x.lon }));
      psShow([...loc, ...osm.filter(o => !loc.some(l => Math.abs(l.lat - o.lat) < 1e-3 && Math.abs(l.lon - o.lon) < 1e-3))]);
    } catch (e) {}
  }, 650);
});
$('#mpr').addEventListener('click', e => { const b = e.target.closest('[data-psi]'); if (!b) return; const r = psItems[+b.dataset.psi]; if (r) { mp.m.setView([r.lat, r.lon], 16); $('#mpr').innerHTML = ''; $('#mpq').value = r.n; $('#mpq').blur(); } });
$('#cname').addEventListener('input', () => ls.set('osgo-cn', $('#cname').value.trim()));
$('#cphone').addEventListener('input', () => ls.set('osgo-cp', $('#cphone').value.trim()));
$('#psave').addEventListener('click', () => {
  const L = isReg('pro') ? lockedId('pro') : null;
  me = { ...me, name: L ? L.name : $('#pname').value.trim().slice(0, 60), phone: L ? L.phone : $('#pphone').value.trim().slice(0, 30), at: $('#pat').value, rad: +$('#prad').value, veh: +$('#pveh').value, skills: $$('#pskills input:checked').map(i => i.value) };
  $('#psaved').textContent = me.name && me.skills.length ? t('saved') : t('needName'); saveMe(); renderPro();
});
// Menu ☰ du chauffeur : pages Paramètres de livraison, Finances, Statistiques, Demandes, Réglages, Assistance, Profil
const PDI = {
  'p-me': '<circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M6 17l4-8h5l3 8M10 9l-1-3H7"/>',
  'p-earn': '<path d="M8 4h8l-2 4h-4z"/><path d="M6 20a6 6 0 0 1 0-9h12a6 6 0 0 1 0 9z"/>',
  'p-stats': '<path d="M3 3v18h18"/><path d="M7 15l4-5 3 3 6-7"/>',
  'p-jobs': '<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>',
  'p-set': '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  'p-help': '<path d="M21 12a9 9 0 1 1-4-7.5L21 3v6h-6"/><path d="M9 10h.01M15 10h.01M9.5 15a3.5 3.5 0 0 0 5 0"/>',
  'user': '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>'
};
const svgI = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${PDI[k] || ''}</svg>`;
const goPage = id => { const tb = $(`#v-pro .tabs [data-t="${id}"]`); if (tb) tb.click(); try { renderPbn(); } catch (e) {} try { document.querySelector('#v-pro .body').scrollTop = 0; window.scrollTo(0, 0); } catch (e) {} if (id !== 'p-map') renderDrvPages(); };
function pdOpen() {
  const jobs = ($('#tjobsn') || {}).textContent || '';
  $('#pdhead').innerHTML = `<button type="button" class="pdme" data-pd="p-prof">${svgI('user')}<div><b>${esc(me.name || 'Speed Driver')}</b><small class="${me.online ? 'on' : ''}">${esc(me.online ? t('online') : t('offline'))}</small></div></button>`;
  $('#pdnav').innerHTML = ['p-me', 'p-earn', 'p-stats', 'p-jobs', 'p-set', 'p-help'].map(id => `<button type="button" data-pd="${id}">${svgI(id)}<span>${esc(t({ 'p-me': 'dDel', 'p-earn': 'dFin', 'p-stats': 'dStats', 'p-jobs': 'tJobs', 'p-set': 'dSet', 'p-help': 'dHelp' }[id]))}</span>${id === 'p-jobs' && jobs ? `<em>${esc(jobs)}</em>` : ''}</button>`).join('');
  $('#pdfoot').textContent = 'Speed Driver · ' + t('ver') + ' 1.0.' + (APPVER || '—');
  $('#pdrawer').hidden = false;
}
const pdClose = () => { $('#pdrawer').hidden = true; };
$('#phmb').addEventListener('click', pdOpen);
$('#pav').addEventListener('click', pdOpen);
$('#pdem').addEventListener('click', () => { sheetMin = false; const sh = $('#psheet'); sh.classList.remove('mini'); sh.scrollTop = 0; renderPro(); });
{ // glisser la poignée (ou le haut du panneau) : vers le bas = réduire, vers le haut = agrandir ; un simple toucher bascule
  const sh = $('#psheet'); let y0 = null, moved = false;
  const setMin = v => { if (sheetMin === v) return; sheetMin = v; sh.classList.toggle('mini', v); sh.scrollTop = 0; try { navigator.vibrate && navigator.vibrate(10); } catch (e) {} renderPro(); };
  sh.addEventListener('pointerdown', e => { if (!e.target.closest('.grab') && !(sh.classList.contains('mini') && !e.target.closest('button,a,input'))) return; y0 = e.clientY; moved = false; try { window.getSelection().removeAllRanges(); sh.setPointerCapture(e.pointerId); } catch (x) {} e.preventDefault(); });
  sh.addEventListener('pointermove', e => { if (y0 == null) return; const dy = e.clientY - y0; if (Math.abs(dy) > 8) moved = true; if (dy > 40) { y0 = null; setMin(true); } else if (dy < -40) { y0 = null; setMin(false); } });
  const end = () => { if (y0 != null && !moved) setMin(!sheetMin); y0 = null; };
  sh.addEventListener('pointerup', end); sh.addEventListener('pointercancel', () => { y0 = null; });
  sh.addEventListener('touchmove', e => { if (y0 != null) e.preventDefault(); }, { passive: false });
}
// barre d'onglets en bas de Speed Driver (version A) : mêmes pages que le menu ; « Plus » ouvre le menu complet
const PBN = [['p-map', 'pbHome', '<path d="M3 11l9-7 9 7v9h-6v-6H9v6H3z"/>'], ['p-jobs', 'tJobs', PDI['p-jobs']], ['p-earn', 'pbEarn', PDI['p-earn']], ['p-stats', 'dStats', PDI['p-stats']], ['more', 'pbMore', '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>']];
function renderPbn() {
  let n = $('#pbn'); if (!n) { n = document.createElement('nav'); n.id = 'pbn'; n.className = 'pbn'; const tb = $('#v-pro>.tabs'); tb.parentNode.insertBefore(n, tb); n.addEventListener('click', e => { const b = e.target.closest('[data-pbn]'); if (!b) return; if (b.dataset.pbn === 'more') pdOpen(); else goPage(b.dataset.pbn); renderPbn(); }); }
  const cur = (document.querySelector('#v-pro .tabs [aria-selected="true"]') || {}).dataset?.t || 'p-map';
  const h = PBN.map(([id, k, ic]) => `<button type="button" data-pbn="${id}" class="${id === cur ? 'on' : ''}" ${id === cur ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ic}</svg><span>${esc(t(k))}</span>${id === 'p-jobs' && ($('#tjobsn') || {}).textContent ? `<em>${esc($('#tjobsn').textContent)}</em>` : ''}</button>`).join('');
  if (n.dataset.h !== h) { n.innerHTML = h; n.dataset.h = h; }
}
setInterval(() => { try { if (view() === 'pro') renderPbn(); } catch (e) {} }, 1500);
$('#pdrawer').addEventListener('click', e => { const b = e.target.closest('[data-pd]'); if (b) { pdClose(); goPage(b.dataset.pd); } else if (e.target.closest('[data-pdx]')) pdClose(); });
$('#v-pro').addEventListener('click', e => { if (e.target.closest('[data-pback]')) goPage('p-map'); const q = e.target.closest('[data-ql]'); if (q) goPage(q.dataset.ql);  });
setInterval(() => { const h = $('#phmb'); if (h) h.classList.toggle('dotn', !!($('#tjobsn') || {}).textContent); }, 2000);
// apparence de l'appli chauffeur : sombre par défaut
const drvTheme = () => ls.get('osgo-drvth') || 'dark';
function applyDrvTheme() { const d = drvTheme() === 'dark'; $('#v-pro').classList.toggle('dk', d); $('#pdrawer').classList.toggle('dk', d); }
applyDrvTheme();
// demande : commandes réellement en attente près du chauffeur, par service ; prévisions seulement avec assez de vraies commandes
let DEM = null, RUSH = null, statPer = 'd';
const leadMin = () => DISPC && DISPC.lead != null && +DISPC.lead >= 0 ? +DISPC.lead : LEAD;
const myWs = () => WS.filter(s => (me.skills || []).includes(s) && wk(s));
function demandInfo() {
  const here = proPos(), svc = myWs(), w = waits(orders, { uid: UID, lead: leadMin(), svc, near: o => { const A = pt(o, 'from'); return !!A && haversine(A, here) <= (+me.rad || 5); } });
  return { ...w, svc, team: RUSH && RUSH.vil === 'admin' && Date.now() - (+RUSH.at || 0) < 20 * 60e3 };
}
const lvOf = n => n >= 3 ? 3 : n ? 2 : 1;
const dchips = D => `<div class="dsvc">${D.svc.map(s => `<span class="${D[s] ? 'has' : ''}"><i aria-hidden="true">${s === 'taxi' ? '🚕' : '🍔'}</i>${esc(t(s === 'taxi' ? 'svTaxi' : 'svFood'))}<b>${D[s]}</b><span class="dlv l${lvOf(D[s])}" aria-hidden="true"><i></i><i></i><i></i></span></span>`).join('')}</div>`;
function seekLine() {
  // vraies commandes en attente près du chauffeur, par service (le détail complet est dans le menu › Demande)
  const D = demandInfo(), dm = D.svc.length ? `<small>${D.busy.length ? '🔥 ' + esc(t('dRushT')) + ' · ' : ''}${D.total ? D.svc.map(x => `${esc(t(x === 'taxi' ? 'svTaxi' : 'svFood'))} <b class="sdn">${D[x]}</b>`).join(' · ') : esc(t('dCalm'))}</small>` : '';
  return `<div class="seekc"><span class="radar" aria-hidden="true"></span><div class="seekr"><b>${esc(t('seekTitle'))}</b><small>${esc(nm(me.at) + ' · ' + t('radius', me.rad))}</small>${dm}</div></div>`;
}
function demandHtml(online) {
  const D = demandInfo(); if (!D.svc.length) return '';
  let h = online ? (D.total ? `<div class="dsub">${esc(t('dWait'))}</div>` : `<div class="dsub">${esc(t('dCalm'))}</div>`) : `<h2 class="dtitle">${esc(t(D.total ? 'dWait' : 'dCalm'))}</h2>`;
  h += dchips(D);
  D.busy.forEach(s => { h += `<div class="drush"><b>🔥 ${esc(t('dRushT'))} · ${esc(t(s === 'taxi' ? 'svTaxi' : 'svFood'))}</b><span>${esc(t('dRushS', s, D[s]))}</span></div>`; });
  if (!online && D.team && D.total && !D.busy.length) h += `<div class="drush"><b>📣 ${esc(t('dTeamT'))}</b><span>${esc(t('dTeamS', D.total))}</span></div>`;
  const F = D.svc.map(s => [s, forecast(DEM, s)]).filter(x => x[1]);
  F.forEach(([s, L]) => { h += `<div class="dfc"><b>${s === 'taxi' ? '🚕' : '🍔'} ${esc(t(s === 'taxi' ? 'svTaxi' : 'svFood'))}</b><div class="dchart">${L.map(b => `<span class="${b.now ? 'now' : ''}${b.past ? ' past' : ''}${b.peak ? ' peak' : ''}" style="height:${Math.max(4, Math.round(b.v * 100))}%">${b.now ? `<em>${esc(t('dNow'))}</em>` : ''}</span>`).join('')}</div>
    <div class="dax">${[0, 6, 12, 18, 23].map(i => `<span>${String(L[i].h).padStart(2, '0')}:00</span>`).join('')}</div></div>`; });
  if (F.length) h += `<div class="dleg"><span><i></i>${esc(t('dLegF'))}</span>${F.some(x => x[1].some(b => b.peak)) ? `<span><i class="b"></i>${esc(t('dLegP'))}</span>` : ''}</div>`;
  else if (!online) h += `<p class="note">${esc(t('dNoData'))}</p>`;
  return h;
}
const qlink = (k, ico, lbl) => `<button type="button" class="ql" data-ql="${k}">${svgI(ico)}<span>${esc(lbl)}</span><svg class="chev" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>`;
function quickLinks() { return `<h3 class="dsec">${esc(t('dQuick'))}</h3><div class="qls">${qlink('p-stats', 'p-stats', t('dLastT'))}${qlink('p-me', 'p-me', t('dDel'))}${qlink('p-help', 'p-help', t('dHelp'))}</div>`; }
// pages du menu
function bonMini() { const T2 = bonTiers(); if (!T2.length || !UID) return ''; const k = orders.filter(o => o.pid === UID && o.status === 3 && (o.doneAt || 0) >= bonFrom()).length, nx = T2.find(x => k < x.n);
  return `<button type="button" class="bonmini" data-ql="p-stats">🎯 ${nx ? esc(t('bonMini', k, nx.n, eur(nx.a))) : esc(t('bonAll'))}</button>`; }
function bonHtml(mine) {
  const T2 = bonTiers(); if (!T2.length) return '';
  const k = mine.filter(o => (o.doneAt || 0) >= bonFrom()).length, won = T2.filter(x => k >= x.n).reduce((a, x) => a + x.a, 0);
  const end = new Date(bonFrom() + (cfg.bonP === 'day' ? 1 : 7) * 864e5 - 60e3), fmt = d => d.toLocaleString(lang === 'ar' ? 'ar-SY' : lang, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  let prev = 0;
  return `<div class="bonu"><div class="bonh"><div><b>${esc(t('bonTitle'))}</b><span class="note">${esc(fmt(new Date(bonFrom())))} – ${esc(fmt(end))}</span></div><span class="bonfl">🏁</span></div>
    ${won ? `<div class="bonwon">✓ ${esc(t('bonGot', eur(won)))}</div>` : ''}
    ${T2.map((x, i) => { const done = k >= x.n, cur = !done && (i === 0 || k >= T2[i - 1].n), pct = done ? 100 : cur ? Math.round((k - prev) / Math.max(1, x.n - prev) * 100) : 0, row = `<div class="bont ${done ? 'done' : cur ? 'cur' : 'lock'}"><div class="bontl"><span>${done ? '✓' : cur ? '' : '🔒'} ${cur ? `<b>${k}/${x.n}</b>` : esc(t('bonTrips', x.n))}</span><b class="bona">${i && !cur ? '+' : ''}${esc(eur(x.a))}</b></div><div class="bonbar"><i style="width:${pct}%"></i></div>${cur ? `<span class="note">${esc(t('bonNext', x.n - k, eur(x.a)))}</span>` : ''}</div>`; prev = x.n; return row; }).join('')}</div>`;
}
const VILL = P; // villages (P est masqué dans renderDrvPages par le profil)
function renderDrvPages() {
  const mine = orders.filter(o => o.pid === UID && o.status === 3).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
  const now = new Date(), t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const from = { d: t0, w: t0 - ((now.getDay() + 6) % 7) * 864e5, m: new Date(now.getFullYear(), now.getMonth(), 1).getTime(), a: 0 }[statPer];
  const sel = mine.filter(o => (o.doneAt || o.createdAt || 0) >= from);
  const km = sel.reduce((s, o) => { if (+o.km > 0) return s + +o.km; const A = pt(o, 'from'), B = o.to && (o.to !== o.from || o.toPos) ? pt(o, 'to') : null; return s + (A && B ? haversine(A, B) * 1.3 : 0); }, 0);
  const tips = sel.reduce((s, o) => s + (+o.tip || 0), 0);
  $$('#pstseg [data-per]').forEach(b => b.classList.toggle('on', b.dataset.per === statPer));
  const bon = bonHtml(mine);
  const t00 = new Date(); t00.setHours(0, 0, 0, 0); const d0 = new Date(t00), wd = (d0.getDay() + 6) % 7; d0.setDate(d0.getDate() - wd);
  const hrsL = `<div class="drow"><span>⏱ ${esc(t('wkH'))}</span><b>${hmW(wkSum(t00.getTime(), 1))} · ${esc(t('wkW'))} ${hmW(wkSum(d0.getTime(), 7))}</b></div>`;
  setKeep($('#pstats'), `${bon}${hrsL}<div class="drow"><span>${esc(t('dDone'))}</span><b>${sel.length}</b></div><div class="drow"><span>${esc(t('dKm'))}</span><b>${kmf(km)}${lang === 'ar' ? ' كم' : ' km'}</b></div><div class="drow"><span>${esc(t('dRev'))}</span><b>${eur(sel.reduce((s, o) => s + net(o), 0))}</b></div>${tips ? `<div class="drow"><span>${esc(t('dTips'))}</span><b>${eur(tips)}</b></div>` : ''}`);
  // profil (lecture seule)
  const P_ = VILL, P = (acct && acct.pro) || {}, em = (store && store.email) || P.em || '';
  setKeep($('#pprof'), [[t('dFull'), me.name || [P.fn, P.ln].filter(Boolean).join(' ')], [t('phone'), me.phone || P.ph], [t('dMail'), em], [t('dId'), String(UID || '').slice(0, 8).toUpperCase()], [t('dSince'), P.at ? new Date(P.at).toLocaleDateString(lang === 'ar' ? 'ar' : lang) : '']].filter(r => r[1]).map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join(''));
  // réglages
  setKeep($('#pset'), `<h3 class="dsec">${esc(t('dNavT'))}</h3><div class="dlist">
    <div class="drow"><span>${esc(t('dNavApp'))}</span><select data-set="nav"><option value="in"${ls.get('osgo-nav') !== 'gmaps' ? ' selected' : ''}>Speed</option><option value="gmaps"${ls.get('osgo-nav') === 'gmaps' ? ' selected' : ''}>Google Maps</option></select></div></div>
    <h3 class="dsec">${esc(t('dShow'))}</h3><div class="dlist">
    <div class="drow"><span>${esc(t('dLook'))}</span><select data-set="th"><option value="dark"${drvTheme() === 'dark' ? ' selected' : ''}>${esc(t('dDark'))}</option><option value="light"${drvTheme() === 'light' ? ' selected' : ''}>${esc(t('dLight'))}</option></select></div>
    <div class="drow"><span>${esc(t('dLang'))}</span><select data-set="lang">${langs().map(l => `<option value="${l}"${lang === l ? ' selected' : ''}>${{ ar: 'العربية', en: 'English', fr: 'Français' }[l]}</option>`).join('')}</select></div>
    </div><h3 class="dsec">${esc(t('dSnd'))}</h3><p class="note">${esc(t('dSndS'))}</p><div class="dlist">
    ${[['speed', 'Speed ⭐'], ['marimba', 'Marimba'], ['cloche', t('dBell')], ['court', t('dShort')], ['off', t('dMute')]].map(([v, l]) => `<button type="button" class="drow chk${sndName() === v ? ' on' : ''}" data-set="sndt" data-v="${v}"><span>${esc(l)}</span><svg viewBox="0 0 24 24"><path d="M5 12l5 5L20 7"/></svg></button>`).join('')}</div>
    <p class="note">${esc(t('dFreqS'))}</p><div class="dlist">
    ${[['rep', t('dRep')], ['once', t('dOnce')]].map(([v, l]) => `<button type="button" class="drow chk${(ls.get('osgo-sndf') || 'rep') === v ? ' on' : ''}" data-set="sndf" data-v="${v}"><span>${esc(l)}</span><svg viewBox="0 0 24 24"><path d="M5 12l5 5L20 7"/></svg></button>`).join('')}</div>
    <h3 class="dsec">${esc(t('dWork'))}</h3><div class="dlist">
    <div class="drow"><span>🏠 ${esc(t('dHome'))}</span><select data-set="home"><option value="">—</option>${Object.keys(P_).sort((a, b) => nm(a).localeCompare(nm(b), lang)).map(id => `<option value="${esc(id)}"${(me.home || '') === id ? ' selected' : ''}>${esc(nm(id))}</option>`).join('')}</select></div>
    <label class="drow"><span>🧭 ${esc(t('dHomeOn'))}<br><small class="note">${esc(t('dHomeS'))}</small></span><input type="checkbox" data-set="homeOn" ${me.homeOn ? 'checked' : ''} ${me.home ? '' : 'disabled'}></label></div>
    <h3 class="dsec">${esc(t('dDocs'))}</h3><p class="note">${esc(t('dDocsS'))}</p><div class="dlist">
    ${['lic', 'ins', 'reg'].map(k => { const v = (me.exp || {})[k] || '', d = v ? Math.ceil((new Date(v) - Date.now()) / 864e5) : null; return `<div class="drow"><span>${esc(t('dExp_' + k))}${d != null && d <= 30 ? `<br><small class="${d < 0 ? 'err' : 'warn'}">${esc(d < 0 ? t('dExpired') : t('dExpSoon', d))}</small>` : ''}</span><input type="date" data-set="exp-${k}" value="${esc(v)}"></div>`; }).join('')}</div>
    <h3 class="dsec">${esc(t('dComm'))}</h3><div class="dlist">
    <button type="button" class="drow" data-set="notif"><span>${esc(t('dNotif'))}</span><svg class="chev" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button></div>`);
  // assistance
  const rec = orders.filter(o => o.pid === UID && o.status >= 1).sort((a, b) => (b.doneAt || b.createdAt || 0) - (a.doneAt || a.createdAt || 0)).slice(0, 6);
  setKeep($('#phelp'), `<p class="hhi">${esc(t('dHi'))} 👋</p><h2 class="hq">${esc(t('dHowHelp'))}</h2>
    ${rec.length ? `<h3 class="dsec">${esc(t('dRecent'))}</h3><div class="hcards">${rec.map(o => `<div class="hcard"><div><b>${esc(o.rname || sname(o))}</b><small>${esc(new Date(o.doneAt || o.createdAt || 0).toLocaleString(lang === 'ar' ? 'ar' : lang, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</small></div><div><span>${esc((o.cname || '').split(' ')[0])}</span><b>${NO()} <bdi dir="ltr">${esc(o.no || '')}</bdi></b></div></div>`).join('')}</div>` : ''}
    <div class="dlist faq">${['q1', 'q2', 'q3', 'q4', 'q5'].map(k => `<details><summary>${esc(t('dF' + k))}</summary><p>${esc(t('dA' + k))}</p></details>`).join('')}</div><p class="note mapcr"><a href="${legalUrl()}" target="_blank" rel="noopener">${esc(t('legalL'))}</a></p><p class="note mapcr">${esc(t('mapCr'))}</p>`);
}
$('#pstseg').addEventListener('click', e => { const b = e.target.closest('[data-per]'); if (b) { statPer = b.dataset.per; renderDrvPages(); } });
$('#v-pro').addEventListener('change', e => { const x = e.target.closest('[data-set]'); if (!x) return;
  if (x.dataset.set === 'th') { ls.set('osgo-drvth', x.value); applyDrvTheme(); }
  if (x.dataset.set === 'nav') ls.set('osgo-nav', x.value);
  if (x.dataset.set === 'home') { me.home = x.value || ''; if (!me.home) me.homeOn = false; saveMe(); if (store && isReg('pro')) { put('pros', UID, { homeOn: !!me.homeOn }, true); putPriv(store, UID, { home: me.home }).catch(e => console.warn(e)); } renderDrvPages(); }
  if (x.dataset.set === 'homeOn') { me.homeOn = x.checked && !!me.home; saveMe(); if (store && isReg('pro')) put('pros', UID, { homeOn: me.homeOn }, true); }
  if (x.dataset.set.startsWith('exp-')) { me.exp = { ...(me.exp || {}), [x.dataset.set.slice(4)]: x.value }; saveMe(); if (store && isReg('pro')) putPriv(store, UID, { exp: me.exp }).catch(e => console.warn(e)); renderDrvPages(); }
  if (x.dataset.set === 'lang') { const lb = $('#v-pro [data-lang]'); let n = 0; while (lang !== x.value && lb && n++ < 3) lb.click(); renderDrvPages(); } });
$('#v-pro').addEventListener('click', async e => { const x = e.target.closest('button[data-set]'); if (!x) return;
  if (x.dataset.set === 'sndt' || x.dataset.set === 'sndf') { ls.set('osgo-' + x.dataset.set, x.dataset.v); renderDrvPages(); if (x.dataset.set === 'sndt' && x.dataset.v !== 'off') beep(x.dataset.v); }
  if (x.dataset.set === 'notif') { try { if (SL) { await SL.setDriver({ active: proSt === 'approved', online: !!me.online, lang, uid: UID }); await SL.battery({}); } else if (window.Notification) await Notification.requestPermission(); } catch (err) {} } });
// le bouton « glisser pour passer en ligne » reste toujours au-dessus du panneau du bas
if (window.ResizeObserver) { const sh = $('#psheet'), dr = sh && sh.closest('.drive'); if (sh && dr) new ResizeObserver(() => dr.style.setProperty('--sheeth', sh.offsetHeight + 'px')).observe(sh); }
$('#pstop').addEventListener('click', () => { me.online = false; gps(false); saveMe(); renderPro(); });
// Selfie de contrôle SURPRISE : une fois par jour, juste après la 2e, 3e ou 4e commande acceptée (tirée au hasard chaque jour)
const dayKey = () => new Date().toDateString();
function chkDay() {
  if (me.chkDay !== dayKey()) { me.chkDay = dayKey(); me.chkN = 2 + Math.floor(Math.random() * 3); me.accIds = []; me.chkDone = false; me.chkDue = false; ls.set('osgo-pro', JSON.stringify(me)); }
}
function countAccepted(cur) {
  chkDay(); let ch = false;
  cur.forEach(o => { if (!me.accIds.includes(o.id)) { me.accIds.push(o.id); ch = true; } });
  if (ch && !me.chkDone && !me.chkDue && me.accIds.length >= me.chkN) { me.chkDue = true; setTimeout(runCheck, 600); }
  if (ch) ls.set('osgo-pro', JSON.stringify(me));
}
let chkRunning = false;
async function runCheck() {
  if (chkRunning || !me.chkDue) return;
  if (orders.some(o => o.pid === UID && (o.status === 1 || o.status === 2))) return; // la photo se prend après les courses en cours
  chkRunning = true;
  try {
    const img = await takePhoto({ title: t('selfieT'), hint: t('selfieH'), facing: 'user', txt: { shot: t('takePhoto'), retake: t('retake'), use: t('usePhoto'), close: t('closeCam'), camErr: t('camErr') } });
    if (img) {
      await store.put('ids/' + UID + '/photos', 'check', { img, at: Date.now() });
      me.chkAt = Date.now(); me.chkDone = true; me.chkDue = false; ls.set('osgo-pro', JSON.stringify(me));
      putPriv(store, UID, { chkAt: me.chkAt }).catch(() => {});
    }
  } catch (e) { console.warn(e); }
  chkRunning = false; if (view() === 'pro') renderPro();
}
$('#ptog').addEventListener('click', async () => { if (proSt !== 'approved' || WEBPRO) return; if (!me.name || !me.skills.length) { $('#v-pro .tabs [data-t="p-me"]').click(); return; } if (me.chkDue) { runCheck(); return; } me.online = true; gps(true); saveMe(); renderPro(); });
function fillCfg() { if ($('#wfree') && document.activeElement !== $('#wfree')) $('#wfree').value = WFREE(); { const n = cfg.night || {}; if (document.activeElement !== $('#snp')) $('#snp').value = n.pct || ''; if (document.activeElement !== $('#snf')) $('#snf').value = n.from ?? 22; if (document.activeElement !== $('#snt')) $('#snt').value = n.to ?? 6; if (document.activeElement !== $('#szn')) $('#szn').value = Object.entries(cfg.zones || {}).map(([k, v]) => nm(k) + ': ' + v).join('\n'); } if (document.activeElement !== $('#bonTi')) $('#bonTi').value = bonTiers().map(x => x.n + ': ' + +(x.a * R()).toFixed(2)).join('\n'); $('#bonP').value = cfg.bonP === 'day' ? 'day' : 'week'; if (document.activeElement !== $('#stackp')) $('#stackp').value = stackPct(); if (document.activeElement !== $('#blk')) $('#blk').value = blkList().join('\n'); $$('[data-c]').forEach(i => { if (document.activeElement !== i) i.value = dispV(cfg[i.dataset.c]); }); $('#cur').value = cfg.cur; if (document.activeElement !== $('#rate')) $('#rate').value = Math.round((+cfg.rate || 0) * OLD); $('#rate').closest('label').hidden = cfg.cur !== 'SYP'; }
$('#wfree').addEventListener('input', () => { const v = Math.round(+$('#wfree').value); if (v >= 0 && v <= 30) { cfg.wf = v; put('config', 'tarifs', { ...cfg, comm }); } });
$$('[data-c]').forEach(i => i.addEventListener('input', () => { const v = +i.value; if (v >= 0) { cfg[i.dataset.c] = v / R(); put('config', 'tarifs', { ...cfg, comm }); render(); } }));
let CPNS = [];
function renderCpns() { const el = $('#aclist'); if (!el) return; { const b = $('#acb'), v = b.value; b.innerHTML = `<option value="">${esc(t('acBySp'))}</option>` + (ADMIN.can && ADMIN.can('finance') ? restos.filter(r => r.status === 'approved').map(r => `<option value="${esc(r.id)}">${esc(r.name || r.id)}</option>`).join('') : ''); b.value = v; if (b.selectedIndex < 0) b.value = ''; } el.innerHTML = CPNS.length ? CPNS.sort((a, b) => (b.at || 0) - (a.at || 0)).map(c => `<div class="drow"><span><b>${esc(c.id)}</b> · ${c.pct ? esc(c.pct + ' %') + ' / ' : ''}max ${esc(eur(c.max))}${c.min ? ' · min ' + esc(eur(c.min)) : ''} · ${esc(c.svc)} · ${esc(new Date(c.until).toLocaleDateString())}${c.used ? ' · ' + c.used + '×' : ''} · ${esc(t('acBy'))} <b>${esc(c.rid ? c.rname || c.rid : t('acBySp'))}</b></span><button data-a="cpnTog" data-id="${esc(c.id)}">${c.on ? '⏸' : '▶'}</button></div>`).join('') : ''; }
$('#acgo').addEventListener('click', async () => { const code = $('#acc').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''), max = (+$('#acm').value || 0) / R(), m = $('#acmsg');
  if (code.length < 3 || !(max > 0)) { m.textContent = t('acBad'); return; }
  const rid = $('#acb').value, rn = rid ? (restos.find(r => r.id === rid) || {}).name || '' : ''; if (rid && !confirm(t('acByQ', rn))) return;
  let was = null; try { was = await store.get('coupons', code); } catch (e) {} if (was && (was.rid || '') !== rid) { m.textContent = t('acDup'); return; } // un code existant garde toujours le même payeur
  const ok = await put('coupons', code, { on: true, ...(rid ? { rid, rname: rn, rby: UID } : {}), pct: Math.min(100, Math.max(0, Math.round(+$('#acp').value || 0))), max: +max.toFixed(4), min: Math.max(0, (+$('#acn').value || 0) / R()), svc: rid ? 'food' : $('#acs').value, until: Date.now() + Math.max(1, +$('#acd').value || 30) * 864e5, at: Date.now() });
  m.textContent = ok ? '✓ ' + code : t('rdFail'); });
$('#ango').addEventListener('click', async () => { const v = $('#antxt').value.trim().slice(0, 200); if (!v) return; const ok = await put('announce', 'now', { txt: v, at: Date.now(), on: true }); $('#anmsg').textContent = ok ? '✓' : t('rdFail'); });
$('#anoff').addEventListener('click', async () => { await put('announce', 'now', { on: false, at: Date.now() }, true); $('#anmsg').textContent = '✓'; });
// majorations réglées par l'admin : nuit (heures) et villages éloignés (%), jamais de baisse sous le tarif normal
function surPct(f, to) {
  let p = 0; const h = new Date().getHours(), n = cfg.night || {};
  if (+n.pct > 0 && n.from != null && n.to != null) { const a = +n.from, b = +n.to; if (a === b || (a > b ? h >= a || h < b : h >= a && h < b)) p += +n.pct; }
  const Z = cfg.zones || {}; p += Math.max(+(Z[f] || 0), +(Z[to] || 0));
  return Math.min(100, Math.max(0, p));
}
// paliers de prime (comme Uber) : « 30: 10 » = 10 € (ou ل.س) après 30 courses ; chaque palier s'ajoute au précédent
const bonTiers = () => (Array.isArray(cfg.bonTiers) && cfg.bonTiers.length ? cfg.bonTiers : cfg.bonN > 0 && cfg.bonA > 0 ? [{ n: +cfg.bonN, a: +cfg.bonA }] : []).filter(x => x.n > 0 && x.a > 0).sort((a, b) => a.n - b.n);
const bonFrom = () => { const d = new Date(), t0 = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); return cfg.bonP === 'day' ? t0 : t0 - ((d.getDay() + 6) % 7) * 864e5; };
document.addEventListener('change', e => { const c = e.target.closest('[data-stp]'); if (!c) return; const x = STAFF.find(y => y.id === c.dataset.stp); if (!x) return; const perms = $$(`[data-stp="${CSS.escape(x.id)}"]:checked`).map(i => i.value); put('staff', x.id, { perms }, true); });
document.addEventListener('click', e => { const b = e.target.closest('#xtip [data-tip]'); if (!b) return; tipP = Math.min(20, Math.max(0, +b.dataset.tip || 0)); $$('#xtip [data-tip]').forEach(x => x.classList.toggle('on', x === b)); renderClientForm(); });
$('#ssave').addEventListener('click', () => {
  cfg.night = { pct: Math.min(100, Math.max(0, Math.round(+$('#snp').value || 0))), from: Math.min(23, Math.max(0, +$('#snf').value || 0)), to: Math.min(23, Math.max(0, +$('#snt').value || 0)) };
  const Z = {}, bad = []; $('#szn').value.split(/\n/).map(l => l.trim()).filter(Boolean).forEach(l => { const m = /^(.*?)\s*[:=]\s*(\d+)\s*%?$/.exec(l); if (!m) return bad.push(l); const nmv = m[1].trim().toLowerCase(), id = Object.keys(P).find(k => k === nmv || [P[k].n, P[k].a].some(x => String(x || '').toLowerCase() === nmv)); if (id) Z[id] = Math.min(100, +m[2]); else bad.push(m[1]); });
  cfg.zones = Z; put('config', 'tarifs', { ...cfg, comm }); $('#smsg').textContent = '✓' + (bad.length ? ' · ' + t('surUnk') + ' ' + bad.join(', ') : ''); fillCfg(); });
$('#bonSave').addEventListener('click', () => { const T2 = $('#bonTi').value.split(/[\n,،]/).map(l => /^\s*(\d+)\s*[:=]\s*([\d.,]+)\s*$/.exec(l)).filter(Boolean).map(m => ({ n: +m[1], a: +((+m[2].replace(',', '.')) / R()).toFixed(4) })).filter(x => x.n > 0 && x.a > 0).sort((a, b) => a.n - b.n).slice(0, 10);
  cfg.bonTiers = T2; cfg.bonP = $('#bonP').value; cfg.bonN = 0; cfg.bonA = 0; put('config', 'tarifs', { ...cfg, comm }); $('#bonMsg').textContent = '✓ ' + T2.length; });
$('#cur').addEventListener('change', () => { cfg.cur = $('#cur').value; put('config', 'tarifs', { ...cfg, comm }); fillCfg(); applyLang(); });
$('#rate').addEventListener('input', () => { const v = +$('#rate').value / OLD; if (v > 0) { cfg.rate = v; put('config', 'tarifs', { ...cfg, comm }); fillCfg(); render(); } });
$('#scqr').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  const img = await createImageBitmap(f), k = Math.min(1, 480 / Math.max(img.width, img.height)), cv = document.createElement('canvas');
  cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  SUP = { ...SUP, qr: cv.toDataURL('image/jpeg', 0.85) }; delete SUP.id; put('config', 'support', SUP); renderSupport(); e.target.value = '';
});
$$('[data-sc]').forEach(i => i.addEventListener('change', () => { SUP = { ...SUP, [i.dataset.sc]: i.value.trim().slice(0, 80) }; delete SUP.id; put('config', 'support', SUP); renderSupport(); WAL.refresh(); }));
$('#blk').addEventListener('change', () => { cfg.blk = $('#blk').value.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 300); put('config', 'tarifs', { ...cfg, comm }); render(); });
$('#stackp').addEventListener('change', () => { const v = +$('#stackp').value; if (v >= 10 && v <= 100) { cfg.stackPct = v; put('config', 'tarifs', { ...cfg, comm }); } });
const commLog = (k, from, v, rid) => { if (!store || !store.isAdmin || from === v) return; store.put('commlog', 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), { k, from: from ?? null, v: v ?? null, ...(rid ? { rid } : {}), at: Date.now(), by: UID }).catch(e => console.warn('commlog', e)); };
let commWas = null; $('#rcomm').addEventListener('focus', () => { commWas = cfg.rcomm ?? null; }); $('#rcomm').addEventListener('change', () => { const v = +$('#rcomm').value; if (v >= 0 && v <= 50) commLog('rcomm', commWas, v); commWas = v; });
let commWas2 = null; $('#comm').addEventListener('focus', () => { commWas2 = comm; }); $('#comm').addEventListener('change', () => commLog('comm', commWas2, Math.min(50, Math.max(0, +$('#comm').value || 0))));
window.__commLog = commLog;
$('#rcomm').addEventListener('input', () => { const v = +$('#rcomm').value; if (v >= 0 && v <= 50) { cfg.rcommH = rateLog(cfg.rcommH, cfg.rcomm ?? null, v); cfg.rcomm = v; put('config', 'tarifs', { ...cfg, comm }); render(); } });
$('#comm').addEventListener('input', () => { if ($('#comm').value.trim() === '') return; const c0 = comm; comm = Math.min(50, Math.max(0, +$('#comm').value || 0)); cfg.commH = rateLog(cfg.commH, c0, comm); ls.set('osgo-comm', comm); put('config', 'tarifs', { ...cfg, comm }); render(); });

// ---------- démarrage ----------
if (NATIVE) document.documentElement.classList.add('native');
// Mise à jour des applis Android sans désinstaller : version publiée (apk/version.json) comparée à la version installée
const APKF = { go: 'SpeedGo.apk', driver: 'SpeedDriver.apk', store: 'SpeedStore.apk', fleet: 'SpeedFleet.apk' };
let updLater = 0, APPVER = 0;
async function checkUpdate() {
  if (!NATIVE || Date.now() < updLater) return;
  try {
    const r = await fetch('apk/version.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return;
    const j = await r.json(), v = +j.v || 0, tag = String(j.tag || '');
    const info = SL && SL.appInfo ? await SL.appInfo().catch(() => null) : null, cur = info ? +info.versionCode || 0 : 0;
    APPVER = cur;
    if (!cur || !(v > cur)) { const b = document.getElementById('updbar'); if (b) b.remove(); return; }
    let bar = document.getElementById('updbar'); if (!bar) { bar = document.createElement('div'); bar.id = 'updbar'; document.body.appendChild(bar); }
    if (bar.dataset.busy) return;
    const f = APKF[APP] || 'SpeedGo.apk';
    // lien de la version exacte (pas « latest ») : jamais un ancien fichier gardé en cache
    const url = /^android-v[\d.]+$/.test(tag) ? `https://github.com/speedsweida/speed/releases/download/${tag}/${f}` : 'https://github.com/speedsweida/speed/releases/latest/download/' + f;
    bar.innerHTML = `<b>⬆️ ${esc(t('updT'))}</b><p>${esc(t('updS'))}</p><p class="updv">1.0.${cur} → <b>1.0.${v}</b></p><div><button class="pri" data-upd>${esc(t('updBtn'))}</button><button data-updl>${esc(t('updLater'))}</button></div>`;
    bar.querySelector('[data-upd]').onclick = async () => {
      const btn = bar.querySelector('[data-upd]');
      if (!SL || cur < 17) { location.href = url; return; } // la méthode native de mise à jour existe depuis la 1.0.17
      bar.dataset.busy = '1'; btn.disabled = true; btn.textContent = t('updDl');
      let h = null; try { h = await SL.addListener('update', p => { if (p && p.pct >= 0) btn.textContent = t('updDl') + ' ' + p.pct + ' %'; }); } catch (e) {}
      const tmo = setTimeout(() => { if (bar.dataset.busy) { delete bar.dataset.busy; btn.disabled = false; btn.textContent = t('updBtn'); location.href = url; } }, 90000);
      try { const res = await SL.update({ url }); clearTimeout(tmo);
        btn.textContent = res && res.needPerm ? t('updPerm') : t('updBtn');
      } catch (e) { clearTimeout(tmo); btn.textContent = t('updBtn'); location.href = url; }
      try { h && h.remove(); } catch (e) {}
      delete bar.dataset.busy; btn.disabled = false;
    };
    bar.querySelector('[data-updl]').onclick = () => { updLater = Date.now() + 6 * 3600e3; bar.remove(); };
  } catch (e) {}
}
if (NATIVE) { setTimeout(checkUpdate, 4000); setInterval(checkUpdate, 3 * 3600e3); document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });
  setTimeout(() => { try { if (SL && SL.bgStart) SL.bgStart({ lang }).catch(() => {}); } catch (e) {} }, 3000); }
// Applis : pas de menu « copier / enregistrer l'image » au toucher long, pas d'images qu'on traîne, pas de zoom à deux doigts
if (NATIVE) {
  document.addEventListener('contextmenu', e => { if (!e.target.closest('input,textarea,[contenteditable]')) e.preventDefault(); });
  document.addEventListener('dragstart', e => { if (e.target.closest('img,a')) e.preventDefault(); });
  document.addEventListener('touchmove', e => { if (e.touches.length > 1 && !e.target.closest('.leaflet-container')) e.preventDefault(); }, { passive: false });
  document.addEventListener('gesturestart', e => e.preventDefault());
  // Bouton « retour » d'Android : ferme d'abord la fenêtre ouverte (carte, discussion, caméra, menu) au lieu de quitter l'appli
  const overlay = () => { const lc = document.getElementById('lchat'); if (lc) return () => { const x = lc.querySelector('[data-lc="close"]'); if (x) x.click(); else lc.remove(); }; // Speed Support : « retour » ferme la conversation
    const cam = document.getElementById('cam'); if (cam && !cam.hidden) return () => cam.querySelector('.camclose').click();
    const ch = document.querySelector('.chatm:not([hidden])'); if (ch && ch.querySelector('.chatx')) return () => ch.querySelector('.chatx').click();
    const om = document.getElementById('optm'); if (om && !om.hidden) return () => { om.hidden = true; }; const im = document.querySelector('#ingm:not([hidden]) [data-inclose]'); if (im) return () => im.click();
    const gs = document.getElementById('gxsearch') || document.getElementById('gxnot'); if (gs) return () => gs.remove();
    const mp = document.getElementById('mpick'); if (mp && !mp.hidden) return () => document.getElementById('mpx').click();
    const pd = document.getElementById('pdrawer'); if (pd && !pd.hidden) return () => { pd.hidden = true; };
    const am = document.getElementById('amenu'); if (am && !am.hidden) return () => { am.hidden = true; };
    return null; };
  history.replaceState({ sp: 0 }, ''); history.pushState({ sp: 1 }, '');
  window.addEventListener('popstate', e => { const c = overlay(); if (c) { c(); history.pushState({ sp: 1 }, ''); } else if (e.state && e.state.sp === 0) { history.back(); } });
}
$('#cname').value = ls.get('osgo-cn') || ''; $('#cphone').value = ls.get('osgo-cp') || '';
$('#jdate').value = new Date(Date.now() + 864e5).toLocaleDateString('sv');
applyLang(); $('#from').value = 'soueida-centre'; $('#to').value = 'shahba';
fillCfg(); $('#comm').value = comm; $('#rcomm').value = rcomm();
route_();
(async () => {
  try { __bm('store-start'); } catch (e) {}
  store = await createStore(); UID = store.uid; store.onUid = u => { UID = u; WAL.setUid(u); }; // visiteur : le compte créé plus tard reprend les écoutes, sans recharger la page
  // autre compte sur ce téléphone (compte supprimé, nouveau compte, autre personne) : on efface les données locales de l'ancien compte
  // (menu du restaurant, profil chauffeur, accès employé…) pour qu'elles ne passent jamais dans le nouveau compte
  { const last = ls.get('osgo-owner'); if (last && last !== UID && !store.anon) { ['osgo-resto', 'osgo-restost', 'osgo-pro', 'osgo-prost', 'osgo-staff', 'osgo-fstaff', 'osgo-cn', 'osgo-cp', 'osgo-biz'].forEach(k => { try { localStorage.removeItem(k); } catch (e) {} });
      rme = { name: '', phone: '', at: 'soueida-centre', open: false, menu: [] }; me = { name: '', phone: '', skills: [], at: 'soueida-centre', rad: 10, veh: 0, online: false }; STF = null; FST = null; proSt = null; restoSt = null; $('#cname').value = ''; $('#cphone').value = ''; }
    if (!store.anon) ls.set('osgo-owner', UID); }
  try { __bm('store-' + store.mode); } catch (e) {}
  // employé : droits suivis en direct ; écran masqué si le serveur ne peut plus les confirmer (js/rights.js)
  { const a = store.isAdmin ? store.admin || {} : null, K = p => JSON.stringify([p && p.role, p && p.active !== false, Object.keys((p && p.perms) || {}).filter(k => p.perms[k] === true).sort()]);
    if (a && a.role !== 'owner') { const k0 = K(a); guardRights(store, 'admins', UID, { lang: () => lang, onDoc: async d => { if (K(d) === k0) return; await store.wipe(); location.reload(); } }); }
    else if (!a && FST) guardRights(store, 'fstaff', UID, { lang: () => lang }); else if (!a && STF && (STF.perms || []).includes('stats')) guardRights(store, 'staff', UID, { lang: () => lang }); }
  // compte de l'équipe : l'administration est chargée avant de lancer les écoutes qui dépendent de ses droits
  if (store.isAdmin) { try { await loadAdmin(); } catch (e) { console.warn('admin', e); } }
  // compte créé avec un e-mail et pas encore confirmé : écran de confirmation avant tout (les comptes existants ne sont pas concernés)
  if (!store.anon && !store.isAdmin) secGate(store, () => lang).catch(e => console.warn(e));
  // accompagnement et assistance dans toutes les applications : guide (Speed Go), conseils de première commande, messages d'état,
  // bouton d'aide permanent, assistant en arabe simple, question envoyée à Speed Support
  { const VW = () => view(), APPS = ['client', 'pro', 'resto', 'fleet', 'spro'];
    GUIDE = initGuide({ fabHost: () => { const v = VW(); return v === 'pro' ? ($('#p-map').classList.contains('on') ? null : $('#v-pro .pane.on .phd')) : ['resto', 'fleet', 'spro'].includes(v) ? $(`#v-${v}>.top .tl:last-child`) : null; }, fabPos: () => { const v = VW(); return v === 'pro' ? ($('#p-map').classList.contains('on') ? '' : 'low') : v === 'client' ? '' : v === 'spro' ? 'low nobar' : 'low'; }, lang: () => lang, esc, help: () => HELP, uid: () => UID, orders: () => orders, supHtml: () => supInline(), isClient: () => VW() === 'client',
      role: () => ({ resto: 'resto', fleet: 'fleet', pro: 'pro', spro: 'pro' })[VW()] || 'client',
      showFab: () => APPS.includes(VW()) && VW() !== 'client' && !store.isAdmin && !(($('#v-' + VW()) || {}).classList || { contains: () => true }).contains('needreg') && !document.getElementById('secov'),
      goTab: id => { const b = document.querySelector(`#v-client .tabs [data-t="${id}"]`); if (b) b.click(); },
      goTickets: () => { const k = document.querySelector(`#v-${VW()} [data-tk]`); if (!k) return; const pane = k.closest('.pane'); const b = pane && document.querySelector(`#v-${VW()} [data-t="${pane.id}"]`); if (b) b.click(); setTimeout(() => k.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300); },
      ticket: async (txt, tr) => { const now = Date.now(); return put('tickets', newId('k'), { uid: UID, role: VW() === 'resto' ? 'resto' : VW() === 'pro' || VW() === 'spro' ? 'pro' : VW() === 'fleet' ? 'fleet' : 'client', name: (acct && ((acct.client && acct.client.fn) || (acct.pro && acct.pro.fn) || (acct.resto && acct.resto.rn))) || me.name || '', cat: 'other', oid: '', st: 'open', at: now, upd: now, msgs: [{ by: 'u', txt: (txt + (tr ? '\n\n— ' + tr : '')).slice(0, 1200), at: now }] }); },
      openChat: o => LC && LC.open(o),
      stage: () => !$('#c-new').classList.contains('on') || !$('#reg-client').hidden ? '' : cstep === 'pick' ? 'svc' : svc === 'food' ? (fstep === 'list' ? 'resto' : fstep === 'menu' ? (Object.keys(cart).length ? 'cart' : 'menu') : 'confirm') : 'addr' });
    // Speed Support : messagerie instantanée interne (Live Chat) dans toutes les applis
    LC = initLiveChat({ store: () => store, uid: () => UID, lang: () => lang, role: () => ({ resto: 'resto', fleet: 'fleet', pro: 'pro', spro: 'pro' })[VW()] || 'client', app: () => ({ client: 'go', pro: 'driver', resto: 'store', fleet: 'fleet', spro: 'pro' })[VW()] || VW(),
      name: () => (acct && ((acct.client && [acct.client.fn, acct.client.ln].filter(Boolean).join(' ')) || (acct.pro && [acct.pro.fn, acct.pro.ln].filter(Boolean).join(' ')) || (acct.resto && acct.resto.rn))) || me.name || rme.name || '',
      answer: q => GUIDE && GUIDE.botAnswer(q), onUnread: n => { if (GUIDE) GUIDE.setBadge(n); $$('#v-client [data-g="help"]').forEach(b => { b.dataset.n = n > 0 ? String(n) : ''; b.classList.toggle('hasn', n > 0); }); supBadges(); renderTickets(); }, legacy: () => TK, order: oid => supOrd(oid), toast: m => GUIDE && GUIDE.toast(m), push: id => pushEv('sup', id),
      canCall: () => CXON(), call: id => CX && CX.call({ sup: id, name: t('cxSup') }),
      nativeAlert: (title, body) => { try { if (SL && SL.alert && document.hidden) SL.alert({ id: 7010, title, body }).catch(() => {}); } catch (e) {} } });
    if (!store.anon && !store.isAdmin) LC.watch();
    // Speed Connect : appels audio (serveur speed-security /c/* ; en démo, imitation locale)
    CX = initConnect({ store: () => store, uid: () => UID, lang: () => lang, demo: store.mode !== 'firebase', toast: m => GUIDE && GUIDE.toast(m),
      api: async (p, b) => { const tk = await store.token(); const r = await fetch(SEC_URL + p, { method: 'POST', headers: { Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' }, body: JSON.stringify(b) }); return r.json(); },
      beacon: (p, b) => { store.token().then(tk => fetch(SEC_URL + p, { method: 'POST', keepalive: true, headers: { Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' }, body: JSON.stringify(b) })).catch(() => {}); },
      nativeAlert: (title, body) => { try { if (SL && SL.alert && document.hidden) SL.alert({ id: 7020, title, body }).catch(() => {}); } catch (e) {} } });
    window.__speedCX = CX;
    if (!store.anon) CX.watch();
    // notifications push (applis fermées) : enregistrement de l'appareil, puis nouvelle tentative si la personne autorise plus tard
    const PA = () => ({ client: 'go', pro: 'driver', resto: 'store', fleet: 'fleet', spro: 'pro' })[VW()] || 'go';
    if (!store.isAdmin) { initPush({ store, uid: UID, lang, app: PA(), SL }); setInterval(() => { if (!document.hidden) initPush({ store, uid: UID, lang, app: PA(), SL }); }, 60000); }
  }
  // Démarrage lent (> 8 s) : rapport anonyme (étapes + appareil, aucune donnée personnelle) visible par l'équipe dans l'administration
  { let sent = false; const rep = why => { if (sent) return; sent = true; try { __bm(why); const B = window.__boot.s, tot = B.length ? B[B.length - 1][1] : 0; const n = performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
      const r = { app: String(APP || view() || ''), ua: navigator.userAgent.slice(0, 200), s: B.slice(0, 12).map(x => x[0] + ':' + x[1]).join(' '), tot, html: n ? Math.round(n.responseEnd) : 0, net: (navigator.connection && navigator.connection.effectiveType) || '', at: Date.now() };
      ls.set('osgo-boot', JSON.stringify(r)); if (tot > 8000 && store.mode === 'firebase') store.put('perf', newId('b'), r).catch(() => {}); } catch (e) {} };
    const st0 = store.watchDoc('private', UID, () => { try { st0 && st0(); } catch (e) {} rep('data'); }); setTimeout(() => rep('timeout60'), 60000); }
  // Sujet d'audit : chaque écriture faite depuis l'administration est journalisée (adminlog, en ajout seulement)
  if (store.isAdmin) {
    const raw = { put: store.put.bind(store), del: store.del.bind(store), batch: store.batch.bind(store) };
    const short = d => { try { const j = JSON.stringify(d, (k, v) => typeof v === 'string' && v.length > 80 ? v.slice(0, 80) + '…' : v); return j.length > 400 ? j.slice(0, 400) + '…' : j; } catch (e) { return ''; } };
    const log = (act, c, id, d) => { if (!isAdmPg() || c === 'adminlog') return; raw.put('adminlog', newId('l'), { by: UID, em: store.email || '', act, c: String(c), id: String(id || ''), v: d ? short(d) : '', at: Date.now() }).catch(() => {}); };
    store.put = async (c, id, d, m) => { const r = await raw.put(c, id, d, m); log('put', c, id, d); return r; };
    store.del = async (c, id) => { const r = await raw.del(c, id); log('del', c, id); return r; };
    store.batch = async ops => { const r = await raw.batch(ops); (ops || []).forEach(x => log('batch', x[0], x[1], x[2])); return r; };
  }
  // identifiant de connexion (e-mail, ou numéro pour un compte créé par téléphone) gardé dans le profil privé, pour que l'équipe Speed puisse contacter chaque compte ; écrit une seule fois
  let loginSaved = false;
  const saveLogin = d => { if (loginSaved || !d || !d.role || !store || store.anon || store.isAdmin || !store.email || d.login === store.email) return; loginSaved = true; store.put('private', UID, { login: store.email }, true).catch(e => console.warn('login', e && e.code)); };
  store.watchDoc('private', UID, d => { acct = d || {}; saveLogin(d); renderHome(); render(); }, e => { console.warn('private', e && e.code); if (store.anon && acct === null) { acct = {}; render(); } });
  // session anonyme (pas encore de compte) : si la fiche ne répond pas, on n'attend pas indéfiniment
  setTimeout(() => { if (store.anon && acct === null) { acct = {}; renderHome(); render(); } }, 6000);
  tkStart();
  // annonce de l'équipe : bandeau en haut des applis (fermable)
  const onAnnc = d => { ANNC = d; let el = $('#annb'); if (!d || !d.on || !d.txt || ls.get('osgo-annx') === String(d.at)) { if (el) el.hidden = true; return; }
    if (!el) { el = document.createElement('div'); el.id = 'annb'; el.className = 'annb'; document.body.prepend(el); }
    el.hidden = false; el.innerHTML = `<span>📣 ${esc(d.txt)}</span><button aria-label="×" data-annx="${esc(String(d.at))}">×</button>`; };
  if (store.isAdmin) { try { store.watch('coupons', [], d => { CPNS = d || []; renderCpns(); }); } catch (e) {} }
  // compte supprimé par l'équipe Speed : on le dit clairement et on déconnecte
  if (!store.isAdmin) store.watchDoc('deleted', UID, d => { if (!d) return;
    let el = $('#delacc'); if (!el) { el = document.createElement('div'); el.id = 'delacc'; el.className = 'sosm'; document.body.appendChild(el); }
    el.hidden = false; el.innerHTML = `<div class="sosp"><h2>${esc(t('accDelT'))}</h2><p>${esc(t('accDelS'))}</p></div>`;
    try { (store.userLogout || store.signOut || (() => {})).call(store); } catch (e) {} });
  WAL.start(UID);
  // demande habituelle par heure : simple statistique → lue une fois puis toutes les heures (écran ouvert), au lieu d'une écoute
  // en direct que chaque commande réveillait chez TOUS les chauffeurs en ligne (1 lecture × chauffeurs × commandes)
  if (APP === 'driver' || view() === 'pro') { let demAt = 0; const dem = () => { if (document.hidden || Date.now() - demAt < 3600e3) return; demAt = Date.now(); store.query('demand', [], 72).then(d => { DEM = {}; (d || []).forEach(x => { DEM[x.id] = +x.n || 0; }); if (view() === 'pro') renderPro(); }).catch(() => { demAt = 0; }); };
    dem(); setInterval(dem, 5 * 60e3); document.addEventListener('visibilitychange', dem); store.watchDoc('rush', 'now', d => { RUSH = d; if (view() === 'pro') renderPro(); }); }
  // Écoutes propres à une appli : seulement dans l'appli qui s'en sert (chaque appli est une adresse / un APK à part).
  // Sans « app » (page d'accueil, administration, liens #…) : tout comme avant. Économise ~15 lectures à chaque ouverture de Speed Go.
  const NEED = { fleet: !APP || APP === 'fleet', resto: !APP || APP === 'store', pro: !APP || APP === 'driver' || APP === 'pro', stm: !APP || APP !== 'go' };
  if (NEED.fleet) { fleetStartId = FST ? FST.fleet : UID; FLEET.start(fleetStartId); }
  if (FST || acctRole() === 'fstaff') store.watchLive('fstaff', UID, async d => { if (!d) { if (FST) { FST = null; try { localStorage.removeItem('osgo-fstaff'); } catch (e) {} if (FLEET && FLEET.lock) FLEET.lock(); await store.wipe(); alert(t('sjGone')); location.reload(); } return; }
    const n = { fleet: d.fleet, perms: d.perms || [], name: d.name || '' }, ch = !FST || FST.fleet !== n.fleet || (FST.perms || []).join() !== n.perms.join(), less = FST && (FST.fleet !== n.fleet || (FST.perms || []).some(p => !n.perms.includes(p))); FST = n; ls.set('osgo-fstaff', JSON.stringify(n)); if (less) { if (FLEET && FLEET.lock) FLEET.lock(); await store.wipe(); } if (ch) location.reload(); });
  if (NEED.stm) STM.watch(UID, !!(store.isAdmin && ADMIN.can('finance')));
  if (NEED.pro || NEED.resto) store.watchDoc('chreq', UID, d => { chreq = d; if (isReg('pro')) lockBox('pro'); if (isReg('resto')) lockBox('resto'); });
  // limite d'espèces personnelle : document privé (ancien emplacement lu avant les règles v30)
  let PUBX = null, PRVX = null; const cashLim = () => { const v = PRVX && 'cashMax' in PRVX ? PRVX.cashMax : PUBX ? PUBX.cashMax : null; myCashMax = v != null && v !== '' ? +v : null; };
  if (acctRole() === 'pro' || view() === 'pro') store.watchDoc('prosx', UID, d => { PRVX = d; cashLim(); if (view() === 'pro') render(); }, () => {});
  store.watchDoc('pros', UID, d => {
    { const was = proSt; proSt = d ? d.status || 'pending' : null; if (was !== proSt) setTimeout(nearTick, 0); } ls.set('osgo-prost', proSt || ''); PUBX = d; cashLim();
    // fiche validée connue AVANT tout renvoi : un téléphone neuf ou vidé n'efface plus les activités ni le véhicule validés (une moto redevenait « voiture »)
    if (!pSync && me.name && view() === 'pro' && isReg('pro')) { pSync = true; if (d) PROD = d; if (d && (+me.updatedAt || 0) > (+d.updatedAt || 0) || d && !!d.online !== !!me.online) saveMe(); } if (window.__speedOpenWatch) window.__speedOpenWatch(); myAv = (d && d.av) || ''; me.fleet = (d && d.fleet) || ''; me.fleetName = (d && d.fleetName) || ''; PROD = d || null; try { wsWatch(me.fleet); wsRecalc(); } catch (e) { console.warn(e); }
    if (d) { let ch = false; if (!me.name && d.name) { me.name = d.name; ch = true; } if ((!me.skills || !me.skills.length) && d.skills && d.skills.length) { me.skills = d.skills; ch = true; }
      if (d.veh != null && me.veh !== d.veh) { me.veh = d.veh; ch = true; } if (d.at && P[d.at] && me.at !== d.at && !me.atSet) { me.at = d.at; ch = true; } if (d.rad && !me.radSet) { me.rad = d.rad; }
      if (!me.phone && acct && acct.pro && acct.pro.ph) { me.phone = acct.pro.ph; ch = true; }
      if (ch) { ls.set('osgo-pro', JSON.stringify(me)); $('#pname').value = me.name; $$('#pskills input').forEach(i => i.checked = me.skills.includes(i.value)); } }
    if (d && !d.av && !avTry) { avTry = true; store.get('ids/' + UID + '/photos', 'selfie').then(x => x && thumb(x.img)).then(a => { if (a) put('pros', UID, { av: a }, true); }).catch(() => {}); }
    render();
  });
  if (NEED.resto || STF) startRestoWatch(rid0());
  if (STF || acctRole() === 'staff') store.watchDoc('staff', UID, d => {
    if (!d) { if (STF) { STF = null; ls.set('osgo-staff', ''); try { localStorage.removeItem('osgo-staff'); } catch (e) {} alert(t('sjGone')); location.reload(); } return; }
    const n = { rid: d.rid, perms: d.perms || [], name: d.name || '' }, ch = !STF || STF.rid !== n.rid; STF = n; ls.set('osgo-staff', JSON.stringify(n)); if (ch) startRestoWatch(n.rid); render(); });
  CHAT.watch();
  // historique complet, mais l'ancien n'est relu qu'une fois par jour (store.hist) ; démonstration : écoute simple
  function HIST(c, F, cb, o = {}) { return store.hist ? store.hist(c, F, cb, o) : store.watch(c, [...F, ...(o.from ? [['createdAt', '>=', o.from]] : [])], cb, o.lim || 2000); }
  function startRestoWatch(rid) {
  if (RW.rid === rid) return; RW.stop.forEach(f => { try { f && f(); } catch (e) {} }); RW.rid = rid; RW.stop = [];

  // numéros du client et du chauffeur de ses commandes (lisibles par le restaurant seulement, règles Firebase)
  RW.stop.push(store.watch('contacts', [['rid', '==', rid]], d => { RC = Object.fromEntries(d.map(c => [c.id, c])); if (view() === 'resto') renderResto(); }));
  RW.stop.push(store.watch('dphone', [['rid', '==', rid]], d => { RD = Object.fromEntries(d.map(c => [c.id, c])); if (view() === 'resto') renderResto(); }));
  RW.stop.push(HIST('orders', [['rid', '==', rid]], d => { W.resto = d; W.restoAt = Date.now(); mergeOrders(); }));
  // commandes en cours du restaurant : écoute à part, jamais coupée par la limite de l'historique
  RW.stop.push(store.watch('orders', [['rid', '==', rid], ['status', 'in', [0, 1, 2]]], d => { W.rcur = d; mergeOrders(); }));
  if (!STF) { RW.stop.push(store.watch('staff', [['rid', '==', rid]], d => { STAFF = d || []; renderStaff(); })); RW.stop.push(store.watch('sinv', [['rid', '==', rid]], d => { SINV = (d || []).filter(x => !x.used); renderStaff(); })); }
  RW.stop.push(store.watchDoc('restos', rid, d => { restoSt = d ? d.status || 'pending' : null; ls.set('osgo-restost', restoSt || '');
    if (d && !STF && rme.name && (+rme.updatedAt || 0) > (+d.updatedAt || 0) + 1000) setTimeout(() => saveResto(), 0); // modifié hors ligne : on envoie
    // nouveau téléphone / appli réinstallée : on reprend la fiche du serveur (menu, réglages), sinon un enregistrement effacerait le menu
    if (d && ((!rme.menu || !rme.menu.length) && (d.menu || []).length || (+d.updatedAt || 0) > (+rme.updatedAt || 0))) {
      rme = { ...rme, name: d.name || rme.name, phone: d.phone || rme.phone, at: d.at || rme.at, cui: d.cui || rme.cui, menu: d.menu || [], hours: d.hours || {}, minOrd: +d.minOrd || 0, busy: d.busy || null, promo: d.promo || null, branches: d.branches || [], cov: okH(d.cov) ? d.cov : '', open: !!d.open, updatedAt: +d.updatedAt || 0 };
      ls.set('osgo-resto', JSON.stringify(rme)); const rs = $('#rset'); if (rs) delete rs.dataset.done; }
    // ancienne fiche avec les photos dedans : allégée une fois (les photos partent dans mimg)
    if (d && restoSt === 'approved' && !imgMigT && (!STF || sp('menu')) && (d.menu || []).some(m => okImg(m.ph))) imgMigT = setTimeout(() => saveResto(), 3000);
    render(); }));
  }
  SESSION = true; ADMIN.watch(store);
  sync(true, store.mode === 'demo' ? 'demo' : 'syncFb');
  store.watch('orders', [['cid', '==', UID]], d => { W.mine = d; mergeOrders(); });
  // missions libres : lisibles seulement par un chauffeur validé (règle Firestore) → écoute lancée à la validation
  window.__speedOpenWatch = () => { if (!offStop && proSt === 'approved') { offStop = store.watch('orders', [['disp.pid', '==', UID], ['status', '==', 0]], d => { W.offd = d; mergeOrders(); }); store.watch('cashset', [['who', '==', UID]], d => { CASHS = d || []; renderPro(); }); store.watch('refresp', [['who', '==', UID]], d => { RESP = d || []; renderPro(); }); } nearTick(); }; window.__speedOpenWatch();
  if (NEED.pro) { HIST('orders', [['pid', '==', UID]], d => { W.pro = d; mergeOrders(); });
    // course en cours : écoute à part, jamais coupée par la limite de l'historique
    store.watch('orders', [['pid', '==', UID], ['status', 'in', [1, 2]]], d => { W.job = d; mergeOrders(); }); }
  // équipe : commandes des 90 derniers jours (plus ancien : exports et relevés), au lieu de « tout » limité à 300
  if (store.isAdmin && (ADMIN.canR('orders') || ADMIN.canR('finance'))) { HIST('orders', [], d => { W.all = d; window.__admOrdAt = Date.now(); mergeOrders(); }, { by: 'createdAt', from: Date.now() - 90 * 864e5, lim: 20000 });
    // commandes en cours, quelle que soit la date de leur téléphone (horloge fausse, créées hors de la période) : toujours visibles
    store.watch('orders', [['status', '>=', 0], ['status', '<', 3]], d => { W.act = d; mergeOrders(); }, 2000); }
  store.watch('offers', [['cid', '==', UID]], d => { offA = d; mergeOrders(); });
  if (NEED.pro) store.watch('offers', [['pid', '==', UID]], d => { offB = d; mergeOrders(); });
  nearTick(); setInterval(nearTick, 5000); document.addEventListener('visibilitychange', nearTick);
  // employé sans le droit « Comptes » : jamais les commandes complètes (montants, clients) ; Speed Fleet reçoit la vue de travail du serveur
  if ((acctRole() === 'fleet' || acctRole() === 'fstaff' || view() === 'fleet') && !(store.mode === 'firebase' && FST && !(FST.perms || []).includes('accounts'))) HIST('orders', [['fleet', '==', FST ? FST.fleet : UID]], d => { W.fleet = d; mergeOrders(); });
  let rOk = false; setTimeout(() => { if (!rOk && store.mode === 'firebase' && ['client', 'home'].includes(view())) busyBar('busy'); }, 9000); // liste pas encore reçue : message clair, jamais de restaurants fictifs
  const onRestos = (d, cached) => { if (d.length || !cached) { if (!rOk) busyBar(''); rOk = true; } catR = d; restos = liveIn(d); render(); };
  // Speed Go : catalogue gardé par Cloudflare (aucune lecture Firebase pour regarder les restaurants). Visiteur : réglages et annonce aussi. Autres applis : en direct, comme avant.
  CATON = !!store.watchCat && !store.isAdmin && (APP === 'go' || (!APP && ['client', 'home'].includes(view())));
  const catK = ['restos', 'banners', ...(store.guest ? ['config', 'announce'] : [])];
  // page ouverte sans appli précise puis passée en chauffeur ou restaurant : fiches complètes en direct, comme avant
  if (CATON) CATSTOP = store.watchCat(catK, (k, d) => { if (k === 'restos') onRestos(d); else if (k === 'banners') { BAN = d; if (view() === 'client') renderHome(); } else if (k === 'config') onConf(d); else if (k === 'announce') onAnnc(d.find(x => x.id === 'now') || null); }, () => CONSO >= 1 ? 5 * 60e3 : 90e3, () => CONSO >= 2 && !!store.guest && UID.startsWith('v_'));
  else store.watch('restos', store.isAdmin ? [] : [['status', '==', 'approved']], onRestos);
  catLeave = () => { if (!CATON || ['client', 'home'].includes(view())) return; CATON = false; CATSTOP(); if (RLV.stop) RLV.stop(); RLV.id = ''; RLV.d = undefined; store.watch('restos', [['status', '==', 'approved']], onRestos); store.watch('banners', [['on', '==', true]], d => { BAN = d || []; }, 10); liveConf(); };
  const onConf = d => { CONSO = (x => x && +x.until > Date.now() ? +x.lvl || 0 : 0)(d.find(x => x.id === 'conso'));  const cx0 = JSON.stringify(CXC); CXC = d.find(x => x.id === 'connect') || {}; if (JSON.stringify(CXC) !== cx0 && view() !== 'client') { try { render(); } catch (e) { console.warn(e); } } /* Speed Connect : boutons d'appel dans TOUTES les applis dès que les réglages arrivent */ CITIES = d.find(x => x.id === 'cities') || {}; maint(d.find(x => x.id === 'maint')); SUP = d.find(x => x.id === 'support') || {}; HELP = d.find(x => x.id === 'help') || null; DISPC = d.find(x => x.id === 'dispatch') || {}; CTRC = d.find(x => x.id === 'contracts') || {}; { const z = d.find(x => x.id === 'dset') || {}, ch = !!z.on !== !!DSC.on; DSC = z; if (ch && ['pro', 'fleet', 'admin'].includes(view())) { try { render(); } catch (e) { console.warn(e); } } } ctrSync(); renderSupport(); if (view() === 'client') render(); const c = d.find(x => x.id === 'tarifs'), cc = d.find(x => x.id === 'cash'); if (c) { cfg = { ...TARIFS, ...c, ...(cc && cc.cashMax != null ? { cashMax: +cc.cashMax } : {}), grpFrom: (cc && +cc.grpFrom) || 0, grpSw: (cc && cc.grpSw) || [] }; if (c.comm != null) comm = c.comm; fillCfg(); if (document.activeElement !== $('#comm')) $('#comm').value = comm; if (document.activeElement !== $('#rcomm')) $('#rcomm').value = rcomm(); applyLang(); } };
  let liveConf = () => { liveConf = () => {}; ['config', 'announce'].forEach(k => { const z = catK.indexOf(k); if (z >= 0) catK.splice(z, 1); }); store.watch('config', [], onConf); store.watchDoc('announce', 'now', onAnnc); };
  if (CATON && store.guest) { const u0 = store.onUid; store.onUid = u => { u0(u); liveConf(); }; } else liveConf(); // visiteur inscrit : réglages (tarifs) en direct tout de suite
  if (me.name && view() === 'pro' && me.online) gps(true); // la fiche n'est réécrite que si elle a changé (voir l'écoute pros/{uid})
  render();
})();

// ---------- messagerie interne ----------

// ---------- envoi automatique au chauffeur libre le plus proche (taxi, repas) ----------
// Sans serveur : l'appli du client, et celle du chauffeur le plus proche, font avancer la proposition.
// Le chauffeur a OFFER_MS pour accepter ; s'il refuse ou ne répond pas, la course passe au suivant.
const OFFER_MS = 45000, lastW = {}, noAns = new Set(); const expSent = new Set(); let lastBeat = 0, noAnsAt = 0;
// Commandes groupées : un livreur qui a déjà UNE commande repas se voit proposer une commande repas proche de son trajet
// (récupération à moins de 1,5 km de sa récupération ou de sa position, livraison à moins de 2,5 km de sa livraison)
let lastStack = 0;
// commande en plus sur le trajet : même point de retrait (même village / restaurant) et livraison sur le chemin de la 1re.
// Payée selon la distance entre la 1re livraison et la 2e (tarif normal appliqué à ce trajet), pas un forfait.
function stackTick(now) {
  if (!me.online || proSt !== 'approved' || me.chkDue || now - lastStack < 5000 || (DISPC && DISPC.mode === 'live' && DISPC.liveOn === true)) return;
  const mine = orders.filter(o => o.pid === UID && (o.status === 1 || o.status === 2));
  // 2e commande seulement quand la 1re est récupérée (validée) ; sinon elles arrivent ensemble à l'offre
  if (!mine.length || mine.length >= maxBatch() || mine.some(o => o.service !== 'food' || o.status !== 2)) return;
  if (orders.some(o => o.status === 0 && o.disp && o.disp.pid === UID && o.disp.until > now)) return;
  const c = mine[0], cA = pt(c, 'from'), here = proPos(), Ds = mine.map(dropPt).filter(Boolean);
  const P = here; if (!P || !Ds.length) return; const D1 = Ds.reduce((a, b) => haversine(P, b) > haversine(P, a) ? b : a);
  let best = null;
  orders.forEach(o => {
    if (!(o.status === 0 && !oldReq(o) && o.service === 'food' && o.cid !== UID && ['accepted', 'ready'].includes(o.rstatus) && foodDue(o, now, leadMin()) && !(o.disp && o.disp.until > now) && !myRefused(o.id))) return;
    const A = pt(o, 'from'), D2 = pt(o, o.to !== o.from || o.toPos ? 'to' : 'from'); if (!A || !D2) return;
    // retrait : au même endroit que la 1re commande (ou là où il est, s'il l'a déjà récupérée)
    if (Math.min(haversine(A, here), c.status === 1 && cA ? haversine(A, cA) : 99) > 2) return;
    // sur le chemin : faire les deux livraisons ne rallonge presque pas par rapport à la plus lointaine
    const via = Math.min(haversine(P, D1) + haversine(D1, D2), haversine(P, D2) + haversine(D2, D1)), far = Math.max(haversine(P, D1), haversine(P, D2));
    if (via > far * 1.35 + 2) return;
    const xkm = Math.min(...Ds.map(d => haversine(d, D2))) * 1.25, extra = cfg.fb + cfg.fk * xkm, sp = o.fee > 0 ? Math.min(100, Math.max(10, Math.round(100 * extra / +o.fee))) : stackPct();
    if (!best || xkm < best.xkm) best = { o, xkm, sp };
  });
  if (!best) return;
  lastStack = now;
  put('orders', best.o.id, { disp: { pid: UID, until: now + OFFER_MS, stack: 1, sp: best.sp, xkm: Math.round(best.xkm * 10) / 10 }, tried: best.o.tried || [] }, true);
}
// forte demande (au moins 3 commandes du même service réellement en attente) : un chauffeur qui a refusé reçoit les commandes normalement
const busyNow = () => { try { return demandInfo().busy.length > 0; } catch (e) { return false; } };
// ---- chauffeurs proches : lecture unique par cases géographiques (aucune écoute permanente des chauffeurs) ----
// cases de 6 caractères (≈ 1,2 × 0,6 km) autour du point ; si personne, cases de 5 (≈ 5 km)
const ghCells = (pt, n, ring) => { const dl = n === 6 ? 0.0055 : 0.044, dn = n === 6 ? 0.011 : 0.044, S = new Set();
  for (let a = -ring; a <= ring; a++) for (let b = -ring; b <= ring; b++) S.add(geohash(pt.lat + a * dl, pt.lon + b * dn, n)); return [...S]; };
const NQ = new Map(); // cache : clé → { at, list, busy }
function nearFor(pt, maxAge = 20e3) {
  if (!pt || pt.lat == null || !store) return [];
  const k = geohash(pt.lat, pt.lon, 6), c = NQ.get(k), now = Date.now();
  if (!c || (now - c.at > maxAge && !c.busy)) {
    const e = c || { at: 0, list: [] }; e.busy = true; NQ.set(k, e);
    (async () => { let L = [];
      try { const q = cs => Promise.all(cs.map(x => store.query('pros', [['ogh', '>=', x], ['ogh', '<', x + '~']], 15))).then(r => r.flat());
        // une seule requête pour la case de ≈ 5 km du point (30 chauffeurs au plus) ; les 8 cases voisines seulement s'il y a moins de 3 chauffeurs
        const c5 = geohash(pt.lat, pt.lon, 5); L = await store.query('pros', [['ogh', '>=', c5], ['ogh', '<', c5 + '~']], 30);
        if (L.length >= 30) L = L.concat(await q(ghCells(pt, 6, 1))); // beaucoup de chauffeurs en ville : Firebase n'en rend que 30 au hasard, on ajoute ceux tout autour du point
        if (L.filter(p => p.online).length < 3) L = L.concat(await q(ghCells(pt, 5, 1).filter(x => x !== c5))); } catch (e) { console.warn(e); }
      const m = new Map(); L.forEach(p => { if (p.online && prosPos(p)) m.set(p.id, p); }); e.list = [...m.values()]; e.at = Date.now(); e.busy = false;
      if (NQ.size > 40) NQ.delete(NQ.keys().next().value); render(); })();
  }
  return (NQ.get(k) || {}).list || [];
}
const NW = { key: '', stop: [], data: {} };
function nearWatch(pt) {
  const key = pt ? nearCells(pt, 15).join(',') : ''; if (key === NW.key) return;
  NW.stop.forEach(f => { try { f(); } catch (e) {} }); NW.stop = []; NW.data = {}; NW.key = key; NW.sig = '';
  if (!key) { if (pros.length) { pros = []; render(); } return; }
  key.split(',').forEach(c => NW.stop.push(store.watch('pros', [['ogh', '>=', c], ['ogh', '<', c + '~']], d => { NW.data[c] = d; const nx = Object.values(NW.data).flat().filter(p => P[p.at] && p.online), sig = JSON.stringify(nx); if (sig === NW.sig) return; NW.sig = sig; pros = nx; render(); })));
}
function nearTick() {
  catLeave(); liveSync();
  if (!store || !UID) return; const v = view(), vis = !document.hidden;
  // client : chauffeurs autour du point de départ (rafraîchi toutes les 60 s, seulement écran ouvert)
  if (v === 'client' && vis && cstep !== 'pick' && $('#c-new').classList.contains('on') && !(svc === 'food' && fstep !== 'cart')) { let pt = null; // seulement quand le nombre de chauffeurs est affiché (avant : relu chaque minute, même sur l'accueil)
    try { pt = quote().a; } catch (e) { pt = P[$('#from') && $('#from').value]; } const L = CONSO >= 1 ? pros : nearFor(pt, 60e3); if (L !== pros) { pros = L; } }
  // commandes libres : seulement en ligne ; partages de course : seulement pendant une course
  const onl = me.online && proSt === 'approved', seeOpen = (v === 'pro' && proSt === 'approved' && (me.online || vis)) || (v === 'spro' && proSt === 'approved' && vis);
  // seulement les services que ce chauffeur sait faire : une commande d'un autre métier ne réveille plus son téléphone (lectures)
  // (si la base refuse ce filtre, retour automatique à l'écoute de toutes les commandes libres : rien ne se perd)
  // Smart Dispatch V2 en mode réel : si Speed Admin a masqué la liste des repas, le serveur propose les repas lui-même et les téléphones
  // n'écoutent plus les repas ouverts (beaucoup moins de lectures Firebase) ; taxi et autres services inchangés. Réglage par défaut : liste visible.
  const v2srv = DISPC && DISPC.mode === 'live' && DISPC.liveOn === true && DISPC.engine === 'v2' && DISPC.v2 && DISPC.v2.listFood === false;
  const svcs = Object.keys(SV).filter(s => SV[s].s.some(k => (me.skills || []).includes(k)) && wk(s) && !(v2srv && s === 'food') && (!isMoto(s) || motoVeh(me, s))), oKey = openAll || !svcs.length || svcs.length > 30 ? '*' : svcs.join();
  if (openStop && oKey !== openKey) { openStop(); openStop = null; }
  if (seeOpen && !openStop) { openKey = oKey; openStop = store.watch('orders', oKey === '*' ? [['status', '==', 0]] : [['status', '==', 0], ['service', 'in', svcs]], d => { W.open = d; mergeOrders(); }, undefined,
    e => { if (oKey !== '*' && !openAll) { openAll = true; try { openStop && openStop(); } catch (x) {} openStop = null; setTimeout(nearTick, 0); } }); }
  if (!seeOpen && openStop) { openStop(); openStop = null; W.open = []; mergeOrders(); }
  const onJob = onl && orders.some(o => o.pid === UID && (o.status === 1 || o.status === 2));
  if (onJob && !shrStop) shrStop = store.watch('shares', [['pid', '==', UID]], d => { SHR = d || []; });
  if (!onJob && shrStop) { shrStop(); shrStop = null; SHR = []; }
}
const pt_ = o => pt(o, 'from');
function dispatchTick() {
  // Smart Dispatch en mode réel (après autorisation du propriétaire) : c'est le serveur qui propose les commandes, plus les téléphones
  // (moteur V2 : le serveur ne gère que les repas ; taxi et autres services restent envoyés par les téléphones, comme aujourd'hui)
  const srvOn = DISPC && DISPC.mode === 'live' && DISPC.liveOn === true, srvFood = srvOn && DISPC.engine === 'v2';
  if (srvOn && !srvFood) return;
  if (!store || !UID) return;
  const now = Date.now();
  stackTick(now);
  // Envoi automatique par le serveur (workers/dispatch/auto.js) : les téléphones signalent les événements (dont une offre restée sans réponse) et n'envoient
  // eux-mêmes qu'en secours : service arrêté, injoignable, ou aucune offre depuis plus d'une minute. Jamais deux envois en parallèle.
  const auto = (store.mode === 'firebase' || ls.get('osgo-demo-srv') === '1') && !(DISPC && DISPC.auto === false) && !srvNo;
  if (auto) orders.forEach(o => { const d = o.disp; if (o.status !== 0 || !d || !d.pid || (d.until || 0) > now || now - d.until > 10 * 60e3 || (d.pid !== UID && o.cid !== UID)) return; const k = o.id + d.until; if (expSent.has(k)) return; expSent.add(k); pushEv('order', o.id); });
  const amPro = me.online && proSt === 'approved' && !me.chkDue && !cashState().over && !orders.some(o => o.pid === UID && (o.status === 1 || o.status === 2));
  // offre laissée sans réponse (ni acceptée ni refusée) : on lui propose tout de suite une autre commande, sans pénalité
  if (amPro) { orders.forEach(o => { if (o.status === 0 && o.disp && o.disp.pid === UID && o.disp.until <= now && !noAns.has(o.id)) { noAns.add(o.id); noAnsAt = now; } });
    if (!auto && noAnsAt && now - noAnsAt < 20000 && !orders.some(o => o.status === 0 && o.disp && o.disp.pid === UID && o.disp.until > now)) {
      const here = proPos(), alt = here && orders.filter(o => o.status === 0 && !(srvFood && o.service === 'food') && SV[o.service]?.k === 'now' && !oldReq(o) && o.cid !== UID && !noAns.has(o.id) && !myRefused(o.id) && !(o.disp && o.disp.until > now)
        && foodDue(o, now, leadMin()) && SV[o.service].s.some(k => (me.skills || []).includes(k)) && wk(o.service) && motoVeh(me, o.service) && pt(o, 'from') && haversine(pt(o, 'from'), here) <= (+me.rad || 5))
        .sort((a, b) => haversine(pt(a, 'from'), here) - haversine(pt(b, 'from'), here))[0];
      if (alt && !(lastW[alt.id] && now - lastW[alt.id] < 4000)) { noAnsAt = 0; lastW[alt.id] = now; alt.disp = { pid: UID, until: now + OFFER_MS }; put('orders', alt.id, { disp: { pid: UID, until: now + OFFER_MS }, tried: alt.tried || [] }, true); }
    } }
  try { wsDrop(); } catch (e) {}
  if (me.online && proSt === 'approved' && now - lastBeat > 2 * 60e3) { lastBeat = now; store.put('pros', UID, { seen: now }, true).catch(() => {}); }
  for (const o of orders) {
    if (o.status !== 0 || SV[o.service]?.k !== 'now' || (srvFood && o.service === 'food') || oldReq(o)) continue;
    // qui envoie l'offre : l'appli du client (taxi…), l'appli du restaurant (repas) ; un chauffeur seulement en secours (commande sans offre depuis 45 s)
    if (o.sched && o.sched - now > 15 * 60e3) continue; // programmée : pas encore
    if (!foodDue(o, now, leadMin())) continue; // repas : environ 10 min avant que ce soit prêt (avant : dès l'acceptation, le livreur attendait au restaurant)
    const amC = o.cid === UID || (view() === 'resto' && o.service === 'food' && !!o.rid && o.rid === rid0());
    const d = o.disp, idle = now - Math.max(+o.createdAt || 0, d ? +d.until || 0 : 0, o.sched ? o.sched - 15 * 60e3 : 0, o.service === 'food' ? Math.max(+o.prepAt || 0, o.rstatus !== 'ready' && o.prepAt && o.prep ? o.prepAt + (o.prep - leadMin()) * 60e3 : 0, (o.ts && +o.ts.rdy) || 0) : 0);
    if (auto && idle < (srvAt ? 75e3 : 12e3)) continue; // le serveur s'en occupe
    const wait0 = auto ? 80e3 : 45e3; if (!amC && !(amPro && idle > wait0)) continue;
    // l'appli du client relance en premier ; le restaurant (commande d'un client) et le chauffeur attendent 6 s,
    // sinon deux téléphones écrivent en même temps et les règles refusent le second (offre déjà en cours)
    if (d && d.until + (o.cid === UID ? 0 : 6000) > now) continue;
    if (lastW[o.id] && now - lastW[o.id] < 4000) continue;
    const tried = [...(o.tried || [])]; if (d && d.pid && !tried.includes(d.pid)) tried.push(d.pid);
    const A = pt(o, 'from'); if (!A) continue;
    const near = nearFrom(nearFor(A), A, SV[o.service].s).filter(p => !p.busy && p.id !== o.cid && homeOk(p, o) && vehOk(p, o) && (p.id === UID ? wk(o.service) : pubOk(p.wsvc, o.service)));
    // tous les chauffeurs proches ont laissé passer l'offre : on recommence le tour (sinon la commande resterait bloquée)
    if (near.length && near.every(p => tried.includes(p.id))) tried.length = 0;
    const rank = near.filter(p => !(p.id === UID && myRefused(o.id))).map(p => ({ p, k: haversine(prosPos(p), A) + (p.refAt && now - p.refAt < REF_MS && !busyNow() ? 1e4 : 0) })).sort((x, y) => x.k - y.k); let c = rank.find(x => !tried.includes(x.p.id));
    // secours : le plus proche d'abord ; s'il ne réagit pas (téléphone en veille, réseau coupé), le suivant peut se proposer 15 s plus tard, etc.
    // (avant, tout s'arrêtait si le téléphone du chauffeur le plus proche dormait : la commande attendait l'équipe)
    if (!amC) { if (!c) continue; if (c.p.id !== UID) { const L = rank.filter(x => !tried.includes(x.p.id)), mine = L.find(x => x.p.id === UID), k = L.indexOf(mine); if (k < 0 || idle < wait0 + k * 15e3) continue; c = mine; } }
    if (!c && !d) continue;
    const sibs = !amC && c && c.p.id === UID && !orders.some(x => x.pid === UID && (x.status === 1 || x.status === 2)) ? batchSibs(o, now) : [];
    lastW[o.id] = now;
    put('orders', o.id, { disp: c ? { pid: c.p.id, until: now + OFFER_MS, ...(sibs.length ? { grp: o.id } : {}) } : null, tried }, true);
    sibs.forEach(sib => { lastW[sib.o.id] = now; sib.o.disp = { pid: UID, until: now + OFFER_MS };
      put('orders', sib.o.id, { disp: { pid: UID, until: now + OFFER_MS, stack: 1, sp: sib.sp, xkm: Math.round(sib.xkm * 10) / 10, grp: o.id }, tried: sib.o.tried || [] }, true); });
  }
}
// deux commandes ensemble : même restaurant, livraison de la 2e sur le chemin de la 1re (payée selon la distance entre les deux livraisons)
// forte demande : jusqu'à 5 livraisons ensemble ; sinon 2
const maxBatch = () => busyNow() ? 5 : 2;
function batchSibs(o, now) {
  const out = []; for (let i = 1; i < maxBatch(); i++) { const b = batchSib(o, now, out); if (!b) break; out.push(b); } return out;
}
function batchSib(o, now, have = []) {
  if (o.service !== 'food' || !o.rid) return null;
  const A = pt(o, 'from'), D0 = pt(o, o.to !== o.from || o.toPos ? 'to' : 'from'); if (!A || !D0) return null;
  const Ds = [D0, ...have.map(h => dropPt(h.o)).filter(Boolean)], D1 = Ds.reduce((a, b) => haversine(A, b) > haversine(A, a) ? b : a);
  let best = null;
  orders.forEach(x => {
    if (have.some(h => h.o.id === x.id)) return;
    if (x.id === o.id || x.status !== 0 || x.service !== 'food' || !x.rid || x.cid === UID || !['accepted', 'ready'].includes(x.rstatus) || !foodDue(x, now, leadMin()) || (x.disp && x.disp.until > now) || myRefused(x.id)) return;
    const A2 = pt(x, 'from'), D2 = pt(x, x.to !== x.from || x.toPos ? 'to' : 'from'); if (!D2 || !A2) return;
    if (x.rid !== o.rid && haversine(A, A2) > 1.5) return; // un autre restaurant tout près (sur le chemin)
    const via = Math.min(haversine(A, D1) + haversine(D1, D2), haversine(A, D2) + haversine(D2, D1)), far = Math.max(haversine(A, D1), haversine(A, D2));
    if (via > far * 1.35 + 2) return;
    const xkm = Math.min(...Ds.map(d => haversine(d, D2))) * 1.25, extra = cfg.fb + cfg.fk * xkm, sp = x.fee > 0 ? Math.min(100, Math.max(10, Math.round(100 * extra / +x.fee))) : stackPct();
    if (!best || xkm < best.xkm) best = { o: x, xkm, sp };
  });
  return best;
}
setOrdChange(k => { if (k === 'go') renderClient(); else if (k === 'driver') renderPro(); else if (k === 'admin' && view() === 'admin') renderAdmin(); });
setInterval(() => {
  dispatchTick();
  const cd = $('#cdn'); if (cd && view() === 'pro') { const s = Math.ceil((+cd.dataset.until - Date.now()) / 1000); if (s <= 0) renderPro(); else { const tot = +cd.dataset.tot || OFFER_MS / 1000; cd.textContent = s > 99 ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : s; const b2 = $('#cdr2'); if (b2) b2.style.width = Math.min(100, Math.round(s / tot * 100)) + '%'; const r = $('#cdr'); if (r) r.style.strokeDashoffset = (119.4 * (1 - s / (OFFER_MS / 1000))).toFixed(1); } }
}, 1000);

// Installation sur téléphone (application web)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});

// minuteur d'attente du chauffeur (rafraîchi sans reconstruire l'écran)
setInterval(() => { document.querySelectorAll('[data-since]').forEach(e => { const m = waitMin(+e.dataset.since), v = '⏱ ' + t('minS', m); if (e.textContent !== v) e.textContent = v; }); }, 10000);

// ---- heures de travail du chauffeur : minutes « en ligne » par jour (vues par la flotte et par le chauffeur) ----
const dayK = t0 => new Date(t0).toLocaleDateString('en-CA');
let WK = (() => { try { return JSON.parse(localStorage.getItem('osgo-wk') || '{}'); } catch (e) { return {}; } })(), wkLast = Date.now(), wkSent = 0;
setInterval(() => {
  const now = Date.now(), gap = Math.min(now - wkLast, 2 * 60e3); wkLast = now;
  if (!(me && me.online && isReg('pro') && proSt === 'approved')) return;
  const k = dayK(now); WK[k] = Math.round(((+WK[k] || 0) + gap / 60e3) * 10) / 10;
  const keep = Object.keys(WK).sort().slice(-35); WK = Object.fromEntries(keep.map(x => [x, WK[x]])); ls.set('osgo-wk', JSON.stringify(WK));
  if (now - wkSent > 15 * 60e3 && store) { wkSent = now; putHours(store, UID, me.fleet, Object.fromEntries(Object.entries(WK).map(([a, b]) => [a, Math.round(b)]))).catch(e => console.warn(e)); }
}, 60e3);
const wkSum = (from, n) => { let m = 0; for (let i = 0; i < n; i++) m += +WK[dayK(from + i * 864e5)] || 0; return m; };
const hmW = m => Math.floor(m / 60) + ':' + String(Math.round(m) % 60).padStart(2, '0');

// ---- Speed Store : impression, stocks, livreur en approche, avis ----
let rejAsk = null;
function doPrint(o, opt) {
  const r = restos.find(x => x.id === rid0()) || rme, br = o.bid && (r.branches || []).find(b => b.id === o.bid);
  return printTicket(o, { t, money: v => eur(v), shop: rme.name || r.name || 'Speed', branch: br ? nm(br.at) : '', to: placeLabel(o, 'to'), loc: LOC[lang], rtl: lang === 'ar', test: opt && opt.test }, opt || {});
}
// stock : à l'acceptation, la quantité de chaque plat baisse ; à 0, le plat devient indisponible
function stockTake(o) { let ch = false; (o.items || []).forEach(i => { const m = rme.menu.find(x => x.id === i.mid); if (m && m.stock != null && m.stock !== '') { m.stock = Math.max(0, (+m.stock || 0) - (+i.q || 1)); if (m.stock === 0) m.av = false; ch = true; } }); if (ch) saveResto(); }
// livreur en route vers le restaurant : position privée (le restaurant de la commande y a accès)
const CW = {}, CPOS = {};
function courierLine(o) {
  if (!CW[o.pid] && store && o.status === 1 && !document.hidden) CW[o.pid] = store.watchDoc('pos', o.pid, d => { CPOS[o.pid] = d; renderResto(); }, () => {});
  const p = CPOS[o.pid], A = pt(o, 'from'); if (!p || p.lat == null || !A) return `<div class="rcour note">🛵 ${esc(t('courOnWay'))}</div>`;
  const km = haversine(p, A), m = Math.max(1, Math.round(km * 1.3 / 30 * 60));
  // compte à rebours avant l'arrivée du chauffeur (mis à jour chaque seconde)
  const tgt = (p.at || Date.now()) + km * 1.3 / 30 * 3600e3;
  return `<div class="rcour">🛵 ${esc(o.status === 1 ? (km < 0.15 ? t('courHere') : t('courEta', m, kmf(km))) : t('courGone'))}${o.status === 1 && km >= 0.15 ? ` <b class="cdn" data-cd="${Math.round(tgt)}"></b>` : ''}</div>`;
}
// compte à rebours du livreur : rempli aussi juste après un redessin (avant : vide jusqu'à une seconde)
function cdTick() { if (view() !== 'resto') return; document.querySelectorAll('.cdn[data-cd]').forEach(x => { const s = Math.max(0, Math.round((+x.dataset.cd - Date.now()) / 1000)); x.textContent = '⏱ ' + String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }); } setInterval(cdTick, 1000);
// suivi arrêté dès que le livreur a récupéré la commande (le restaurant n'a plus besoin de sa position) ou appli en arrière-plan
setInterval(() => { const live = new Set(view() !== 'resto' || document.hidden ? [] : orders.filter(o => o.rid === rid0() && o.pid && o.status === 1).map(o => o.pid)); Object.keys(CW).forEach(k => { if (!live.has(k)) { try { CW[k](); } catch (e) {} delete CW[k]; delete CPOS[k]; } }); }, 20000);
// réglages de l'imprimante (sur cet appareil)
function renderPrn() {
  const el = $('#rprn'); if (!el || view() !== 'resto') return; const c = prnCfg(), su = prnSupport(), k = lang + JSON.stringify(c);
  if (el.dataset.k === k) return; el.dataset.k = k;
  const opt = (v, l, ok) => `<option value="${v}" ${c.via === v ? 'selected' : ''} ${ok === false ? 'disabled' : ''}>${esc(l)}${ok === false ? ' — ' + esc(t('prnNa')) : ''}</option>`;
  el.innerHTML = `<div class="card rprnc"><b>🖨️ ${esc(t('prnT'))}</b><p class="note">${esc(t('prnS'))}</p>
    <div class="row"><label><span>${esc(t('prnW'))}</span><select id="prnmm"><option value="58" ${+c.mm === 58 ? 'selected' : ''}>58 mm</option><option value="80" ${+c.mm === 80 ? 'selected' : ''}>80 mm</option></select></label>
    <label><span>${esc(t('prnVia'))}</span><select id="prnvia">${opt('system', t('prnSys'))}${opt('bt', t('prnBt'), su.bt)}${opt('usb', t('prnUsb'), su.usb)}${opt('rawbt', t('prnRaw'), su.android)}</select></label>
    <label><span>${esc(t('prnCp'))}</span><select id="prncp">${[1, 2, 3].map(n => `<option ${+c.copies === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
    <label class="tgl"><input type="checkbox" id="prnauto" ${c.auto ? 'checked' : ''}> ${esc(t('prnAuto'))}</label>
    <p class="note">${esc(t('prnHow_' + (c.via || 'system')))}</p>
    <div class="row">${c.via === 'bt' || c.via === 'usb' ? `<button data-a="prnpair">${esc(t('prnPair'))}</button>` : ''}<button class="pri" data-a="prntest">${esc(t('prnTest'))}</button></div><p class="note" id="prnmsg" aria-live="polite"></p></div>`;
}
document.addEventListener('change', e => { if (!e.target.closest('#rprn')) return; const c = prnCfg(); c.mm = +$('#prnmm').value; c.via = $('#prnvia').value; c.copies = +$('#prncp').value; c.auto = $('#prnauto').checked; prnSave(c); renderPrn(); });
document.addEventListener('click', async e => { const b = e.target.closest('#rprn [data-a]'); if (!b) return; const m = $('#prnmsg');
  try { if (b.dataset.a === 'prnpair') { const n = await pairPrinter(prnCfg().via); m.textContent = '✓ ' + n; }
    if (b.dataset.a === 'prntest') { await doPrint({ no: '000', createdAt: Date.now(), items: [{ q: 2, n: t('prnSample1'), p: 1.5 }, { q: 1, n: t('prnSample2'), p: 2 }], sub: 5, cname: 'Speed', rnote: t('prnSample3') }, { test: 1 }); m.textContent = '✓ ' + t('prnSent'); } }
  catch (x) { m.textContent = t('prnErr') + ' ' + (x && x.message || x); } });

// avis des clients sur le restaurant (note du restaurant, pas du livreur) ; la moyenne est publiée sur la fiche du restaurant
function renderRevs() {
  const el = $('#rrevs'); if (!el || view() !== 'resto') return;
  const L = orders.filter(o => o.rid === rid0() && o.rrate).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)), n = L.length, avg = n ? L.reduce((a, o) => a + o.rrate, 0) / n : 0;
  setKeep(el, `<div class="card"><b>⭐ ${esc(t('revsT'))}</b>${n ? `<div class="revavg"><b>${avg.toFixed(1).replace('.', ',')}</b> ${'★'.repeat(Math.round(avg))}<span class="note"> · ${n}</span></div>${L.slice(0, 30).map(o => `<div class="revrow"><span>${'★'.repeat(o.rrate)}${'☆'.repeat(5 - o.rrate)}</span><span class="note">${NO()} <bdi dir="ltr">${esc(o.no || '')}</bdi> · ${esc(new Date(o.doneAt || o.createdAt).toLocaleDateString(LOC[lang]))}</span>${o.rrev ? `<p>${esc(o.rrev)}</p>` : ''}</div>`).join('')}` : `<p class="note">${esc(t('revsNone'))}</p>`}</div>`);
  if (!STF && n && restoSt === 'approved' && (Math.abs((+rme.rav || 0) - avg) > 0.05 || (+rme.rcnt || 0) !== n) && Date.now() - (rme.ravAt || 0) > 10 * 60e3) { rme.rav = +avg.toFixed(2); rme.rcnt = n; rme.ravAt = Date.now(); put('restos', rid0(), { rav: rme.rav, rcnt: n }, true); }
}

// restaurant : commissions dues à Speed sur les commandes payées en espèces, et historique des règlements (versements reçus par Speed)
function renderRSett() {
  const el = $('#rsett'); if (!el || view() !== 'resto' || !isReg('resto') || (STF && !sp('stats'))) { if (el) el.innerHTML = ''; return; }
  if (!RSW && store && !STF) RSW = store.watch('cashset', [['who', '==', rid0()]], d => { RSET = d || []; renderRSett(); });
  const done = orders.filter(o => o.rid === rid0() && o.status === 3 && o.paid !== 'wallet' && o.src !== 'store'), due = done.reduce((a, o) => a + (+o.sub || 0) * rcAt(o) / 100, 0), paid = RSET.reduce((a, x) => a + (+x.amt || 0), 0);
  setKeep(el, `<div class="card"><b>🧾 ${esc(t('rsT'))}</b><p class="note">${esc(t('rsS'))}</p><div class="rkpi"><div><span>${esc(t('rsDue'))}</span><b>${eur(due)}</b></div><div><span>${esc(t('rsPaid'))}</span><b>${eur(paid)}</b></div><div><span>${esc(t('rsBal'))}</span><b>${eur(due - paid)}</b></div></div>
    ${RSET.length ? `<div class="alog">${RSET.slice().sort((a, b) => b.at - a.at).map(x => `<div class="alr"><span class="note">${esc(new Date(x.at).toLocaleString(LOC[lang]))} · ${esc(x.id)}</span> <b>${eur(+x.amt || 0)}</b> ${esc(x.ref || x.why || '')}${+x.amt < 0 ? ` <span class="note">(${esc(t('rsRev'))})</span>` : ''}</div>`).join('')}</div>` : `<p class="note">${esc(t('rsNone'))}</p>`}</div>`);
}

// ---------- diagnostic Speed Driver : pourquoi je ne reçois pas de commande ? (calculé sur le téléphone, aucune lecture en plus) ----------
function drvDiag() {
  const now = Date.now(), ok = (b, k, ...a) => `<li class="${b ? 'ok' : 'no'}">${b ? '✓' : '✗'} ${esc(t(k, ...a))}</li>`, cs = cashState(), here = live || (P[me.at] ? { lat: P[me.at].lat, lon: P[me.at].lon } : null);
  const L = [ok(proSt === 'approved', 'dgApproved'), ok(!!me.online, 'dgOnline'), ok((me.skills || []).includes('food'), 'dgFood'), ok((me.skills || []).includes('taxi'), 'dgTaxi'),
    (live ? ok(true, 'dgGps', Math.round((now - liveAt) / 60e3)) : `<li class="no">✗ ${esc(t('dgApprox', nm(me.at)))}</li>`), ok(!!openStop && !(window.__werr || {}).orders, 'dgWatch', (window.__werr || {}).orders || (openStop ? 'OK' : '—')), ok(!(window.__werr || {}).pros, 'dgPros', (window.__werr || {}).pros || 'OK'), ok(!cs.over, 'dgCash', eur(cs.bal), cs.lim > 0 ? eur(cs.lim) : '∞'), ok(!me.chkDue, 'dgCheck'), ok(!orders.some(o => o.pid === UID && (o.status === 1 || o.status === 2)), 'dgBusy'), ok(!document.hidden, 'dgFront')];
  const open = orders.filter(o => o.status === 0 && SV[o.service]?.k === 'now' && motoVeh(me, o.service) && o.cid !== UID), rad = +me.rad || 5;
  const rows = open.slice(0, 15).map(o => { const A = pt(o, 'from'), d = A && here ? haversine(A, here) : null;
    const why = o.service === 'food' && o.rstatus && !['accepted', 'ready'].includes(o.rstatus) ? t('dgNotAcc') : !SV[o.service].s.some(k => (me.skills || []).includes(k)) ? t('dgSkill') : d == null ? t('dgNoPos') : d > rad ? t('dgFar', kmf(d), rad) : myRefused(o.id) ? t('dgRef') : o.disp && o.disp.until > now ? (o.disp.pid === UID ? t('dgToYou') : t('dgOther')) : t('dgSoon');
    return `<li>${esc(t('orderNo', o.no || o.id.slice(0, 4)))} · ${esc((T[lang].svc || {})[o.service] || o.service)}${o.rname ? ' · ' + esc(o.rname) : ''} — <b>${esc(why)}</b></li>`; });
  return `<div class="card dgbox"><b>🔎 ${esc(t('dgT'))}</b><ul class="dgl">${L.join('')}</ul><p class="note">${esc(t('dgRad', rad))}</p><b>${esc(t('dgOpen', open.length))}</b><ul class="dgl">${rows.join('') || `<li class="note">${esc(t('dgNone'))}</li>`}</ul><p class="note">${esc(t('dgHint'))}</p></div>`;
}
setInterval(() => { const b = $('#v-pro .dgbtn'), x = t('dgBtn'); if (b && b.textContent !== x) b.textContent = x; }, 1500); // (le texte était vide : pastille noire sans nom)
document.addEventListener('click', e => { const b = e.target.closest('[data-dg]'); if (!b) return; let m = $('#dgm'); if (!m) { m = document.createElement('div'); m.id = 'dgm'; m.className = 'sosm'; document.body.appendChild(m); }
  m.hidden = false; m.innerHTML = `<div class="sosp" style="max-height:85vh;overflow:auto;text-align:start">${drvDiag()}<button class="pri" data-dgx style="width:100%;margin-top:10px">OK</button></div>`; });
document.addEventListener('click', e => { if (e.target.closest('[data-dgx]')) { const m = $('#dgm'); if (m) m.hidden = true; } });
Object.assign(T.fr, { takeErr: c => `Acceptation refusée (${c}) : réessayez`, }); Object.assign(T.ar, { takeErr: c => `رُفض القبول (${c}): أعد المحاولة` }); Object.assign(T.en, { takeErr: c => `Accept refused (${c}): try again` });
Object.assign(T.fr, { dgT: 'Pourquoi je ne reçois pas de commande ?', dgBtn: '🔎 Diagnostic', dgApproved: 'Compte validé par Speed', dgOnline: 'En ligne', dgFood: 'Compétence « livraison de repas » cochée', dgTaxi: 'Compétence « taxi » cochée', dgGps: m => `Position GPS reçue (dernière il y a ${m} min ; le téléphone immobile n’en envoie pas de nouvelle)`, dgWatch: c => `Réception des commandes en attente : ${c}`, dgApprox: v => `GPS sans réponse : position approximative utilisée (centre de ${v}). Activez la localisation du téléphone, approchez-vous d’une fenêtre et vérifiez le village dans le profil.`, dgPros: c => `Lecture des chauffeurs proches : ${c}`, dgCash: (b, l) => `Espèces dues à Speed sous la limite (${b} / ${l})`, dgCheck: 'Pas de contrôle photo en attente', dgBusy: 'Pas de course en cours', dgFront: 'Appli ouverte à l’écran', dgRad: r => `Vous recevez les commandes à moins de ${r} km (Profil › distance).`, dgOpen: n => `Commandes en attente vues par votre téléphone : ${n}`, dgNone: 'Aucune commande en attente pour le moment.', dgNotAcc: 'pas encore acceptée par le restaurant', dgSkill: 'compétence non cochée', dgNoPos: 'votre position est inconnue', dgFar: (d, r) => `trop loin (${d} km > ${r} km)`, dgRef: 'vous l’avez refusée', dgToYou: 'proposée à vous', dgOther: 'proposée à un autre chauffeur', dgSoon: 'va vous être proposée si vous êtes le plus proche', dgHint: 'Si une ligne est rouge, corrigez-la. Les commandes sont proposées au chauffeur en ligne le plus proche.', dgNear: n => `Livreurs en ligne près du restaurant : ${n}`, dgRej: c => `Envoi au livreur refusé par le serveur (${c}) : republiez les règles Firebase.`, dgOffered: 'proposée à un livreur' });
Object.assign(T.ar, { dgT: 'لماذا لا تصلني طلبات؟', dgBtn: '🔎 تشخيص', dgApproved: 'الحساب موافق عليه من Speed', dgOnline: 'متصل', dgFood: 'مهارة «توصيل الطعام» مفعّلة', dgTaxi: 'مهارة «تكسي» مفعّلة', dgGps: m => `موقع GPS مستلم (آخر موقع قبل ${m} د؛ الهاتف الثابت لا يرسل موقعاً جديداً)`, dgWatch: c => `استقبال الطلبات المنتظرة: ${c}`, dgApprox: v => `لا يستجيب GPS: نستخدم موقعاً تقريبياً (مركز ${v}). فعّل الموقع في الهاتف، اقترب من نافذة، وتأكد من القرية في الملف.`, dgPros: c => `قراءة السائقين القريبين: ${c}`, dgCash: (b, l) => `النقد المستحق لـ Speed تحت الحد (${b} / ${l})`, dgCheck: 'لا يوجد تحقق بالصورة معلّق', dgBusy: 'لا توجد رحلة جارية', dgFront: 'التطبيق مفتوح على الشاشة', dgRad: r => `تصلك الطلبات ضمن ${r} كم (الملف › المسافة).`, dgOpen: n => `الطلبات المنتظرة التي يراها هاتفك: ${n}`, dgNone: 'لا توجد طلبات منتظرة حالياً.', dgNotAcc: 'لم يقبلها المطعم بعد', dgSkill: 'المهارة غير مفعّلة', dgNoPos: 'موقعك غير معروف', dgFar: (d, r) => `بعيدة جداً (${d} كم > ${r} كم)`, dgRef: 'رفضتها', dgToYou: 'مقترحة عليك', dgOther: 'مقترحة على سائق آخر', dgSoon: 'ستُقترح عليك إن كنت الأقرب', dgHint: 'إذا كان سطر باللون الأحمر فصحّحه. تُقترح الطلبات على أقرب سائق متصل.', dgNear: n => `سائقون متصلون قرب المطعم: ${n}`, dgRej: c => `رفض الخادم إرسال الطلب للسائق (${c}): أعد نشر قواعد Firebase.`, dgOffered: 'مقترحة على سائق' });
Object.assign(T.en, { dgT: 'Why am I not receiving orders?', dgBtn: '🔎 Diagnostic', dgApproved: 'Account approved by Speed', dgOnline: 'Online', dgFood: '“Food delivery” skill ticked', dgTaxi: '“Taxi” skill ticked', dgGps: m => `GPS position received (last one ${m} min ago; a still phone sends no new one)`, dgWatch: c => `Waiting orders feed: ${c}`, dgApprox: v => `No GPS answer: approximate position used (centre of ${v}). Turn on phone location, move near a window and check the village in your profile.`, dgPros: c => `Nearby drivers feed: ${c}`, dgCash: (b, l) => `Cash owed to Speed under the limit (${b} / ${l})`, dgCheck: 'No photo check pending', dgBusy: 'No trip in progress', dgFront: 'App open on screen', dgRad: r => `You receive orders within ${r} km (Profile › distance).`, dgOpen: n => `Waiting orders seen by your phone: ${n}`, dgNone: 'No waiting order right now.', dgNotAcc: 'not accepted by the restaurant yet', dgSkill: 'skill not ticked', dgNoPos: 'your position is unknown', dgFar: (d, r) => `too far (${d} km > ${r} km)`, dgRef: 'you declined it', dgToYou: 'offered to you', dgOther: 'offered to another driver', dgSoon: 'will be offered to you if you are the closest', dgHint: 'Fix any red line. Orders are offered to the closest online driver.', dgNear: n => `Online drivers near the restaurant: ${n}`, dgRej: c => `Sending to the driver was refused by the server (${c}): republish the Firebase rules.`, dgOffered: 'offered to a driver' });

// ---------- dernière version publiée ? (ancien cache du téléphone : mise à jour forcée) ----------
const APPV_NOW = ((document.querySelector('script[src*="app.js"]') || {}).src || '').split('v=')[1] || '';
async function forceUpdate() { try { const r = await navigator.serviceWorker?.getRegistrations?.(); for (const x of r || []) await x.unregister(); } catch (e) {} try { for (const k of await caches.keys()) if (/^osgo-/.test(k) && !/^osgo-assets/.test(k)) await caches.delete(k); } catch (e) {} /* garde les photos (speed-mimg) et les fichiers versionnés par leur contenu (osgo-assets) : pas de nouveau téléchargement inutile */ location.reload(); }
window.speedForceUpdate = forceUpdate;
// vérifiée au démarrage, puis à chaque retour dans l'appli (au plus toutes les 10 min) et toutes les 30 min :
// une appli restée ouverte des jours (chauffeur en ligne) reçoit aussi la nouvelle version, sans désinstaller.
// Jamais pendant une saisie ou une conversation ouverte : on attend le prochain contrôle.
let updAt = 0;
// clavier ouvert : hauteur réellement visible (iPhone : la page ne rétrécit pas ; le champ restait caché derrière le clavier)
{ const vv = window.visualViewport; if (vv) { const f = () => { const kb = window.innerHeight - vv.height > 90 && vv.scale <= 1.01, r = document.documentElement; if (kb) { r.style.setProperty('--vvh', Math.round(vv.height) + 'px'); const a = document.activeElement; if (a && a.closest('.lchat,.chatm')) window.scrollTo(0, 0); /* messageries seulement : dans un formulaire, la page doit rester sur le champ touché */ } else r.style.removeProperty('--vvh'); }; vv.addEventListener('resize', f); } }
const updBusy = () => { const a = document.activeElement; return !!document.getElementById('lchat') || !!document.querySelector('.chatm:not([hidden])') || !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); };
function checkUpd(force) {
  if (!APPV_NOW || /^_{2}V_{2}$/.test(APPV_NOW) || /localhost|127\.0\.0\.1/.test(location.hostname)) return;
  const now = Date.now(); if (!force && now - updAt < 10 * 60e3) return; updAt = now;
  fetch('v.json?d=' + now, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(j => {
    if (!j || !j.v) return; const jv = j.a || j.v; if (jv === APPV_NOW) return; if (sessionStorage.getItem('osgo-upd') === jv) return; // « a » : version de app.js (empreinte de son contenu)
    if (updBusy()) { updAt = 0; return; } // réessayé au prochain retour / contrôle
    sessionStorage.setItem('osgo-upd', jv); forceUpdate(); // une seule fois par version
  }).catch(() => {});
}
setTimeout(() => checkUpd(true), 3000);
// le service worker a reçu un fichier plus récent que celui demandé (publication pendant que l'appli est ouverte) : contrôle de version tout de suite
try { navigator.serviceWorker && navigator.serviceWorker.addEventListener('message', e => { if (e.data === 'osgo-newer') checkUpd(true); }); } catch (e) {}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpd(); });
setInterval(() => { if (!document.hidden) checkUpd(true); }, 30 * 60e3);

// ---------- remontée des erreurs réelles des téléphones vers le Centre technique (errlog) ----------
// 10 rapports au plus par téléphone et par jour, une seule fois par erreur : coût Firebase minimal ; aucune donnée personnelle.
window.__repErr = (m, src) => {
  try {
    if (!store || store.mode !== 'firebase' || !UID) return;
    const day = new Date().toISOString().slice(0, 10), msg = String(m || '').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '<email>').replace(/\d{6,}/g, '<n>').slice(0, 300), where = String(src || '').slice(0, 200);
    let st = {}; try { st = JSON.parse(ls.get('osgo-errs') || '{}'); } catch (e) {} if (st.d !== day) st = { d: day, n: 0, s: {} };
    let h = 5381; for (const c of msg.replace(/\d+/g, '#') + '|' + where.replace(/:\d+$/, '')) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; const sig = h.toString(36);
    if (st.n >= 10 || st.s[sig]) return; st.n++; st.s[sig] = 1; ls.set('osgo-errs', JSON.stringify(st));
    const ua = navigator.userAgent, and = /Android ([\d.]+);\s*([^;)]+)/.exec(ua), ios = /(iPhone|iPad).*OS (\d+)/.exec(ua);
    const dev = (and ? and[2].replace(/Build\/.*/, '').trim() : ios ? ios[1] : /Windows|Macintosh|Linux/.exec(ua)?.[0] || 'autre').slice(0, 80) + (/HuaweiBrowser|HUAWEI|HONOR|HMSCore/i.test(ua) || /HUAWEI|ELS-|ANA-|NOH-|VOG-|ELE-|LYA-|JNY-/i.test(and ? and[2] : '') ? ' (Huawei)' : '');
    const os = and ? 'Android ' + and[1] : ios ? 'iOS ' + ios[2] : 'web';
    store.put('errlog', day + '_' + sig + '_' + Math.random().toString(36).slice(2, 7), { app: String(APP || view() || 'web').slice(0, 12), v: APPV_NOW.slice(0, 12), m: msg, src: where, dev, os: os.slice(0, 20), role: String(acctRole() || (store.isAdmin ? 'admin' : '-')).slice(0, 10), sig, at: Date.now() }).catch(() => {});
  } catch (e) {}
};
