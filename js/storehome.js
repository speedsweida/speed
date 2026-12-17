import { noW } from './num.js?v=__V__';
// Speed Store — accueil du commerçant, mode cuisine, centre de notifications, outils du catalogue, objectifs et badges.
// Aucune lecture Firebase en plus : tout est calculé sur les commandes et la fiche déjà chargées par l'appli.
// Préférences (objectif du jour, motivation, notifications) : gardées sur l'appareil (localStorage), jamais dans la base.
// Aucune récompense financière : les badges et records sont seulement affichés.
const S = {
  fr: { tNew: 'Nouvelles commandes', tPrep: 'En préparation', tRdy: 'Prêtes à remettre', recent: 'Commandes récentes', seeAll: 'Voir tout', noRecent: 'Aucune commande aujourd’hui pour le moment.', sw: 'Ouvrir ou fermer le restaurant', chip: { new: 'Nouvelle', cur: 'En préparation', rdy: 'Prête', out: 'Remise', can: 'Annulée' }, hi: ['Bonne nuit', 'Bonjour', 'Bon après-midi', 'Bonsoir'], open: 'Ouvert', closed: 'Fermé', busy: 'Très demandé', pending: 'En attente de validation',
    today: 'Aujourd’hui', vsY: d => d == null ? 'hier : —' : (d >= 0 ? '▲ ' : '▼ ') + Math.abs(d) + ' % vs hier', kOrders: 'Commandes', kSales: 'Ventes', kNet: 'Revenus nets', kNetS: c => `après commission Speed (${c} %)`,
    kPrep: 'En préparation', kDone: 'Terminées', kAvg: 'Préparation moyenne', min: 'min', chart: 'Commandes par heure', chartL: ['Aujourd’hui', 'Hier'],
    quick: 'Accès rapide', qOrders: 'Commandes', qKitchen: 'Mode cuisine', qMenu: 'Catalogue', qFin: 'Finances', qDlv: 'Demander un livreur', qOut: n => `${n} plat(s) en rupture`,
    goal: 'Objectif du jour', goalOf: (a, b) => `${a} / ${b} commandes`, goalEdit: 'Modifier l’objectif', goalDone: '🎉 Objectif atteint, bravo !', goalAsk: 'Objectif de commandes pour aujourd’hui :',
    rec: 'Records', recDay: 'Meilleure journée', recMonth: 'Meilleure journée du mois', total: 'Commandes servies', week: 'Cette semaine', weekVs: 'vs semaine dernière',
    badges: 'Badges', fun: 'Objectifs et badges', funOn: 'Afficher', funOff: 'Masquer',
    b: { first: ['🥇', 'Première commande'], c10: ['🔟', '10 commandes'], c100: ['💯', '100 commandes'], c500: ['🏆', '500 commandes'], fast: ['⚡', 'Préparation rapide (≤ 15 min)'], streak: ['🔥', '7 jours actifs d’affilée'], zero: ['✅', 'Aucun refus cette semaine'] },
    kit: 'Mode cuisine', kitX: 'Quitter', kitNew: 'Nouvelles', kitCur: 'En préparation', kitRdy: 'Prêtes', kitNone: 'Rien pour le moment', late: m => `En retard de ${m} min`, left: m => `${m} min restantes`, accept: 'Accepter', ready: 'Prête',
    nAll: 'Tout marquer comme lu', nDelAll: 'Supprimer toutes les notifications', nDelAsk: 'Supprimer toutes les notifications ? Les commandes et leur historique ne sont pas touchés.', nDel: 'Supprimer cette notification', nUnr: n => n ? `${n} non lue(s)` : 'Tout est lu', nCanP: n => `Commande n° ${n} annulée après remise au livreur`, nRej: n => `Commande n° ${n} refusée par le restaurant`, nKeep: 'Supprimer une notification ne supprime jamais la commande ni son historique.', nInv: 'Factures', notif: 'Notifications', nNone: 'Aucune notification', nNew: n => `Nouvelle commande n° ${n}`, nArr: n => `Le livreur est arrivé (n° ${n})`, nPick: n => `Commande n° ${n} remise au livreur`, nCan: n => `Commande n° ${n} annulée`,
    nAnn: 'Annonce Speed', nSet: 'Notifications facultatives', nKinds: { arr: 'Arrivée du livreur', pick: 'Commande remise', can: 'Annulations', ann: 'Annonces Speed', inv: 'Factures' },
    search: 'Rechercher un plat', dup: 'Dupliquer', copy: ' (copie)', price: 'Prix', save: 'OK', preview: 'Aperçu dans Speed Go', previewT: 'Votre menu tel que le voient les clients', close: 'Fermer', soldOut: 'Rupture', top: 'Plus vendus (30 jours)' },
  ar: { tNew: 'طلبات جديدة', tPrep: 'قيد التحضير', tRdy: 'جاهزة للتسليم', recent: 'الطلبات الأخيرة', seeAll: 'عرض الكل', noRecent: 'لا طلبات اليوم حتى الآن.', sw: 'فتح المطعم أو إغلاقه', chip: { new: 'جديد', cur: 'قيد التحضير', rdy: 'جاهزة', out: 'تم التسليم', can: 'ملغاة' }, hi: ['تصبح على خير', 'صباح الخير', 'نهارك سعيد', 'مساء الخير'], open: 'مفتوح', closed: 'مغلق', busy: 'ضغط طلبات', pending: 'بانتظار الموافقة',
    today: 'اليوم', vsY: d => d == null ? 'أمس: —' : (d >= 0 ? '▲ ' : '▼ ') + Math.abs(d) + ' % مقارنة بأمس', kOrders: 'الطلبات', kSales: 'المبيعات', kNet: 'صافي الدخل', kNetS: c => `بعد عمولة Speed (${c} %)`,
    kPrep: 'قيد التحضير', kDone: 'المنجزة', kAvg: 'متوسط التحضير', min: 'د', chart: 'الطلبات حسب الساعة', chartL: ['اليوم', 'أمس'],
    quick: 'وصول سريع', qOrders: 'الطلبات', qKitchen: 'وضع المطبخ', qMenu: 'القائمة', qFin: 'المالية', qDlv: 'اطلب سائق', qOut: n => `${n} طبق نفد`,
    goal: 'هدف اليوم', goalOf: (a, b) => `${a} / ${b} طلب`, goalEdit: 'تعديل الهدف', goalDone: '🎉 حققت هدف اليوم، برافو!', goalAsk: 'عدد الطلبات المستهدف لليوم:',
    rec: 'الأرقام القياسية', recDay: 'أفضل يوم', recMonth: 'أفضل يوم هذا الشهر', total: 'الطلبات المنجزة', week: 'هذا الأسبوع', weekVs: 'مقارنة بالأسبوع الماضي',
    badges: 'الأوسمة', fun: 'الأهداف والأوسمة', funOn: 'إظهار', funOff: 'إخفاء',
    b: { first: ['🥇', 'أول طلب'], c10: ['🔟', '10 طلبات'], c100: ['💯', '100 طلب'], c500: ['🏆', '500 طلب'], fast: ['⚡', 'تحضير سريع (≤ 15 د)'], streak: ['🔥', '7 أيام عمل متتالية'], zero: ['✅', 'بلا رفض هذا الأسبوع'] },
    kit: 'وضع المطبخ', kitX: 'خروج', kitNew: 'جديدة', kitCur: 'قيد التحضير', kitRdy: 'جاهزة', kitNone: 'لا شيء حالياً', late: m => `متأخر ${m} د`, left: m => `باقي ${m} د`, accept: 'قبول', ready: 'جاهز',
    nAll: 'تعليم الكل كمقروء', nDelAll: 'حذف كل الإشعارات', nDelAsk: 'حذف كل الإشعارات؟ الطلبات وسجلّها لا تتأثر.', nDel: 'حذف هذا الإشعار', nUnr: n => n ? `${n} غير مقروء` : 'كل شيء مقروء', nCanP: n => `أُلغي الطلب رقم ${n} بعد تسليمه للسائق`, nRej: n => `رفض المطعم الطلب رقم ${n}`, nKeep: 'حذف الإشعار لا يحذف الطلب ولا سجلّه أبداً.', nInv: 'الفواتير', notif: 'الإشعارات', nNone: 'لا إشعارات', nNew: n => `طلب جديد رقم ${n}`, nArr: n => `وصل السائق (رقم ${n})`, nPick: n => `تم تسليم الطلب رقم ${n} للسائق`, nCan: n => `أُلغي الطلب رقم ${n}`,
    nAnn: 'إعلان من Speed', nSet: 'إشعارات اختيارية', nKinds: { arr: 'وصول السائق', pick: 'تسليم الطلب', can: 'الإلغاءات', ann: 'إعلانات Speed', inv: 'الفواتير' },
    search: 'ابحث عن طبق', dup: 'نسخ', copy: ' (نسخة)', price: 'السعر', save: 'تم', preview: 'معاينة في Speed Go', previewT: 'قائمتك كما يراها الزبائن', close: 'إغلاق', soldOut: 'نفد', top: 'الأكثر مبيعاً (30 يوماً)' },
  en: { tNew: 'New orders', tPrep: 'Preparing', tRdy: 'Ready for pickup', recent: 'Recent orders', seeAll: 'See all', noRecent: 'No orders yet today.', sw: 'Open or close the restaurant', chip: { new: 'New', cur: 'Preparing', rdy: 'Ready', out: 'Handed over', can: 'Cancelled' }, hi: ['Good night', 'Good morning', 'Good afternoon', 'Good evening'], open: 'Open', closed: 'Closed', busy: 'Busy', pending: 'Awaiting approval',
    today: 'Today', vsY: d => d == null ? 'yesterday: —' : (d >= 0 ? '▲ ' : '▼ ') + Math.abs(d) + ' % vs yesterday', kOrders: 'Orders', kSales: 'Sales', kNet: 'Net revenue', kNetS: c => `after Speed commission (${c} %)`,
    kPrep: 'Preparing', kDone: 'Completed', kAvg: 'Avg. preparation', min: 'min', chart: 'Orders by hour', chartL: ['Today', 'Yesterday'],
    quick: 'Quick access', qOrders: 'Orders', qKitchen: 'Kitchen mode', qMenu: 'Catalogue', qFin: 'Finances', qDlv: 'Request a courier', qOut: n => `${n} dish(es) sold out`,
    goal: 'Today’s goal', goalOf: (a, b) => `${a} / ${b} orders`, goalEdit: 'Edit goal', goalDone: '🎉 Goal reached, well done!', goalAsk: 'Order goal for today:',
    rec: 'Records', recDay: 'Best day', recMonth: 'Best day this month', total: 'Orders served', week: 'This week', weekVs: 'vs last week',
    badges: 'Badges', fun: 'Goals & badges', funOn: 'Show', funOff: 'Hide',
    b: { first: ['🥇', 'First order'], c10: ['🔟', '10 orders'], c100: ['💯', '100 orders'], c500: ['🏆', '500 orders'], fast: ['⚡', 'Fast preparation (≤ 15 min)'], streak: ['🔥', '7 active days in a row'], zero: ['✅', 'No rejection this week'] },
    kit: 'Kitchen mode', kitX: 'Exit', kitNew: 'New', kitCur: 'Preparing', kitRdy: 'Ready', kitNone: 'Nothing right now', late: m => `${m} min late`, left: m => `${m} min left`, accept: 'Accept', ready: 'Ready',
    nAll: 'Mark all as read', nDelAll: 'Delete all notifications', nDelAsk: 'Delete all notifications? Orders and their history are not affected.', nDel: 'Delete this notification', nUnr: n => n ? `${n} unread` : 'All read', nCanP: n => `Order #${n} cancelled after hand-over to the courier`, nRej: n => `Order #${n} refused by the restaurant`, nKeep: 'Deleting a notification never deletes the order or its history.', nInv: 'Invoices', notif: 'Notifications', nNone: 'No notifications', nNew: n => `New order #${n}`, nArr: n => `Courier arrived (#${n})`, nPick: n => `Order #${n} handed to the courier`, nCan: n => `Order #${n} cancelled`,
    nAnn: 'Speed announcement', nSet: 'Optional notifications', nKinds: { arr: 'Courier arrival', pick: 'Order handed over', can: 'Cancellations', ann: 'Speed announcements', inv: 'Invoices' },
    search: 'Search a dish', dup: 'Duplicate', copy: ' (copy)', price: 'Price', save: 'OK', preview: 'Preview in Speed Go', previewT: 'Your menu as customers see it', close: 'Close', soldOut: 'Sold out', top: 'Best sellers (30 days)' } };
const LS = { get: (k, d) => { try { const v = localStorage.getItem('speed-store-' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem('speed-store-' + k, JSON.stringify(v)); } catch (e) {} } };
const DAY = 864e5, dayKey = t => { const d = new Date(t); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
const SVI = {"bag": '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M5 8h14l-1 12H6z"/><path d="M9 8a3 3 0 0 1 6 0"/></svg>', "chef": '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M7 14h10v5H7z"/><path d="M7 14a4 4 0 1 1 2-7.5 4 4 0 0 1 6 0A4 4 0 1 1 17 14"/></svg>', "box": '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 4v10l-8 4-8-4V7z"/><path d="M4 7l8 4 8-4M12 11v10"/></svg>', "ok": '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>', "x": '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'};
const reduceMotion = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

export function initStoreHome(ctx) {
  const L = () => S[ctx.lang()] || S.fr, esc = ctx.esc, eur = ctx.eur;
  const served = o => o.status >= 0 && ['accepted', 'ready', 'picked'].includes(o.rstatus);
  const mine = () => ctx.orders().filter(o => o.rid === ctx.rid());
  let kitOpen = false, notifOpen = false, lastSeen = LS.get('nseen', 0), confetti = LS.get('confetti', '');

  // ---------- chiffres ----------
  function stats(list) {
    const now = Date.now(), t0 = new Date(); t0.setHours(0, 0, 0, 0); const T0 = t0.getTime(), Y0 = T0 - DAY;
    const td = list.filter(o => (o.createdAt || 0) >= T0 && served(o)), yd = list.filter(o => (o.createdAt || 0) >= Y0 && (o.createdAt || 0) < T0 && served(o));
    const sum = L2 => L2.reduce((a, o) => a + (+o.sub || 0), 0), comm = ctx.rcomm(), pct = (a, b) => b ? Math.round((a - b) / b * 100) : null;
    const real = L2 => L2.filter(o => o.ts && o.ts.rdy && o.prepAt).map(o => (o.ts.rdy - o.prepAt) / 6e4).filter(m => m > 0 && m < 120);
    const prepT = real(td).length ? real(td) : td.filter(o => o.prep).map(o => +o.prep), avg = prepT.length ? Math.round(prepT.reduce((a, b) => a + b, 0) / prepT.length) : null;
    const byDay = {}; list.filter(served).forEach(o => { const k = dayKey(o.createdAt || 0); byDay[k] = byDay[k] || { n: 0, s: 0, t: o.createdAt }; byDay[k].n++; byDay[k].s += +o.sub || 0; });
    const days = Object.values(byDay), best = days.reduce((a, d) => !a || d.s > a.s ? d : a, null), m0 = new Date(); m0.setDate(1); m0.setHours(0, 0, 0, 0);
    const bestM = days.filter(d => d.t >= m0.getTime()).reduce((a, d) => !a || d.s > a.s ? d : a, null);
    const w0 = T0 - ((t0.getDay() + 6) % 7) * DAY, wk = list.filter(o => (o.createdAt || 0) >= w0 && served(o)), lw = list.filter(o => (o.createdAt || 0) >= w0 - 7 * DAY && (o.createdAt || 0) < w0 && served(o));
    let streak = 0; for (let i = 0; i < 60; i++) { if (byDay[dayKey(T0 - i * DAY)]) streak++; else if (i) break; }
    const hrs = (from, to) => Array.from({ length: 24 }, (_, h) => list.filter(o => served(o) && (o.createdAt || 0) >= from && (o.createdAt || 0) < to && new Date(o.createdAt).getHours() === h).length);
    return { td, yd, sales: sum(td), ysales: sum(yd), net: td.reduce((a, o) => a + (+o.sub || 0) * (1 - ctx.rcommOf(o) / 100), 0), comm, dOrders: pct(td.length, yd.length), dSales: pct(sum(td), sum(yd)), avg,
      prep: list.filter(o => o.rstatus === 'accepted' && o.status >= 0 && o.status < 2).length, done: list.filter(o => (o.createdAt || 0) >= T0 && (o.status >= 2 || o.rstatus === 'picked')).length,
      hT: hrs(T0, now + 1), hY: hrs(Y0, T0), best, bestM, total: list.filter(o => served(o) && o.status === 3).length, streak, week: { n: wk.length, s: sum(wk), dn: pct(wk.length, lw.length), ds: pct(sum(wk), sum(lw)) },
      rejWeek: list.filter(o => (o.createdAt || 0) >= w0 && o.rstatus === 'rejected').length };
  }
  const delta = d => `<small class="sh-d ${d == null ? '' : d >= 0 ? 'up' : 'down'}">${esc(L().vsY(d))}</small>`;
  // graphique : barres par heure, aujourd'hui et hier (SVG léger, sans bibliothèque)
  function chart(a, b) {
    const mx = Math.max(1, ...a, ...b), W = 480, H = 120, bw = W / 24;
    const bars = (v, cls, off) => v.map((n, h) => n ? `<rect class="${cls}" x="${(h * bw + off).toFixed(1)}" y="${(H - n / mx * (H - 6)).toFixed(1)}" width="${(bw / 2 - 1).toFixed(1)}" height="${(n / mx * (H - 6)).toFixed(1)}" rx="2"><title>${h} h : ${n}</title></rect>` : '').join('');
    return `<svg class="sh-chart" viewBox="0 0 ${W} ${H + 16}" role="img" aria-label="${esc(L().chart)}" preserveAspectRatio="none">${bars(b, 'y', bw / 2)}${bars(a, 't', 1)}${[0, 6, 12, 18, 23].map(h => `<text x="${h * bw + 2}" y="${H + 13}">${h}h</text>`).join('')}</svg>
      <div class="sh-leg"><span><i class="t"></i>${esc(L().chartL[0])}</span><span><i class="y"></i>${esc(L().chartL[1])}</span></div>`;
  }
  function badges(s, list) {
    const B = L().b, n = s.total, out = [];
    if (n >= 1) out.push('first'); if (n >= 10) out.push('c10'); if (n >= 100) out.push('c100'); if (n >= 500) out.push('c500');
    if (s.avg != null && s.avg <= 15 && s.td.length >= 3) out.push('fast'); if (s.streak >= 7) out.push('streak'); if (s.week.n >= 5 && !s.rejWeek) out.push('zero');
    return out.map(k => `<span class="sh-badge" title="${esc(B[k][1])}"><b>${B[k][0]}</b><small>${esc(B[k][1])}</small></span>`).join('');
  }

  // ---------- accueil ----------
  function home() {
    const el = document.getElementById('rhome'); if (!el) return;
    const list = mine(), s = stats(list), T = L(), r = ctx.resto() || {}, h = new Date().getHours(), hi = T.hi[h < 5 ? 0 : h < 12 ? 1 : h < 18 ? 2 : 3];
    const st = ctx.status() !== 'approved' ? ['pending', T.pending] : !r.open ? ['closed', T.closed] : r.busy && r.busy.until > Date.now() ? ['busy', T.busy] : ['open', T.open];
    const goal = LS.get('goal', 20), fun = LS.get('fun', true), pr = Math.min(100, Math.round(s.td.length / Math.max(1, goal) * 100)), out = (r.menu || []).filter(m => m.av === false).length, nw = list.filter(o => o.rstatus === 'new' && o.status === 0).length;
    const k = (ic, lab, val, sub) => `<div class="sh-k"><span class="sh-ki">${ic}</span><span class="sh-kl">${esc(lab)}</span><b>${esc(val)}</b>${sub || ''}</div>`;
    // haut de l'accueil (la carte du restaurant, ouvrir / fermer et la cloche restent dans l'en-tête de Speed Store) : 3 compteurs, commandes récentes, demander un livreur
    const T0 = new Date().setHours(0, 0, 0, 0), live = o => o.status >= 0 && o.status < 2;
    const cN = list.filter(o => o.rstatus === 'new' && o.status === 0).length, cP = list.filter(o => o.rstatus === 'accepted' && live(o)).length, cR = list.filter(o => o.rstatus === 'ready' && live(o)).length;
    const chipOf = o => o.status < 0 || o.rstatus === 'rejected' ? 'can' : o.rstatus === 'new' ? 'new' : o.rstatus === 'accepted' && live(o) ? 'cur' : o.rstatus === 'ready' && live(o) ? 'rdy' : 'out';
    const recent = list.filter(o => (o.createdAt || 0) >= T0).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 3);
    const ico = { new: SVI.bag, cur: SVI.chef, rdy: SVI.box, out: SVI.ok, can: SVI.x }, rf = { new: 'new', cur: 'cur', rdy: 'wait', out: 'done', can: 'done' };
    const tile = (cls, ic, lab, n, f) => `<button class="sh-t ${cls}" data-sh="of" data-shf="${f}"><span class="sh-ti" aria-hidden="true">${ic}</span><span class="sh-tl">${esc(lab)}</span><b>${n}</b></button>`;
    const html = `<section class="sh-tiles">${tile('n', SVI.bag, T.tNew, cN, 'new')}${tile('p', SVI.chef, T.tPrep, cP, 'cur')}${tile('r', SVI.box, T.tRdy, cR, 'wait')}</section>
      <section class="sh-card sh-recent"><header><h3>${esc(T.recent)}</h3><button class="sh-link" data-sh="orders">${esc(T.seeAll)}</button></header>
        ${recent.length ? recent.map(o => { const c = chipOf(o); return `<button class="sh-ro" data-sh="of" data-shf="${rf[c]}"><span class="sh-roi ${c}" aria-hidden="true">${ico[c]}</span><span class="sh-ron"><b>#${esc(String(o.no || o.id.slice(-4)))}</b><small>${esc(new Date(o.createdAt || 0).toLocaleTimeString(ctx.loc(), { hour: '2-digit', minute: '2-digit' }))}</small></span><span class="sh-chip ${c}">${esc(T.chip[c])}</span><span class="sh-rop">${esc(eur(+o.sub || 0))}</span><span class="sh-chev" aria-hidden="true">›</span></button>`; }).join('') : `<p class="note">${esc(T.noRecent)}</p>`}</section>
      ${document.querySelector('[data-a="rd-open"]') ? `<button class="pri sh-dlv" data-sh="dlv">＋ ${esc(T.qDlv)}</button>` : ''}
      <section class="sh-kpis">${k('🧾', T.kOrders, String(s.td.length), delta(s.dOrders))}${k('💵', T.kSales, eur(s.sales), delta(s.dSales))}${k('💰', T.kNet, eur(s.net), `<small class="sh-d">${esc(T.kNetS(s.comm))}</small>`)}
        ${k('👨‍🍳', T.kPrep, String(s.prep))}${k('✅', T.kDone, String(s.done))}${k('⏱️', T.kAvg, s.avg != null ? s.avg + ' ' + T.min : '—')}</section>
      <section class="sh-quick" aria-label="${esc(T.quick)}"><button data-sh="orders" class="${nw ? 'hot' : ''}">🧾 <span>${esc(T.qOrders)}</span>${nw ? `<em>${nw}</em>` : ''}</button><button data-sh="kitchen">👨‍🍳 <span>${esc(T.qKitchen)}</span></button>
        <button data-sh="menu">🍽️ <span>${esc(T.qMenu)}</span>${out ? `<em class="warn" title="${esc(T.qOut(out))}">${out}</em>` : ''}</button><button data-sh="fin">💳 <span>${esc(T.qFin)}</span></button>${document.querySelector('[data-a="rd-open"]') ? `<button data-sh="dlv">🛵 <span>${esc(T.qDlv)}</span></button>` : ''}</section>
      <section class="sh-card"><h3>${esc(T.chart)}</h3>${chart(s.hT, s.hY)}</section>
      <section class="sh-card sh-fun"><header><h3>${esc(T.fun)}</h3><button class="sh-tog" data-sh="fun" aria-pressed="${fun}">${esc(fun ? T.funOff : T.funOn)}</button></header>${fun ? `
        <div class="sh-goal"><div><b>${esc(T.goal)}</b><span>${esc(T.goalOf(s.td.length, goal))}</span></div><div class="sh-bar" role="progressbar" aria-valuenow="${pr}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pr}%"></i></div>
          ${pr >= 100 ? `<p class="sh-ok">${esc(T.goalDone)}</p>` : ''}<button class="sh-link" data-sh="goal">✏️ ${esc(T.goalEdit)}</button></div>
        <div class="sh-recs"><div><span>${esc(T.recDay)}</span><b>${s.best ? eur(s.best.s) : '—'}</b><small>${s.best ? esc(new Date(s.best.t).toLocaleDateString(ctx.loc())) : ''}</small></div>
          <div><span>${esc(T.recMonth)}</span><b>${s.bestM ? eur(s.bestM.s) : '—'}</b><small>${s.bestM ? esc(new Date(s.bestM.t).toLocaleDateString(ctx.loc())) : ''}</small></div>
          <div><span>${esc(T.total)}</span><b>${s.total}</b></div><div><span>${esc(T.week)}</span><b>${s.week.n} · ${eur(s.week.s)}</b><small class="sh-d ${s.week.ds == null ? '' : s.week.ds >= 0 ? 'up' : 'down'}">${s.week.ds == null ? '' : (s.week.ds >= 0 ? '▲ ' : '▼ ') + Math.abs(s.week.ds) + ' % ' + esc(T.weekVs)}</small></div></div>
        <div class="sh-badges" aria-label="${esc(T.badges)}">${badges(s, list)}</div>` : ''}</section>`;
    if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
    // félicitations (une fois par jour, seulement si l'objectif vient d'être atteint ; désactivées avec la motivation ou « réduire les animations »)
    const dk = dayKey(Date.now()); if (fun && pr >= 100 && confetti !== dk) { confetti = dk; LS.set('confetti', dk); celebrate(); }
  }
  function celebrate() {
    if (reduceMotion()) return; const c = document.createElement('div'); c.className = 'sh-conf'; c.setAttribute('aria-hidden', 'true');
    c.innerHTML = Array.from({ length: 28 }, (_, i) => `<i style="--x:${Math.round(Math.random() * 100)}vw;--d:${(0.6 + Math.random() * 0.9).toFixed(2)}s;--c:${['#00c2ff', '#16a34a', '#f59e0b', '#ef4444', '#a855f7'][i % 5]}"></i>`).join('');
    document.body.appendChild(c); setTimeout(() => c.remove(), 2200);
  }

  // ---------- mode cuisine (plein écran, gros boutons ; réutilise les mêmes actions que les cartes de commande) ----------
  function kitchen() {
    let el = document.getElementById('rkit'); if (!kitOpen) { if (el) el.hidden = true; document.documentElement.classList.remove('sh-kitopen'); return; }
    if (!el) { el = document.createElement('div'); el.id = 'rkit'; el.className = 'sh-kit'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); document.body.appendChild(el); }
    el.hidden = false; document.documentElement.classList.add('sh-kitopen');
    const T = L(), list = mine(), now = Date.now(), nw = list.filter(o => o.rstatus === 'new' && o.status === 0), cu = list.filter(o => o.rstatus === 'accepted' && o.status >= 0 && o.status < 2), rd = list.filter(o => o.rstatus === 'ready' && o.status >= 0 && o.status < 2);
    const items = o => `<ul>${(o.items || []).map(i => `<li><b>${esc(String(i.q || 1))}×</b> ${esc(i.n || '')}${(i.o || i.opts) ? ` <small>${esc([].concat(i.o || i.opts).join(', '))}</small>` : ''}</li>`).join('')}</ul>${o.rnote ? `<p class="sh-alg">⚠️ ${esc(o.rnote)}</p>` : ''}`;
    const clock = o => { if (!o.prepAt || !o.prep) return ''; const left = Math.round((o.prepAt + o.prep * 6e4 - now) / 6e4); return `<span class="sh-clock ${left < 0 ? 'late' : left <= 3 ? 'soon' : ''}">${esc(left < 0 ? T.late(-left) : T.left(left))}</span>`; };
    const card = (o, act) => `<article class="sh-kc"><header><b>${noW()} ${esc(o.no ?? '')}</b>${clock(o)}</header>${items(o)}${act}</article>`;
    const col = (title, L2, act, cls) => `<section class="sh-kcol ${cls}"><h3>${esc(title)} <em>${L2.length}</em></h3>${L2.length ? L2.map(o => card(o, act(o))).join('') : `<p class="sh-none">${esc(T.kitNone)}</p>`}</section>`;
    const html = `<header class="sh-kh"><b>👨‍🍳 ${esc(T.kit)}</b><span>${esc(new Date().toLocaleTimeString(ctx.loc(), { hour: '2-digit', minute: '2-digit' }))}</span><button data-sh="kitx">✕ ${esc(T.kitX)}</button></header>
      <div class="sh-kgrid">${col(T.kitNew, nw, o => `<div class="sh-kacts">${[10, 15, 20, 30].map(m => `<button class="pri" data-a="racc" data-id="${esc(o.id)}" data-m="${m}">${esc(T.accept)} · ${m} ${esc(T.min)}</button>`).join('')}</div>`, 'n')}
        ${col(T.kitCur, cu, o => `<button class="sh-big ok" data-a="rready" data-id="${esc(o.id)}">✅ ${esc(T.ready)}</button>`, 'c')}${col(T.kitRdy, rd, o => o.pname ? `<p class="sh-drv">🛵 ${esc(o.pname)}</p>` : '', 'r')}</div>`;
    if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
  }

  // ---------- centre de notifications (à partir des commandes déjà chargées : aucune lecture en plus) ----------
  const nPrefs = () => ({ arr: true, pick: true, can: true, ann: true, inv: true, ...LS.get('npref', {}) });
  // Une notification = un événement réel, avec une clé unique (commande + type) : jamais de doublon.
  // État final d'abord : une commande annulée ne montre plus « remise au livreur » ni « livreur arrivé » après l'annulation,
  // et un refus du restaurant n'est pas présenté comme une annulation du client.
  // Lu / supprimé : gardé sur cet appareil seulement (localStorage) ; les commandes et leur historique ne sont jamais touchés.
  let gone = LS.get('ngone', {}), readK = LS.get('nread', {}), clearedAt = LS.get('nclear', 0);
  function events() {
    const T = L(), P = nPrefs(), E = new Map(), since = Date.now() - 2 * DAY, add = (id, at, k, txt) => { if (at && at > since && !E.has(id)) E.set(id, { id, at, k, txt }); };
    mine().forEach(o => { const n = o.no ?? o.id.slice(0, 4), ts = o.ts || {}, cx = o.status === -1, cxAt = ts.cx || 0;
      add(o.id + ':new', o.createdAt, 'new', T.nNew(n));
      const pkAt = ts.pk || (o.rstatus === 'picked' ? o.doneAt || 0 : 0);
      if (cx) {
        const rej = o.rstatus === 'rejected', afterPick = !!pkAt && (!cxAt || pkAt < cxAt);
        if (P.arr && ts.arr && (!cxAt || ts.arr < cxAt)) add(o.id + ':arr', ts.arr, 'arr', T.nArr(n));
        if (P.can) add(o.id + ':can', cxAt || Math.max(o.createdAt || 0, ts.arr || 0, pkAt) + 1, rej ? 'rej' : 'can', rej ? T.nRej(n) : afterPick ? T.nCanP(n) : T.nCan(n));
        return;
      }
      if (P.arr && ts.arr) add(o.id + ':arr', ts.arr, 'arr', T.nArr(n));
      if (P.pick && pkAt && ['picked'].includes(o.rstatus)) add(o.id + ':pick', pkAt, 'pick', T.nPick(n)); });
    const a = ctx.announce(); if (P.ann && a && a.on && a.txt) add('ann:' + (+a.at || 0), +a.at || 0, 'ann', T.nAnn + ' : ' + a.txt);
    if (P.inv && ctx.extra) (ctx.extra() || []).forEach(x => { if (x.at > since - 12 * DAY) E.set(x.id, x); });
    return [...E.values()].filter(x => x.at && x.at > clearedAt && !gone[x.id]).sort((x, y) => y.at - x.at).slice(0, 40);
  }
  const unread = x => x.at > lastSeen && !readK[x.id];
  function prune() { const lim = Date.now() - 20 * DAY; for (const D of [gone, readK]) for (const k in D) if (D[k] < lim) delete D[k]; LS.set('ngone', gone); LS.set('nread', readK); }
  function bell() {
    const op = document.getElementById('ropen'); if (!op) return;
    let b = document.getElementById('rbell'); if (!b) { b = document.createElement('button'); b.id = 'rbell'; b.className = 'sh-bell'; b.dataset.sh = 'bell'; op.before(b); }
    const E = events(), n = E.filter(unread).length, T = L();
    b.setAttribute('aria-label', T.notif + (n ? ' · ' + T.nUnr(n) : '')); b.innerHTML = `🔔${n ? `<em>${n > 99 ? '99+' : n}</em>` : ''}`;
    let p = document.getElementById('rnotif'); if (!notifOpen) { if (p) p.hidden = true; return; }
    if (!p) { p = document.createElement('div'); p.id = 'rnotif'; p.className = 'sh-np'; p.setAttribute('role', 'dialog'); document.body.appendChild(p); }
    p.hidden = false; const P = nPrefs(), ic = { new: '🧾', arr: '🛵', pick: '📦', can: '❌', rej: '🚫', ann: '📣', inv: '📄', invp: '✅' };
    const when = at => { const d = new Date(at), same = new Date().toDateString() === d.toDateString(); return d.toLocaleString(ctx.loc(), same ? { hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); };
    p.innerHTML = `<header><div><b>${esc(T.notif)}</b><small class="sh-nc ${n ? 'on' : ''}">${esc(T.nUnr(n))}</small></div><button data-sh="bell" aria-label="${esc(T.close)}">✕</button></header>
      ${E.length ? `<div class="sh-nact"><button data-sh="nall" ${n ? '' : 'disabled'}>✓ ${esc(T.nAll)}</button><button data-sh="ndelall" class="dang">🗑️ ${esc(T.nDelAll)}</button></div>
      <ul>${E.map(x => `<li class="k-${x.k} ${unread(x) ? 'unr' : ''}" data-sh="nread" data-nid="${esc(x.id)}"><span class="sh-ni">${ic[x.k] || '🔔'}</span><div><b>${esc(x.txt)}</b><small>${esc(when(x.at))}</small></div>
        <button class="sh-ndel" data-sh="ndel" data-nid="${esc(x.id)}" aria-label="${esc(T.nDel)}" title="${esc(T.nDel)}">🗑️</button></li>`).join('')}</ul>` : `<p class="sh-none">${esc(T.nNone)}</p>`}
      <p class="sh-nkeep">${esc(T.nKeep)}</p>
      <details><summary>⚙️ ${esc(T.nSet)}</summary>${Object.entries(T.nKinds).map(([k, l]) => `<label class="chk"><input type="checkbox" data-shn="${k}" ${P[k] ? 'checked' : ''}> ${esc(l)}</label>`).join('')}</details>`;
  }

  // ---------- catalogue : recherche, prix rapide, duplication, aperçu ----------
  function catalogue() {
    const pane = document.getElementById('r-menu'), list = document.getElementById('rmenu'); if (!pane || !list) return; const T = L();
    let bar = document.getElementById('rmtools');
    if (!bar) { bar = document.createElement('div'); bar.id = 'rmtools'; bar.className = 'sh-mtools'; list.parentNode.insertBefore(bar, list); }
    if (bar.dataset.l !== ctx.lang()) { bar.dataset.l = ctx.lang(); bar.innerHTML = `<input type="search" id="rmq" placeholder="🔎 ${esc(T.search)}" aria-label="${esc(T.search)}"><button data-sh="preview">👁️ ${esc(T.preview)}</button>`; }
    const q = ((document.getElementById('rmq') || {}).value || '').trim().toLowerCase(), menu = (ctx.resto() || {}).menu || [];
    list.querySelectorAll('.mi').forEach(c => {
      const id = (c.querySelector('[data-a="mav"]') || {}).dataset?.id, m = menu.find(x => x.id === id) || (ctx.rmenu() || []).find(x => x.id === id); if (!m) return;
      c.hidden = !!q && !(m.n || '').toLowerCase().includes(q) && !(m.cat || '').toLowerCase().includes(q);
      if (!c.querySelector('.sh-mi')) { const d = document.createElement('div'); d.className = 'sh-mi';
        d.innerHTML = `<label><span>${esc(T.price)}</span><input type="number" min="0" step="any" inputmode="decimal" data-shp="${esc(id)}" value="${esc(String(Math.round(ctx.toLocal(m.p) * 100) / 100))}"></label><button data-sh="pset" data-id="${esc(id)}">${esc(T.save)}</button><button data-sh="dup" data-id="${esc(id)}" title="${esc(T.dup)}">⧉ ${esc(T.dup)}</button>`;
        const span = c.querySelector(':scope > span'); (span || c).after(d); }
    });
  }
  function preview() {
    const T = L(), r = ctx.resto() || {}, menu = (ctx.rmenu() || []).filter(m => m.av !== false); let p = document.getElementById('rprev');
    if (!p) { p = document.createElement('div'); p.id = 'rprev'; p.className = 'sosm'; document.body.appendChild(p); }
    p.hidden = false; p.innerHTML = `<div class="sosp sh-prev"><header><b>${esc(T.previewT)}</b><button data-sh="prevx">✕ ${esc(T.close)}</button></header><div class="sh-phone"><h3>${esc(r.name || '')}</h3>${menu.map(m => `<div class="mitem">${ctx.mImg(m)}<div><b>${esc(m.n)}</b><span class="mp">${esc(eur(m.p))}</span></div></div>`).join('')}</div></div>`;
  }

  // ---------- actions ----------
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-sh]'); if (!b) return; const a = b.dataset.sh, T = L();
    if (a === 'of') { ctx.go('r-orders'); const f = b.dataset.shf; setTimeout(() => { const x = document.querySelector(`#rseg [data-rf="${f}"]`); if (x) x.click(); }, 50); return; }
    if (a === 'orders') ctx.go('r-orders'); else if (a === 'menu') ctx.go('r-menu'); else if (a === 'fin') ctx.go('r-fin');
    else if (a === 'dlv') { ctx.go('r-orders'); setTimeout(() => { const d = document.querySelector('[data-a="rd-open"]'); if (d) d.click(); }, 50); }
    else if (a === 'kitchen') { kitOpen = true; kitchen(); try { document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {}); } catch (x) {} }
    else if (a === 'kitx') { kitOpen = false; kitchen(); try { document.fullscreenElement && document.exitFullscreen(); } catch (x) {} }
    else if (a === 'fun') { LS.set('fun', !LS.get('fun', true)); home(); }
    else if (a === 'goal') { const v = prompt(T.goalAsk, String(LS.get('goal', 20))); if (v != null && +v > 0) { LS.set('goal', Math.min(999, Math.round(+v))); home(); } }
    else if (a === 'bell') { notifOpen = !notifOpen; bell(); }
    else if (a === 'nall') { lastSeen = Date.now(); LS.set('nseen', lastSeen); readK = {}; LS.set('nread', readK); bell(); }
    else if (a === 'nread') { if (e.target.closest('[data-sh="ndel"]')) return; readK[b.dataset.nid] = Date.now(); prune(); bell(); }
    else if (a === 'ndel') { e.stopPropagation(); gone[b.dataset.nid] = Date.now(); prune(); bell(); }
    else if (a === 'ndelall') { if (!confirm(T.nDelAsk)) return; clearedAt = Date.now(); LS.set('nclear', clearedAt); gone = {}; readK = {}; prune(); bell(); }
    else if (a === 'preview') preview(); else if (a === 'prevx') { const p = document.getElementById('rprev'); if (p) p.hidden = true; }
    else if (a === 'pset') { const i = document.querySelector(`[data-shp="${CSS.escape(b.dataset.id)}"]`); if (i && +i.value > 0) ctx.setPrice(b.dataset.id, +i.value); }
    else if (a === 'dup') ctx.dupItem(b.dataset.id, T.copy);
  });
  document.addEventListener('change', e => { const i = e.target.closest('[data-shn]'); if (i) { const P = nPrefs(); P[i.dataset.shn] = i.checked; LS.set('npref', P); bell(); } });
  document.addEventListener('input', e => { if (e.target.id === 'rmq') catalogue(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && kitOpen) { kitOpen = false; kitchen(); } });
  setInterval(() => { if (kitOpen) kitchen(); }, 30000);   // compte à rebours (sans lecture)

  return { render() { if (ctx.view() !== 'resto') return; try { home(); kitchen(); bell(); catalogue(); } catch (e) { console.warn('storehome', e); } } };
}
