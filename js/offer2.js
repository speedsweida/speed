// Speed Driver › offres de Smart Dispatch V2 (envoyées par le serveur : disp.srv === 2) : groupe de commandes, ou ajout à la tournée en cours.
// Les offres d'aujourd'hui (envoyées par les téléphones) ne passent pas ici : leur écran et leur fonctionnement ne changent pas.
const TX = {
  fr: { n: n => n === 1 ? '1 commande' : `${n} commandes`, nAdd: n => n === 1 ? '1 commande en plus' : `${n} commandes en plus`, tot: 'Revenu total pour toutes les commandes', add: 'En plus de votre tournée en cours', min: m => `${m} min`, km: k => `${k} km`, cO: 'Commandes', cT: 'Temps', cK: 'Distance', ready: 'Prête', rin: m => `Prête dans ${m} min`, btn: n => n === 1 ? 'Accepter' : `Accepter les ${n} commandes`, badd: 'Ajouter à la tournée', keep: 'Refuser ne change rien aux commandes déjà acceptées.', route: 'Trajet', chg: 'L’offre a changé : une commande n’est plus disponible.' },
  ar: { n: n => n === 1 ? 'طلب واحد' : n === 2 ? 'طلبان' : `${n} طلبات`, nAdd: n => n === 1 ? 'طلب إضافي' : n === 2 ? 'طلبان إضافيان' : `${n} طلبات إضافية`, tot: 'الأجرة الإجمالية لجميع الطلبات', add: 'أجرة إضافية على رحلتك الحالية', min: m => `${m} د`, km: k => `${k} كم`, cO: 'الطلبات', cT: 'الوقت', cK: 'المسافة', ready: 'جاهز', rin: m => `جاهز خلال ${m} د`, btn: n => n === 1 ? 'قبول' : n === 2 ? 'قبول الطلبين' : `قبول ${n} طلبات`, badd: 'إضافة إلى الرحلة', keep: 'الرفض لا يلغي الطلبات التي قبلتها سابقاً.', route: 'المسار', chg: 'تغيّر العرض: أحد الطلبات لم يعد متاحاً.' },
  en: { n: n => n === 1 ? '1 order' : `${n} orders`, nAdd: n => n === 1 ? '1 extra order' : `${n} extra orders`, tot: 'Total pay for all orders', add: 'On top of your current trip', min: m => `${m} min`, km: k => `${k} km`, cO: 'Orders', cT: 'Time', cK: 'Distance', ready: 'Ready', rin: m => `Ready in ${m} min`, btn: n => n === 1 ? 'Accept' : `Accept ${n} orders`, badd: 'Add to trip', keep: 'Declining does not change the orders you already accepted.', route: 'Route', chg: 'The offer changed: one order is no longer available.' }
};
export const isV2 = o => !!(o && o.disp && o.disp.srv === 2);
/** Ordre des arrêts calculé par le serveur (une livraison peut précéder un retrait). null si une commande manque : l'appli garde alors son propre calcul. */
export function seqTasks(items) {
  const L = items.filter(x => isV2(x.o) && Array.isArray(x.o.disp.seq)); if (!L.length) return null;
  const d = L.reduce((a, b) => (+b.o.disp.at || 0) > (+a.o.disp.at || 0) ? b : a).o.disp, by = new Map(items.map(x => [x.o.id, x])), out = [], has = new Set();
  for (const s of d.seq) { const k = s[0], x = by.get(s.slice(2)); if (!x || (k === 'p' && x.picked) || has.has(s)) continue; has.add(s); out.push({ o: x.o, k }); }
  for (const x of items) { if (!has.has('d:' + x.o.id) || (!x.picked && !has.has('p:' + x.o.id))) return null; }
  return out;
}
/** Commandes d'une même offre (la principale d'abord). */
export const groupOf = (inc, orders, uid, now = Date.now()) => orders.filter(o => o.status === 0 && isV2(o) && o.disp.pid === uid && o.disp.until > now && o.disp.grp === inc.disp.grp).sort((a, b) => (a.disp.stack ? 1 : 0) - (b.disp.stack ? 1 : 0));

export function initOffer2(ctx) {
  // ctx : { esc, lang(), net(o), eur(x), kmf(x), readyLeft(o), stops(tasks), tasks(items, here), vil(grp), orders(), uid(), me(), av(), store(), t, refAsk(), setRefAsk(id), markRefused(id), put(), pushEv(), render(), saveMe(), alert }
  const { esc } = ctx, T = () => TX[ctx.lang()] || TX.fr;
  const active = () => ctx.orders().filter(o => o.pid === ctx.uid() && (o.status === 1 || o.status === 2));
  const unit = (f, v) => esc(f('\u0001')).replace('\u0001', `<bdi dir="ltr">${esc(v)}</bdi>`); // « +9 د » : le signe reste devant le nombre en arabe
  function html(inc, here, grp) {
    const x = T(), n = grp.length, d = inc.disp, cur = active(), add = cur.length > 0, total = grp.reduce((a, o) => a + ctx.net(o), 0), plus = add ? '+' : '';
    const st = ctx.stops(ctx.tasks([...cur.map(o => ({ o, picked: o.status === 2 })), ...grp.map(o => ({ o, picked: false }))], here)), R = new Map(); grp.forEach(o => { const k = o.rid || o.id, e = R.get(k) || { n: o.rname || ctx.place(o), c: 0, m: 0 }; e.c++; e.m = Math.max(e.m, ctx.readyLeft(o) || 0); R.set(k, e); });
    const ask = !add && ctx.refAsk() === inc.id;
    return `<div class="offer sheetoff simple of2 ${add ? 'add' : ''}">
    <div class="ofbar"><i id="cdr2"></i><span id="cdn" data-until="${d.until}" data-tot="${Math.max(20, Math.round((d.until - (d.at || d.until - 45e3)) / 1000))}"></span></div>
    <b class="ofamt">${plus}${esc(ctx.eur(total))}</b><p class="ofsub">${esc(add ? x.add : x.tot)}</p>
    <div class="ofeta"><span><small>${esc(x.cO)}</small><b><bdi dir="ltr">${plus}${n}</bdi></b></span><span><small>${esc(x.cT)}</small><b>${unit(x.min, plus + Math.max(1, Math.round(add ? d.dmin : d.min)))}</b></span><span><small>${esc(x.cK)}</small><b>${unit(x.km, plus + ctx.kmf(add ? d.dkm : d.km))}</b></span></div>
    <div class="of2r" role="list">${[...R.values()].map(r => `<div role="listitem"><i aria-hidden="true"></i><b>${esc(r.n)}${r.c > 1 ? ` <small>${esc(x.n(r.c))}</small>` : ''}</b><span class="${r.m ? '' : 'ok'}">${esc(r.m ? x.rin(r.m) : x.ready)}</span></div>`).join('')}</div>
    <div class="of2s" aria-label="${esc(x.route)}"><small>${esc(x.route)}</small>${st.map(s => `<i class="${s.kind}">${s.kind === 'r' && !s.n ? '●' : esc(s.n)}</i>`).join('<em></em>')}</div>
    <div class="ofvil">${esc(ctx.vil(grp))}</div>
    ${add ? `<p class="note of2k">${esc(x.keep)}</p>` : ''}
    ${ask ? `<div class="refwarn"><p>⚠️ ${esc(ctx.t('refWarn'))}</p><div class="ofbtns"><button class="txtb" data-a="refNo">${esc(ctx.t('refNo'))}</button><button class="danger" data-a="refuse2" data-id="${esc(inc.id)}">${esc(ctx.t('refYes'))}</button></div></div>`
      : `<div class="ofrow"><button type="button" class="pri ofacc big" data-a="take" data-id="${esc(inc.id)}" data-grp="${esc(grp.map(o => o.id).join(','))}">${esc(add ? x.badd : x.btn(n))}</button><button type="button" class="ofno" data-a="refuse" data-id="${esc(inc.id)}" aria-label="${esc(ctx.t('refuse'))}">✕</button></div>`}</div>`;
  }
  async function take(b, inc) {
    b.disabled = true; const ids = (b.dataset.grp || inc.id).split(',').filter(Boolean), now = Date.now(), me = ctx.me(), L = ids.map(i => ctx.orders().find(o => o.id === i));
    const ok1 = L.every(o => o && o.status === 0 && isV2(o) && o.disp.pid === ctx.uid() && o.disp.until > now); let ok = false;
    // tout le groupe ou rien (écriture groupée : les règles vérifient chaque commande) : jamais la moitié d'une tournée, jamais une commande prise deux fois
    if (ok1) { try {
      await ctx.store().batch(L.map(o => ['orders', o.id, { ts: { ...(o.ts || {}), s1: now }, status: 1, pid: ctx.uid(), pname: me.name, pveh: me.veh, pav: ctx.av() || '', ...(me.fleet ? { fleet: me.fleet } : {}), ...(o.disp.stack ? { stack: true, stackPct: Math.min(100, Math.max(10, Math.round(+o.disp.sp || 100))) } : {}) }])); ok = true; }
    catch (e) { console.warn(e); // réseau coupé pendant l'acceptation : la tournée est peut-être déjà à moi
      try { const r = await Promise.all(ids.map(i => ctx.store().get('orders', i))); ok = r.every(o => o && o.pid === ctx.uid() && o.status >= 1); } catch (y) {} } }
    if (ok) { ids.forEach(i => ctx.pushEv('order', i)); ctx.render(); return; }
    // une commande annulée entre-temps : l'offre est rendue, le serveur en prépare une nouvelle (sans pénalité)
    b.textContent = T().chg; giveBack(L.filter(o => o && o.status === 0 && o.disp && o.disp.pid === ctx.uid()), false); setTimeout(() => { b.disabled = false; ctx.render(); }, 3000);
  }
  const giveBack = (L, refused) => L.forEach(o => { if (refused) ctx.markRefused(o.id); ctx.put('orders', o.id, { disp: null, ...(refused ? { tried: [...new Set([...(o.tried || []), ctx.uid()])] } : {}) }, true); });
  // boutons des offres V2 seulement (les autres offres suivent leur chemin habituel)
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-a="take"],[data-a="refuse"],[data-a="refuse2"]'); if (!b) return;
    const inc = ctx.orders().find(o => o.id === b.dataset.id); if (!isV2(inc) || inc.status !== 0 || inc.disp.pid !== ctx.uid()) return;
    e.stopImmediatePropagation(); e.preventDefault(); if (b.dataset.a === 'take') { take(b, inc); return; }
    const add = active().length > 0; if (b.dataset.a === 'refuse' && !add) { ctx.setRefAsk(inc.id); ctx.render(); return; }
    ctx.setRefAsk(null); giveBack(groupOf(inc, ctx.orders(), ctx.uid(), 0), true);
    // refuser une commande EN PLUS : aucune pénalité, les commandes déjà acceptées ne changent pas
    if (!add) ctx.penalty(); ctx.render();
  }, true);
  return { html };
}
