// Organisation des listes de commandes (Speed Go, Driver, Store, Pro, Admin) : onglets par état avec leur nombre,
// recherche par numéro de commande, filtre par type de service, tri (actives d'abord, puis les plus récentes).
// Rien n'est lu en plus dans Firebase : on trie les commandes déjà reçues en temps réel, donc une commande change
// d'onglet toute seule quand son état change.
const TX = {
  ar: { all: 'الكل', rec: 'الطلبات المستلمة', cur: 'قيد التنفيذ', done: 'المكتملة', can: 'الملغاة', q: 'ابحث برقم الطلب', svcAll: 'كل الخدمات', food: 'طعام', taxi: 'تكسي', moto: 'موتو تاكسي', parcel: 'توصيل', job: 'خدمات', none: 'ما في طلبات هون.', noneQ: q => `ما في طلب رقمه ${q}.` },
  fr: { all: 'Toutes', rec: 'Reçues', cur: 'En cours', done: 'Terminées', can: 'Annulées', q: 'Rechercher un n° de commande', svcAll: 'Tous les services', food: 'Repas', taxi: 'Taxi', moto: 'Moto Taxi', parcel: 'Livraison', job: 'Services', none: 'Aucune commande ici.', noneQ: q => `Aucune commande n° ${q}.` },
  en: { all: 'All', rec: 'Received', cur: 'In progress', done: 'Completed', can: 'Cancelled', q: 'Search an order number', svcAll: 'All services', food: 'Food', taxi: 'Taxi', moto: 'Moto Taxi', parcel: 'Delivery', job: 'Services', none: 'No orders here.', noneQ: q => `No order number ${q}.` } };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const isAct = o => o.status >= 0 && o.status <= 2;
const when = o => +(o.doneAt || o.cAt || o.upd || o.createdAt || 0);
// actives d'abord (les plus récentes en haut), puis terminées / annulées de la plus récente à la plus ancienne
export const sortOrders = L => [...L].sort((a, b) => (+isAct(b) - +isAct(a)) || (isAct(a) ? (+b.createdAt || 0) - (+a.createdAt || 0) : when(b) - when(a)));
export const svcGroup = s => s === 'food' ? 'food' : s === 'taxi' ? 'taxi' : s === 'moto' ? 'moto' : s === 'parcel' || s === 'move' ? 'parcel' : 'job';
// catégories de chaque application
export const CATS = {
  go: [['all', () => true], ['rec', o => o.status === 0], ['cur', o => o.status === 1 || o.status === 2], ['done', o => o.status === 3], ['can', o => o.status === -1]],
  driver: [['all', () => true], ['cur', o => o.status === 1 || o.status === 2], ['done', o => o.status === 3], ['can', o => o.status === -1]],
  admin: [['all', () => true], ['rec', o => o.status === 0], ['cur', o => o.status === 1 || o.status === 2], ['done', o => o.status === 3], ['can', o => o.status === -1]] };
const ST = {};
let onChange = () => {};
export const setOrdChange = f => { onChange = f; };
export const ordState = key => ST[key];
// l → langue ; list → commandes ; renvoie { html (barre d'outils), items (liste filtrée et triée), empty (texte si vide) }
export function ordTools(key, list, cats, l) {
  const U = TX[l] || TX.ar, s = ST[key] = ST[key] || { tab: cats[0][0], q: '', svc: 'all' };
  const q = s.q.trim().replace(/^(#|n°|no\.?|رقم)\s*/i, '');
  const groups = [...new Set(list.map(o => svcGroup(o.service)))];
  if (s.svc !== 'all' && !groups.includes(s.svc)) s.svc = 'all';
  const base = list.filter(o => (s.svc === 'all' || svcGroup(o.service) === s.svc) && (!q || String(o.no ?? '').includes(q) || String(o.id).toLowerCase() === q.toLowerCase()));
  const cnt = Object.fromEntries(cats.map(([k, f]) => [k, base.filter(f).length]));
  const cur = cats.find(c => c[0] === s.tab) || cats[0];
  const items = sortOrders(base.filter(cur[1]));
  const html = `<div class="otools" data-okey="${esc(key)}"><div class="otabs" role="tablist">${cats.map(([k]) => `<button type="button" role="tab" aria-selected="${k === cur[0]}" class="ot ot-${k} ${k === cur[0] ? 'on' : ''}" data-ot="${esc(key)}" data-k="${k}"><span>${esc(U[k])}</span><i>${cnt[k]}</i></button>`).join('')}</div>
    <div class="otrow"><input id="oq-${esc(key)}" class="oq" type="search" inputmode="numeric" autocomplete="off" data-oq="${esc(key)}" value="${esc(s.q)}" placeholder="🔎 ${esc(U.q)}" aria-label="${esc(U.q)}">
    ${groups.length > 1 ? `<div class="osvc">${['all', ...['food', 'taxi', 'moto', 'parcel', 'job'].filter(g => groups.includes(g))].map(g => `<button type="button" class="${s.svc === g ? 'on' : ''}" data-os="${esc(key)}" data-k="${g}">${esc(g === 'all' ? U.svcAll : U[g])}</button>`).join('')}</div>` : ''}</div></div>`;
  return { html, items, empty: q ? U.noneQ(q) : U.none, count: cnt };
}
if (typeof document !== 'undefined') {
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-ot],[data-os]'); if (!b) return; const key = b.dataset.ot || b.dataset.os, s = ST[key]; if (!s) return;
    if (b.dataset.ot) s.tab = b.dataset.k; else s.svc = b.dataset.k; onChange(key);
  });
  document.addEventListener('input', e => { const i = e.target.closest('[data-oq]'); if (!i) return; const s = ST[i.dataset.oq]; if (!s) return; s.q = i.value.slice(0, 12); i.dataset.typed = 1; onChange(i.dataset.oq); });
}
