// Speed Support — poste de travail des employés (support.speedsweida.com) : Live Chat avec les clients, chauffeurs,
// restaurants et flottes. Conversations nouvelles / en cours / non lues / urgentes, employés disponibles, attribution,
// fiche complète de la commande (client, chauffeur, restaurant, paiement, historique, suivi GPS en direct), notes internes.
import { isMoto, motoT } from './moto.js?v=__V__';
import { stateText } from './ordstate.js?v=__V__';
import { noW } from './num.js?v=__V__';
import { morph, typingIn } from './morph.js?v=__V__';
import { makeMap, carIcon, placeIcon } from './maps.js?v=__V__';
import { shrinkImage } from './livechat.js?v=__V__';
import { PLD } from './places.js?v=__V__';
import { TARIFS } from './config.js?v=__V__';
/* global L */
const PL = Object.fromEntries(PLD.map(([id, fr, ar, lat, lon]) => [id, { fr, ar, lat, lon }]));
const TX = {
  ar: { trIn: n => `حُوّلت إليك محادثة${n ? ' مع ' + n : ''}`, trU: n => `تم تحويل محادثتك إلى ${n} من فريق دعم Speed.`, trNote: (a, b, c) => `تحويل: من ${a} إلى ${b} (بواسطة ${c})`, takeBack: 'استعادة المحادثة', transfer: 'تحويل', agentsT: 'الموظفون المسموح لهم', f_inbox: 'الوارد', f_unread: 'غير مقروءة', f_res: 'محلولة', f_closed: 'مغلقة', q: 'بحث: اسم، هاتف، رقم طلب…', apps: { all: 'الكل', go: 'Go', driver: 'Driver', store: 'Store', fleet: 'Fleet', pro: 'Pro' }, resolve: 'تم الحل', reopen: 'إعادة فتح', resolvedMsg: 'تم حل المشكلة ✓ إذا لسا في شي، اكتب هون.', reopened: n => `${n} أعاد فتح المحادثة.`, back: 'رجوع', info: 'تفاصيل', ost: { '-1': 'ملغى', 0: 'بالانتظار', 1: 'مقبول', 2: 'بالطريق', 3: 'منتهي' }, ordSt: 'الحالة', when: 'التاريخ', online: 'متصل', nobody: 'غير معيّنة', asgTo: 'المسؤول', st2: { res: 'محلولة' }, f_new: 'جديدة', f_open: 'جارية', f_me: 'محادثاتي', f_urg: 'عاجلة', f_bot: 'مع المساعد', f_done: 'منتهية', avail: 'متاح', unavail: 'غير متاح', agents: 'الموظفون المتاحون', none: 'لا توجد محادثات.', pick: 'اختر محادثة من القائمة.', take: 'استلام', assign: 'تحويل إلى…', urgent: 'عاجلة', close: 'إنهاء المحادثة', closed: 'انتهت المحادثة. شكراً لتواصلك مع Speed.', reply: 'اكتب ردّك…', send: 'إرسال', typing: 'يكتب الآن…', read: 'قرأها', notes: 'ملاحظات داخلية (لا يراها الزبون)', noteAdd: 'إضافة ملاحظة', order: 'الطلب', client: 'الزبون', driver: 'السائق', resto: 'المطعم', pay: 'الدفع', cash: 'نقداً', wallet: 'رصيد Speed', hist: 'سجل الأحداث', gps: 'الموقع المباشر', gpsNo: 'لا يوجد موقع مشارك حالياً', ago: s => `قبل ${s}`, user: 'المستخدم', app: 'التطبيق', role: { client: 'زبون', pro: 'سائق', resto: 'مطعم', fleet: 'أسطول' }, st: { bot: 'مع المساعد', wait: 'بانتظار موظف', open: 'جارية', res: 'محلولة', closed: 'مغلقة' }, took: n => `${n} استلم المحادثة.`, quick: ['أهلاً، معك فريق Speed. كيف فينا نساعدك؟', 'عم نتحقق من طلبك، لحظة من فضلك 🙏', 'تواصلنا مع السائق وهو بالطريق.', 'تم حل المشكلة. شكراً لصبرك!'], disp: 'التوزيع الذكي', out: 'خروج', login: 'دخول موظفي Speed Support', em: 'البريد الإلكتروني', pw: 'كلمة المرور', go: 'دخول', bad: 'دخول غير مسموح: هذا الحساب ليس موظف دعم.', newMsg: 'رسالة جديدة', items: 'المحتوى', photo: 'صورة', doc: 'ملف', voice: 'رسالة صوتية', team: 'فريق دعم Speed' },
  fr: { trIn: n => `Conversation transférée vers vous${n ? ' : ' + n : ''}`, trU: n => `Votre conversation a été transmise à ${n}, de l’équipe Speed Support.`, trNote: (a, b, c) => `Transfert : de ${a} à ${b} (par ${c})`, takeBack: 'Reprendre', transfer: 'Transférer', agentsT: 'Agents autorisés', f_inbox: 'Boîte de réception', f_unread: 'Non lues', f_res: 'Résolues', f_closed: 'Fermées', q: 'Rechercher : nom, téléphone, n° de commande…', apps: { all: 'Toutes', go: 'Go', driver: 'Driver', store: 'Store', fleet: 'Fleet', pro: 'Pro' }, resolve: 'Résolue', reopen: 'Rouvrir', resolvedMsg: 'Problème réglé ✓ S’il reste quelque chose, écrivez ici.', reopened: n => `${n} a rouvert la conversation.`, back: 'Retour', info: 'Détails', ost: { '-1': 'annulée', 0: 'en attente', 1: 'acceptée', 2: 'en route', 3: 'terminée' }, ordSt: 'État', when: 'Date', online: 'en ligne', nobody: 'non attribuée', asgTo: 'Agent', st2: { res: 'résolue' }, f_new: 'Nouvelles', f_open: 'En cours', f_me: 'Les miennes', f_urg: 'Urgentes', f_bot: 'Avec l’assistant', f_done: 'Terminées', avail: 'Disponible', unavail: 'Indisponible', agents: 'Employés disponibles', none: 'Aucune conversation.', pick: 'Choisissez une conversation.', take: 'Prendre', assign: 'Attribuer à…', urgent: 'Urgente', close: 'Terminer', closed: 'Conversation terminée. Merci d’avoir contacté Speed.', reply: 'Votre réponse…', send: 'Envoyer', typing: 'écrit…', read: 'Lu', notes: 'Notes internes (jamais visibles par le client)', noteAdd: 'Ajouter', order: 'Commande', client: 'Client', driver: 'Chauffeur', resto: 'Restaurant', pay: 'Paiement', cash: 'espèces', wallet: 'crédit Speed', hist: 'Historique des événements', gps: 'Suivi GPS en direct', gpsNo: 'Aucune position partagée pour l’instant', ago: s => `il y a ${s}`, user: 'Utilisateur', app: 'Application', role: { client: 'client', pro: 'chauffeur', resto: 'restaurant', fleet: 'flotte' }, st: { bot: 'avec l’assistant', wait: 'attend un employé', open: 'en cours', res: 'résolue', closed: 'fermée' }, took: n => `${n} a pris la conversation.`, quick: ['Bonjour, ici l’équipe Speed. Comment pouvons-nous vous aider ?', 'Nous vérifions votre commande, un instant s’il vous plaît 🙏', 'Nous avons contacté le chauffeur, il est en route.', 'Le problème est réglé. Merci pour votre patience !'], disp: 'Smart Dispatch', out: 'Se déconnecter', login: 'Connexion des employés Speed Support', em: 'E-mail', pw: 'Mot de passe', go: 'Se connecter', bad: 'Accès refusé : ce compte n’est pas un employé du support.', newMsg: 'Nouveau message', items: 'Contenu', photo: 'Photo', doc: 'Fichier', voice: 'Message vocal', team: 'Équipe Speed Support' },
  en: { trIn: n => `Conversation transferred to you${n ? ': ' + n : ''}`, trU: n => `Your conversation was passed to ${n}, from the Speed Support team.`, trNote: (a, b, c) => `Transfer: from ${a} to ${b} (by ${c})`, takeBack: 'Take back', transfer: 'Transfer', agentsT: 'Authorised agents', f_inbox: 'Inbox', f_unread: 'Unread', f_res: 'Resolved', f_closed: 'Closed', q: 'Search: name, phone, order no.…', apps: { all: 'All', go: 'Go', driver: 'Driver', store: 'Store', fleet: 'Fleet', pro: 'Pro' }, resolve: 'Resolved', reopen: 'Reopen', resolvedMsg: 'Problem solved ✓ If anything is left, write here.', reopened: n => `${n} reopened the conversation.`, back: 'Back', info: 'Details', ost: { '-1': 'cancelled', 0: 'pending', 1: 'accepted', 2: 'on the way', 3: 'done' }, ordSt: 'Status', when: 'Date', online: 'online', nobody: 'unassigned', asgTo: 'Agent', st2: { res: 'resolved' }, f_new: 'New', f_open: 'Ongoing', f_me: 'Mine', f_urg: 'Urgent', f_bot: 'With assistant', f_done: 'Closed', avail: 'Available', unavail: 'Unavailable', agents: 'Available agents', none: 'No conversation.', pick: 'Choose a conversation.', take: 'Take', assign: 'Assign to…', urgent: 'Urgent', close: 'Close', closed: 'Conversation closed. Thank you for contacting Speed.', reply: 'Your reply…', send: 'Send', typing: 'typing…', read: 'Read', notes: 'Internal notes (never shown to the client)', noteAdd: 'Add', order: 'Order', client: 'Client', driver: 'Driver', resto: 'Restaurant', pay: 'Payment', cash: 'cash', wallet: 'Speed credit', hist: 'Event history', gps: 'Live GPS', gpsNo: 'No shared position right now', ago: s => `${s} ago`, user: 'User', app: 'App', role: { client: 'client', pro: 'driver', resto: 'restaurant', fleet: 'fleet' }, st: { bot: 'with assistant', wait: 'waiting for an agent', open: 'ongoing', res: 'resolved', closed: 'closed' }, took: n => `${n} took the conversation.`, quick: ['Hello, this is the Speed team. How can we help?', 'We are checking your order, one moment please 🙏', 'We contacted the driver, they are on the way.', 'Solved. Thank you for your patience!'], disp: 'Smart Dispatch', out: 'Sign out', login: 'Speed Support staff sign-in', em: 'E-mail', pw: 'Password', go: 'Sign in', bad: 'Access denied: this account is not a support agent.', newMsg: 'New message', items: 'Items', photo: 'Photo', doc: 'File', voice: 'Voice message', team: 'Speed Support team' } };
export const DESK_TX = TX;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// nom affiché à l'utilisateur : jamais une adresse e-mail ; le prénom (ou le nom public choisi dans Speed Admin)
export const safeName = n => { n = String(n || '').trim(); return !n || /@|https?:|www\./i.test(n) ? '' : n.slice(0, 40); };
export const pubName = a => safeName(a.pub) || safeName(String(a.name || a.nom || '').split(/\s+/)[0]) || (TX[(typeof document !== 'undefined' && document.documentElement.lang) || 'ar'] || TX.ar).team;
const nid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const ago = ms => { const s = Math.max(0, Math.round((Date.now() - ms) / 1000)); return s < 60 ? s + ' s' : s < 3600 ? Math.round(s / 60) + ' min' : s < 86400 ? Math.round(s / 3600) + ' h' : Math.round(s / 86400) + ' j'; };

export function initDesk(root, ctx) {
  // ctx : { store(), uid(), me() (fiche employé), lang(), setLang(l), who(uid) → { name, ph } (facultatif : recherche par téléphone),
  //         onCount({ unread, wait, urg }) (facultatif : compteur du menu de Speed Admin), embedded (dans Speed Admin) }
  const T = k => (TX[ctx.lang()] || TX.ar)[k], st = () => ctx.store();
  const S = { cA: {}, asgPick: '', toast: '', f: 'inbox', q: '', app: 'all', info: false, ph: {}, convs: [], sel: null, msgs: [], notes: [], agents: [], order: null, pos: null, user: null, dsim: null, files: {}, stops: [] };
  let selStops = [], map = null, carM = null, lastTyping = 0, known = {};
  const pn = id => { const p = PL[id]; return p ? (ctx.lang() === 'ar' ? p.ar : p.fr) : (id || ''); };
  const conv = () => S.convs.find(c => c.id === S.sel) || null;
  // nom public de l'agent (Speed Admin › Équipe) : jamais l'adresse e-mail, ni dans l'écran, ni dans les données lues par l'utilisateur
  const meName = () => pubName(ctx.me() || {});
  const isAgent = a => a && a.active !== false && (a.role === 'owner' || (a.role === 'staff' && a.perms && (a.perms.support || a.perms.orders || a.perms.clients)));
  // liste des agents autorisés à recevoir une conversation : fiches de présence + équipe (propriétaire), sans doublon
  const team = () => { const m = new Map(); (S.agents || []).forEach(a => m.set(a.id, { id: a.id, name: safeName(a.name) || T('team'), on: isOn(a) }));
    (ctx.staff ? ctx.staff() : []).filter(isAgent).forEach(a => { if (!m.has(a.id)) m.set(a.id, { id: a.id, name: pubName(a), on: false }); else if (!safeName((S.agents.find(x => x.id === a.id) || {}).name)) m.get(a.id).name = pubName(a); });
    return [...m.values()].sort((a, b) => +b.on - +a.on || a.name.localeCompare(b.name)); };
  const isOn = a => !!(a && a.on && Date.now() - (a.seen || 0) < 3 * 60e3);
  const unread = c => Math.max(0, (c.cU || 0) - (c.rA || 0));
  const act = c => c.st === 'wait' || c.st === 'open';
  // boîte de réception : tout ce qui attend l'équipe ; non lues ; non attribuées ; les miennes ; en cours ; urgentes ; résolues ; fermées ; assistant
  const FL = { inbox: c => act(c) || (c.st !== 'bot' && unread(c) > 0), unread: c => c.st !== 'bot' && unread(c) > 0, new: c => c.st === 'wait' && !c.asg, me: c => c.asg === ctx.uid() && act(c),
    open: c => c.st === 'open' || (c.st === 'wait' && !!c.asg), urg: c => c.pri === 'h' && act(c), res: c => c.st === 'res', closed: c => c.st === 'closed', bot: c => c.st === 'bot' };
  const appOf = c => c.app || ({ client: 'go', pro: 'driver', resto: 'store', fleet: 'fleet' })[c.role] || 'go';
  const who = c => (ctx.who && ctx.who(c.uid)) || S.ph[c.uid] || {};
  // recherche : nom, téléphone (fiche privée de l'utilisateur), numéro de commande, identifiant
  const digits = x => String(x || '').replace(/\D/g, '');
  const qok = c => { const q = S.q.trim().toLowerCase(); if (!q) return true; const w = who(c), qd = digits(q);
    return [c.name, w.name, c.ono, c.oid, c.uid, (c.last || {}).txt].some(x => x && String(x).toLowerCase().includes(q)) || (qd.length >= 3 && [w.ph, c.ono].some(x => digits(x).includes(qd.replace(/^0+/, '')))); };
  const match = c => (FL[S.f] || FL.inbox)(c) && (S.app === 'all' || appOf(c) === S.app) && qok(c);
  // téléphones pour la recherche (support.speedsweida.com : fiches lues une fois, seulement quand on cherche)
  function loadPh() { if (ctx.who || digits(S.q).length < 3) return; S.convs.slice(0, 200).forEach(c => { if (S.ph[c.uid]) return; S.ph[c.uid] = {}; st().get('private', c.uid).then(p => { const x = (p && (p.client || p.pro || p.resto || p.fleet)) || {}; S.ph[c.uid] = { name: [x.fn, x.ln].filter(Boolean).join(' ') || x.rn || x.co || '', ph: x.ph || '' }; draw(); }).catch(() => {}); }); }
  function counts() { const L = S.convs; const r = { msgs: L.filter(FL.unread).reduce((a, c) => a + unread(c), 0), unread: L.filter(FL.unread).length, wait: L.filter(FL.new).length, urg: L.filter(FL.urg).length, inbox: L.filter(FL.inbox).length }; if (ctx.onCount) ctx.onCount(r); return r; }

  // ----- écoutes -----
  st().watch('sup', [['upd', '>=', Date.now() - 90 * 864e5]], d => {
    const prev = known, pAsg = S.asgKnown || {}; known = {}; S.asgKnown = {}; const first = !Object.keys(prev).length;
    (d || []).forEach(c => { known[c.id] = c.cU || 0; S.asgKnown[c.id] = c.asg || ''; if (prev[c.id] != null && (c.cU || 0) > prev[c.id] && (c.id !== S.sel || document.hidden)) ding(c); if (prev[c.id] == null && !first && c.st === 'wait') ding(c);
      if (!first && c.asg === ctx.uid() && pAsg[c.id] !== undefined && pAsg[c.id] !== ctx.uid() && c.asgBy && c.asgBy !== ctx.uid()) { ding(c, T('trIn')(c.name || '')); S.toast = T('trIn')(c.name || ''); if (ctx.notify) ctx.notify('🔔 ' + S.toast, c.id); setTimeout(() => { S.toast = ''; draw(); }, 6000); } });
    S.convs = (d || []).sort((a, b) => (+(b.pri === 'h') - +(a.pri === 'h')) || (b.upd || 0) - (a.upd || 0)); counts(); draw();
    if (S.sel && S.pend && conv()) select(S.sel); else if (S.sel) markRead();
  }, 500);
  st().watch('agents', [], d => { S.agents = d || []; const mine = S.agents.find(a => a.id === ctx.uid()), nm = meName();
    if (!S.agOk && ctx.uid()) { S.agOk = true; if (!mine) st().put('agents', ctx.uid(), { name: nm, on: false, seen: Date.now() }, 'set').catch(() => {}); else if (mine.name !== nm) st().put('agents', ctx.uid(), { name: nm, on: !!mine.on, seen: Date.now() }, 'set').catch(() => {}); }
    draw(); });
  function ding(c, title) {
    try { const a = new (window.AudioContext || window.webkitAudioContext)(), o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; o.connect(g); g.connect(a.destination); g.gain.value = .08; o.start(); o.stop(a.currentTime + .18); } catch (e) {}
    try { if ((document.hidden || title) && 'Notification' in window && Notification.permission === 'granted') new Notification('Speed Support · ' + (title || T('newMsg')), { body: ((c.last || {}).txt || '').slice(0, 120), tag: 'sup' + c.id }); } catch (e) {}
  }
  function select(id) {
    selStops.forEach(f => { try { f(); } catch (e) {} }); selStops = []; S.sel = id; S.msgs = []; S.notes = []; S.order = null; S.posW = ''; S.posX = null; S.pos = null; S.user = null; S.dsim = null; map = null; carM = null;
    const c = conv(); S.pend = !c; if (!c) return draw(); // pas encore reçue : sélectionnée dès son arrivée
    selStops.push(st().watch('sup/' + id + '/m', [], d => { S.msgs = (d || []).sort((a, b) => a.at - b.at); scrub(id); draw(); }, 500));
    selStops.push(st().watch('sup/' + id + '/notes', [], d => { S.notes = (d || []).sort((a, b) => a.at - b.at); draw(); }));
    st().get('private', c.uid).then(p => { S.user = p; draw(); }).catch(() => {});
    if (c.oid) {
      selStops.push(st().watchDoc('orders', c.oid, o => { S.order = o;
        // position suivie : celle du chauffeur ACTUEL (avant : on restait sur le premier chauffeur après une réattribution)
        const pid = (o && [1, 2].includes(o.status) && o.pid) || ''; if (pid !== S.posW) { if (S.posX) { try { S.posX(); } catch (e) {} S.posX = null; } S.posW = pid; S.pos = null; if (pid) { S.posX = st().watchDoc('pos', pid, p => { S.pos = p; drawGps(); }, () => {}); selStops.push(() => S.posX && S.posX()); } } draw(); }));
      st().get('dsim', c.oid).then(x => { S.dsim = x; draw(); }).catch(() => {});
    }
    markRead(); draw();
  }
  // anciennes données : un nom d'agent qui contient une adresse e-mail est remplacé par le nom public (conversation et messages)
  function scrub(id) {
    const c = S.convs.find(x => x.id === id); if (!c || ctx.readOnly) return;
    if (c.aname && !safeName(c.aname)) st().put('sup', id, { aname: c.asg === ctx.uid() ? meName() : T('team') }, true).catch(() => {});
    S.msgs.filter(m => m.by === 'a' && m.aname && !safeName(m.aname) && m.id && m.id !== 'tmp').forEach(m => st().put('sup/' + id + '/m', m.id, { aname: m.aid === ctx.uid() ? meName() : T('team') }, true).catch(() => {}));
  }
  // « lu » seulement si l'employé a vraiment la conversation sous les yeux (console affichée, onglet visible)
  const seen = () => root.isConnected && !document.hidden && root.offsetParent !== null;
  function markRead() { const c = conv(); if (!seen()) return; if (c && (unread(c) || (c.last && c.last.by === 'u' && (c.rAt || 0) < c.last.at))) st().put('sup', c.id, { rA: c.cU || 0, rAt: Date.now() }, true).catch(() => {}); }

  // ----- actions -----
  async function send(txt, att) {
    const c = conv(); txt = String(txt || '').trim().slice(0, 2000); if (!c || (!txt && !att)) return;
    const now = Date.now(), m = { by: 'a', txt, at: now, aname: meName(), aid: ctx.uid(), ...(att ? { att } : {}) };
    S.msgs.push({ id: 'tmp', ...m }); draw();
    try { await st().put('sup/' + c.id + '/m', nid('m'), m); } catch (x) { // refusé : le texte revient dans le champ, rien n'est perdu
      console.warn('support', x); S.msgs = S.msgs.filter(y => y.id !== 'tmp'); draw(); const i = root.querySelector('#dkin'); if (i && txt) i.value = i.value ? txt + ' ' + i.value : txt; return; }
    const cA = Math.max(c.cA || 0, S.cA[c.id] || 0) + 1; S.cA[c.id] = cA;
    await st().put('sup', c.id, { last: { txt: txt || '📎', by: 'a', at: now }, upd: now, cA, st: 'open', asg: c.asg || ctx.uid(), aname: c.asg && c.asg !== ctx.uid() ? (safeName(c.aname) || meName()) : meName(), tA: 0, rA: c.cU || 0, rAt: now }, true);
    if (ctx.push) ctx.push('sup', c.id); // notification au client, même appli fermée
  }
  // prendre (ou reprendre) la conversation, ou la transférer à un autre agent ; l'historique (messages, notes) ne change pas
  async function take(uid, name) {
    const c = conv(); if (!c || !uid) return; const now = Date.now(), from = c.asg || '', fromN = safeName(c.aname) || '', mine = uid === ctx.uid();
    name = safeName(name) || T('team');
    await st().put('sup', c.id, { asg: uid, aname: name, asgBy: ctx.uid(), asgAt: now, st: c.st === 'bot' || c.st === 'wait' ? 'open' : c.st, upd: now }, true);
    // l'utilisateur voit seulement le nom public ; le détail (qui, depuis qui) reste dans les notes internes et le journal
    await st().put('sup/' + c.id + '/m', nid('m'), { by: 'sys', txt: mine && !from ? T('took')(name) : T('trU')(name), at: now });
    if (from && from !== uid) await st().put('sup/' + c.id + '/notes', nid('n'), { by: ctx.uid(), bn: meName(), txt: T('trNote')(fromN || '—', name, meName()), at: now }).catch(() => {});
    if (ctx.log) ctx.log(mine ? (from && from !== uid ? 'sup_reprise' : 'sup_prise') : 'sup_transfert', c.id, { de: from, deN: fromN, a: uid, aN: name, conv: c.ono ? 'n° ' + c.ono : c.id });
    if (!mine && ctx.push) ctx.push('supasg', c.id); // notification au nouvel agent, même console fermée
  }
  async function attach(file) {
    const c = conv(); if (!c || !file) return;
    const img = /^image\//.test(file.type), data = img ? await shrinkImage(file) : await new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r.readAsDataURL(file); });
    if (data.length * .75 > 650 * 1024) { alert('650 Ko max'); return; }
    const fid = nid('f'); await st().put('sup/' + c.id + '/f', fid, { data, mime: img ? data.slice(5, data.indexOf(';')) : file.type || 'application/octet-stream', name: String(file.name || '').slice(0, 80), size: Math.round(data.length * .75), by: 'a', at: Date.now() });
    S.files[fid] = data; await send('', { fid, kind: img ? 'img' : 'doc', name: String(file.name || '').slice(0, 80), size: file.size || 0 });
  }

  // ----- affichage -----
  function attHtml(c, m) {
    const a = m.att; if (!a) return ''; const d = S.files[a.fid];
    if (!d && !S.files['_' + a.fid]) { S.files['_' + a.fid] = 1; st().get('sup/' + c.id + '/f', a.fid).then(x => { if (x) { S.files[a.fid] = x.data; draw(); } }).catch(() => {}); }
    if (!d) return `<div class="note">${esc(T(a.kind === 'img' ? 'photo' : a.kind === 'voice' ? 'voice' : 'doc'))}…</div>`;
    return a.kind === 'img' ? `<a href="${esc(d)}" target="_blank" rel="noopener"><img class="dkimg" src="${esc(d)}" alt=""></a>` : a.kind === 'voice' ? `<audio controls src="${esc(d)}"></audio>` : `<a class="dkdoc" href="${esc(d)}" download="${esc(a.name || 'speed')}">📄 ${esc(a.name || T('doc'))}</a>`;
  }
  // même monnaie et même taux que dans les autres applis (avant : dollars ici, livres syriennes chez le client)
  let tar = null; const money = v => { if (!tar) { tar = { cur: TARIFS.cur, rate: TARIFS.rate }; st().get('config', 'tarifs').then(x => { if (x) { tar = { cur: x.cur || tar.cur, rate: +x.rate || tar.rate }; draw(); } }).catch(() => {}); }
    return tar.cur === 'SYP' ? Math.round((+v || 0) * tar.rate * 100).toLocaleString('fr-FR') + ' ' + (ctx.lang() === 'ar' ? 'ل.س' : 'SYP') : (+v || 0).toFixed(2) + ' $'; };
  function orderHtml() {
    const o = S.order, c = conv(); if (!c) return '';
    const u = S.user || {}, cl = { ...(ctx.who ? ctx.who(c.uid) : {}), ...(u.client || u.pro || u.resto || u.fleet || {}) }, who = [cl.fn, cl.ln].filter(Boolean).join(' ') || cl.rn || cl.co || cl.name || c.name || '';
    let h = `<section class="dkcard"><h4>👤 ${esc(T('user'))}</h4><b>${esc(who)}</b><span class="note">${esc((T('role') || {})[c.role] || c.role || '')} · ${esc(T('app'))} : ${esc(c.app || '')}</span>${cl.ph ? `<a href="tel:${esc(cl.ph)}">${esc(cl.ph)}</a>` : ''}${cl.em ? `<span class="note" dir="ltr">${esc(cl.em)}</span>` : ''}</section>`;
    if (!o) return h;
    const hist = (o.hist || []).slice(-20).reverse(), d = S.dsim;
    h += `<section class="dkcard"><h4>🧾 ${esc(T('order'))} ${noW()} ${esc(o.no || '')}</h4><span>${esc(isMoto(o.service) ? '🏍️ ' + motoT(ctx.lang(), 'svc') : o.service)} · ${esc(pn(o.from))} → ${esc(pn(o.to))}</span><span class="note">${esc(T('ordSt'))} : <b>${esc(stateText(o, ctx.lang()) ?? ((T('ost') || {})[o.status] || ''))}</b> · ${esc(T('when'))} : ${esc(new Date(o.createdAt || 0).toLocaleString())}</span>${o.note ? `<span class="note">📍 ${esc(o.note)}</span>` : ''}
      <span class="note">${esc(T('pay'))} : <b>${esc(money(o.total))}</b> · ${esc(o.paid === 'wallet' || o.pay === 'wallet' ? T('wallet') : T('cash'))}</span>
      ${(o.items || []).length ? `<span class="note">${esc(T('items'))} : ${esc((o.items || []).map(i => (i.q || 1) + '× ' + i.n).join(', '))}</span>` : ''}
      <div class="dkppl"><div><small>${esc(T('client'))}</small><b>${esc(o.cname || '')}</b></div><div><small>${esc(T('driver'))}</small><b>${esc(o.pname || '—')}</b></div>${o.rid ? `<div><small>${esc(T('resto'))}</small><b>${esc(o.rname || '')}</b><span class="note">${esc(o.rstatus || '')}</span></div>` : ''}</div>
      ${d ? `<span class="note">🧠 ${esc(T('disp'))} : ${esc(d.action || '')}${(d.reasons || []).length ? ' · ' + esc(d.reasons.join(' · ')) : ''}</span>` : ''}</section>
      <section class="dkcard"><h4>📍 ${esc(T('gps'))}</h4><div id="dkmap" class="dkmap"></div><span class="note" id="dkgps"></span></section>
      ${hist.length ? `<section class="dkcard"><h4>🕘 ${esc(T('hist'))}</h4><ul class="dkhist">${hist.map(x => `<li><small>${esc(new Date(x.at).toLocaleString())}</small> ${esc(x.act || '')}${x.why ? ' · ' + esc(x.why) : ''}</li>`).join('')}</ul></section>` : ''}`;
    return h;
  }
  function drawGps() {
    const el = document.getElementById('dkmap'), o = S.order; if (!el || !o) return;
    const g = document.getElementById('dkgps'), p = S.pos, live = p && p.lat != null && p.on !== false;
    if (g) g.textContent = live ? T('ago')(ago(p.at || 0)) : T('gpsNo');
    if (!window.L) return;
    if (!map || map.el !== el) { map = { el, ...makeMap(el) }; carM = null; const A = PL[o.from], B = o.toPos || PL[o.to]; if (A) L.marker([A.lat, A.lon], { icon: placeIcon(o.rname || pn(o.from), 'a') }).addTo(map.layer); if (B) L.marker([B.lat, B.lon], { icon: placeIcon(pn(o.to), 'b') }).addTo(map.layer); if (A && B) map.m.fitBounds(L.latLngBounds([[A.lat, A.lon], [B.lat, B.lon]]), { padding: [30, 30], maxZoom: 15 }); else if (A) map.m.setView([A.lat, A.lon], 14); }
    if (live) { if (!carM) carM = L.marker([p.lat, p.lon], { icon: carIcon(p.veh || 0, p.hd || 0), zIndexOffset: 900 }).addTo(map.m); else carM.setLatLng([p.lat, p.lon]); }
    setTimeout(() => map && map.m.invalidateSize(), 0);
  }
  function draw() {
    { const a = document.activeElement; if (a && a.tagName === 'SELECT' && root.contains(a)) { S.later = true; return; } } S.later = false;
    const c = conv(), me = (S.agents || []).find(a => a.id === ctx.uid()) || {}, keep = (root.querySelector('#dkin') || {}).value || '', nkeep = (root.querySelector('#dknote') || {}).value || '', foc = document.activeElement && document.activeElement.id;
    const cnt = f => S.convs.filter(x => FL[f](x) && (S.app === 'all' || appOf(x) === S.app)).length;
    const L1 = S.convs.filter(match), on = S.agents.filter(isOn);
    root.dir = ctx.lang() === 'ar' ? 'rtl' : 'ltr';
    root.classList.toggle('has-sel', !!c); root.classList.toggle('show-info', !!(c && S.info));
    const keepMap = root.querySelector('#dkmap'), sc = (root.querySelector('.dkconvs') || {}).scrollTop || 0;
    const stl = x => (T('st') || {})[x.st] || x.st, app = x => (T('apps') || {})[appOf(x)] || appOf(x);
    const ags = team();
    const typ = typingIn(root), box0 = root.querySelector('#dkmsgs'), bot = !box0 || box0.dataset.c !== S.sel || box0.scrollTop + box0.clientHeight >= box0.scrollHeight - 40, top0 = box0 ? box0.scrollTop : 0;
    morph(root, `<aside class="dklist"><div class="dkme"><label class="chk"><input type="checkbox" data-dk="avail" ${me.on ? 'checked' : ''}> ${esc(me.on ? T('avail') : T('unavail'))}</label></div>
      <input id="dkq" class="dkq" type="search" autocomplete="off" placeholder="${esc(T('q'))}" value="${esc(S.q)}">
      <div class="dkf" role="tablist">${['inbox', 'unread', 'new', 'me', 'open', 'urg', 'res', 'closed', 'bot'].map(f => { const n = cnt(f); return `<button role="tab" aria-selected="${S.f === f}" data-dkf="${f}" class="${S.f === f ? 'on' : ''} ${f === 'unread' && n ? 'hot' : ''}">${esc(T('f_' + f))} <i>${n}</i></button>`; }).join('')}</div>
      <div class="dkf dkapps">${['all', 'go', 'driver', 'store', 'fleet', 'pro'].map(a => `<button data-dka="${a}" class="${S.app === a ? 'on' : ''}">${esc((T('apps') || {})[a] || a)}</button>`).join('')}</div>
      <div class="dkconvs">${L1.length ? L1.map(x => { const w = who(x); return `<button class="dkc ${x.id === S.sel ? 'sel' : ''} ${x.pri === 'h' ? 'urg' : ''} ${unread(x) ? 'unr' : ''}" data-dkc="${esc(x.id)}"><span class="dktop"><b>${x.pri === 'h' ? '🔴 ' : ''}${esc(x.name || w.name || x.uid.slice(0, 6))}</b><span class="dkapp a-${esc(appOf(x))}">${esc(app(x))}</span></span>${x.ono ? `<span class="dkno">${noW()} ${esc(x.ono)}</span>` : ''}<span class="note">${esc(((x.last || {}).by === 'a' ? '↩ ' : '') + ((x.last || {}).txt || '').slice(0, 60))}</span><small>${esc(stl(x))} · ${esc(ago(x.upd || x.at))}${x.asg ? ' · 👤 ' + esc(safeName(x.aname) || T('team')) : ''}</small>${unread(x) ? `<i class="dkbadge">${unread(x)}</i>` : ''}</button>`; }).join('') : `<p class="note">${esc(T('none'))}</p>`}</div>
      <div class="dkagents"><b>👥 ${esc(T('agents'))}</b>${on.map(a => `<span>🟢 ${esc(safeName(a.name) || T('team'))} · ${S.convs.filter(x => x.asg === a.id && act(x)).length}</span>`).join('') || '<span class="note">—</span>'}</div></aside>
      ${S.toast ? `<div class="dktoast" role="status">🔔 ${esc(S.toast)}</div>` : ''}<main class="dkchat">${!c ? `<p class="note dkempty">${esc(T('pick'))}</p>` : `<header class="dkhead"><button class="dkback" data-dk="back" aria-label="${esc(T('back'))}">←</button><div class="dkwho"><b>${esc(c.name || who(c).name || '')}</b> <span class="dkapp a-${esc(appOf(c))}">${esc(app(c))}</span><span class="note">${esc((T('role') || {})[c.role] || '')}${c.ono ? ' · ' + noW() + ' ' + esc(c.ono) : ''} · <b class="dkst ${esc(c.st)}">${esc(stl(c))}</b></span><span class="dkresp">👤 ${esc(T('asgTo'))} : <b>${c.asg ? esc(safeName(c.aname) || T('team')) : esc(T('nobody'))}</b></span></div>
        <div class="dkacts">${ctx.call && ctx.canCall && ctx.canCall() && c.st !== 'closed' ? `<button class="dkcall" data-dk="call" aria-label="📞">📞</button>` : ''}<button class="dkinfo" data-dk="info">ℹ️ ${esc(T('info'))}</button>${c.asg !== ctx.uid() ? `<button class="pri" data-dk="take">${esc(c.asg ? T('takeBack') : T('take'))}</button>` : ''}<span class="dktr"><select id="dkasg" data-dk="assign" aria-label="${esc(T('assign'))}"><option value="">${esc(T('assign'))}</option>${ags.filter(a => a.id !== c.asg).map(a => `<option value="${esc(a.id)}" ${S.asgPick === a.id ? 'selected' : ''}>${a.on ? '🟢' : '⚪'} ${esc(a.name)}</option>`).join('')}</select><button data-dk="assign2" ${S.asgPick ? '' : 'disabled'}>↪ ${esc(T('transfer'))}</button></span>
        <label class="chk"><input type="checkbox" data-dk="urg" ${c.pri === 'h' ? 'checked' : ''}> ${esc(T('urgent'))}</label>${c.st === 'closed' || c.st === 'res' ? `<button data-dk="reopen">↺ ${esc(T('reopen'))}</button>` : `<button data-dk="res">✓ ${esc(T('resolve'))}</button><button data-dk="close">${esc(T('close'))}</button>`}</div></header>
        <div class="dkmsgs" id="dkmsgs" data-c="${esc(S.sel || '')}" aria-live="polite">${S.msgs.map(m => m.by === 'sys' ? `<div class="dksys">${esc(m.txt)}</div>` : `<div class="dkm ${m.by}"><small>${esc(m.by === 'a' ? safeName(m.aname) || T('team') : m.by === 'bot' ? '🤖' : c.name || '')} · ${esc(new Date(m.at).toLocaleString(ctx.lang() === 'ar' ? 'ar-SY' : ctx.lang(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}${m.by === 'a' && m.id !== 'tmp' ? ((c.rUt || 0) >= m.at ? ' · ✓✓ ' + esc(T('read')) : ' · ✓') : ''}</small>${attHtml(c, m)}${m.txt ? `<p dir="auto">${esc(m.txt)}</p>` : ''}</div>`).join('')}
        ${c.tU && Date.now() - c.tU < 6000 ? `<div class="dktyping">${esc(c.name || '')} ${esc(T('typing'))}</div>` : ''}</div>
        <div class="dkquick">${T('quick').map((q, i) => `<button data-dkq="${i}">${esc(q.slice(0, 34))}…</button>`).join('')}</div>
        <div class="dkfoot"><label class="dkbtn" aria-label="${esc(T('photo'))}">📎<input type="file" data-dk="file" hidden accept="image/*,application/pdf,.doc,.docx,.txt"></label><textarea id="dkin" rows="2" dir="auto" maxlength="2000" placeholder="${esc(T('reply'))}">${esc(keep)}</textarea><button class="pri" data-dk="send">${esc(T('send'))}</button></div>`}</main>
      <aside class="dkside">${c ? `<button class="dkback dkinfo-x" data-dk="info">← ${esc(T('back'))}</button>` + orderHtml() + `<section class="dkcard"><h4>🔒 ${esc(T('notes'))}</h4>${S.notes.map(n => `<p class="dknote"><small>${esc(n.bn || '')} · ${esc(new Date(n.at).toLocaleString())}</small>${esc(n.txt)}</p>`).join('')}<textarea id="dknote" rows="2" dir="auto" maxlength="1000">${esc(nkeep)}</textarea><button data-dk="note">${esc(T('noteAdd'))}</button></section>` : ''}</aside>`);
    // la carte du suivi GPS est gardée telle quelle d'un affichage à l'autre (pas de rechargement à chaque message)
    { const ph = root.querySelector('#dkmap'); if (keepMap && ph && map && map.el === keepMap) ph.replaceWith(keepMap); }
    { const l = root.querySelector('.dkconvs'); if (l) l.scrollTop = sc; }
    const b = root.querySelector('#dkmsgs'); if (b) b.scrollTop = bot ? b.scrollHeight : top0;
    if (foc && !typ) { const x = root.querySelector('#' + foc); if (x) { x.focus(); try { x.setSelectionRange(x.value.length, x.value.length); } catch (e) {} } }
    if (S.order) drawGps();
  }

  root.addEventListener('click', async e => {
    const f = e.target.closest('[data-dkf]'); if (f) { S.f = f.dataset.dkf; draw(); return; }
    const ap = e.target.closest('[data-dka]'); if (ap) { S.app = ap.dataset.dka; draw(); return; }
    const cv = e.target.closest('[data-dkc]'); if (cv) { select(cv.dataset.dkc); return; }
    const q = e.target.closest('[data-dkq]'); if (q) { const i = root.querySelector('#dkin'); if (i) { i.value = T('quick')[+q.dataset.dkq]; i.focus(); } return; }
    const b = e.target.closest('[data-dk]'); if (!b) return; const k = b.dataset.dk, c = conv();
    if (k === 'send') { const i = root.querySelector('#dkin'), v = i.value; i.value = ''; await send(v); }
    else if (k === 'take') await take(ctx.uid(), meName());
    else if (k === 'assign2' && c) { const sel = root.querySelector('#dkasg'); if (sel && sel.value) { const a = team().find(x => x.id === sel.value); S.asgPick = ''; await take(sel.value, a ? a.name : ''); } }
    else if (k === 'close' && c) { const now = Date.now(); await st().put('sup', c.id, { st: 'closed', upd: now, tA: 0 }, true); await st().put('sup/' + c.id + '/m', nid('m'), { by: 'sys', txt: T('closed'), at: now }); }
    else if (k === 'res' && c) { const now = Date.now(); await st().put('sup', c.id, { st: 'res', upd: now, tA: 0, asg: c.asg || ctx.uid(), aname: c.aname || meName() }, true); await st().put('sup/' + c.id + '/m', nid('m'), { by: 'sys', txt: T('resolvedMsg'), at: now }); }
    else if (k === 'reopen' && c) { const now = Date.now(); await st().put('sup', c.id, { st: 'open', upd: now, asg: c.asg || ctx.uid(), aname: c.aname || meName() }, true); await st().put('sup/' + c.id + '/m', nid('m'), { by: 'sys', txt: T('reopened')(meName()), at: now }); }
    else if (k === 'back') { selStops.forEach(f => { try { f(); } catch (x) {} }); selStops = []; S.sel = null; S.info = false; draw(); }
    else if (k === 'info') { S.info = !S.info; draw(); }
    else if (k === 'call' && c && ctx.call) ctx.call(c.id, c.name || '');
    else if (k === 'note' && c) { const i = root.querySelector('#dknote'), v = (i.value || '').trim(); if (!v) return; i.value = ''; await st().put('sup/' + c.id + '/notes', nid('n'), { by: ctx.uid(), bn: meName(), txt: v.slice(0, 1000), at: Date.now() }); }
  });
  root.addEventListener('change', async e => {
    const b = e.target.closest('[data-dk]'); if (!b) return; const k = b.dataset.dk, c = conv();
    if (k === 'avail') await st().put('agents', ctx.uid(), { name: meName(), on: b.checked, seen: Date.now() }, 'set');
    else if (k === 'urg' && c) await st().put('sup', c.id, { pri: b.checked ? 'h' : 'n', upd: Date.now() }, true);
    else if (k === 'assign') { S.asgPick = b.value; b.blur(); draw(); }
    else if (k === 'file' && b.files && b.files[0]) { await attach(b.files[0]); b.value = ''; }
  });
  root.addEventListener('focusout', e => { if (e.target.tagName === 'SELECT' && S.later) setTimeout(draw, 0); });
  // toucher « envoyer » ne retire pas le champ : le clavier du téléphone reste ouvert pour le message suivant
  for (const ev of ['pointerdown', 'mousedown']) root.addEventListener(ev, e => { if (e.target.closest('[data-dk="send"]')) e.preventDefault(); });
  root.addEventListener('keydown', e => { if (e.target.id === 'dkin' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); const v = e.target.value; e.target.value = ''; send(v); } });
  root.addEventListener('input', e => { if (e.target.id === 'dkq') { S.q = e.target.value; loadPh(); draw(); return; } if (e.target.id === 'dkin') { const c = conv(), now = Date.now(); if (c && now - lastTyping > 3000) { lastTyping = now; st().put('sup', c.id, { tA: now }, true).catch(() => {}); } } });
  // présence de l'employé (toutes les minutes) et rafraîchissement des indicateurs « écrit… »
  setInterval(() => { const me = (S.agents || []).find(a => a.id === ctx.uid()); if (me && me.on && !document.hidden) st().put('agents', ctx.uid(), { seen: Date.now() }, 'set').catch(() => {}); }, 60000);
  setInterval(() => { const c = conv(); if (c && c.tU && Date.now() - c.tU < 8000) draw(); }, 3000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.sel) markRead(); });
  try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {}); } catch (e) {}
  draw();
  // Speed Admin : ouvrir (ou retrouver) la conversation active d'un utilisateur, pour une commande donnée
  function openConv(uid, oid) { const c = S.convs.find(x => x.uid === uid && (!oid || x.oid === oid) && x.st !== 'closed'); if (c) { S.f = 'inbox'; select(c.id); return c.id; } return null; }
  return { draw, select, state: S, counts, openConv };
}
