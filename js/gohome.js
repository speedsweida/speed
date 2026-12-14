// ---------- Speed Go : accueil, recherche, offres, centre de notifications, barre du bas (client seulement) ----------
// Aucune lecture ni écriture Firebase en plus : tout vient des données déjà chargées par l'appli (restaurants, commandes,
// bannières de l'équipe Speed). Les notifications sont tirées des changements d'état de MES commandes, gardées sur le téléphone.
// Aucun prix, frais ou réduction n'est calculé ici : ils viennent des fonctions existantes de l'appli (ctx.feeOf, ctx.quote).
const UI = {
  ar: { hi: n => n ? `أهلاً ${n} 👋` : 'أهلاً 👋', sub: 'شو بدك اليوم؟', search: 'ابحث عن مطعم، أكلة أو صنف…', food: 'المطاعم', foodS: 'أكل ساخن لعندك', taxi: 'تكسي', taxiS: 'السعر قبل ما تنطلق', where: 'إلى أين؟', cats: 'شو بتحب تاكل؟', offers: 'العروض', offersS: 'عروض حقيقية من مطاعم Speed', all: 'الكل', again: 'اطلب مرة ثانية', againB: 'اطلب', open: 'مفتوحة الآن', popular: 'الأكثر طلباً', services: 'كل الخدمات', noOffers: 'ما في عروض حالياً. رح نخبرك أول ما ينزل عرض جديد.', cpnHint: 'عندك كود خصم؟ بتدخله بصفحة تأكيد الطلب.', off: p => `خصم ${p}%`, offMin: m => `للطلبات من ${m}`, closed: 'مغلق', reviews: n => `(${n})`, sTitle: 'بحث', sCats: 'الأصناف', sRest: 'المطاعم', sDish: 'الأطباق', sNone: 'ما لقينا شي. جرّب كلمة ثانية.', sRecent: 'عمليات البحث الأخيرة', sClear: 'مسح', close: 'إغلاق', nT: 'الإشعارات', nNone: 'ما عندك إشعارات.', nRead: 'تحديد الكل كمقروء', nDel: 'حذف الكل', home: 'الرئيسية', ofTab: 'العروض', cart: 'السلة', orders: 'طلباتي', me: 'حسابي', cartEmpty: 'سلتك فاضية: اختر مطعم وأضف أطباقك.', help: 'مساعدة', bell: 'الإشعارات', no: n => `طلب ${n}`,
    ev: { accepted: 'المطعم قبل طلبك وعم يحضّره 👨‍🍳', ready: 'طلبك جاهز بالمطعم ✅', s1: 'السائق قبل طلبك 🛵', s1t: 'السائق قبل رحلتك وجاي لعندك 🚕', s2: 'طلبك بالطريق إليك 🛵', s2t: 'بدأت رحلتك 🚕', s3: 'تم التوصيل. صحتين! 🎉', s3t: 'وصلت بالسلامة. شكراً لاختيارك Speed 🎉', can: 'تم إلغاء الطلب', rej: 'المطعم ما قدر يقبل طلبك' },
    st: ['المطعم', 'الأطباق', 'العنوان', 'التأكيد'] },
  en: { hi: n => n ? `Hi ${n} 👋` : 'Hi 👋', sub: 'What do you need today?', search: 'Search restaurants, dishes or categories…', food: 'Restaurants', foodS: 'Hot food to your door', taxi: 'Taxi', taxiS: 'Price before you go', where: 'Where to?', cats: 'What do you feel like?', offers: 'Offers', offersS: 'Real offers from Speed restaurants', all: 'All', again: 'Order again', againB: 'Order', open: 'Open now', popular: 'Most ordered', services: 'All services', noOffers: 'No offers right now. We will tell you as soon as a new one is out.', cpnHint: 'Have a promo code? Enter it on the order confirmation page.', off: p => `${p}% off`, offMin: m => `on orders from ${m}`, closed: 'Closed', reviews: n => `(${n})`, sTitle: 'Search', sCats: 'Categories', sRest: 'Restaurants', sDish: 'Dishes', sNone: 'Nothing found. Try another word.', sRecent: 'Recent searches', sClear: 'Clear', close: 'Close', nT: 'Notifications', nNone: 'No notifications.', nRead: 'Mark all as read', nDel: 'Delete all', home: 'Home', ofTab: 'Offers', cart: 'Cart', orders: 'My orders', me: 'Account', cartEmpty: 'Your cart is empty: pick a restaurant and add your dishes.', help: 'Help', bell: 'Notifications', no: n => `Order ${n}`,
    ev: { accepted: 'The restaurant accepted your order and is preparing it 👨‍🍳', ready: 'Your order is ready at the restaurant ✅', s1: 'A driver accepted your order 🛵', s1t: 'Your driver accepted the ride and is on the way 🚕', s2: 'Your order is on its way 🛵', s2t: 'Your ride has started 🚕', s3: 'Delivered. Enjoy! 🎉', s3t: 'You have arrived. Thanks for riding with Speed 🎉', can: 'Order cancelled', rej: 'The restaurant could not accept your order' },
    st: ['Restaurant', 'Dishes', 'Address', 'Confirm'] },
  fr: { hi: n => n ? `Salut ${n} 👋` : 'Salut 👋', sub: 'De quoi avez-vous besoin ?', search: 'Rechercher un restaurant, un plat, une catégorie…', food: 'Restaurants', foodS: 'Des plats chauds livrés chez vous', taxi: 'Taxi', taxiS: 'Prix affiché avant de partir', where: 'Où allez-vous ?', cats: 'Envie de quoi ?', offers: 'Offres', offersS: 'De vraies offres des restaurants Speed', all: 'Tout', again: 'Commander à nouveau', againB: 'Commander', open: 'Ouverts maintenant', popular: 'Les plus commandés', services: 'Tous les services', noOffers: 'Aucune offre pour le moment. Nous vous préviendrons dès qu’une nouvelle offre sera publiée.', cpnHint: 'Vous avez un code promo ? Saisissez-le sur la page de confirmation.', off: p => `−${p} %`, offMin: m => `dès ${m}`, closed: 'Fermé', reviews: n => `(${n})`, sTitle: 'Recherche', sCats: 'Catégories', sRest: 'Restaurants', sDish: 'Plats', sNone: 'Aucun résultat. Essayez un autre mot.', sRecent: 'Recherches récentes', sClear: 'Effacer', close: 'Fermer', nT: 'Notifications', nNone: 'Aucune notification.', nRead: 'Tout marquer comme lu', nDel: 'Tout supprimer', home: 'Accueil', ofTab: 'Offres', cart: 'Panier', orders: 'Mes commandes', me: 'Mon compte', cartEmpty: 'Votre panier est vide : choisissez un restaurant et ajoutez vos plats.', help: 'Aide', bell: 'Notifications', no: n => `Commande ${n}`,
    ev: { accepted: 'Le restaurant a accepté votre commande et la prépare 👨‍🍳', ready: 'Votre commande est prête au restaurant ✅', s1: 'Un chauffeur a accepté votre commande 🛵', s1t: 'Votre chauffeur a accepté la course et arrive 🚕', s2: 'Votre commande est en route 🛵', s2t: 'Votre course a commencé 🚕', s3: 'Livrée. Bon appétit ! 🎉', s3t: 'Vous êtes arrivé. Merci d’avoir choisi Speed 🎉', can: 'Commande annulée', rej: 'Le restaurant n’a pas pu accepter votre commande' },
    st: ['Restaurant', 'Plats', 'Adresse', 'Confirmation'] }
};
// icônes au trait, cohérentes (24×24, currentColor)
export const GI = {
  home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>',
  cart: '<path d="M3 4h2l2.4 11h10.2L20 8H6.2"/><circle cx="9" cy="19.5" r="1.5"/><circle cx="17" cy="19.5" r="1.5"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5V14"/><circle cx="12" cy="17.2" r=".6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  star: '<path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  bike: '<circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M6 17l4-7h5l3 7M10 10L8 6H5"/>',
  again: '<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>', back: '<path d="M15 6l-6 6 6 6"/>'
};
export const svgI = (k, cls = '') => `<svg class="gi ${cls}" viewBox="0 0 24 24" aria-hidden="true">${GI[k] || ''}</svg>`;
const NORM = s => String(s || '').toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();

export function initGoHome(ctx) {
  const L = () => (UI[ctx.lang()] ? ctx.lang() : 'ar'), U = (k, ...a) => { const v = UI[L()][k]; return typeof v === 'function' ? v(...a) : v; }, esc = ctx.esc;
  const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
  const heroCover = r => cover(r, 'hero');
  const stars = r => r.rcnt > 0 && r.rav > 0 ? `<span class="grat">${svgI('star', 'fill')}${esc(String(r.rav.toFixed(1)).replace('.', L() === 'fr' ? ',' : '.'))} <small>${esc(U('reviews', r.rcnt))}</small></span>` : '';
  const pop = r => (r.rcnt || 0) * (r.rav || 3.5);
  // photo réelle du restaurant : la photo du premier plat qui en a une (envoyée par le restaurant dans Speed Store) ; sinon image de remplacement
  const cover = (r, cls) => { const m = r.cov ? null : (r.menu || []).find(x => ctx.hasImg(x));
    const im = r.cov ? `<img class="gcimg" data-phk="${esc(r.cov)}" alt="" decoding="async">` : m ? ctx.img(m).replace('class="mimg"', 'class="gcimg" decoding="async"') : '';
    return `<span class="gcov ${cls || ''}${im ? ' hasimg' : ''}" style="background:${ctx.grad(r.name)}"><i aria-hidden="true">${ctx.CUIS[r.cui] || '🥘'}</i>${im}</span>`; };
  const meta = (r, x) => `<span class="gmeta"><span>${svgI('clock')}<bdi dir="ltr">${esc(x ? x.eta(r) : ctx.etaOf(r))}</bdi></span><span>${svgI('bike')}${esc(ctx.eur(x ? x.fee(r) : ctx.feeOf(r)))}</span>${x && r.busy ? `<span class="gbusy">⏳ ${esc(x.busy)}</span>` : ''}</span>`;
  const promoB = r => r.promo ? `<em class="gpromo">${svgI('tag')}${esc(U('off', r.promo.pct))}</em>` : '';
  // x : carte de la page des restaurants (même parcours qu'avant : data-fr), avec badges « débordé », « exemple » et minimum de la promotion
  const rcard = (r, big, x) => `<button type="button" class="grc${big ? ' big' : ''}${x ? ' rcard' : ''}${r.open ? '' : ' closed'}" ${x ? `data-fr="${esc(r.id)}"` : `data-gx="resto" data-id="${esc(r.id)}"`}${r.open ? '' : ' disabled'}>${cover(r)}${promoB(r)}${r.open ? '' : `<em class="gcl">${esc(x ? x.closed : U('closed'))}</em>`}${x && r.open && r.sample ? `<em class="gcl">${esc(x.ex)}</em>` : ''}<span class="grb"><b>${esc(r.name)}</b>${stars(r)}</span><span class="gsm">${esc(ctx.cuiN(r.cui))} · ${esc(ctx.short(r.at))}${x && r.promo && r.promo.min ? ' · ' + esc(x.pmin(r)) : ''}</span>${r.open ? meta(r, x) : ''}</button>`;
  const sec = (t, more, cls) => `<div class="gsec${cls ? ' ' + cls : ''}"><h3>${esc(t)}</h3>${more || ''}</div>`;
  const tile = k => `<button type="button" class="gsv" data-s="${k}"><span class="gsi" style="background:${ctx.SVG_BG[k] || ctx.SVG_BG.other}"><svg viewBox="0 0 24 24" aria-hidden="true">${ctx.ICO[k] || ''}</svg></span><b>${esc(ctx.svcName(k))}</b></button>`;
  const lastFood = () => { const seen = new Set(); return (ctx.orders() || []).filter(o => o.cid === ctx.uid() && o.service === 'food' && o.status === 3 && o.rid && o.items && o.items.length).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).filter(o => !seen.has(o.rid) && seen.add(o.rid)).slice(0, 4); };
  const offerList = () => ctx.restos().filter(r => r.open && r.promo);

  // ----- accueil -----
  function home() {
    const a = ctx.acct(), fn = a && a.client && a.client.fn, vil = a && a.client && a.client.vil;
    let gh = document.getElementById('ghead'); if (!gh) { gh = document.createElement('div'); gh.id = 'ghead'; const w = document.getElementById('cwal'); w.parentNode.insertBefore(gh, w); }
    gh.innerHTML = `<div class="chi gchi"><div><b>${esc(U('hi', fn))}</b><span class="gsub">${esc(U('sub'))}</span></div>${vil ? `<span class="gcity">${svgI('pin')}${esc(ctx.short(vil))}</span>` : ''}</div>`;
    const R = ctx.restos(), open = R.filter(r => r.open && !r.sample).sort((x, y) => pop(y) - pop(x)), OF = offerList(), AG = lastFood(), ban = ctx.banners();
    const cats = Object.keys(ctx.CUIS).filter(k => R.some(r => r.cui === k));
    document.getElementById('cgrid').innerHTML = `<button type="button" class="gsearch" data-gx="search">${svgI('search')}<span>${esc(U('search'))}</span></button>
    <div class="gduo2"><button type="button" class="ghero food" data-s="food"><span class="ght"><b>${esc(U('food'))}</b><small>${esc(U('foodS'))}</small></span><i aria-hidden="true">🍔</i></button>
      <div class="ghero taxi"><button type="button" class="ghx" data-s="taxi"><span class="ght"><b>${esc(U('taxi'))}</b><small>${esc(U('taxiS'))}</small></span><i aria-hidden="true">🚕</i></button><button type="button" class="gwhere" data-where>${svgI('search')}${esc(U('where'))}</button></div></div>
    <h3 class="gsec gsvh" id="gmore">${esc(U('services'))}</h3>
    <div class="gsvs">${ctx.svcKeys().filter(k => k !== 'taxi' && k !== 'food').map(tile).join('')}</div>
    ${cats.length ? sec(U('cats')) + `<div class="gcats">${cats.map(k => `<button type="button" data-gx="cat" data-k="${k}"><span>${ctx.CUIS[k]}</span><b>${esc(ctx.cuiN(k))}</b></button>`).join('')}</div>` : ''}
    ${ban || OF.length ? sec(U('offers'), OF.length ? `<button type="button" class="hall" data-gx="goff">${esc(U('all'))}</button>` : '') + ban + (OF.length ? `<div class="grow2">${OF.slice(0, 6).map(r => rcard(r)).join('')}</div>` : '') : ''}
    ${AG.length ? sec(U('again')) + `<div class="grow2">${AG.map(o => `<div class="gag"><b>${esc(o.rname || '')}</b><span class="gsm">${esc(o.items.slice(0, 3).map(i => (i.q || 1) + '× ' + (i.n || '')).join('، '))}</span><span class="gagf"><b>${esc(o.total ? ctx.eur(o.total) : '')}</b><button type="button" class="gagb" data-gx="again" data-id="${esc(o.id)}">${svgI('again')}${esc(U('againB'))}</button></span></div>`).join('')}</div>` : ''}
    ${open.length ? sec(U('open'), `<button type="button" class="hall" data-s="food">${esc(U('all'))}</button>`) + `<div class="glist">${open.slice(0, 4).map(r => rcard(r, true)).join('')}</div>` : ''}
`;
  }

  // ----- onglet Offres -----
  function offers() {
    const el = document.getElementById('c-offers'); if (!el) return; const OF = offerList(), ban = ctx.banners();
    const h = `<h2 class="gpt">${esc(U('offers'))}</h2><p class="gsm">${esc(U('offersS'))}</p>${ban}
      ${OF.length ? `<div class="glist">${OF.map(r => rcard(r, true) + (r.promo.min ? `<p class="gsm goffmin">${esc(r.name)} · ${esc(U('offMin', ctx.eur(r.promo.min)))}</p>` : '')).join('')}</div>` : !ban ? `<div class="gempty"><span>🏷️</span><p>${esc(U('noOffers'))}</p></div>` : ''}
      <p class="gsm gcpn">🎟️ ${esc(U('cpnHint'))}</p>`;
    if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; }
  }

  // ----- recherche : restaurants, plats, catégories (dans les données déjà chargées) -----
  const RK = () => 'osgo-gsrch';
  const recent = () => { try { return JSON.parse(ls.get(RK()) || '[]').slice(0, 6); } catch (e) { return []; } };
  function sheet(id, html, cls) {
    let o = document.getElementById(id); if (!o) { o = document.createElement('div'); o.id = id; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); document.body.appendChild(o); }
    o.className = 'gxsheet ' + (cls || ''); o.dir = L() === 'ar' ? 'rtl' : 'ltr'; o.innerHTML = html; return o;
  }
  const closeS = id => { const o = document.getElementById(id); if (o) o.remove(); };
  function results(q) {
    const nq = NORM(q), box = document.getElementById('gsres'); if (!box) return;
    if (!nq) { const rc = recent(); box.innerHTML = rc.length ? `<div class="gsec"><h3>${esc(U('sRecent'))}</h3><button type="button" class="hall" data-gx="sclear">${esc(U('sClear'))}</button></div><div class="gchipsr">${rc.map(x => `<button type="button" data-gx="sq" data-q="${esc(x)}">${svgI('again')}${esc(x)}</button>`).join('')}</div>` : ''; return; }
    const R = ctx.restos(), cats = Object.keys(ctx.CUIS).filter(k => NORM(ctx.cuiN(k)).includes(nq) && R.some(r => r.cui === k));
    const rs = R.filter(r => NORM(r.name).includes(nq) || NORM(ctx.cuiN(r.cui)).includes(nq)).sort((a, b) => (b.open - a.open) || pop(b) - pop(a)).slice(0, 12);
    const ds = []; R.filter(r => r.open).forEach(r => (r.menu || []).forEach(m => { if (ds.length < 20 && (NORM(m.n).includes(nq) || NORM(m.cat).includes(nq))) ds.push([r, m]); }));
    box.innerHTML = !cats.length && !rs.length && !ds.length ? `<div class="gempty"><span>🔍</span><p>${esc(U('sNone'))}</p></div>` :
      (cats.length ? `<h3 class="gsh">${esc(U('sCats'))}</h3><div class="gcats">${cats.map(k => `<button type="button" data-gx="cat" data-k="${k}"><span>${ctx.CUIS[k]}</span><b>${esc(ctx.cuiN(k))}</b></button>`).join('')}</div>` : '')
      + (rs.length ? `<h3 class="gsh">${esc(U('sRest'))}</h3><div class="gslist">${rs.map(r => `<button type="button" class="gsr" data-gx="resto" data-id="${esc(r.id)}"${r.open ? '' : ' disabled'}>${cover(r, 'sm')}<span class="gst"><b>${esc(r.name)}</b><small>${esc(ctx.cuiN(r.cui))} · ${esc(ctx.short(r.at))}${r.open ? '' : ' · ' + esc(U('closed'))}</small></span>${stars(r)}</button>`).join('')}</div>` : '')
      + (ds.length ? `<h3 class="gsh">${esc(U('sDish'))}</h3><div class="gslist">${ds.map(([r, m]) => `<button type="button" class="gsr" data-gx="resto" data-id="${esc(r.id)}">${ctx.hasImg(m) ? `<span class="gcov sm">${ctx.img(m).replace('class="mimg"', 'class="gcimg"')}</span>` : `<span class="gcov sm" style="background:${ctx.grad(r.name)}"><i>${ctx.CUIS[r.cui] || '🥘'}</i></span>`}<span class="gst"><b>${esc(m.n)}</b><small>${esc(r.name)}</small></span><b class="gpr">${esc(ctx.eur(m.p))}</b></button>`).join('')}</div>` : '');
  }
  function search(q = '') {
    sheet('gxsearch', `<div class="gxs"><div class="gxsh"><button type="button" class="gxb" data-gx="sclose" aria-label="${esc(U('close'))}">${svgI('back')}</button><label class="gxin">${svgI('search')}<input id="gsq" type="search" autocomplete="off" enterkeyhint="search" placeholder="${esc(U('search'))}" aria-label="${esc(U('sTitle'))}" value="${esc(q)}"></label></div><div id="gsres" class="gsres"></div></div>`, 'full');
    results(q); setTimeout(() => { const i = document.getElementById('gsq'); if (i) i.focus(); }, 30);
  }
  const remember = q => { q = String(q || '').trim(); if (q.length < 2) return; ls.set(RK(), JSON.stringify([q, ...recent().filter(x => x !== q)].slice(0, 6))); };

  // ----- centre de notifications (sur le téléphone, à partir de l'état de mes commandes) -----
  const NK = () => 'osgo-gnot-' + (ctx.uid() || ''), SK = () => 'osgo-gnots-' + (ctx.uid() || '');
  const nList = () => { try { return JSON.parse(ls.get(NK()) || '[]'); } catch (e) { return []; } };
  const nSave = L2 => ls.set(NK(), JSON.stringify(L2.slice(0, 50)));
  const keyOf = o => [o.status, o.service === 'food' ? o.rstatus || '' : ''].join('|');
  function observe() {
    const uid = ctx.uid(); if (!uid) return; const mine = (ctx.orders() || []).filter(o => o.cid === uid); if (!mine.length && !ls.get(SK())) return;
    let snap; try { snap = JSON.parse(ls.get(SK()) || 'null'); } catch (e) { snap = null; }
    const first = !snap; snap = snap || {}; const add = []; let ch = false;
    mine.forEach(o => {
      const k = keyOf(o), was = snap[o.id]; if (was === k) return; snap[o.id] = k; ch = true; if (first || was === undefined && o.status === 0) return;
      const [ps, pr] = String(was || '0|').split('|'), tx = o.service === 'taxi', E = UI[L()].ev; let e = '';
      if (o.status === -1 && +ps !== -1) e = o.rstatus === 'rejected' ? 'rej' : 'can';
      else if (o.status !== +ps && [1, 2, 3].includes(o.status)) e = 's' + o.status + (tx ? 't' : '');
      else if (o.service === 'food' && o.rstatus !== pr && ['accepted', 'ready'].includes(o.rstatus) && o.status < 2) e = o.rstatus;
      if (e && E[e]) add.push({ id: o.id + ':' + e, oid: o.id, no: o.no || '', e, svc: o.service, at: Date.now(), r: 0 });
    });
    if (ch) { const keep = new Set(mine.map(o => o.id)); Object.keys(snap).forEach(k => { if (!keep.has(k)) delete snap[k]; }); ls.set(SK(), JSON.stringify(snap)); }
    if (add.length) { const L2 = nList(); add.forEach(n => { if (!L2.some(x => x.id === n.id)) L2.unshift(n); }); nSave(L2); }
    bell();
  }
  const unread = () => nList().filter(n => !n.r).length;
  function bell() { const n = unread(); document.querySelectorAll('[data-gx="bell"]').forEach(b => { b.dataset.n = n ? String(n > 9 ? '9+' : n) : ''; b.classList.toggle('hasn', n > 0); b.setAttribute('aria-label', U('bell') + (n ? ' (' + n + ')' : '')); }); }
  const when = at => new Date(at).toLocaleString(({ ar: 'ar-SY', fr: 'fr-FR', en: 'en-GB' })[L()], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  function notifs() {
    const L2 = nList(), E = UI[L()].ev;
    sheet('gxnot', `<div class="gxs"><div class="gxsh"><b class="gxt">${svgI('bell')}${esc(U('nT'))}</b><button type="button" class="gxb" data-gx="nclose" aria-label="${esc(U('close'))}">${svgI('x')}</button></div>
      ${L2.length ? `<div class="gnact"><button type="button" data-gx="nread">${esc(U('nRead'))}</button><button type="button" data-gx="ndel">${esc(U('nDel'))}</button></div>
      <div class="gnl">${L2.map(n => `<button type="button" class="gn${n.r ? '' : ' un'}" data-gx="nopen" data-id="${esc(n.id)}"><span class="gni">${n.svc === 'taxi' ? '🚕' : n.e === 'can' || n.e === 'rej' ? '⚠️' : '🍽️'}</span><span><b>${esc(E[n.e] || '')}</b><small>${n.no ? esc(U('no', n.no)) + ' · ' : ''}${esc(when(n.at))}</small></span></button>`).join('')}</div>`
      : `<div class="gempty"><span>🔔</span><p>${esc(U('nNone'))}</p></div>`}</div>`, 'side');
  }

  // ----- barre du bas : panier au centre avec le nombre d'articles -----
  function nav() {
    const n = ctx.cartN(), c = document.querySelector('#v-client .tabs [data-gx="cart"]'); if (!c) return;
    const i = c.querySelector('.gcn'); if (i) { i.textContent = n ? String(n) : ''; i.hidden = !n; } c.setAttribute('aria-label', U('cart') + (n ? ' (' + n + ')' : ''));
    document.querySelectorAll('#v-client [data-gl]').forEach(x => { x.textContent = U(x.dataset.gl); });
  }
  // étapes de la commande d'un repas : 1 restaurant · 2 plats · 3 adresse · 4 confirmation
  const steps = cur => `<ol class="gstp" aria-label="${esc(U('st').join(' · '))}">${U('st').map((s, i) => `<li class="${i + 1 < cur ? 'ok' : i + 1 === cur ? 'on' : ''}"><i>${i + 1 < cur ? '✓' : i + 1}</i><span>${esc(s)}</span></li>`).join('')}</ol>`;

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-gx]'); if (!b) return; const g = b.dataset.gx;
    if (g === 'search') { search(); return; }
    if (g === 'sclose') { closeS('gxsearch'); return; }
    if (g === 'sq') { const i = document.getElementById('gsq'); if (i) { i.value = b.dataset.q; results(i.value); } return; }
    if (g === 'sclear') { ls.set(RK(), '[]'); results(''); return; }
    if (g === 'cat') { const i = document.getElementById('gsq'); if (i) remember(i.value); closeS('gxsearch'); ctx.openCat(b.dataset.k); return; }
    if (g === 'resto') { const i = document.getElementById('gsq'); if (i) remember(i.value); closeS('gxsearch'); ctx.openResto(b.dataset.id); return; }
    if (g === 'again') { ctx.again(b.dataset.id); return; }
    if (g === 'goff') { ctx.goTab('c-offers'); return; }
    if (g === 'bell') { notifs(); return; }
    if (g === 'nclose') { closeS('gxnot'); return; }
    if (g === 'nread') { nSave(nList().map(n => ({ ...n, r: 1 }))); notifs(); bell(); return; }
    if (g === 'ndel') { nSave([]); notifs(); bell(); return; }
    if (g === 'nopen') { nSave(nList().map(n => n.id === b.dataset.id ? { ...n, r: 1 } : n)); bell(); closeS('gxnot'); ctx.goTab('c-list'); return; }
    if (g === 'cart') { if (ctx.cartN()) ctx.openCart(); else { ctx.openFood(); ctx.toast(U('cartEmpty')); } return; }
  });
  document.addEventListener('input', e => { if (e.target.id === 'gsq') results(e.target.value); });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'gsq') { remember(e.target.value); e.target.blur(); } if (e.key === 'Escape') { closeS('gxsearch'); closeS('gxnot'); } });
  return { rcard, heroCover, home, offers, observe, bell, nav, steps, svgI, unread, U };
}
