// Portail d'administration : sections, droits par membre de l'équipe, gestion complète
import { stateText } from './ordstate.js?v=__V__';
import { noW } from './num.js?v=__V__';
import { join, putPriv, tidy, left, srv } from './priv.js?v=__V__';
import { morph, typingIn } from './morph.js?v=__V__';
import { waits, BUSY } from './demand.js?v=__V__';
import { cashDue, speedPart, oldGaps, paused, split, rateAt, rateLog } from './money.js?v=__V__';
import { baseLayers, carIcon } from './maps.js?v=__V__';
import { SECTIONS, PERMS, ROLES } from './admin-i18n.js?v=__V__';
import { OWNER_UID } from './config.js?v=__V__';
import { newCode, hashCode, cents } from './wallet.js?v=__V__';
import { initTreso } from './treso.js?v=__V__';
import { initHelpAdmin } from './helpadmin.js?v=__V__';
import { initSupport } from './support.js?v=__V__';
import { initDesk, pubName } from './supportdesk.js?v=__V__';
import { sortOrders } from './ordtabs.js?v=__V__';
import { initConnectAdmin } from './connectadmin.js?v=__V__';
import { initContractsAdmin } from './contractsadmin.js?v=__V__';
import { initDispatchAdmin } from './dispatchadmin.js?v=__V__';
import { TOPUP_URL, SEC_URL } from './config.js?v=__V__';
import { estimate as costEst, activity as costAct, budget as costBud, alerts as costAlerts } from './costs.js?v=__V__';
import { svcState, MODES, modeOf, pubOk, WS } from './svcperm.js?v=__V__';

export function initAdmin(ctx) {
  const { $, $$, esc, t, eur, nm, T, SV, SKS } = ctx;
  const S = { tplog: [], tpErr: {}, tpBusy: {}, tpOk: '', tpSeen: null, demoCode: null, edit: {}, sec: (() => { try { return new URLSearchParams(location.search).get('asec') || 'dash'; } catch (e) { return 'dash'; } })(), allPros: [], privs: [], admins: [], reqs: [], vch: [], wds: [], wals: [], buys: [], fleets: [], alerts: [], revs: [], card: null, open: null, confirm: null, f: { orders: 'all', drivers: 'pending', restos: 'pending', svc: 'all', per: '7', secu: 'all', secl: 'all' }, q: {}, msg: '' };
  const lang = () => ctx.lang();
  const SP = initSupport({ esc: ctx.esc, lang: () => ctx.lang(), uid: () => ctx.uid(), S, orders: () => ctx.orders(), restos: () => ctx.restos(), pros: () => ctx.pros(), P: ctx.P, nm: x => ctx.nm(x), t: k => ctx.t(k), stLabel: o => ordSt(o), eur: x => ctx.eur(x),
    canAssist: () => can('support') || can('orders'), isOwner: () => isOwner(), store: () => ctx.store(), rerender: () => ctx.rerender(), render: () => render(), inbox: () => tkInbox(), priv: id => priv(id),
    counts: () => (DK ? DK.counts() : {}), openConv: (u, o) => (DK ? DK.openConv(u, o) : null), select: id => DK && DK.select(id), myName: () => pubName(adm() || {}), push: (ty, id) => supPush(ty, id) });
  const DP = initDispatchAdmin({ esc: ctx.esc, cfg: () => ctx.cfg(), lang: () => ctx.lang(), S, conf: () => S.conf, orders: () => ctx.orders(), pros: () => (S.allPros.length ? S.allPros : ctx.pros()), canEdit: () => isOwner(), secUrl: SEC_URL, store: () => store(), put: (...a) => ctx.put(...a), rerender: () => ctx.rerender(),
    go: sec => { S.sec = sec; render(); }, eur: x => ctx.eur(x), comm: () => ctx.comm(), rcomm: () => ctx.rcomm(), rcommOf: o => ctx.rcommOf(o), tickets: () => S.tk || [], who: id => who(id) });
  const CXA = initConnectAdmin({ esc: ctx.esc, lang: () => ctx.lang(), store: () => ctx.store(), can: p => can(p), canR: p => canR(p), conf: () => S.conf, secUrl: SEC_URL, isOwner: () => isOwner(), rerender: () => { if (S.sec === 'connect') ctx.rerender(); },
    diag: async () => { const st = store(); if (st.mode !== 'firebase') return { ok: false, err: 'mode démo' }; const tk = await st.token(); const r = await fetch(SEC_URL + '/c/diag', { method: 'POST', headers: { Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' }, body: '{}' }); return r.json(); } });
  // Contrats et documents : l'activation des nouveaux comptes passe par cette rubrique quand elle est en service (config/contracts.on)
  const KA = initContractsAdmin({ esc: ctx.esc, t: k => ctx.t(k), lang: () => ctx.lang(), store: () => ctx.store(), conf: () => (S.conf || {}).contracts, lists: { pro: () => (S.allPros.length ? S.allPros : ctx.pros()), resto: () => ctx.restos(), fleet: () => S.fleets }, priv: id => priv(id), can: p => can(p), canR: p => canR(p), isOwner: () => isOwner(),
    comm: () => ctx.comm(), rcomm: id => ctx.rcomm(id), placeAr: id => ((ctx.P || {})[id] || {}).a || '', native: () => (ctx.native ? ctx.native() : null), rerender: () => ctx.rerender() });
  const viaCtr = id => `<button class="pri" data-aa="ctr-go" data-id="${esc(id)}">📄 ${esc(t('s_contracts'))}</button>`;
  const HA = initHelpAdmin({ esc: ctx.esc, lang: () => ctx.lang(), conf: () => S.conf, canEdit: () => can('support') || can('settings'), put: (...a) => ctx.put(...a), rerender: () => ctx.rerender() });
  const store = () => ctx.store();
  // Speed Support dans Speed Admin : la console des conversations est créée une fois (écoute en temps réel) et gardée entre les affichages
  let DK = null, dkRoot = null, supN = { msgs: 0, unread: 0, wait: 0, urg: 0, inbox: 0 };
  function supPush(type, id) { const st = store(); if (!st || st.mode !== 'firebase') return; st.token().then(tk => fetch(SEC_URL + '/push/ev', { method: 'POST', headers: { Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' }, body: JSON.stringify({ type, id }) })).catch(() => {}); }
  function startDesk() {
    if (DK) return; dkRoot = document.createElement('div'); dkRoot.className = 'desk deskadm'; dkRoot.id = 'desk';
    DK = initDesk(dkRoot, { store: () => store(), uid: () => ctx.uid(), me: () => ({ ...(adm() || {}) }), lang: () => lang(), embedded: true, push: (ty, id) => supPush(ty, id),
      staff: () => S.admins || [],
      canCall: () => !!(ctx.connect && ctx.connect().on()), call: (id, name) => ctx.connect && ctx.connect().call(id, name),
      // conversation transférée : bandeau visible partout dans Speed Admin (un appui ouvre la conversation)
      notify: (msg, id) => { let el = document.getElementById('suptoast'); if (!el) { el = document.createElement('button'); el.id = 'suptoast'; el.className = 'suptoast'; document.body.appendChild(el); el.onclick = () => { el.hidden = true; S.sec = 'support'; SP.setTab('conv'); render(); if (el.dataset.id) DK.select(el.dataset.id); }; }
        el.textContent = msg; el.dataset.id = id || ''; el.hidden = false; clearTimeout(el._t); el._t = setTimeout(() => { el.hidden = true; }, 10000); }, readOnly: !(can('support') || can('orders') || can('clients')),
      // journal d'activité (lisible par le propriétaire) : prises, reprises et transferts de conversations
      log: (act, id, d) => { const st = store(); st.put('adminlog', 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), { by: ctx.uid(), em: st.email || '', act, c: 'sup', id: String(id), v: JSON.stringify(d).slice(0, 600), at: Date.now() }).catch(() => {}); },
      who: uid => { const p = priv(uid), x = p.client || p.pro || p.resto || p.fleet || {}; return { name: [x.fn, x.ln].filter(Boolean).join(' ') || x.rn || x.co || '', ph: x.ph || '', fn: x.fn, ln: x.ln, rn: x.rn, em: x.em }; },
      onCount: n => { const ch = n.msgs !== supN.msgs || n.unread !== supN.unread || n.wait !== supN.wait || n.urg !== supN.urg; supN = n; if (ch) { supBadge(); if (S.sec === 'dash') ctx.rerender(); } } });
  }
  function supBadge() { const b = document.querySelector('#anav [data-asec="support"]'); if (!b) return; let i = b.querySelector('i'); const n = supN.msgs || 0; if (!n) { if (i) i.remove(); return; } if (!i) { i = document.createElement('i'); b.appendChild(i); } i.textContent = String(n); }
  const adm = () => (store() && store().admin) || null;
  // seul un compte au rôle explicite « owner » est propriétaire ; « staff » n'a que ses droits ; sans rôle (ou rôle inconnu) : aucun droit
  // propriétaire = l'identifiant Firebase fixé (OWNER_UID) ET le rôle « owner » ; « owner » sur une autre fiche ne donne rien
  // démonstration (tests) : le propriétaire de démo, ou celui fixé par le test ; en ligne : uniquement OWNER_UID
  const demo = () => !!(store() && store().mode === 'demo');
  const ownerId = () => demo() ? (window.__demoOwner || ctx.uid()) : OWNER_UID;
  const isOwner = () => { const a = adm(); return !!a && a.role === 'owner' && !!ownerId() && ctx.uid() === ownerId() && !/^__OWNER/.test(ownerId()); };
  const legacy = () => { const a = adm(); return !!a && !isOwner() && a.role !== 'staff'; };
  // tarifs, commissions, primes, devise, numéros bloqués : modifiés par le propriétaire seulement (règles Firebase v30) ; l'équipe autorisée les consulte
  const LOCKT = { ar: '🔒 الأسعار والعمولات يغيّرها المالك فقط. يمكنك الاطلاع عليها.', fr: '🔒 Seul le propriétaire modifie les tarifs et les commissions. Vous pouvez les consulter.', en: '🔒 Only the owner changes prices and commissions. You can view them.' };
  function lockTar() { const ro = !isOwner(), r = $('#as-settings'); if (!r) return; r.querySelectorAll('#comm,#rcomm,#cur,#rate,[data-c],#wfree,#snp,#snf,#snt,#szn,#ssave,#bonTi,#bonP,#bonSave,#blk,#stackp,[data-sc],#scqr').forEach(x => { x.disabled = ro; });
    let n = r.querySelector('#tarlock'); if (ro && !n) { n = document.createElement('p'); n.id = 'tarlock'; n.className = 'note'; r.prepend(n); } if (n) { n.hidden = !ro; n.textContent = LOCKT[lang()] || LOCKT.fr; } }
  const can = p => { const a = adm(); if (!a) return false; if (isOwner()) return true; if (a.role !== 'staff') return false; return p === 'dash' || !!(a.perms && a.perms[p]); };
  // auditeur : voit tout, ne peut rien modifier (vérifié aussi dans les règles Firestore)
  const hasA = p => { const a = adm(); return !!a && !!(a.perms && a.perms[p]); };
  const canR = p => can(p) || hasA('audit');
  const roOnly = () => hasA('audit') && !isOwner() && !['orders', 'drivers', 'restos', 'clients', 'finance', 'settings', 'marketing', 'support'].some(p => hasA(p));
  const secs = () => SECTIONS.filter(s => s === 'team' || s === 'tech' ? isOwner() : s === 'contracts' ? canR('contracts') || (KA.on() && (canR('drivers') || canR('restos'))) : s === 'cities' ? canR('settings') : s === 'growth' ? can('marketing') || canR('settings') : s === 'dash' ? true : s === 'fleets' ? canR('drivers') : s === 'map' ? canR('drivers') || canR('orders') : s === 'cash' || s === 'treso' || s === 'billing' ? canR('finance') : s === 'company' ? canR('finance') || canR('settings') : s === 'settings' ? canR('settings') || can('marketing') : s === 'clients' || s === 'secu' ? canR('clients') || can('support') : s === 'help' ? can('support') || canR('settings') : s === 'support' ? can('support') || canR('orders') || can('clients') : s === 'connect' ? canR('settings') || canR('orders') || can('support') : s === 'dispatch' ? canR('orders') || canR('settings') : s === 'profit' ? canR('finance') || canR('orders') : canR(s));
  // motif obligatoire + historique de la commande (qui, quand, quoi, pourquoi)
  const why = () => { const r = (prompt(t('why_q')) || '').trim(); if (!r) { alert(t('why_req')); return null; } return r.slice(0, 200); };
  const hist = (o, act, w, x) => [...(o.hist || []), { at: Date.now(), by: (adm() || {}).name || ctx.uid(), act, why: w || '', ...(x || {}) }].slice(-40);
  const comm = () => ctx.comm();
  const tipA = o => Math.max(0, +o.tip || 0), base = o => split(o, 0).base;
  // formule unique de l'argent (js/money.js) : la même dans Speed Driver, Speed Fleet et les relevés hebdomadaires
  const grpP = () => ({ from: +(ctx.cfg().grpFrom) || 0, sw: ctx.cfg().grpSw || [] }), grpFrom = () => grpP().from, cAt = o => rateAt(o, comm(), ctx.cfg().commH), dcomm = o => speedPart(o, cAt(o), grpP());
  // commande envoyée par le restaurant lui-même (téléphone, WhatsApp) : aucune commission sur ses plats, comme sur sa facture
  const rcomOf = o => o.service === 'food' && o.src !== 'store' ? Math.round((+o.sub || 0) * ctx.rcommOf(o)) / 100 : 0;
  const commOf = o => dcomm(o) + rcomOf(o);
  // Trésorerie et dépenses : apports du propriétaire, dépenses, remboursements (collection séparée « treso »)
  const TR = initTreso({ $, esc, lang: () => lang(), store: () => store(), uid: () => ctx.uid(), isOwner: () => isOwner(), can: p => can(p), isTech: () => hasA('tech'),
    name: () => (adm() || {}).name || (adm() || {}).em || '', sypRate: () => (+(ctx.cfg() || {}).rate || 0) * 100, // ancienne livre
    revenue: (from, to) => { const a = from ? new Date(from + 'T00:00').getTime() : 0, b = to ? new Date(to + 'T23:59:59.999').getTime() : Infinity; return ctx.orders().filter(x => x.status === 3 && (x.doneAt || x.createdAt || 0) >= a && (x.doneAt || x.createdAt || 0) <= b).reduce((s, x) => s + commOf(x) - (+x.cdisc || 0), 0); },
    rerender: () => { if (S.sec === 'treso') render(); } });
  const day = o => new Date(o.doneAt || o.createdAt || 0);
  const today = () => new Date().toDateString();
  const stLabel = s => t('st_' + (s || 'pending'));
  const stCls = s => ({ approved: 's3', suspended: 's9', rejected: 's9' }[s] || 's0');
  const ordSt = o => stateText(o, lang(), t('cancelled')) ?? (((SV[o.service]?.k === 'job') ? T[lang()].stJob : T[lang()].stNow)[o.status] || '');
  const fdt = ms => ms ? new Date(ms).toLocaleString({ fr: 'fr-FR', ar: 'ar-SY', en: 'en-GB' }[lang()] || 'fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
  const priv = id => S.privs.find(p => p.id === id) || {};
  // téléphone du client : plus dans la commande (protégé), on le prend dans ses coordonnées privées
  const cph = o => o.cphone || (priv(o.cid).client && priv(o.cid).client.ph) || '';
  const qmatch = (k, ...vals) => { const q = (S.q[k] || '').trim().toLowerCase(); return !q || vals.some(v => String(v || '').toLowerCase().includes(q)); };
  // icônes de navigation (traits simples)
  const IC = { contracts: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h3"/>', company: '<path d="M3 21h18M5 21V7l7-4 7 4v14"/><path d="M9 10h1M14 10h1M9 14h1M14 14h1M10 21v-3h4v3"/>', billing: '<path d="M6 2h9l4 4v16H6z"/><path d="M14 2v5h5M9 12h7M9 16h7M9 8h3"/>', connect: '<path d="M5 4h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/><path d="M15 3a6 6 0 0 1 6 6M15 7a2 2 0 0 1 2 2"/>', dispatch: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="8" r="2.5"/><circle cx="9" cy="18" r="2.5"/><path d="M8 7.5l7.6 0M7 8.3l1.6 7.3M16.6 10.2l-5.8 6"/>', profit: '<path d="M4 19V5M4 19h16"/><path d="M7 15l4-4 3 3 5-6"/>', support: '<path d="M4 13v-1a8 8 0 0 1 16 0v1"/><rect x="3" y="13" width="4" height="6" rx="1.5"/><rect x="17" y="13" width="4" height="6" rx="1.5"/><path d="M19 19c0 1.5-2 2.5-5 2.5"/>', help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01"/>', secu: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1.5"/>', treso: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4M16 6V4H8v2"/>', growth: '<path d="M3 11l14-6v14L3 13zM17 8h2a2 2 0 0 1 0 4h-2M6 13l1 6h3l-1-5"/>', cities: '<circle cx="12" cy="10" r="3"/><path d="M12 21s-7-5.6-7-11a7 7 0 0 1 14 0c0 5.4-7 11-7 11z"/>', tech: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>', dash: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    orders: '<path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 7h6M9 11h6M9 15h4"/>', drivers: '<path d="M5 17h14M6 17l1.5-6h9L18 17"/><circle cx="8" cy="18.5" r="1.5"/><circle cx="16" cy="18.5" r="1.5"/><path d="M9 11l1-3h4l1 3"/>',
    fleets: '<rect x="2" y="7" width="12" height="9" rx="1.5"/><path d="M14 10h4l3 3v3h-7"/><circle cx="6" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/>', restos: '<path d="M3 9l1.5-5h15L21 9"/><path d="M4 9v11h16V9"/><path d="M3 9h18"/><path d="M10 20v-5h4v5"/>',
    clients: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.5c1.6.8 2.6 2.6 3 5.5"/>', finance: '<rect x="2.5" y="6" width="19" height="13" rx="2"/><path d="M2.5 10h19"/><path d="M16 15h2"/>',
    map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
    cash: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.8"/><path d="M6 9v.01M18 15v.01"/>',
    settings: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>', team: '<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>' };
  const ico = k => `<svg class="aico" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k] || ''}</svg>`;
  const chips = (k, opts) => `<div class="fchips">${opts.map(([v, l]) => `<button data-af="${k}" data-v="${v}" class="${S.f[k] === v ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
  const searchBox = k => `<input class="asearch" data-aq="${k}" value="${esc(S.q[k] || '')}" placeholder="${esc(t('search'))}">`;
  // Suppression complète d'un compte (propriétaire) : profil, pièces d'identité, fiche chauffeur / restaurant / flotte ;
  // le compte est marqué « supprimé » (deleted/{uid}) : il ne peut plus se réinscrire ni commander. Les commandes passées restent pour la comptabilité.
  // Une flotte est d'abord retirée par le serveur (workers/fleet/manage.js) : comptes archivés, employés sans accès, en une seule opération.
  // Si cette étape échoue, rien n'est supprimé. Ses finances (fleetx, archive) ne sont jamais effacées.
  async function delAccount(uid) {
    const st = store(), x = S.allPros.find(y => y.id === uid) || {}, fl = (S.fleets || []).some(y => y.id === uid);
    try { if (fl && st.mode === 'firebase') await srv(st, SEC_URL, '/f/retire', { id: uid }); else { await st.put('deleted', uid, { at: Date.now(), by: ctx.uid() }); if (fl) await st.del('fleets', uid); } } catch (e) { console.warn(e); alert((DELNO[lang()] || DELNO.fr) + ' (' + (e.message || e) + ')'); return; }
    await Promise.all([st.del('private', uid), st.del('pros', uid), st.del('restos', uid), st.del('prosx', uid), st.del('proswk', uid), st.del('ids', uid),
      ...['id', 'shop', 'lic', 'creg', 'vehs', 'other'].map(k => st.del('pdocs/' + uid + '/f', k)),
      ...(x.docs && x.docs.length ? x.docs : ['id', 'selfie', 'car', 'reg', 'lic', 'check']).map(k => st.del('ids/' + uid + '/photos', k))].map(p => p.catch(() => {})));
  }
  const DELNO = { ar: 'لم يُحذف شيء. أعد المحاولة', fr: 'Rien n’a été supprimé. Réessayez', en: 'Nothing was deleted. Try again' };
  const DELO = { ar: 'حذف الطلب', fr: 'Supprimer la commande', en: 'Delete order' };
  const del2 = (kind, id) => S.confirm === kind + id ? `<button class="danger" data-aa="${kind}-del" data-id="${esc(id)}">${esc(t('a_confirmAcc'))}</button>` : `<button class="danger" data-aa="ask" data-k="${kind}" data-id="${esc(id)}">🗑 ${esc(kind === 'o' ? DELO[lang()] || DELO.fr : t('a_delAcc'))}</button>`;

  // ---------- sections ----------
  // tâches qui attendent une action (affichées en tête du tableau de bord)
  // identifiant Speed unique et stable du chauffeur (calculé depuis son compte : aucune écriture)
  const spid = id => { let h = 2166136261; for (const c of String(id)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return 'SPD-' + h.toString(36).toUpperCase().padStart(7, '0').slice(-7); };
  // ---------- détection des comptes suspects (sur les données déjà chargées) ----------
  function risks() {
    const o = ctx.orders(), now = Date.now(), L = [], by = (k, f) => { const m = {}; o.filter(f).forEach(x => { const id = x[k]; if (id) m[id] = (m[id] || 0) + 1; }); return m; };
    const cAll = by('cid', x => (x.createdAt || 0) > now - 30 * 864e5), cCan = by('cid', x => x.status === -1 && (x.createdAt || 0) > now - 30 * 864e5);
    Object.keys(cCan).forEach(id => { if (cCan[id] >= 4 && cCan[id] / cAll[id] >= 0.5) L.push({ k: 'rk_ccan', who: (o.find(x => x.cid === id) || {}).cname || id, n: cCan[id] + '/' + cAll[id], go: 'clients' }); });
    const dRef = by('pid', x => x.refund && (x.createdAt || 0) > now - 30 * 864e5); Object.keys(dRef).forEach(id => { if (dRef[id] >= 3) L.push({ k: 'rk_dref', who: (o.find(x => x.pid === id) || {}).pname || id, n: dRef[id], go: 'drivers' }); });
    const ph = {}; (S.privs || []).forEach(p => { const v = String((p.client && p.client.ph) || (p.pro && p.pro.ph) || '').replace(/\D/g, '').slice(-9); if (v.length >= 8) (ph[v] = ph[v] || []).push(p.id); });
    Object.entries(ph).forEach(([v, ids]) => { if (ids.length > 1) L.push({ k: 'rk_dup', who: '…' + v.slice(-4), n: ids.length, go: 'clients' }); });
    const pair = by('pc', x => x.status === 3 && x.cdisc > 0 && (x.createdAt || 0) > now - 30 * 864e5 && (x.pc = x.cid + '|' + x.pid)); Object.entries(pair).forEach(([k, n]) => { if (n >= 5) { const x = o.find(y => y.cid + '|' + y.pid === k) || {}; L.push({ k: 'rk_pair', who: (x.cname || '?') + ' ↔ ' + (x.pname || '?'), n, go: 'orders' }); } });
    return L;
  }
  function riskHtml() { const L = risks(); return `<section class="apanel"><div class="aph"><h3>🛡️ ${esc(t('rk_t'))}</h3><span class="note">${esc(t('rk_s'))}</span></div>${L.length ? `<div class="scroll"><table><thead><tr><th>${esc(t('rk_type'))}</th><th>${esc(t('rk_who'))}</th><th>${esc(t('rk_n'))}</th><th></th></tr></thead><tbody>${L.slice(0, 30).map(x => `<tr><td>${esc(t(x.k))}</td><td><b>${esc(x.who)}</b></td><td>${esc(String(x.n))}</td><td><button data-ago="${x.go}">${esc(t('seeAll'))}</button></td></tr>`).join('')}</tbody></table></div>` : `<p class="note">✓ ${esc(t('rk_none'))}</p>`}</section>`; }
  // ---------- villes et zones : activation, tarifs propres (nouvelles commandes seulement), responsable régional ----------
  function cities() {
    const C = (S.conf && S.conf.cities) || {}, ro = !isOwner(), keys = Object.keys(ctx.P || {}).sort((a, b) => nm(a).localeCompare(nm(b))), q = (S.q.cities || '').toLowerCase();
    const mgrs = (S.admins || []).filter(a => a.active !== false), o = ctx.orders(), now = Date.now();
    const rows = keys.filter(k => !q || nm(k).toLowerCase().includes(q)).map(k => { const c = C[k] || {}, n = o.filter(x => x.from === k && (x.createdAt || 0) > now - 30 * 864e5).length; const inp = f => `<input type="number" step="any" min="0" data-cty="${esc(k)}" data-k="${f}" value="${c[f] ?? ''}" placeholder="${esc(String(ctx.cfg()[f] ?? ''))}" ${ro ? 'disabled' : ''}>`;
      return `<tr class="${c.on === false ? 'off' : ''}"><td><b>${esc(nm(k))}</b><br><span class="note">${n} ${esc(t('cty_30'))}</span></td><td><label class="chk"><input type="checkbox" data-cty="${esc(k)}" data-k="on" ${c.on === false ? '' : 'checked'} ${ro ? 'disabled' : ''}> ${esc(t(c.on === false ? 'cty_off' : 'cty_on'))}</label></td><td>${inp('tb')}</td><td>${inp('tk')}</td><td>${inp('fb')}</td><td>${inp('fk')}</td><td>${isOwner() ? `<select data-cty="${esc(k)}" data-k="mgr"><option value="">—</option>${mgrs.map(a => `<option value="${esc(a.id)}" ${c.mgr === a.id ? 'selected' : ''}>${esc(a.name || a.email || a.id)}</option>`).join('')}</select>` : esc((mgrs.find(a => a.id === c.mgr) || {}).name || '—')}</td></tr>`; }).join('');
    return `<section class="apanel"><div class="aph"><h3>🗺️ ${esc(t('cty_t'))}</h3>${searchBox('cities')}</div><p class="note">${esc(t('cty_s'))}</p>
      <div class="scroll"><table><thead><tr><th>${esc(t('cty_c'))}</th><th>${esc(t('cty_st'))}</th><th>${esc(t('tb'))}</th><th>${esc(t('tk'))}</th><th>${esc(t('fb'))}</th><th>${esc(t('fk'))}</th><th>${esc(t('cty_mgr'))}</th></tr></thead><tbody>${rows}</tbody></table></div><p class="note" id="ctymsg"></p></section>`;
  }
  // ---------- bugs : erreurs réelles des téléphones (errlog), analyse du robot (bugs), approbation des corrections ----------
  const SEV = { h: ['bg_h', 's9'], m: ['bg_m', 's2'], l: ['bg_l', 's1'] };
  function bugList() {
    const G = new Map();
    (S.errlog || []).forEach(e => { const g = G.get(e.sig) || { sig: e.sig, m: e.m, src: e.src, apps: new Set(), devs: new Map(), vs: new Set(), n: 0, first: e.at, last: e.at };
      g.n++; g.apps.add(e.app); g.devs.set((e.dev || '?') + ' · ' + (e.os || ''), (g.devs.get((e.dev || '?') + ' · ' + (e.os || '')) || 0) + 1); g.vs.add(e.v); g.first = Math.min(g.first, e.at); g.last = Math.max(g.last, e.at); G.set(e.sig, g); });
    (S.bugs || []).filter(b => b.id[0] !== '_').forEach(b => { if (!G.has(b.id)) G.set(b.id, { sig: b.id, m: b.m || '', src: b.src || '', apps: new Set(b.apps || []), devs: new Map((b.devs || []).map(d => [d, 1])), vs: new Set(b.vs || []), n: b.n || 0, first: b.first || 0, last: b.last || 0 }); });
    return [...G.values()].map(g => { const b = (S.bugs || []).find(x => x.id === g.sig) || {};
      const sev = b.sev || (g.n >= 10 || /write-refused|permission|Cannot read|is not a function|undefined|TypeError/i.test(g.m) ? 'h' : g.n >= 3 ? 'm' : 'l');
      return { ...g, b, sev, st: b.status || 'new' }; }).sort((a, b) => ({ h: 0, m: 1, l: 2 }[a.sev] - { h: 0, m: 1, l: 2 }[b.sev]) || b.last - a.last);
  }
  function bugsHtml() {
    const f = S.bugf || 'todo', L = bugList(), done = x => ['fixed', 'merged', 'ignored'].includes(x.st), sel = L.filter(x => f === 'all' || (f === 'done' ? done(x) : !done(x)));
    const R = (S.bugs || []).find(x => x.id === '_robot'), d = ms => ms ? new Date(ms).toLocaleString() : '—';
    const stl = x => t('bs_' + x.st) || x.st;
    return `<section class="apanel"><div class="aph"><h3>🤖 ${esc(t('bg_t'))}</h3><div class="fchips">${[['todo', t('bg_todo', L.filter(x => !done(x)).length)], ['done', t('bg_done', L.filter(done).length)], ['all', t('all')]].map(([v, l]) => `<button data-aa="bug-f" data-id="${v}" class="${f === v ? 'on' : ''}">${esc(l)}</button>`).join('')}</div></div>
      <p class="note">${esc(t('bg_s'))} ${R ? esc(t('bg_robot', d(R.at), R.msg || '')) : esc(t('bg_norobot'))}</p>
      ${(() => { const M = (S.bugs || []).find(x => x.id === '_monitor'), late = !M || Date.now() - (M.at || 0) > 45 * 60000;
        return `<p class="note" style="font-weight:600;color:${late ? '#b45309' : M.ok ? '#047857' : '#b91c1c'}">🛰️ ${esc(late ? t('mn_none') : t('mn_last', d(M.at)))} ${M ? esc(M.msg || '') : ''}</p>`; })()}
      ${sel.length ? `<div class="scroll"><table><thead><tr><th>${esc(t('bg_sev'))}</th><th>${esc(t('bg_err'))}</th><th>${esc(t('bg_dev'))}</th><th>${esc(t('bg_n'))}</th><th>${esc(t('bg_st'))}</th><th>${esc(t('bg_fix'))}</th><th></th></tr></thead><tbody>${sel.map(x => `<tr>
        <td><span class="st ${SEV[x.sev][1]}">${esc(t(SEV[x.sev][0]))}</span></td>
        <td><b>${esc(x.m)}</b><br><span class="note">${esc([...x.apps].join(', '))} · ${esc(x.src || '')} · v ${esc([...x.vs].slice(-2).join(', '))}</span>${x.b.cause ? `<br><span class="note">🔎 ${esc(x.b.cause)}</span>` : ''}</td>
        <td><span class="note">${[...x.devs.entries()].slice(0, 4).map(([k, n]) => esc(k) + ' ×' + n).join('<br>')}</span></td>
        <td>${x.n}<br><span class="note">${esc(d(x.last))}</span></td>
        <td>${esc(stl(x))}${x.b.approve ? ' ✓' : ''}</td>
        <td>${x.b.fix ? esc(x.b.fix) : '—'}${x.b.pr ? `<br><a class="lnk" href="${esc(x.b.pr)}" target="_blank" rel="noopener">${esc(t('bg_pr'))}</a>` : ''}${x.b.sensitive ? `<br><b class="err">${esc(t('bg_sens'))}</b>` : ''}${x.b.issue ? `<br><a class="lnk" href="${esc(x.b.issue)}" target="_blank" rel="noopener">${esc(t('bg_issue'))}</a>` : ''}</td>
        <td>${isOwner() ? (x.b.pr && (!x.b.approve || x.b.reapprove) && !done(x) ? `<button class="pri" data-aa="bug-ok" data-id="${esc(x.sig)}">${esc(t('bg_ok'))}</button>` : '') + (!done(x) ? `<button data-aa="bug-ign" data-id="${esc(x.sig)}">${esc(t('bg_ign'))}</button>` : `<button data-aa="bug-re" data-id="${esc(x.sig)}">${esc(t('bg_re'))}</button>`) : ''}</td></tr>`).join('')}</tbody></table></div>` : `<p class="note">✓ ${esc(t('bg_none'))}</p>`}
      <p class="note">⏪ ${esc(t('bg_rb'))} <a class="lnk" href="https://github.com/speedsweida/speed/actions/workflows/rollback.yml" target="_blank" rel="noopener">${esc(t('bg_rbL'))}</a></p></section>`;
  }
  // ---------- centre technique (propriétaire seulement) ----------
  // Sécurité des comptes : comptes vérifiés ou non, envois, échecs, réinitialisations, tentatives suspectes
  function secuSec() {
    const A = S.secA || [], Lg = S.secL || [], day = Date.now() - 864e5, f = S.f.secu || 'all', q = (S.q.secu || '').trim().toLowerCase();
    const cnt = o => Lg.filter(x => x.at >= day && (Array.isArray(o) ? o.includes(x.op) : x.op === o)).length;
    const ok = A.filter(a => a.ev).length, acc = A.filter(a => (f === 'all' || (f === 'ok' ? a.ev : !a.ev)) && (!q || String(a.em || '').toLowerCase().includes(q))).sort((a, b) => (b.vAt || b.at || 0) - (a.vAt || a.at || 0)).slice(0, 200);
    const opL = t('sc_op'), bad = o => ['send_fail', 'suspect', 'limit', 'v_fail', 'r_fail'].includes(o);
    const lg = Lg.filter(x => (S.f.secl || 'all') === 'all' || ((S.f.secl === 'bad') ? bad(x.op) : (S.f.secl === 'reset') ? x.op.startsWith('r_') : x.op.startsWith('v_'))).filter(x => !q || String(x.em || '').toLowerCase().includes(q)).slice(0, 200);
    return `<p class="note">${esc(t('sc_how'))}</p>
      <div class="kpis4"><div class="card kpi"><span class="note">${esc(t('sc_ok'))}</span><strong>${ok}</strong></div><div class="card kpi gold"><span class="note">${esc(t('sc_wait'))}</span><strong>${A.length - ok}</strong></div>
      <div class="card kpi"><span class="note">${esc(t('sc_sent'))}</span><strong>${cnt(['v_send', 'r_req'])}</strong></div><div class="card kpi"><span class="note">${esc(t('sc_fail'))}</span><strong>${cnt('send_fail')}</strong></div>
      <div class="card kpi"><span class="note">${esc(t('sc_reset'))}</span><strong>${cnt(['r_req', 'r_unknown'])} / ${cnt('r_ok')}</strong></div><div class="card kpi ${cnt(['suspect', 'limit']) ? 'gold' : ''}"><span class="note">${esc(t('sc_susp'))}</span><strong>${cnt(['suspect', 'limit'])}</strong></div></div>
      ${searchBox('secu')}
      <section class="apanel"><h3>👤 ${esc(t('sc_acc'))} (${A.length})</h3>${chips('secu', [['all', t('all')], ['wait', t('sc_wait')], ['ok', t('sc_ok')]])}
      ${acc.length ? `<div class="scroll"><table class="stack"><tbody>${acc.map(a => `<tr><td dir="ltr">${esc(a.em || '')}</td><td>${a.ev ? '✅ ' + esc(t('sc_okOne')) : '⏳ ' + esc(t('sc_waitOne'))}</td><td class="note">${esc(fdt(a.vAt || a.at))}</td></tr>`).join('')}</tbody></table></div>` : `<p class="note">${esc(t('none'))}</p>`}</section>
      <section class="apanel"><h3>🕘 ${esc(t('sc_log'))} (${Lg.length})</h3>${chips('secl', [['all', t('all')], ['verify', t('sc_fv')], ['reset', t('sc_fr')], ['bad', t('sc_fb')]])}
      ${lg.length ? `<div class="scroll"><table class="stack"><tbody>${lg.map(x => `<tr class="${bad(x.op) ? 'warnrow' : ''}"><td class="note">${esc(fdt(x.at))}</td><td>${bad(x.op) ? '⚠️ ' : ''}${esc(opL[x.op] || x.op)}</td><td dir="ltr">${esc(x.em || '')}</td><td class="note">${esc((t('sc_why')[x.why] || x.why || '') + (x.err ? ' · ' + x.err : ''))}</td></tr>`).join('')}</tbody></table></div>` : `<p class="note">${esc(t('none'))}</p>`}</section>`;
  }
  // ---------- coût technique estimé (aucune lecture en plus : calcul sur les données déjà chargées) ----------
  const costNow = () => { const a = costAct(ctx.orders(), S.allPros.length ? S.allPros : ctx.pros(), ctx.restos()); return { a, e: costEst(a) }; };
  function costHtml() {
    const { a } = costNow(), sim = S.costSim != null ? { ...a, perDay: S.costSim, drivers: Math.max(a.drivers, S.costSim / 20), restos: Math.max(a.restos, S.costSim / 60) } : a, e = costEst(sim), $u = x => x < 0.005 ? '0' : x.toFixed(2), pc = x => Math.round(x * 100);
    const row = (k, v) => `<tr><td>${esc(t(k))}</td><td class="n">${$u(v)} $</td></tr>`, q = (k, v) => `<div class="tile ${v > 1 ? 'bad' : v > .8 ? 'gold' : ''}"><span>${esc(t(k))}</span><strong>${pc(v)} %</strong></div>`;
    return `<section class="apanel" id="costp"><h3>💰 ${esc(t('co_t'))}</h3><p class="note">${esc(t('co_s'))}</p>
      <p class="note">${esc(t('co_act', Math.round(a.perDay), a.drivers, a.restos))}</p>
      <div class="row"><label><span>${esc(t('co_simN'))}</span><input id="cosim" type="number" min="0" step="500" value="${S.costSim != null ? S.costSim : ''}" placeholder="${Math.round(a.perDay)}"></label><button data-aa="co-sim">${esc(t('co_sim'))}</button></div>
      <div class="scroll"><table><thead><tr><th>${esc(t('co_svc'))}</th><th class="n">${esc(t('co_m'))}</th></tr></thead><tbody>
        ${row('co_r', e.c.reads)}${row('co_w', e.c.writes)}${row('co_eg', e.c.egress)}${row('co_st', e.c.storage)}${row('co_wk', e.c.worker)}
        <tr><td class="note">${esc(t('co_free'))}</td><td class="n">0 $</td></tr>
        <tr><th>${esc(t('co_tot'))}</th><th class="n">${$u(e.total)} $</th></tr><tr><td>${esc(t('co_po'))}</td><td class="n">${(e.perOrder * 100).toFixed(3)} ¢</td></tr></tbody></table></div>
      <h4>${esc(t('co_q'))}</h4><div class="tiles">${q('co_r', e.spark.r)}${q('co_w', e.spark.w)}${q('co_eg', e.spark.eg)}</div><p class="note">${esc(t('co_qS'))}</p>
      <div class="row"><label><span>${esc(t('co_b'))}</span><input id="cobud" type="number" min="0" step="5" value="${costBud.get() || ''}"></label><button data-aa="co-bud">${esc(t('save'))}</button></div><p class="note">${esc(t('co_bS'))}</p></section>`;
  }
  function tech() {
    const M = (S.conf && S.conf.maint) || {}, m = window.__fsm || null, apps = [['all', t('tc_all')], ['go', 'Speed Go'], ['driver', 'Speed Driver'], ['store', 'Speed Store'], ['fleet', 'Speed Fleet']];
    const E = (window.__errs || []).slice(-30).reverse(), n = k => (ctx[k] ? ctx[k]() : []).length;
    return bugsHtml() + `<section class="apanel"><h3>🛠️ ${esc(t('tc_mt'))}</h3><p class="note">${esc(t('tc_ms'))}</p>
        <div class="fperms">${apps.map(([k, l]) => `<label class="chk"><input type="checkbox" data-mnt="${k}" ${M[k] ? 'checked' : ''}> ${esc(l)}</label>`).join('')}</div>
        <label><span>${esc(t('tc_msg'))}</span><input id="mntmsg" maxlength="160" value="${esc(M.msg || '')}"></label><button class="pri" data-aa="mnt-save">${esc(t('save'))}</button><p class="note" id="mntok"></p></section>
      ${costHtml()}
      <section class="apanel"><h3>📊 ${esc(t('tc_use'))}</h3><p class="note">${esc(t('tc_useS'))}</p>
        <div class="tiles"><div class="tile"><span>${esc(t('tc_r'))}</span><strong>${m ? m.r : '—'}</strong></div><div class="tile"><span>${esc(t('tc_w'))}</span><strong>${m ? m.w : '—'}</strong></div><div class="tile"><span>${esc(t('tc_ord'))}</span><strong>${ctx.orders().length}</strong></div><div class="tile"><span>${esc(t('tc_pros'))}</span><strong>${n('pros')}</strong></div></div>
        <p class="note">${esc(t('tc_quota'))}</p></section>
      <section class="apanel"><h3>💾 ${esc(t('tc_bk'))}</h3><p class="note">${esc(t('tc_bkS'))}</p><button data-aa="bk-json">⬇️ ${esc(t('tc_bkB'))}</button></section>
      <section class="apanel"><h3>🧩 ${esc(t('tc_ver'))}</h3><p class="note">Web : <code>${esc((document.querySelector('script[src*="app.js"]') || {}).src?.split('v=')[1] || '—')}</code> · ${esc(navigator.userAgent.slice(0, 90))}</p><p class="note">${esc(t('tc_verS'))}</p></section>
      <section class="apanel"><h3>⚠️ ${esc(t('tc_err'))}</h3>${E.length ? `<div class="alog">${E.map(x => `<div class="alr"><span class="note">${esc(new Date(x.at).toLocaleTimeString())}</span> ${esc(x.m)}</div>`).join('')}</div>` : `<p class="note">✓ ${esc(t('tc_noerr'))}</p>`}<p class="note">${esc(t('tc_errS'))}</p></section>
      <section class="apanel"><h3>🔔 ${esc(t('tc_bud'))}</h3><p class="note">${esc(t('tc_budS'))}</p></section>`;
  }
  // ---------- marketing : bannières de Speed Go et suivi des campagnes (codes promo) ----------
  function growth() {
    const B = (S.ban || []).slice().sort((a, b) => (b.at || 0) - (a.at || 0)), o = ctx.orders(), now = Date.now(), ro = !can('marketing');
    const svcs = Object.keys(ctx.SV || {}), cities = Object.keys(ctx.P || {}).sort((a, b) => nm(a).localeCompare(nm(b)));
    const C = (S.cpns || []).map(c => { const L = o.filter(x => x.cpn === c.id && x.status !== -1); return { c, n: L.length, spent: L.reduce((a, x) => a + (+x.cdisc || 0), 0), gmv: L.filter(x => x.status === 3).reduce((a, x) => a + (+x.total || 0), 0) }; }).sort((a, b) => b.n - a.n);
    return `<section class="apanel"><h3>🖼️ ${esc(t('bn_t'))}</h3><p class="note">${esc(t('bn_s'))}</p>${ro ? '' : `
      <div class="row"><label><span>${esc(t('bn_ti'))}</span><input id="bnti" maxlength="50"></label><label><span>${esc(t('bn_tx'))}</span><input id="bntx" maxlength="120"></label></div>
      <div class="row"><label><span>${esc(t('bn_svc'))}</span><select id="bnsv"><option value="">—</option>${svcs.map(k => `<option value="${k}">${esc((T[lang()].svc || {})[k] || k)}</option>`).join('')}</select></label><label><span>${esc(t('bn_city'))}</span><select id="bnct"><option value="">${esc(t('bn_all'))}</option>${cities.map(k => `<option value="${esc(k)}">${esc(nm(k))}</option>`).join('')}</select></label></div>
      <div class="row"><label><span>${esc(t('bn_from'))}</span><input id="bnf" type="date"></label><label><span>${esc(t('bn_to'))}</span><input id="bnto" type="date"></label><label><span>${esc(t('bn_col'))}</span><select id="bncol"><option value="cyan">Cyan</option><option value="violet">Violet</option><option value="orange">Orange</option><option value="green">Vert</option></select></label></div>
      <button class="pri" data-aa="bn-add">${esc(t('bn_add'))}</button>`}
      ${B.length ? `<div class="scroll"><table><thead><tr><th>${esc(t('bn_ti'))}</th><th>${esc(t('bn_svc'))}</th><th>${esc(t('bn_city'))}</th><th>${esc(t('bn_per'))}</th><th>${esc(t('cty_st'))}</th><th></th></tr></thead><tbody>${B.map(b => { const live = b.on && (!b.from || b.from <= now) && (!b.to || b.to >= now); return `<tr><td><b>${esc(b.title || '')}</b><br><span class="note">${esc(b.txt || '')}</span></td><td>${esc(b.svc ? (T[lang()].svc || {})[b.svc] || b.svc : '—')}</td><td>${esc(b.city ? nm(b.city) : t('bn_all'))}</td><td>${esc(b.from ? new Date(b.from).toLocaleDateString() : '…')} → ${esc(b.to ? new Date(b.to).toLocaleDateString() : '…')}</td><td><span class="st ${live ? 's1' : 's9'}">${esc(live ? t('bn_live') : t('bn_off'))}</span></td><td>${ro ? '' : `<button data-aa="bn-tog" data-id="${esc(b.id)}">${esc(b.on ? t('bn_stop') : t('bn_go'))}</button>`}</td></tr>`; }).join('')}</tbody></table></div>` : `<p class="note">${esc(t('none'))}</p>`}</section>
      <section class="apanel"><h3>🎯 ${esc(t('cp_t'))}</h3><p class="note">${esc(t('cp_s'))}</p>${C.length ? `<div class="scroll"><table><thead><tr><th>Code</th><th>${esc(t('cp_uses'))}</th><th>${esc(t('cp_spent'))}</th><th>${esc(t('cp_gmv'))}</th><th>${esc(t('cty_st'))}</th></tr></thead><tbody>${C.map(x => `<tr><td><b>${esc(x.c.id)}</b> <span class="note">${x.c.pct ? esc(String(x.c.pct)) + ' %' : ''} max ${esc(eur(+x.c.max || 0))}</span></td><td>${x.n}</td><td>${esc(eur(x.spent))}</td><td>${esc(eur(x.gmv))}</td><td><span class="st ${x.c.on && x.c.until > now ? 's1' : 's9'}">${esc(x.c.on && x.c.until > now ? t('bn_live') : t('bn_off'))}</span></td></tr>`).join('')}</tbody></table></div>` : `<p class="note">${esc(t('none'))}</p>`}<p class="note">${esc(t('cp_more'))}</p></section>`;
  }
  // ---------- comptabilité complète : produits, charges, créances, dettes (sur les données chargées) ----------
  function books() {
    const o = ctx.orders().filter(x => x.status === 3), now = new Date(), months = Array.from({ length: 12 }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - (11 - i), 1); return { k: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'), a: d.getTime(), b: new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime() }; });
    const M = months.map(m => { const L = o.filter(x => (x.doneAt || x.createdAt || 0) >= m.a && (x.doneAt || x.createdAt || 0) < m.b); const rev = L.reduce((a, x) => a + commOf(x), 0), pr = L.reduce((a, x) => a + (+x.cdisc || 0), 0); return { ...m, n: L.length, gmv: L.reduce((a, x) => a + (+x.total || 0), 0), rev, pr, res: rev - pr }; });
    const { L, RL } = cashData(), rec = L.reduce((a, x) => a + Math.max(0, x.bal), 0) + RL.reduce((a, x) => a + Math.max(0, x.bal), 0), pay = (S.wals || []).reduce((a, w) => a + Math.max(0, +w.bal || 0), 0) / 100;
    const ref = (S.ledger || []).filter(x => x.kind === 'refund').reduce((a, x) => a + (+x.amt || 0), 0), Y = M.reduce((a, m) => ({ rev: a.rev + m.rev, pr: a.pr + m.pr, res: a.res + m.res }), { rev: 0, pr: 0, res: 0 });
    S.booksRows = M;
    return `<section class="apanel"><div class="aph"><h3>📚 ${esc(t('bk_t'))}</h3><button data-aa="bk-csv">⬇️ ${esc(t('bk_csv'))}</button></div><p class="note">${esc(t('bk_s'))}</p>
      <div class="tiles"><div class="tile hi"><span>${esc(t('bk_rev12'))}</span><strong>${esc(eur(Y.rev))}</strong></div><div class="tile"><span>${esc(t('bk_pr12'))}</span><strong>−${esc(eur(Y.pr))}</strong></div><div class="tile"><span>${esc(t('bk_rec'))}</span><strong>${esc(eur(rec))}</strong></div><div class="tile"><span>${esc(t('bk_pay'))}</span><strong>${esc(eur(pay))}</strong></div></div>
      <p class="note">${esc(t('bk_recN'))} · ${esc(t('bk_payN'))} · ${esc(t('bk_ref'))} : ${esc(eur(ref))}</p>
      <div class="scroll"><table><thead><tr><th>${esc(t('bk_m'))}</th><th>${esc(t('fin_count'))}</th><th>${esc(t('d_gmv'))}</th><th>${esc(t('bk_rev'))}</th><th>${esc(t('d_promo'))}</th><th>${esc(t('bk_res'))}</th></tr></thead><tbody>${M.slice().reverse().map(m => `<tr><td><b>${m.k}</b></td><td>${m.n}</td><td>${esc(eur(m.gmv))}</td><td>${esc(eur(m.rev))}</td><td>−${esc(eur(m.pr))}</td><td><b>${esc(eur(m.res))}</b></td></tr>`).join('')}</tbody></table></div></section>`;
  }
  function todoItems() {
    const pros = S.allPros, rs = ctx.restos().filter(r => !String(r.id).startsWith('sample')), L = [];
    const add = (ok, key, n, go) => { if (ok && n) L.push({ key, n, go }); };
    add(can('drivers'), 'td_drv', pros.filter(p => (p.status || 'pending') === 'pending').length, 'drivers');
    add(can('restos'), 'td_rest', rs.filter(r => (r.status || 'pending') === 'pending').length, 'restos');
    add(can('drivers'), 'td_fleet', S.fleets.filter(x => (x.status || 'pending') === 'pending').length, 'fleets');
    add(can('drivers') || can('restos'), 'td_req', S.reqs.filter(r => !r.done).length, S.reqs.some(r => !r.done && r.role === 'resto') && !S.reqs.some(r => !r.done && r.role === 'pro') ? 'restos' : 'drivers');
    add(can('finance'), 'td_buy', S.buys.filter(x => x.status === 'pending').length, 'finance');
    add(can('finance'), 'td_wd', S.wds.filter(x => x.status === 'pending').length, 'finance');
    return L;
  }
  // boîte de réception de Speed Support (réclamations et conversations) : tableau de bord et section Speed Support
  function tkInbox() {
    const o = ctx.orders();
    const tkf = S.tkf || 'all', tks = (S.tk || []).filter(x => x.st !== 'closed' && (tkf === 'all' || (tkf === 'me' ? x.asg === ctx.uid() : !x.asg))).sort((a, b) => (+(b.pri === 'h') - +(a.pri === 'h')) || (b.upd || b.at) - (a.upd || a.at));
    const asgOpts = k => `<select data-tkasg="${esc(k.id)}"><option value="">${esc(t('tk_noasg'))}</option>${[{ id: ctx.uid(), name: t('tk_mine') }, ...(S.admins || []).filter(a => a.id !== ctx.uid() && a.active !== false)].map(a => `<option value="${esc(a.id)}" ${k.asg === a.id ? 'selected' : ''}>${esc(a.name || a.email || a.id)}</option>`).join('')}</select><select data-tkpri="${esc(k.id)}"><option value="n">${esc(t('tk_pn'))}</option><option value="h" ${k.pri === 'h' ? 'selected' : ''}>${esc(t('tk_ph'))}</option></select>`;
    return !(canR('orders') || can('clients') || can('support')) || !tks.length ? '' : `<section class="apanel"><div class="aph"><h3>🎧 ${esc(t('tk_t', tks.length))}</h3><div class="fchips">${[['all', t('all')], ['me', t('tk_mine')], ['none', t('tk_noasg')]].map(([v, l]) => `<button data-aa="tk-f" data-id="${v}" class="${tkf === v ? 'on' : ''}">${esc(l)}</button>`).join('')}</div></div>${tks.map(k => `<details class="tk ${k.st}" data-tkid="${esc(k.id)}" ${S.tkOpen === k.id ? 'open' : ''}><summary>${k.pri === 'h' ? '🔴 ' : ''}<b>${esc(k.name || k.uid.slice(0, 6))}</b> · ${esc(t('tk_c_' + k.cat) || k.cat)} · ${esc(k.role)}${k.oid ? ' · ' + esc((o.find(x => x.id === k.oid) || {}).no ? noW() + ' ' + (o.find(x => x.id === k.oid) || {}).no : '') : ''} <span class="tkst ${k.st}">${esc(k.st === 'answered' ? t('tk_ans') : t('tk_new'))}</span></summary>
      <div class="tkth">${(k.msgs || []).map(m => `<div class="tkm ${m.by === 'a' ? 'u' : 'a'}"><small>${esc(m.by === 'a' ? 'Speed' : k.name || '')} · ${esc(new Date(m.at).toLocaleString())}</small><p>${esc(m.txt)}</p></div>`).join('')}</div>
      <div class="row"><input data-tkr="${esc(k.id)}" maxlength="600" placeholder="${esc(t('tk_reply'))}"><button class="pri" data-aa="tk-rep" data-id="${esc(k.id)}">${esc(t('tk_send'))}</button><button data-aa="tk-close" data-id="${esc(k.id)}">${esc(t('tk_close'))}</button></div><div class="row">${asgOpts(k)}</div></details>`).join('')}</section>`;
  }
  // une fois par session d'administration : retire les anciens numéros (client, chauffeur) restés dans des commandes,
  // lisibles par le chauffeur et le client ; le numéro professionnel des restaurants, lui, reste public
  let scrubbed = false;
  async function scrubPhones() {
    if (scrubbed) return; scrubbed = true; const st = store();
    if (can('orders')) for (const o of ctx.orders().filter(x => x.cphone || x.pphone)) await st.put('orders', o.id, { cphone: '', pphone: '' }, true).catch(() => {});
  }
  function supSummary() {
    if (!(can('support') || canR('orders') || can('clients'))) return '';
    const old = (S.tk || []).filter(k => k.st !== 'closed').length, n = supN;
    if (!n.msgs && !n.wait && !n.urg && !old) return '';
    const row = (k, v, cls) => v ? `<div class="supsum-i ${cls || ''}"><b>${v}</b><span>${esc(t(k))}</span></div>` : '';
    return `<section class="apanel supsum"><div class="aph"><h3>🎧 ${esc(t('sup_t'))}</h3><button class="pri" data-ago="support">${esc(t('sup_go'))} ›</button></div>
      <div class="supsum-g">${n.msgs ? `<div class="supsum-i hot"><b>${n.msgs}</b><span>${esc(t('sup_msgs', n.unread))}</span></div>` : ''}${row('sup_wait', n.wait)}${row('sup_urg', n.urg, 'urg')}${row('sup_old', old)}</div></section>`;
  }
  function dash() {
    const o = ctx.orders(), rs = ctx.restos();
    const isT = x => new Date(x.createdAt || 0).toDateString() === today(), doneT = o.filter(x => x.status === 3 && day(x).toDateString() === today());
    const tile = (l, v, go, cls) => `<button class="tile ${cls || ''}" ${go ? `data-ago="${go}"` : 'disabled'}><span>${esc(t(l))}</span><strong>${esc(v)}</strong></button>`;
    const al = S.alerts.filter(x => !x.seen).sort((a, b) => b.at - a.at), td = todoItems();
    let hc = ''; if (isOwner()) { try { const { e } = costNow(), L = costAlerts(e); if (L.length) hc = `<section class="apanel" style="border-color:#f5b400!important"><h3>💰 ${esc(t('co_al'))}</h3>${L.map(([k, v, m]) => `<p>${esc(k === 'budget' ? t('co_alB', v.toFixed(0), m) : t('co_alQ', t(k === 'reads' ? 'co_r' : k === 'writes' ? 'co_w' : 'co_eg'), Math.round(v / m * 100)))}</p>`).join('')}<button data-asec="tech">${esc(t('s_tech'))}</button></section>`; } catch (x) {} }
    // haut du tableau de bord (maquette Speed Admin) : raccourcis vers les sections permises + résumé du jour (mêmes droits qu'avant)
    const SK = ['orders', 'clients', 'restos', 'drivers', 'cities', 'finance', 'growth', 'settings'].filter(k => secs().includes(k));
    const vT = o.filter(isT), hrs = Array.from({ length: 24 }, (_, h) => vT.filter(x => new Date(x.createdAt).getHours() === h).length), hm = Math.max(1, ...hrs);
    const spark = hrs.slice(0, new Date().getHours() + 1).map((n, i, A) => `${(A.length > 1 ? i / (A.length - 1) * 200 : 0).toFixed(1)},${(52 - n / hm * 44).toFixed(1)}`).join(' ');
    const grid = SK.length ? `<section class="dgrid">${SK.map(k => `<button data-asec="${k}">${ico(k)}<span>${esc(t(k === 'finance' ? 'g_fin' : 's_' + k))}</span></button>`).join('')}</section>` : '';
    const sumC = canR('orders') || canR('finance') ? `<section class="apanel dsum"><h3>${esc(t('ds_today'))}</h3><div class="dsum2"><svg viewBox="0 0 200 56" aria-hidden="true"><polyline points="${spark}"/></svg><div><span>💵 <b>${esc(eur(vT.filter(x => x.status >= 0).reduce((a, x) => a + (+x.total || 0), 0)))}</b></span><span>🧾 <b>${esc(t('ds_n', vT.length))}</b></span></div></div></section>` : '';
    let h0 = grid + sumC + hc + tidyBox() + (S.rulesOld ? `<section class="apanel" style="border-color:#ef4444!important"><h3>⚠️ ${esc(t('rv_old'))}</h3><p>${esc(t('rv_oldS'))}</p><a class="btn pri" href="rules.html" target="_blank" rel="noopener">rules.html</a></section>` : '') + dashTop() + (canR('drivers') || canR('orders') || canR('clients') ? riskHtml() : '');
    let h = `<section class="apanel"><h3>${esc(t('todo'))}</h3>${td.length || al.length ? `<div class="todo">${td.map(x => `<button class="tdrow" data-ago="${x.go}"><span>${esc(t(x.key))}</span><b class="cnt">${x.n}</b><span class="chev" aria-hidden="true">›</span></button>`).join('')}</div>` : `<p class="allok">✓ ${esc(t('todoNone'))}</p>`}
      ${al.length ? `<div class="alerts"><div class="alh">${esc(t('td_al'))} <b class="cnt warn">${al.length}</b></div>${al.map(x => `<div class="alrow"><div><b>${esc(x.kind === 'reg' ? t('al_reg') : x.kind === 'connect' ? (x.lvl === 'stop' ? '⛔ ' : x.lvl === 'urgent' ? '🚨 ' : '⚠️ ') + t('al_cx', x.pct) : t('al_order'))} · ${esc(x.vname || x.vil || '')}</b><div class="note">${esc(x.name || '')}${x.ph ? ' · ' + esc(x.ph) : ''}${x.role ? ' · ' + esc(t('al_r_' + x.role)) : ''}${x.service ? ' · ' + esc((T[lang()].svc || {})[x.service] || x.service) : ''} · ${esc(fdt(x.at))}</div></div><button data-aa="al-seen" data-id="${esc(x.id)}">${esc(t('al_seen'))}</button></div>`).join('')}</div>` : ''}</section>`;
    // Alertes SOS non traitées (en haut, en rouge) et demandes de suppression de compte
    const sos = (S.sos || []).filter(x => !x.done).sort((a, b) => b.at - a.at);
    if (sos.length) h = `<section class="apanel sosal"><h3>🆘 ${esc(t('sos_t', sos.length))}</h3>${sos.map(x => `<div class="alrow"><div><b>${esc(x.role === 'pro' ? t('al_r_pro') : t('al_r_client'))}${x.no ? ' · ' + noW() + ' ' + esc(x.no) : ''}</b><div class="note">${esc(new Date(x.at).toLocaleString(lang() === 'ar' ? 'ar-SY' : lang()))}${(S.allPros.find(p => p.id === x.uid) || {}).name ? ' · ' + esc(S.allPros.find(p => p.id === x.uid).name) : ''}</div></div>${x.lat != null ? `<a class="lnk" target="_blank" rel="noopener" href="https://maps.google.com/?q=${x.lat},${x.lon}">📍 ${esc(t('sos_map'))}</a>` : ''}<button data-aa="sos-done" data-id="${esc(x.id)}">${esc(t('sos_done'))}</button></div>`).join('')}</section>` + h;
    h += supSummary();
    const reps = o.filter(x => x.crep).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).slice(0, 15);
    if (reps.length && can('orders')) h += `<section class="apanel"><h3>⚠️ ${esc(t('rep_t', reps.length))}</h3>${reps.map(x => `<div class="alrow"><div><b>${noW()} ${esc(x.no || '')} · ${esc(x.pname || '')} → ${esc(x.cname || '')}${x.crate ? ' · ' + '★'.repeat(x.crate) : ''}</b><div class="note">${esc(x.crep)}</div></div></div>`).join('')}</section>`;
    const dels = (S.privs || []).filter(x => x.delReq);
    if (dels.length) h += `<section class="apanel"><h3>${esc(t('del_t', dels.length))}</h3><p class="note">${esc(t('del_s'))}</p>${dels.map(x => { const p = x.client || x.pro || x.resto || x.fleet || {}; return `<div class="alrow"><div><b>${esc(((p.fn || '') + ' ' + (p.ln || '')).trim() || p.rn || x.id)}</b><div class="note">${esc(x.role || 'client')} · ${esc(p.ph || '')} · ${esc(new Date(x.delReq).toLocaleDateString(lang() === 'ar' ? 'ar-SY' : lang()))}</div></div>${isOwner() ? (S.confirm === 'del' + x.id ? `<button class="danger" data-aa="del-go" data-id="${esc(x.id)}">${esc(t('a_confirm'))}</button>` : `<button class="danger" data-aa="del-ask" data-id="${esc(x.id)}">${esc(t('del_do'))}</button>`) : ''}</div>`; }).join('')}</section>`;
    if (can('orders') || can('drivers')) h += `<section class="apanel">${(n => `<button class="lnk rushb" data-aa="rush" ${n < BUSY ? 'disabled' : ''}>${esc(t('rushBtn'))}</button><p class="note" id="rushmsg">${esc(t('rushN', n, BUSY))}</p>`)(waits(ctx.orders()).total)}</section>`;
    if (can('orders') || can('finance')) h += `<section class="apanel"><h3>${esc(t('kToday'))}</h3><div class="tiles">${tile('k_ordT', o.filter(isT).length, can('orders') ? 'orders' : '')}${tile('k_revT', eur(doneT.reduce((s, x) => s + (+x.total || 0), 0)), can('finance') ? 'finance' : '')}${tile('k_comT', eur(doneT.reduce((s, x) => s + commOf(x), 0)), can('finance') ? 'finance' : '', 'gold')}</div></section>`;
    // commandes en retard : sans chauffeur depuis 10 min, repas pas prêt après le temps annoncé + 10 min, course en cours depuis plus d'1 h
    const nowT = Date.now(), late = o.filter(x => x.status === 0 && SV[x.service] && SV[x.service].k === 'now' && !x.sched && nowT - (x.createdAt || 0) > 10 * 60e3
      || x.service === 'food' && x.status >= 0 && x.status < 3 && x.prepAt && x.rstatus === 'accepted' && nowT - x.prepAt > ((+x.prep || 15) + 10) * 60e3
      || [1, 2].includes(x.status) && nowT - (x.takenAt || x.createdAt || 0) > 60 * 60e3).slice(0, 12);
    if (late.length && can('orders')) h += `<section class="apanel latep"><h3>⏰ ${esc(t('late_t', late.length))}</h3>${orderTable(late, true)}</section>`;
    if (can('clients') || can('orders')) { const cl = (S.privs || []).filter(x => x.client), cut7 = nowT - 7 * 864e5, cut30 = nowT - 30 * 864e5, act = new Set(o.filter(x => (x.createdAt || 0) >= cut30).map(x => x.cid)), newC = cl.filter(x => (x.client.at || x.at || 0) >= cut7).length;
      h += `<section class="apanel"><h3>${esc(t('cs_t'))}</h3><div class="tiles">${tile('cs_all', cl.length, 'clients')}${tile('cs_new', newC, 'clients')}${tile('cs_act', [...act].filter(id => cl.some(c => c.id === id)).length, 'clients')}</div></section>`; }
    h += `<section class="apanel"><h3>${esc(t('kNow'))}</h3><div class="tiles">${can('orders') ? tile('k_waitN', o.filter(x => x.status === 0).length, 'orders') + tile('k_liveN', o.filter(x => x.status === 1 || x.status === 2).length, 'orders') : ''}${tile('k_online', ctx.pros().filter(p => p.online && p.status === 'approved').length, can('drivers') ? 'drivers' : '')}${tile('k_open', rs.filter(r => r.open && r.status === 'approved').length, can('restos') ? 'restos' : '')}</div></section>`;
    h = h0 + h;
    if (can('orders')) h += `<section class="apanel"><div class="aph"><h3>${esc(t('recent'))}</h3><button class="lnk" data-ago="orders">${esc(t('seeAll'))} ›</button></div>${orderTable(o.slice(0, 6), false)}</section>`;
    return h;
  }
  const oCls = o => o.status === -1 ? 's9' : o.status === 3 ? 's3' : o.status === 0 ? 's0' : 's1';
  // commande sans chauffeur : l'équipe peut l'attribuer à un chauffeur validé (en ligne d'abord, puis ceux qui font ce service)
  function assignBox(o) {
    const sk = (SV[o.service] && SV[o.service].s) || [];
    if (o.disp && o.disp.adm && o.disp.until > Date.now()) return `<div class="oc5 asg"><span class="note">${esc(o.disp.off ? t('asg_waitOff', o.disp.pname || '') : t('asg_wait', o.disp.pname || ''))}</span><button data-aa="o-unasg" data-id="${esc(o.id)}">${esc(t('asg_undo'))}</button></div>`;
    // tous les chauffeurs validés et en ligne : libres d'abord ; ceux sans signal récent (appli en arrière-plan) restent proposables
    const now = Date.now(), ago = p => Math.round((now - (p.seen || p.gpsAt || p.updatedAt || 0)) / 60e3);
    const ps = (S.allPros.length ? S.allPros : ctx.pros()).filter(p => p.status === 'approved' && p.online && p.id !== o.cid && !(o.tried || []).includes(p.id) || (p.status === 'approved' && p.online && o.disp && o.disp.pid === p.id))
      .map(p => ({ p, sk: (p.skills || []).some(x => sk.includes(x)), m: ago(p) }))
      .map(x => ({ ...x, k: (x.p.busy ? 4 : 0) + (x.m >= 4 ? 2 : 0) + (x.sk ? 0 : 1) })).sort((a, b) => a.k - b.k || a.m - b.m);
    // chauffeurs validés hors ligne : ils reçoivent une notification « une commande vous attend »
    const offl = (S.allPros.length ? S.allPros : ctx.pros()).filter(p => p.status === 'approved' && !p.online && p.id !== o.cid)
      .map(p => ({ p, sk: (p.skills || []).some(x => sk.includes(x)), off: 1 })).sort((a, b) => b.sk - a.sk || String(a.p.name || '').localeCompare(String(b.p.name || '')));
    if (!ps.length && !offl.length) return `<div class="oc5 asg"><span class="note">${esc(t('asg_none'))}</span></div>`;
    const wsN = x => pubOk(x.p.wsvc, o.service) ? '' : ' · ⛔ ' + t('ws_noSvc');
    const lbl = x => x.off ? '⚪ ' + (x.p.name || '') + ' · ' + t('asg_off') + (x.sk ? '' : ' · ' + t('asg_other')) : (x.p.busy ? '🔴 ' : x.m >= 4 ? '🟡 ' : '🟢 ') + (x.p.name || '') + (x.p.busy ? ' · ' + t('asg_busy') : x.m >= 4 ? ' · ' + t('asg_seen', x.m) : '') + (x.sk ? '' : ' · ' + t('asg_other'));
    const opt = x => `<option value="${esc(x.p.id)}"${x.p.busy || wsN(x) ? ' disabled' : ''}>${esc(lbl(x) + wsN(x))}</option>`;
    return `<div class="oc5 asg"><select data-asg="${esc(o.id)}">${ps.length ? `<optgroup label="${esc(t('asg_gOn'))}">${ps.map(opt).join('')}</optgroup>` : ''}${offl.length ? `<optgroup label="${esc(t('asg_gOff'))}">${offl.map(opt).join('')}</optgroup>` : ''}</select><button class="pri" data-aa="o-assign" data-id="${esc(o.id)}">${esc(t('asg_btn'))}</button></div>`;
  }
  function orderTable(list, actions) {
    if (!list.length) return `<div class="empty">${esc(t('none'))}</div>`;
    return `<div class="olist">${list.map(o => `<div class="orow os${o.status}">
      <div class="oc1"><span class="ono">${o.no ? noW() + ' ' + esc(o.no) : ''}</span><span class="note">${esc(fdt(o.createdAt))}</span><span class="note oid" title="${esc(o.rno ? 'n° du restaurant' : o.tno ? 'n° des taxis' : 'n° global')}">ID ${esc(o.id)}</span></div>
      <div class="oc2"><b>${esc((T[lang()].svc || {})[o.service] || '')}${o.rname ? ' · ' + esc(o.rname) : ''}${o.biz && o.biz.n ? ' · ' + esc(o.biz.n) : ''}</b><span class="note">${esc(nm(o.from))}${o.to && o.to !== o.from ? ' → ' + esc(nm(o.to)) : ''}</span></div>
      <div class="oc3"><span>${esc(o.cname || '')}${cph(o) ? ` <span class="note">${esc(cph(o))}</span>` : ''}</span><span class="note">${esc(t('provider'))} : ${esc(o.pname || '—')}</span></div>
      <div class="oc4"><b class="n">${o.total ? eur(o.total) : '—'}</b><span class="st ${oCls(o)}">${esc(ordSt(o))}</span></div>
      ${actions && o.status === 0 ? assignBox(o) : ''}
      ${actions ? `<div class="oc5"><button data-aa="o-det" data-id="${esc(o.id)}">${esc(S.od === o.id ? t('a_hide') : t('o_det'))}</button>${o.status >= 0 && o.status < 3 ? `<button data-aa="o-edit" data-id="${esc(o.id)}">${esc(t('o_edit'))}</button><button data-aa="o-cancel" data-id="${esc(o.id)}">${esc(t('a_cancelOrder'))}</button>` : ''}${o.paid === 'wallet' && !o.refund && can('finance') ? `<button data-aa="o-ref" data-id="${esc(o.id)}">${esc(t('o_refund'))}</button>` : ''}${o.refund ? `<span class="note">${esc(t('o_refd', eur(o.refund.amt)))}</span>` : ''}${del2('o', o.id)}</div>` : ''}
      ${actions && S.od === o.id ? orderDetail(o) : ''}</div>`).join('')}</div>`;
  }
  // étapes de la commande avec leurs horaires + actions de l'équipe (motifs)
  function orderDetail(o) {
    const ev = [[o.createdAt, t('ev_created')], [o.prepAt, t('ev_racc')], [(o.ts || {}).s1, t('ev_s1')], [(o.ts || {}).pk, t('ev_pick')], [(o.ts || {}).s2, t('ev_s2')], [o.dchgAt, t('ev_dchg')], [o.doneAt, t('ev_s3')], [(o.ts || {}).cx, t('ev_cancel')]]
      .filter(x => x[0]).map(x => ({ at: x[0], l: x[1] })).concat((o.hist || []).map(h => ({ at: h.at, l: `${t('ev_adm')} · ${h.by || ''} · ${h.act}${h.from != null ? ` (${h.from} → ${h.to})` : ''}${h.why ? ' — ' + h.why : ''}`, adm: 1 }))).sort((a, b) => a.at - b.at);
    const waits = (o.wl || []).map(w => `${w.i < 0 ? '📍' : '⏸ ' + (w.i + 1)} · ${w.m} min`).join(' · ');
    return `<div class="odet"><b>${esc(t('o_hist'))}</b><ol class="otl">${ev.map(x => `<li class="${x.adm ? 'adm' : ''}"><span class="note">${esc(fdt(x.at))}</span> ${esc(x.l)}</li>`).join('')}</ol>
      ${waits ? `<p class="note">⏱ ${esc(waits)}</p>` : ''}${o.stops ? `<p class="note">${esc(o.stops.map(x => nm(x.v)).join(' → '))}</p>` : ''}
      <p class="note">${[o.tip ? '🙏 ' + eur(o.tip) : '', o.cdisc ? '🏷️ −' + eur(o.cdisc) : '', o.wfee ? '⏱ +' + eur(o.wfee) : '', o.pay === 'wallet' ? 'Speed' : '💵', o.rnote ? '⚠️ ' + o.rnote : '', o.note ? '📍 ' + o.note : ''].filter(Boolean).map(esc).join(' · ')}</p></div>`;
  }
  // archives : recherche par période, page par page (50 commandes), sans charger toute la base
  function archiveHtml() {
    const A = S.arch = S.arch || { from: '', to: '', rows: [], more: false, q: '' }, d0 = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10), d1 = new Date().toISOString().slice(0, 10);
    const rows = A.rows.filter(o => !A.q || [o.no, o.cname, o.pname, o.rname, o.id].some(v => String(v || '').toLowerCase().includes(A.q.toLowerCase())));
    return `<details class="apanel arch" ${A.open ? 'open' : ''}><summary><b>🗂️ ${esc(t('ar_t'))}</b> <span class="note">${esc(t('ar_s'))}</span></summary>
      <div class="row"><label><span>${esc(t('ar_from'))}</span><input type="date" id="arf" value="${esc(A.from || d0)}"></label><label><span>${esc(t('ar_to'))}</span><input type="date" id="art" value="${esc(A.to || d1)}"></label><label><span>${esc(t('search'))}</span><input id="arq" value="${esc(A.q)}"></label></div>
      <button class="pri" data-aa="ar-go">${esc(t('ar_go'))}</button>
      ${A.rows.length ? `<p class="note">${esc(t('ar_n', A.rows.length))}</p>${orderTable(rows, true)}${A.more ? `<button data-aa="ar-more">${esc(t('ar_more'))}</button>` : ''}` : A.done ? `<p class="note">${esc(t('none'))}</p>` : ''}
      <button data-aa="ar-csv" ${A.rows.length ? '' : 'hidden'}>⬇️ CSV</button></details>`;
  }
  function orders() {
    const f = S.f.orders, sv = S.f.svc;
    // onglets par état avec leur nombre (après filtre service / recherche) ; actives d'abord, puis les plus récentes
    const FS = { all: () => true, pending: o => o.status === 0, live: o => o.status === 1 || o.status === 2, done: o => o.status === 3, cancel: o => o.status === -1 };
    const base = ctx.orders().filter(o => (sv === 'all' || o.service === sv) && qmatch('orders', o.no, o.id, o.cname, cph(o), o.pname, o.rname, o.biz && o.biz.n));
    const list = sortOrders(base.filter(FS[f] || FS.all)), nb = k => base.filter(FS[k]).length;
    return archiveHtml() + `<div class="fbar">${chips('orders', [['all', t('all') + ' · ' + nb('all')], ['pending', t('f_pending') + ' · ' + nb('pending')], ['live', t('f_live') + ' · ' + nb('live')], ['done', t('f_done') + ' · ' + nb('done')], ['cancel', t('f_cancel') + ' · ' + nb('cancel')]])}<div class="frow"><select data-afs="svc"><option value="all">${esc(t('allSvc'))}</option>${Object.keys(SV).map(k => `<option value="${k}" ${sv === k ? 'selected' : ''}>${esc(T[lang()].svc[k])}</option>`).join('')}</select>${searchBox('orders')}</div></div>` + `<p class="note cntl">${(window.__werr || {}).orders ? `<b class="err">⚠️ ${esc(t('o_werr', window.__werr.orders))}</b><br>` : ''}${esc(t('s_orders'))} : ${list.length} <span class="note">(${esc(t('o_tot', ctx.orders().length))}${window.__admOrdAt ? ' · ' + esc(new Date(window.__admOrdAt).toLocaleTimeString()) : ''})</span>${sv !== 'all' || f !== 'all' || S.q.orders ? ` · <b>${esc(t('o_fil', ctx.orders().length))}</b> <button data-aa="o-clr">✕ ${esc(t('o_clr'))}</button>` : ''}</p>` + orderTable(list, true);
  }
  // dossier complet d'un compte (lecture) : toutes les infos d'inscription, liens e-mail / téléphone, identifiant, date ; visible par l'équipe qui a déjà le droit de lire ces comptes
  const okPic = im => typeof im === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(im);
  function fullFile(uid, role, extra) {
    const pv = priv(uid), d = Object.assign({}, (extra || {}), pv[role] || {}), L = [];
    const add = (k, v, href) => { if (v == null || v === '') return; L.push(`<div class="ffr"><span>${esc(t('ff_' + k))}</span><b>${href ? `<a href="${esc(href)}" dir="ltr">${esc(v)}</a>` : esc(v)}</b></div>`); };
    add('name', [d.fn, d.ln].filter(Boolean).join(' ')); const lg = pv.login || '', TD = '@tel.speed-sy.app', lgTel = lg.endsWith(TD) ? '+963 ' + lg.slice(0, -TD.length) : ''; add('rn', d.rn || d.name_r); add('co', d.co); add('em', d.em || (!lgTel ? lg : ''), (d.em || (!lgTel ? lg : '')) ? 'mailto:' + (d.em || lg) : ''); if (lg && d.em && lg !== d.em && !lgTel) add('login', lg, 'mailto:' + lg); add('ph', d.ph, d.ph ? 'tel:' + String(d.ph).replace(/[^0-9+]/g, '') : '');
    if (lgTel) add('login', lgTel, 'tel:' + lgTel.replace(/[^0-9+]/g, '')); add('plate', d.plate); add('vil', d.vil ? nm(d.vil) : ''); add('ra', d.ra ? nm(d.ra) : ''); add('nv', d.nv); add('at', d.at ? fdt(d.at) : ''); add('id', spid(uid));
    return `<div class="ffile"><h4>📁 ${esc(t('ff_title'))}</h4><div class="ffg">${L.join('')}</div>${(extra && extra.pics) || ''}</div>`;
  }
  // Fiche véhicule vérifiée (vcard/{chauffeur}) : seule source de la plaque, du modèle, de la couleur, du nom et de la photo montrés au client de la course.
  // Le chauffeur ne peut ni l'écrire ni la changer (règles Firebase). Véhicule de flotte : liée au véhicule attribué (fleetVeh) ; s'il change, elle ne s'affiche plus.
  const VT = { fr: { t: 'Fiche véhicule vérifiée (montrée au client de la course)', pl: 'Plaque', mo: 'Modèle', co: 'Couleur', av: 'Photo de profil vérifiée', sv: 'Valider la fiche', rm: 'Retirer la fiche', no: 'Aucune fiche validée : le client ne voit ni plaque ni modèle.', ok: (d, b) => `Validée le ${d}${b ? ' par ' + b : ''}`, fv: 'Véhicule de flotte changé depuis la validation : la fiche ne s\'affiche plus, à revalider.', err: 'Plaque obligatoire (2 à 20 caractères).', src: 'Pré-rempli depuis', srcF: 'le véhicule de flotte attribué', srcP: 'le dossier d\'inscription' },
    ar: { t: 'بطاقة المركبة الموثّقة (تظهر لزبون الرحلة)', pl: 'اللوحة', mo: 'الطراز', co: 'اللون', av: 'صورة الملف الشخصي موثّقة', sv: 'توثيق البطاقة', rm: 'إزالة البطاقة', no: 'لا توجد بطاقة موثّقة: الزبون لا يرى اللوحة ولا الطراز.', ok: (d, b) => `وُثّقت في ${d}${b ? ' بواسطة ' + b : ''}`, fv: 'تغيّرت مركبة الأسطول منذ التوثيق: البطاقة لا تظهر، يجب توثيقها من جديد.', err: 'اللوحة مطلوبة (من 2 إلى 20 حرفاً).', src: 'معبّأ مسبقاً من', srcF: 'مركبة الأسطول المخصّصة', srcP: 'ملف التسجيل' },
    en: { t: 'Verified vehicle card (shown to the ride\'s client)', pl: 'Plate', mo: 'Model', co: 'Colour', av: 'Verified profile photo', sv: 'Validate card', rm: 'Remove card', no: 'No validated card: the client sees no plate or model.', ok: (d, b) => `Validated on ${d}${b ? ' by ' + b : ''}`, fv: 'Fleet vehicle changed since validation: the card is no longer shown, validate again.', err: 'Plate required (2 to 20 characters).', src: 'Pre-filled from', srcF: 'the assigned fleet vehicle', srcP: 'the registration file' } };
  const vt = k => (VT[lang()] || VT.fr)[k];
  function vcardBox(x, o) {
    if (!canR('drivers')) return '';
    const vc = o.vc && o.vc.c, fl = x.fleet ? (S.fleets || []).find(f => f.id === x.fleet) : null, fv = x.fleetVeh ? ((fl && fl.vehicles) || []).find(v => v.id === x.fleetVeh) : null;
    const pre = vc || { plate: fv ? fv.plate : ((o.priv && o.priv.pro && o.priv.pro.plate) || ''), model: fv ? fv.model || '' : '', color: '' }, stale = vc && (vc.fv || '') !== (x.fleetVeh || '');
    const st = vc ? `<p class="note">✓ ${esc(vt('ok')(fdt(o.vc.at || 0), o.vc.byn || ''))}</p>` : `<p class="note">${esc(vt('no'))}</p>`;
    const ed = can('drivers'), dis = ed ? '' : ' disabled';
    return `<div class="ffile vcbox"><h4>🪪 ${esc(vt('t'))}</h4>${st}${stale ? `<p class="note err">⚠️ ${esc(vt('fv'))}</p>` : ''}${!vc ? `<p class="note">${esc(vt('src'))} ${esc(fv ? vt('srcF') : vt('srcP'))}</p>` : ''}
      <div class="row"><label><span>${esc(vt('pl'))}</span><input data-vc="plate" maxlength="20" dir="ltr" value="${esc(pre.plate || '')}"${dis}></label><label><span>${esc(vt('mo'))}</span><input data-vc="model" maxlength="40" value="${esc(pre.model || '')}"${dis}></label><label><span>${esc(vt('co'))}</span><input data-vc="color" maxlength="30" value="${esc(pre.color || '')}"${dis}></label></div>
      ${okPic(x.av) ? `<label class="chk"><input type="checkbox" data-vc="av"${!vc || vc.av ? ' checked' : ''}${dis}> ${esc(vt('av'))}</label>` : ''}
      ${ed ? `<div class="acts"><button class="pri" data-aa="vc-save" data-id="${esc(x.id)}">${esc(vt('sv'))}</button>${vc ? `<button data-aa="vc-del" data-id="${esc(x.id)}">${esc(vt('rm'))}</button>` : ''}</div><p class="note err" id="vcerr"></p>` : ''}</div>`;
  }
  function dossier(kind, x) {
    const o = S.open && S.open.id === x.id ? S.open : null;
    if (!o) return '';
    const p = o.priv ? o.priv[kind === 'd' ? 'pro' : 'resto'] : null;
    const F = kind === 'd' ? ['fn', 'ln', 'ph', 'em', 'plate'] : ['rn', 'fn', 'ln', 'ph', 'em'];
    const pub = kind === 'd' ? { fn: x.name, ph: x.phone } : { rn: x.name, fn: x.owner, ph: x.phone };
    const pics = kind === 'd' && okPic(x.av) ? `<div class="gal"><figure><img src="${esc(x.av)}" alt=""><figcaption>${esc(t('ff_av'))}</figcaption></figure></div>` : kind === 'r' ? (() => { const m = (x.menu || []).filter(y => okPic(y.ph)).slice(0, 12); return m.length ? `<div class="gal">${m.map(y => `<figure><img src="${esc(y.ph)}" alt=""><figcaption>${esc(y.n || '')}</figcaption></figure>`).join('')}</div>` : ''; })() : '';
    let h = p ? (o.ed ? `<div class="edbox">${F.map(f => `<label><span>${esc(t('ed_' + f))}</span><input data-ed="${f}" value="${esc(p[f] || '')}" maxlength="60"></label>`).join('')}<div class="acts"><button class="pri" data-aa="x-save" data-k="${kind}" data-id="${esc(x.id)}">${esc(t('ed_save'))}</button><button data-aa="x-edit" data-id="${esc(x.id)}">${esc(t('cancel'))}</button></div><p class="note" id="ederr"></p></div>`
      : `${fullFile(x.id, kind === 'd' ? 'pro' : 'resto', { ...pub, ...p, pics })}<div class="acts"><button data-aa="x-edit" data-id="${esc(x.id)}">✏️ ${esc(t('ed_btn'))}</button></div>`) : fullFile(x.id, kind === 'd' ? 'pro' : 'resto', { ...pub, pics });
    if (kind === 'd') h += `<div class="gal">${o.photos.map(([k, im]) => `<figure>${im && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(im) ? `<img src="${esc(im)}" alt="">` : `<div class="empty">${esc(t('noId'))}</div>`}<figcaption>${esc(t('ph_' + k))}${k === 'check' && o.chkAt ? '<br>' + esc(new Date(o.chkAt).toLocaleString()) : ''}</figcaption></figure>`).join('')}</div>`;
    if (kind === 'd') h += vcardBox(x, o);
    if (kind === 'r') h += `<div class="note">${(x.menu || []).map(m => esc(m.n) + ' · ' + eur(m.p)).join('<br>')}</div>`;
    return h;
  }
  const stButtons = (c, x) => {
    const st = x.status || 'pending', id = esc(x.id); let b = ''; if (KA.gated(c === 'd' ? 'pro' : 'resto', x)) return viaCtr(x.id);
    if (st !== 'approved') b += `<button class="pri" data-aa="${c}-st" data-s="approved" data-id="${id}">${esc(t(st === 'pending' ? 'a_ok' : 'a_reactivate'))}</button>`;
    if (st === 'pending') b += `<button data-aa="${c}-st" data-s="rejected" data-id="${id}">${esc(t('a_refuse'))}</button>`;
    if (st === 'approved') b += `<button data-aa="${c}-st" data-s="suspended" data-id="${id}">${esc(t('a_suspend'))}</button>`;
    return b;
  };
  // demandes de modification des infos verrouillées (envoyées depuis l'appli chauffeur ou restaurant)
  const reqList = (role, act) => { const l = S.reqs.filter(r => r.role === role && !r.done).sort((a, b) => b.at - a.at); return l.length ? `<div class="card reqs"><b>✏️ ${esc(t('rq_title', l.length))}</b>${l.map(r => `<div class="rq"><div><b>${esc(r.name || '')}</b> · <span class="note">${esc(r.phone || '')} · ${esc(fdt(r.at))}</span><div>${esc(r.msg || '')}</div></div><div class="acts"><button data-aa="${act}" data-rq="${esc(r.name || '')}" data-id="${esc(r.uid || r.id)}">${esc(t('a_dossier'))}</button><button data-aa="q-done" data-id="${esc(r.id)}">${esc(t('rq_done'))}</button></div></div>`).join('')}</div>` : ''; };
  // Speed Fleet : propriétaires de flotte à valider
  // Taxi / Repas : services autorisés par Speed pour la flotte (niveau 1) ; à la validation et à tout moment
  const SVI = { taxi: '🚕', food: '🍔' };
  function fsvcCtl(x) { const fp = (S.fperm || {})[x.id], cur = fp && Array.isArray(fp.svc) ? modeOf(fp.svc) : '';
    return `<div class="fsvcadm"><label><span>${esc(t('ws_fleet'))}</span><select data-fperm="${esc(x.id)}" ${can('drivers') ? '' : 'disabled'}>${cur ? '' : `<option value="" selected>${esc(t('ws_unset'))}</option>`}${[['both', 'ws_both'], ['taxi', 'ws_taxi'], ['food', 'ws_food']].map(([k, l]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${esc(t(l))}</option>`).join('')}</select></label>${cur ? '' : `<span class="note">${esc(t('ws_unsetN'))}</span>`}</div>`; }
  // services d'un chauffeur (qualifications, flotte, préférence) pour la fiche et l'attribution manuelle
  const dSvc = p => svcState({ skills: p.skills, fleet: p.fleet, pref: p.pref }, p.fleet ? (S.fperm || {})[p.fleet] : null, null);
  function fleets() {
    if (!S.fleets.length) return `<div class="empty">${esc(t('fl_none'))}</div>`;
    const done = ctx.orders().filter(o => o.status === 3);
    return S.fleets.slice().sort((a, b) => (a.status === 'pending' ? -1 : 1) - (b.status === 'pending' ? -1 : 1)).map(x => {
      const dr = S.allPros.filter(p => p.fleet === x.id), ord = done.filter(o => o.fleet === x.id);
      return `<div class="card fleetadm"><div class="rq"><div><b>🚖 ${esc(x.name || '')}</b> · ${esc(stLabel(x.status))}<div class="note">${esc(x.owner || '')} · ${esc(x.phone || '')}${x.em ? ' · ' + esc(x.em) : ''}</div><div class="note">${esc(t('fl_n', x.nv || 0, dr.length))} · ${esc(t('fl_trips', ord.length, eur(ord.reduce((s, o) => s + (+o.total || 0), 0))))}</div></div>
        <div class="acts">${KA.gated('fleet', x) ? viaCtr(x.id) : x.status !== 'approved' ? `<button class="pri" data-aa="f-ok" data-id="${esc(x.id)}">${esc(t('a_ok'))}</button>` : ''}${x.status !== 'suspended' && !KA.gated('fleet', x) ? `<button data-aa="f-no" data-id="${esc(x.id)}">${esc(t('a_suspend'))}</button>` : ''}<button data-aa="f-file" data-id="${esc(x.id)}">${esc(S.open && S.open.id === x.id ? t('a_hide') : t('a_dossier'))}</button>${isOwner() ? del2('f', x.id) : ''}</div></div>${S.open && S.open.id === x.id ? fullFile(x.id, 'fleet', { em: x.em, co: x.name, ph: x.phone, nv: x.nv }) : ''}
        ${fsvcCtl(x)}
        <details><summary>${esc(t('fl_drv'))} (${dr.length})</summary>${dr.length ? `<ul class="fldrv">${dr.map(p => `<li>${esc(p.name || '')} · <span class="note">${esc(stLabel(p.status || 'pending'))}${p.online ? ' · 🟢' : ''}</span></li>`).join('')}</ul>` : `<p class="note">${esc(t('fl_nodrv'))}</p>`}</details></div>`;
    }).join('');
  }
  // avis des clients (commentaires privés : équipe et propriétaire de flotte seulement)
  const revList = pid => { const l = S.revs.filter(r => r.pid === pid); if (!l.length) return ''; const avg = (l.reduce((a, r) => a + (+r.stars || 0), 0) / l.length).toFixed(1);
    return `<details class="revs"><summary>💬 ${esc(t('rv_title', l.length, avg))}</summary>${l.slice(0, 20).map(r => `<div class="rv"><b>${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)}</b> <span class="note">${esc(fdt(r.at))}</span><p>${esc(r.txt || '')}</p></div>`).join('')}</details>`; };
  function drivers() {
    const f = S.f.drivers, o = ctx.orders();
    const list = S.allPros.filter(p => (f === 'all' || (f === 'spro' ? p.kind === 'spro' : (p.status || 'pending') === f)) && qmatch('drivers', p.name, p.phone, priv(p.id).pro && priv(p.id).pro.em, priv(p.id).pro && priv(p.id).pro.ph));
    return reqList('pro', 'd-file') + `<div class="fbar">${chips('drivers', [['pending', t('f_pending')], ['approved', t('f_approved')], ['suspended', t('f_suspended')], ['rejected', t('f_rejected')], ['spro', 'Speed Pro'], ['all', t('all')]])}${searchBox('drivers')}</div>`
      + (list.length ? `<div class="alist">${list.map(p => {
        const done = o.filter(x => x.pid === p.id && x.status === 3), rated = done.filter(x => x.rating), avg = rated.length ? (rated.reduce((s, x) => s + x.rating, 0) / rated.length).toFixed(1) + ' ★' : '';
        return `<div class="card"><div class="oh"><span>${esc(p.name || '')} <code class="spid">${esc(spid(p.id))}</code>${p.kind === 'spro' ? ' <span class="spbadge">Speed Pro</span>' : ''}</span>${p.kind === 'spro' && (p.bio || p.yexp) ? `<div class="note">🧰 ${p.yexp ? esc(String(p.yexp)) + ' ans · ' : ''}${esc(p.bio || '')}</div>` : ''}<span class="st ${stCls(p.status)}">${esc(stLabel(p.status))}</span></div>
        <div class="note">${esc(p.phone || (priv(p.id).pro && priv(p.id).pro.ph) || '')} · <span class="dot ${p.online ? 'on' : ''}" style="display:inline-block"></span> ${esc(p.online ? t('online') : t('offline'))} · ${esc(nm(p.at))}</div>${(() => { const w = dSvc(p); return `<div class="note">${esc(t('ws_drv'))} : ${WS.map(k => `${SVI[k]} ${w[k].on ? '✓' : w[k].ok ? '—' : '🔒'}`).join(' · ')}</div>`; })()}
        <div class="note">${esc((p.skills || []).map(k => T[lang()].sk[k]).join(', '))} · ${esc(T[lang()].vehs[p.veh] ?? '')} · ${esc(t('missions', done.length))} ${esc(avg)}</div>
        ${(() => { const E = p.exp || {}, w = Object.entries(E).filter(([k, v]) => v && (new Date(v) - Date.now()) / 864e5 <= 30).map(([k, v]) => `${t('ex_' + k)} : ${v}`); return w.length ? `<div class="note warnl">⚠️ ${esc(t('ex_warn'))} ${esc(w.join(' · '))}</div>` : ''; })()}
        ${(() => { const c = ctx.cfg ? ctx.cfg() : {}, T2 = (Array.isArray(c.bonTiers) && c.bonTiers.length ? c.bonTiers : c.bonN > 0 && c.bonA > 0 ? [{ n: +c.bonN, a: +c.bonA }] : []); if (!T2.length) return ''; const d = new Date(), t0 = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(), w0 = c.bonP === 'day' ? t0 : t0 - ((d.getDay() + 6) % 7) * 864e5, k = done.filter(x => (x.doneAt || 0) >= w0).length, a = T2.filter(x => k >= x.n).reduce((s2, x) => s2 + x.a, 0); return a ? `<div class="note okl">🎯 ${esc(t('bon_won', k))} · ${esc(eur(a))}</div>` : ''; })()}
        ${revList(p.id)}
        ${dossier('d', p)}
        <div class="acts"><button data-aa="d-file" data-id="${esc(p.id)}">${esc(S.open && S.open.id === p.id ? t('a_hide') : t('a_dossier'))}</button>${stButtons('d', p)}${(isOwner() ? del2('d', p.id) : '')}</div></div>`;
      }).join('')}</div>` : `<div class="empty">${esc(t('none'))}</div>`);
  }
  function restos() {
    const f = S.f.restos, o = ctx.orders();
    const list = ctx.restos().filter(r => (f === 'all' || (f === 'open' ? r.open && r.status === 'approved' : (r.status || 'pending') === f)) && qmatch('restos', r.name, r.owner, r.phone, (priv(r.id).resto || {}).ph));
    return reqList('resto', 'r-file') + `<div class="fbar">${chips('restos', [['pending', t('f_pending')], ['approved', t('f_approved')], ['open', t('f_open')], ['suspended', t('f_suspended')], ['rejected', t('f_rejected')], ['all', t('all')]])}${searchBox('restos')}</div>`
      + (list.length ? `<div class="alist">${list.map(r => {
        const sales = o.filter(x => x.rid === r.id && x.status >= 0 && ['accepted', 'ready'].includes(x.rstatus) && new Date(x.createdAt || 0).toDateString() === today()).reduce((s, x) => s + (+x.sub || 0), 0);
        return `<div class="card"><div class="oh"><span>${esc(r.name || '')}</span><span class="st ${stCls(r.status)}">${esc(stLabel(r.status))}</span></div>
        <div class="note">${esc(r.owner || '')} · ${esc(r.phone || (priv(r.id).resto || {}).ph || '')} · ${esc(nm(r.at))}</div>
        <div class="note">${esc(r.open ? t('rOpen') : t('rClosed'))} · ${esc(t('menuN', (r.menu || []).length))} · ${esc(t('salesToday'))} ${eur(sales)}</div>
        ${(r.branches || []).length ? `<div class="note">🏬 ${esc(t('br_l', r.branches.length))}: ${r.branches.map(b => esc(nm(b.at)) + (b.on === false ? ' (✕)' : '') + (b.ph ? ' · ' + esc(b.ph) : '')).join(' — ')}</div>` : ''}
        ${dossier('r', r)}
        <label class="rcm">${esc(t('rc_l', ctx.rcomm ? ctx.rcomm() : ''))}<input type="number" min="0" max="50" step="0.5" data-rcm="${esc(r.id)}" ${isOwner() ? '' : 'disabled'} value="${r.comm ?? ''}" placeholder="${ctx.rcomm ? ctx.rcomm() : ''}"></label>
        <div class="acts"><button data-aa="r-file" data-id="${esc(r.id)}">${esc(S.open && S.open.id === r.id ? t('a_hide') : t('a_dossier'))}</button>${stButtons('r', r)}${r.open ? `<button data-aa="r-close" data-id="${esc(r.id)}">${esc(t('a_close'))}</button>` : ''}${(isOwner() ? del2('r', r.id) : '')}</div></div>`;
      }).join('')}</div>` : `<div class="empty">${esc(t('none'))}</div>`);
  }
  function clients() {
    const o = ctx.orders();
    const list = S.privs.filter(p => p.client && qmatch('clients', p.client.fn, p.client.ln, p.client.em, p.client.ph));
    return `<div class="fbar">${searchBox('clients')}</div>` + (list.length ? `<div class="scroll"><table class="stack"><thead><tr><th>${esc(t('team_name'))}</th><th>${esc(t('em'))}</th><th>${esc(t('ph'))}</th><th>${esc(t('vil'))}</th><th>${esc(t('s_orders'))}</th><th>${esc(t('lastOrder'))}</th></tr></thead><tbody>${list.map(p => {
      const c = p.client, mine = o.filter(x => x.cid === p.id);
      return `<tr><td data-l="${esc(t('team_name'))}">${esc(c.fn + ' ' + c.ln)}</td><td data-l="${esc(t('em'))}">${esc(c.em)}</td><td data-l="${esc(t('ph'))}">${esc(c.ph)}</td><td data-l="${esc(t('vil'))}">${esc(nm(c.vil))}</td><td class="n" data-l="${esc(t('s_orders'))}">${mine.length}${(() => { const r = mine.filter(x => x.crate); return r.length ? ' · ' + (r.reduce((a, x) => a + x.crate, 0) / r.length).toFixed(1) + '★' : ''; })()}</td><td data-l="${esc(t('lastOrder'))}">${esc(fdt(mine[0] && mine[0].createdAt))}</td><td><button data-aa="c-file" data-id="${esc(p.id)}">${esc(S.open && S.open.id === p.id ? t('a_hide') : t('a_dossier'))}</button></td>${isOwner() ? `<td>${del2('c', p.id)}</td>` : ''}</tr>${S.open && S.open.id === p.id ? `<tr class="ffrow"><td colspan="8">${fullFile(p.id, 'client')}<p class="note">${esc(t('ff_nopic'))}</p></td></tr>` : ''}`;
    }).join('')}</tbody></table></div>` : `<div class="empty">${esc(t('none'))}</div>`);
  }
  function periodOrders() {
    const per = S.f.per, now = Date.now(), lim = per === 'today' ? null : per === 'all' ? 0 : now - (+per) * 864e5;
    return ctx.orders().filter(o => o.status === 3 && (per === 'today' ? day(o).toDateString() === today() : day(o).getTime() >= lim));
  }
  // ---------- portefeuille Speed : cartes en dollars, retraits ----------
  const usd = c => '$' + ((+c || 0) / 100).toFixed(2);
  const who = id => { if (typeof id !== 'string' || !id) return '—'; const p = priv(id); const x = p.pro || p.resto || p.client || {}; return x.rn || ((x.fn || '') + ' ' + (x.ln || '')).trim() || id.slice(0, 8); };
  // codes de recharge envoyés par e-mail : suivi de livraison, utilisation, renvoi du MÊME code, historique
  // test d'envoi de l'e-mail des recharges : vrai modèle, faux code « TEST », vers topup@speedsweida.com ; aucune recharge, aucun solde
  function topupTestCard() {
    if (!can('finance')) return '';
    return `<div class="card wadm" id="tptest"><h3>🧪 ${esc(t('tp_tcard'))}</h3><p class="note">${esc(t('tp_tnote'))}</p><div class="acts"><button class="pri" data-aa="tp-test" ${S.tpBusy.test ? 'disabled' : ''}>✉️ ${esc(t('tp_test'))}</button>${S.tpErr.test ? `<span class="err">${esc(S.tpErr.test)}</span>` : S.tpOk ? `<span class="note">✓ ${esc(S.tpOk)}</span>` : ''}</div></div>`;
  }
  function topupSent() {
    const L = S.buys.filter(x => x.status === 'coded').slice(0, 40);
    const vOf = x => S.vch.find(v => v.id === x.vh), ml = x => x.mail === 'sent' ? '✓ ' + t('tp_sent') : x.mail === 'failed' ? '✗ ' + t('tp_failed') : '… ' + t('tp_sending');
    return `<h3>✉️ ${esc(t('tp_title'))}</h3>${L.length ? `<div class="scroll"><table class="stack"><thead><tr><th>${esc(t('tp_client'))}</th><th>${esc(t('tp_amt'))}</th><th>${esc(t('b_ref'))}</th><th>${esc(t('tp_mail'))}</th><th>${esc(t('tp_use'))}</th><th></th></tr></thead><tbody>${L.map(x => { const v = vOf(x);
      return `<tr><td>${esc(x.name || who(x.uid))}<br><span class="note" dir="ltr">${esc(x.em || '')}</span></td><td class="n">${usd(x.amt)}</td><td>${esc(x.ref)}</td><td class="${x.mail === 'failed' ? 'err' : ''}">${esc(ml(x))} (${x.mailN || 0}/5)${x.mail === 'failed' && x.mailErr ? `<br><span class="note">${esc(x.mailErr)}</span>` : ''}${S.tpErr[x.id] ? `<br><span class="err">${esc(S.tpErr[x.id])}</span>` : ''}</td>
        <td>${v && v.used ? esc(t('w_used', who(v.usedBy), fdt(v.usedAt))) : v ? esc(t('w_free')) : esc(t('tp_cancel'))}</td><td>${v && !v.used && (x.mailN || 0) < 5 ? `<button data-aa="b-re" data-id="${esc(x.id)}" ${S.tpBusy[x.id] ? 'disabled' : ''}>↻ ${esc(t('tp_resend'))}</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div>` : ''}
      <details><summary>${esc(t('tp_log'))} (${S.tplog.length})</summary><div class="scroll"><table class="stack"><tbody>${S.tplog.slice(0, 150).map(l => `<tr><td>${esc(fdt(l.at))}</td><td>${esc(t('tp_op')[l.op] || l.op)}${l.op !== 'notify' && 'ok' in l ? (l.ok ? ' ✓' : ' ✗') : ''}</td><td>${esc(who(l.uid))}</td><td class="n">${l.amt ? usd(l.amt) : ''}</td><td>${l.by ? esc(t('tp_by', who(l.by))) : ''}${l.err ? `<br><span class="note">${esc(l.err)}</span>` : ''}</td></tr>`).join('')}</tbody></table></div></details>`;
  }
  // notification push au client (recharge validée / solde crédité), vérifiée par le serveur
  function pushPay(id) { const st = store(); if (st.mode !== 'firebase') return; st.token().then(tk => fetch(SEC_URL + '/push/ev', { method: 'POST', headers: { Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'pay', id }) })).catch(() => {}); }
  async function topupCall(path, id) {
    const st = store();
    S.tpBusy[id] = true; delete S.tpErr[id]; ctx.rerender();
    try {
      if (st.mode !== 'firebase') {
        // mode démonstration : aucun e-mail réel ; le code est créé de la même façon et affiché
        const x = S.buys.find(y => y.id === id), code = newCode(), vh = await hashCode(code), now = Date.now();
        if (path.endsWith('test')) throw new Error(t('tp_demo').split(':')[0]);
        if (path.endsWith('approve')) { await st.batch([['buyreq', id, { status: 'coded', vh, ce: 'demo', codedAt: now, by: st.uid, mail: 'sent', mailN: 1, mailAt: now }], ['vouchers', vh, { amt: x.amt, used: false, at: now, by: st.uid, uid: x.uid, req: id }], ['topuplog', 'L' + now.toString(36), { op: 'code', req: id, uid: x.uid, amt: x.amt, by: st.uid, at: now }]]); S.demoCode = { id, code }; }
        else await st.batch([['buyreq', id, { mail: 'sent', mailN: (x.mailN || 0) + 1, mailAt: now }], ['topuplog', 'L' + now.toString(36), { op: 'resend', req: id, uid: x.uid, amt: x.amt, by: st.uid, at: now, ok: true }]]);
      } else {
        const r = await fetch(TOPUP_URL + path, { method: 'POST', headers: { Authorization: 'Bearer ' + await st.token(), 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) });
        const j = await r.json().catch(() => ({})); if (j.ok && path.endsWith('approve')) pushPay(id); if (!j.ok) S.tpErr[id] = j.err || ('HTTP ' + r.status);
      }
    } catch (e) { console.warn(e); S.tpErr[id] = t('tp_net') + (e && e.message ? ' (' + e.message + ')' : ''); }
    delete S.tpBusy[id]; ctx.rerender();
  }
  // alerte à l'arrivée d'une nouvelle demande de recharge (son + notification du navigateur)
  function topupAlert(L) {
    const ids = L.filter(x => x.status === 'pending').map(x => x.id), seen = S.tpSeen;
    S.tpSeen = new Set(ids); if (!seen) return;
    const fresh = L.filter(x => x.status === 'pending' && !seen.has(x.id)); if (!fresh.length) return;
    try { const a = new (window.AudioContext || window.webkitAudioContext)(), o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; g.gain.value = 0.08; o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + 0.35); } catch (e) {}
    try { if (window.Notification && Notification.permission === 'granted') fresh.forEach(x => new Notification(t('tp_new'), { body: `${x.name || ''} · ${x.em || ''} · ${usd(x.amt)} · ${t('b_ref')} ${x.ref}` })); } catch (e) {}
  }
  // Versement hebdomadaire aux chauffeurs : Speed paie (Sham Cash…), puis l'enregistre ici. Une seule fois par chauffeur et par semaine (lundi → dimanche) :
  // l'identifiant pv_{chauffeur}_{semaine} et les règles v30 refusent le second. Aucun argent n'est envoyé automatiquement.
  const PVT = { ar: ['الدفعات الأسبوعية للسائقين', 'ادفع للسائق أولاً، ثم سجّل الدفعة هنا. تُسجَّل مرة واحدة فقط لكل سائق في الأسبوع، ولا يُرسل أي مال تلقائياً.', 'سُجّل الدفع', (n, v) => `هل دفعت ${v} إلى ${n}؟ سيُخصم المبلغ من رصيده مرة واحدة.`, 'دُفعت هذا الأسبوع', 'إلغاء التسجيل', 'سبب الإلغاء؟', 'لم تُسجَّل الدفعة: تغيّر الرصيد أو سُجّلت من قبل.', 'لا يوجد رصيد مستحق.'], fr: ['Versements hebdomadaires aux chauffeurs', 'Payez d’abord le chauffeur, puis enregistrez le versement ici. Une seule fois par chauffeur et par semaine ; aucun argent n’est envoyé automatiquement.', 'Payé', (n, v) => `Avez-vous payé ${v} à ${n} ? Ce montant sort de son solde, une seule fois.`, 'Versés cette semaine', 'Annuler l’enregistrement', 'Motif de l’annulation ?', 'Versement non enregistré : le solde a changé ou il était déjà enregistré.', 'Aucun solde à verser.'], en: ['Weekly driver payouts', 'Pay the driver first, then record it here. Only once per driver per week; no money is sent automatically.', 'Paid', (n, v) => `Did you pay ${v} to ${n}? This amount leaves their balance, once.`, 'Paid this week', 'Cancel record', 'Reason?', 'Payout not recorded: the balance changed or it was already recorded.', 'No balance to pay.'] };
  const pvWeek = now => Math.floor((now + 3 * 36e5 - 4 * 864e5) / (7 * 864e5)), pvId = uid => 'pv_' + uid + '_' + pvWeek(Date.now()), pvx = () => PVT[lang()] || PVT.fr;
  function payouts() {
    if (!S.pxOk || !can('finance')) return ''; const x = pvx(), w = pvWeek(Date.now()), P = new Map(S.allPros.map(p => [p.id, p])), RS = new Set(ctx.restos().map(r => r.id));
    const done = S.wds.filter(d => d.wk === w), paid = new Set(done.map(d => d.uid)), L = S.wals.filter(v => +v.bal > 0 && P.has(v.id) && !RS.has(v.id) && !paid.has(v.id)).sort((a, b) => b.bal - a.bal), to = u => (S.wds.find(d => d.uid === u && d.to) || {}).to || '';
    return `<details id="pvs" ${L.length ? 'open' : ''}><summary>${esc(x[0])} (${L.length})</summary><p class="note">${esc(x[1])}</p>${L.length ? L.map(v => `<div class="card rq"><div><b>${esc(P.get(v.id).name || who(v.id))}</b> · ${usd(v.bal)}${to(v.id) ? `<div class="note">Sham Cash : <b>${esc(to(v.id))}</b></div>` : ''}</div><div class="acts"><button class="pri" data-aa="pv-ok" data-id="${esc(v.id)}">${esc(x[2])}</button></div></div>`).join('') : `<p class="note">${esc(x[8])}</p>`}
      ${done.length ? `<b>${esc(x[4])}</b>${done.map(d => `<div class="card rq"><div>${d.status === 'done' ? '✅' : '↩︎'} ${esc(d.name || who(d.uid))} · ${usd(d.amt)}<div class="note">${esc(fdt(d.at))}${d.why ? ' · ' + esc(d.why) : ''}</div></div>${d.status === 'done' && isOwner() ? `<div class="acts"><button data-aa="pv-no" data-id="${esc(d.id)}">${esc(x[5])}</button></div>` : ''}</div>`).join('')}` : ''}</details>`;
  }
  function walletAdmin() {
    const sold = S.vch.filter(v => v.used).reduce((a, v) => a + v.amt, 0), out = S.wals.reduce((a, x) => a + (+x.bal || 0), 0), pend = S.wds.filter(x => x.status === 'pending');
    const c = S.card, bp = S.buys.filter(x => x.status === 'pending');
    const dup = x => S.buys.some(y => y.id !== x.id && y.status !== 'rejected' && String(y.ref).trim().toLowerCase() === String(x.ref).trim().toLowerCase());
    return `<div class="card wadm">${bp.length ? `<h3>🛒 ${esc(t('b_title', bp.length))}</h3><p class="note">${esc(t('b_how'))}</p>${bp.map(x => `<div class="card rq"><div><b>${esc(x.name || who(x.uid))}</b> · <b>${usd(x.amt)}</b>${x.phone ? ' · ' + esc(x.phone) : ''}${x.em ? ` · <span dir="ltr">✉️ ${esc(x.em)}</span>` : ''}<div>${esc(t('b_ref'))} : <b>${esc(x.ref)}</b> · <span class="note">${esc(fdt(x.at))}</span></div>${dup(x) ? `<div class="err">⚠️ ${esc(t('b_dup'))}</div>` : ''}${S.tpErr[x.id] ? `<div class="err">${esc(S.tpErr[x.id])}</div>` : ''}</div><div class="acts">${x.em ? `<button class="pri" data-aa="b-code" data-id="${esc(x.id)}" ${S.tpBusy[x.id] ? 'disabled' : ''}>✉️ ${esc(t('tp_code', usd(x.amt)))}</button><button data-aa="b-ok" data-id="${esc(x.id)}">${esc(t('tp_direct'))}</button>` : `<button class="pri" data-aa="b-ok" data-id="${esc(x.id)}">${esc(t('b_ok', usd(x.amt)))}</button>`}<button data-aa="b-no" data-id="${esc(x.id)}">${esc(t('a_refuse'))}</button></div></div>`).join('')}` : ''}${S.demoCode ? `<div class="vcode"><span class="note">${esc(t('tp_demo'))}</span><b>${esc(S.demoCode.code)}</b></div>` : ''}${topupSent()}
      <h3>💳 ${esc(t('w_title'))}</h3><p class="note">${esc(t('w_how'))}</p>
      <div class="fchips">${[1, 5, 10, 20, 50, 100].map(v => `<button data-aa="v-pre" data-v="${v}">$${v}</button>`).join('')}</div>
      <div class="row"><input id="vamt" type="number" min="0.5" step="0.5" inputmode="decimal" placeholder="${esc(t('w_amt'))}"><button class="pri" data-aa="v-new">${esc(t('w_new'))}</button></div><p class="err" id="verr"></p>
      ${c ? `<div class="vcode"><span class="note">${esc(t('w_made', usd(c.amt)))}</span><b>${esc(c.code)}</b><div class="acts"><button data-aa="v-copy">${esc(t('w_copy'))}</button><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(t('w_msg', usd(c.amt), c.code))}">💬 WhatsApp</a></div></div>` : ''}
      <div class="kpis4"><div class="card kpi"><span class="note">${esc(t('w_sold'))}</span><strong>${usd(sold)}</strong></div><div class="card kpi"><span class="note">${esc(t('w_out'))}</span><strong>${usd(out)}</strong></div><div class="card kpi gold"><span class="note">${esc(t('w_pend'))}</span><strong>${pend.length}</strong></div></div>
      ${pend.length ? `<h3>${esc(t('w_wds'))}</h3>${pend.map(x => `<div class="card rq"><div><b>${esc(x.name || who(x.uid))}</b> · ${usd(x.amt)}<div class="note">Sham Cash : <b>${esc(x.to)}</b> · ${esc(fdt(x.at))}</div></div><div class="acts"><button class="pri" data-aa="wd-done" data-id="${esc(x.id)}">${esc(t('w_paid'))}</button><button data-aa="wd-rej" data-id="${esc(x.id)}">${esc(t('w_rej'))}</button></div></div>`).join('')}` : ''}
      ${payouts()}
      <details><summary>${esc(t('w_list'))} (${S.vch.length})</summary>${S.vch.length ? `<div class="scroll"><table class="stack"><tbody>${S.vch.slice().sort((a, b) => b.at - a.at).slice(0, 80).map(v => `<tr><td>${esc(v.code || '')}</td><td class="n">${usd(v.amt)}</td><td>${esc(fdt(v.at))}</td><td>${v.used ? esc(t('w_used', who(v.usedBy), fdt(v.usedAt))) : esc(t('w_free')) + ` <button data-aa="v-del" data-id="${esc(v.id)}">✕</button>`}</td></tr>`).join('')}</tbody></table></div>` : `<div class="empty">${esc(t('none'))}</div>`}</details></div>`;
  }
  // Propriétaire, règles v30 en ligne : données privées encore dans les anciennes fiches (js/priv.js). Déplacées seulement quand il le demande ;
  // valeurs copiées telles quelles, aucun montant recalculé. Sans ce rangement, tout fonctionne : les deux emplacements sont lus.
  const TDY = { ar: ['بيانات خاصة في بطاقات قديمة', n => `${n} بطاقة ما زالت تحتوي على بيانات خاصة (حسابات الأسطول، وثائق وحد النقد للسائق). نقلها يخفيها عن الحسابات الأخرى دون تغيير أي قيمة.`, 'نقلها إلى المكان الخاص', 'تأكد أولاً من وجود نسخة احتياطية كاملة حديثة. نقل البيانات الخاصة الآن؟ لا تتغيّر أي قيمة.', n => `${n} بطاقة فيها قيمة قديمة تختلف عن الجديدة: لم تُلمس.`, 'اعتماد القيمة الجديدة وحفظ القديمة في الأرشيف', 'القيمة الأحدث (المستخدمة حالياً) تبقى، والقديمة تُحفظ في الأرشيف ولا تضيع. متابعة؟'], fr: ['Données privées dans d’anciennes fiches', n => `${n} fiche(s) contiennent encore des données privées (comptes de flotte, documents et limite d’espèces des chauffeurs). Les déplacer les cache aux autres comptes, sans changer une valeur.`, 'Les déplacer à l’abri', 'Vérifiez d’abord qu’une sauvegarde complète récente existe. Déplacer les données privées maintenant ? Aucune valeur ne change.', n => `${n} fiche(s) ont une ancienne valeur différente de la nouvelle : elles n’ont pas été touchées.`, 'Garder la nouvelle valeur et archiver l’ancienne', 'La valeur la plus récente (celle utilisée) reste ; l’ancienne est archivée, rien n’est perdu. Continuer ?'], en: ['Private data in old records', n => `${n} record(s) still hold private data (fleet accounts, driver documents and cash limit). Moving it hides it from other accounts without changing any value.`, 'Move it to the private place', 'First check that a recent full backup exists. Move the private data now? No value changes.', n => `${n} record(s) hold an old value that differs from the new one: they were not touched.`, 'Keep the new value and archive the old one', 'The most recent value (the one in use) stays; the old one is archived, nothing is lost. Continue?'] };
  const oldRec = () => isOwner() && S.pxOk && store().mode === 'firebase' ? [(S.prosRaw || []).filter(p => left('pros', p).length), (S.fleets || []).filter(x => left('fleets', x).length)] : [[], []];
  const tidyBox = () => { const [A, B] = oldRec(), n = A.length + B.length, x = TDY[lang()] || TDY.fr; return n ? `<section class="apanel" id="atidy"><h3>🔒 ${esc(x[0])}</h3><p class="note">${esc(x[1](n))}</p>${S.tdiff && S.tdiff.length ? `<p class="note" id="atdiff">⚠️ ${esc(x[4](S.tdiff.length))}</p><button data-aa="tidyf">${esc(x[5])}</button>` : `<button data-aa="tidy">${esc(x[2])}</button>`}</section>` : ''; };
  // ---------- espèces : encaissé par chaque chauffeur, dû à Speed, versements (ajout seulement), limite ----------
  function cashData() {
    const C = ctx.comm(), lim0 = +((ctx.cfg().cashMax) || 0), cs = S.cash || [], done = ctx.orders().filter(x => x.status === 3 && x.paid !== 'wallet');
    const pros = S.allPros.length ? S.allPros : ctx.pros(), D = new Map();
    done.filter(x => x.pid).forEach(o => { const d = D.get(o.pid) || { id: o.pid, name: o.pname || '', n: 0, coll: 0, due: 0 }; d.n++; d.coll += +o.total || 0; d.due += cashDue(o, cAt(o), grpP()); D.set(o.pid, d); });
    (S.resp || []).filter(x => x.bearer === 'driver' && x.who).forEach(x => { const d = D.get(x.who) || { id: x.who, name: '', n: 0, coll: 0, due: 0 }; d.due += (+x.amtC || 0) / 100; D.set(x.who, d); });
    const L = [...D.values()].map(d => { const p = join(pros.find(x => x.id === d.id) || {}, S.px && S.px[d.id]), paid = cs.filter(x => x.who === d.id).reduce((a, x) => a + (+x.amt || 0), 0), lim = p.cashMax != null && p.cashMax !== '' ? +p.cashMax : lim0, bal = d.due - paid;
      return { ...d, name: d.name || p.name || d.id.slice(0, 6), paid, bal, lim, blk: lim > 0 && bal > lim }; }).sort((a, b) => b.bal - a.bal);
    const RM = new Map(); done.filter(o => o.service === 'food' && o.rid && o.src !== 'store').forEach(o => { const r = RM.get(o.rid) || { id: o.rid, name: o.rname || '', n: 0, due: 0 }; r.n++; r.due += rcomOf(o); RM.set(o.rid, r); });
    const RL = [...RM.values()].map(r => { const paid = cs.filter(x => x.who === r.id).reduce((a, x) => a + (+x.amt || 0), 0); return { ...r, paid, bal: r.due - paid }; }).filter(r => r.due > 0).sort((a, b) => b.bal - a.bal);
    return { L, RL, lim0, cs };
  }
  // espèces : la formule unique ne s'applique qu'à partir du moment choisi par le propriétaire (jamais aux anciennes)
  const GB = { ar: { t: 'حساب النقد الموحّد (طلبات مجمّعة وأكواد خصم)', off: 'الحساب الموحّد غير مفعّل بعد: المبالغ القديمة كما هي (توفير الطلبات المجمّعة يبقى مع السائق). بعد التفعيل يُطبَّق على الطلبات الجديدة فقط، ولا يتغيّر أي رصيد قديم.', b: 'تفعيل الحساب الموحّد من الآن', q: 'تطبيق الحساب الموحّد على الطلبات النقدية الجديدة من الآن؟ لن يتغيّر أي رصيد قديم.', on: d => `الحساب الموحّد مطبّق منذ ${d}. الطلبات الأقدم لم تتغيّر.`, pz: d => `موقوف منذ ${d}: الطلبات المنشأة بعد هذا الوقت تُحسب بالطريقة القديمة. الطلبات المحسوبة سابقاً لم تتغيّر.`, pa: 'إيقاف للطلبات القادمة', re: 'استئناف الحساب الموحّد من الآن', paQ: 'إيقاف الحساب الموحّد للطلبات القادمة؟ الطلبات الموجودة تبقى كما حُسبت.', reQ: 'استئناف الحساب الموحّد للطلبات المنشأة من الآن؟', gT: n => `الفروق القديمة للمراجعة (${n})`, gS: 'طلبات نقدية قديمة لا تتطابق مبالغها بين التطبيقات. للعلم فقط: لا يُطالَب بشيء ولا يتغيّر أي رصيد.', gH: ['السائق', 'الطلب', 'Speed Admin', 'Speed Driver', 'الحساب الموحّد'] },
    fr: { t: 'Calcul unique des espèces (commandes groupées et codes promo)', off: 'Le calcul unique n’est pas encore activé : les anciens montants sont gardés (l’économie des commandes groupées reste chez le chauffeur). Une fois activé, il s’applique aux nouvelles commandes seulement ; aucun ancien solde ne change.', b: 'Activer le calcul unique à partir de maintenant', q: 'Appliquer le calcul unique aux commandes en espèces créées à partir de maintenant ? Aucun ancien solde ne change.', on: d => `Calcul unique appliqué depuis le ${d}. Les commandes plus anciennes n’ont pas changé.`, pz: d => `Suspendu depuis le ${d} : les commandes créées après cette date suivent l’ancien calcul. Celles déjà comptées n’ont pas changé.`, pa: 'Suspendre pour les prochaines commandes', re: 'Reprendre à partir de maintenant', paQ: 'Suspendre le calcul unique pour les prochaines commandes ? Les commandes existantes gardent leur montant.', reQ: 'Reprendre le calcul unique pour les commandes créées à partir de maintenant ?', gT: n => `Écarts historiques à vérifier (${n})`, gS: 'Anciennes commandes en espèces dont le montant n’est pas le même selon l’application. Information seulement : rien n’est réclamé, aucun solde ne change.', gH: ['Chauffeur', 'Commande', 'Speed Admin', 'Speed Driver', 'Calcul unique'] },
    en: { t: 'Single cash calculation (batched orders and promo codes)', off: 'The single calculation is not active yet: old amounts are kept (the batching saving stays with the driver). Once active it applies to new orders only; no old balance changes.', b: 'Use the single calculation from now on', q: 'Apply the single calculation to cash orders created from now on? No old balance changes.', on: d => `Single calculation applied since ${d}. Older orders did not change.`, pz: d => `Paused since ${d}: orders created after that use the old calculation. Orders already counted did not change.`, pa: 'Pause for future orders', re: 'Resume from now on', paQ: 'Pause the single calculation for future orders? Existing orders keep their amount.', reQ: 'Resume the single calculation for orders created from now on?', gT: n => `Old differences to check (${n})`, gS: 'Old cash orders whose amount differs between apps. Information only: nothing is claimed, no balance changes.', gH: ['Driver', 'Order', 'Speed Admin', 'Speed Driver', 'Single calculation'] } };
  const grpBox = () => { const g = GB[lang()] || GB.fr, P = grpP(), f = P.from, G = oldGaps(ctx.orders(), cAt, P, +ctx.cfg().stackPct || 50).sort((a, b) => (b.o.doneAt || 0) - (a.o.doneAt || 0)), S3 = k => eur(G.reduce((a, x) => a + x[k], 0));
    return `<div class="card" id="cgrp"><b>${esc(g.t)}</b><p class="note">${esc(f ? g.on(fdt(f)) : g.off)}</p>${paused(P) ? `<p class="note" id="cgrpoff"><b>${esc(g.pz(fdt(P.sw[P.sw.length - 1])))}</b></p>` : ''}${isOwner() ? (f ? `<button data-aa="c-grpsw">${esc(paused(P) ? g.re : g.pa)}</button>` : `<button data-aa="c-grp">${esc(g.b)}</button>`) : ''}
      ${G.length ? `<details id="cgap"><summary>${esc(g.gT(G.length))}</summary><p class="note">${esc(g.gS)}</p><div class="scroll"><table class="stack"><thead><tr>${g.gH.map((h, i) => `<th${i > 1 ? ' class="n"' : ''}>${esc(h)}</th>`).join('')}</tr></thead><tbody><tr><td data-l=""><b>Σ</b></td><td></td>${['adm', 'drv', 'one'].map((k, i) => `<td class="n" data-l="${esc(g.gH[i + 2])}"><b>${S3(k)}</b></td>`).join('')}</tr>${G.slice(0, 300).map(x => `<tr><td data-l="${esc(g.gH[0])}">${esc(x.o.pname || who(x.o.pid))}</td><td data-l="${esc(g.gH[1])}"><bdi dir="ltr">${esc(x.o.no || x.o.id)}</bdi> · ${esc(fdt(x.o.doneAt || x.o.createdAt))}</td>${['adm', 'drv', 'one'].map((k, i) => `<td class="n" data-l="${esc(g.gH[i + 2])}">${eur(x[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>` : ''}</div>`; };
  function cashSec() {
    const { L, RL, lim0, cs } = cashData(), cp = S.cp, row = (x, kind) => `<tr><td data-l="${esc(t('c_drv'))}"><b>${esc(x.name)}</b>${x.blk ? ` <span class="st s9">${esc(t('c_blk'))}</span>` : ''}</td><td class="n">${x.n}</td>${kind === 'd' ? `<td class="n">${eur(x.coll)}</td>` : ''}<td class="n">${eur(x.due)}</td><td class="n">${eur(x.paid)}</td><td class="n"><b>${eur(x.bal)}</b></td>
      ${kind === 'd' ? `<td class="n">${x.lim ? eur(x.lim) : '—'}${isOwner() ? ` <input class="clim" type="number" min="0" step="1" data-clim="${esc(x.id)}" placeholder="${esc(t('c_drvLim'))}" title="${esc(t('c_drvLim'))}">` : ''}</td>` : ''}<td>${can('finance') ? `<button data-aa="c-open" data-id="${esc(x.id)}" data-k="${kind}" data-e="${x.bal.toFixed(2)}">${esc(t('c_pay'))}</button>` : ''}</td></tr>
      ${cp && cp.who === x.id ? `<tr><td colspan="8"><div class="cpay2"><label><span>${esc(t('c_amt'))}</span><input id="camt" type="number" min="0" step="0.01" value="${Math.max(0, x.bal).toFixed(2)}"></label><label><span>${esc(t('c_ref'))}</span><input id="cref" maxlength="80"></label><button class="pri" data-aa="c-save" data-id="${esc(x.id)}" data-k="${kind}" data-e="${x.bal.toFixed(2)}">${esc(t('c_pay'))}</button></div></td></tr>` : ''}`;
    return `<section class="apanel"><h3>💵 ${esc(t('c_t'))}</h3><p class="note">${esc(t('c_s'))}</p>
      ${isOwner() ? `<div class="row"><label><span>${esc(t('c_glim'))}</span><input id="cglim" type="number" min="0" step="1" value="${lim0 || ''}"></label><button data-aa="c-glim">${esc(t('save'))}</button></div>` : ''}
      ${grpBox()}
      <div class="scroll"><table class="stack"><thead><tr><th>${esc(t('c_drv'))}</th><th>${esc(t('c_n'))}</th><th>${esc(t('c_coll'))}</th><th>${esc(t('c_due'))}</th><th>${esc(t('c_paid'))}</th><th>${esc(t('c_bal'))}</th><th>${esc(t('c_lim'))}</th><th></th></tr></thead><tbody>${L.map(x => row(x, 'd')).join('') || `<tr><td colspan="8" class="note">${esc(t('none'))}</td></tr>`}</tbody></table></div>
      <p class="note" id="cmsg" aria-live="polite">${esc(S.cmsg || '')}</p></section>
      <section class="apanel"><h3>🍽️ ${esc(t('c_rt'))}</h3><div class="scroll"><table class="stack"><thead><tr><th>${esc(t('resto'))}</th><th>${esc(t('c_n'))}</th><th>${esc(t('c_due'))}</th><th>${esc(t('c_paid'))}</th><th>${esc(t('c_bal'))}</th><th></th></tr></thead><tbody>${RL.map(x => row(x, 'r')).join('') || `<tr><td colspan="6" class="note">${esc(t('none'))}</td></tr>`}</tbody></table></div></section>
      <section class="apanel"><h3>${esc(t('c_hist'))}</h3>${cs.length ? `<div class="alog">${cs.slice().sort((a, b) => b.at - a.at).slice(0, 200).map(x => `<div class="alr"><span class="note">${esc(fdt(x.at))} · ${esc(x.id)}</span> <b>${eur(+x.amt || 0)}</b> · ${esc(x.name || x.who)} · ${esc(x.ref || x.why || '')}${x.gap ? ` · <b class="err">${esc(t('c_gap', eur(x.exp), eur(x.amt)))}</b>` : ''} <span class="note">${esc(x.byName || '')}</span>${x.amt > 0 && !cs.some(y => y.id === 'rv_' + x.id) && can('finance') ? ` <button class="txtb" data-aa="cs-rev" data-id="${esc(x.id)}">${esc(t('lg_rev'))}</button>` : x.amt > 0 ? ` <span class="st s9">${esc(t('lg_reversed'))}</span>` : ''}</div>`).join('')}</div>` : `<p class="note">${esc(t('none'))}</p>`}</section>`;
  }
  // ---------- tableau de bord : filtres, comptes, chiffres réels, graphique ----------
  function dashTop() {
    const F = S.df = S.df || { city: '', rid: '', fleet: '', gran: 0, per: 30 }, now = Date.now(), all = ctx.orders(), rs = ctx.restos(), pros = S.allPros.length ? S.allPros : ctx.pros();
    const ok = o => (!F.city || o.from === F.city || o.to === F.city) && (!F.rid || o.rid === F.rid) && (!F.fleet || o.fleet === F.fleet);
    const per = all.filter(o => ok(o) && (o.createdAt || 0) >= now - F.per * 864e5), done = per.filter(o => o.status === 3);
    const late = per.filter(o => o.status === 0 && now - (o.createdAt || 0) > 10 * 60e3 || [1, 2].includes(o.status) && now - (o.createdAt || 0) > 75 * 60e3).length;
    const gmv = done.reduce((a, o) => a + (+o.total || 0), 0), rev = done.reduce((a, o) => a + commOf(o), 0), promo = done.reduce((a, o) => a + (+o.cdisc || 0), 0), tips = done.reduce((a, o) => a + (+o.tip || 0), 0);
    const cities = [...new Set(all.map(o => o.from).filter(Boolean))].sort((a, b) => nm(a).localeCompare(nm(b))), fls = S.fleets || [];
    const sel = (k, opts) => `<select data-df="${k}"><option value="">${esc(t('d_all'))}</option>${opts.map(([v, l]) => `<option value="${esc(v)}" ${F[k] === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    const tl = (l, v, c) => `<div class="tile ${c || ''}"><span>${esc(t(l))}</span><strong>${esc(String(v))}</strong></div>`;
    // graphique : montant des commandes et revenus réels Speed par jour / semaine / mois / année
    const G = F.gran, n = [14, 12, 12, 5][G], key = ms => { const d = new Date(ms); if (G === 0) return d.toDateString(); if (G === 1) return ctx.weekStart ? ctx.weekStart(ms) : Math.floor(ms / (7 * 864e5)); if (G === 2) return d.getFullYear() + '-' + d.getMonth(); return '' + d.getFullYear(); };
    const lbl = ms => { const d = new Date(ms); return G === 0 ? d.getDate() + '/' + (d.getMonth() + 1) : G === 1 ? d.getDate() + '/' + (d.getMonth() + 1) : G === 2 ? (d.getMonth() + 1) + '/' + String(d.getFullYear()).slice(2) : String(d.getFullYear()); };
    const steps = []; for (let i = n - 1; i >= 0; i--) { const d = new Date(); d.setHours(12, 0, 0, 0); if (G === 0) d.setDate(d.getDate() - i); if (G === 1) d.setDate(d.getDate() - 7 * i); if (G === 2) { d.setDate(1); d.setMonth(d.getMonth() - i); } if (G === 3) d.setFullYear(d.getFullYear() - i); steps.push(d.getTime()); }
    const B = steps.map(ms => { const k = key(ms), L = all.filter(o => ok(o) && o.status === 3 && key(o.doneAt || o.createdAt || 0) === k); return { l: lbl(ms), g: L.reduce((a, o) => a + (+o.total || 0), 0), r: L.reduce((a, o) => a + commOf(o), 0) }; });
    const mx = Math.max(1e-9, ...B.map(x => x.g)), W = 640, H = 170, bw = W / B.length;
    const grid = [0.25, 0.5, 0.75, 1].map(f => `<line class="gl" x1="0" x2="${W}" y1="${H - f * H}" y2="${H - f * H}"/><text x="4" y="${H - f * H + 12}">${esc(eur(mx * f))}</text>`).join('');
    const svg = `<svg class="dchart" viewBox="0 0 ${W} ${H + 22}" role="img" aria-label="${esc(t('d_chart'))}">${grid}${B.map((x, i) => `<g><title>${esc(x.l)} · ${esc(eur(x.g))} · ${esc(eur(x.r))}</title><rect x="${i * bw + bw * .18}" y="${H - x.g / mx * H}" width="${bw * .32}" height="${x.g / mx * H}" rx="3" class="cg"/><rect x="${i * bw + bw * .52}" y="${H - x.r / mx * H}" width="${bw * .32}" height="${x.r / mx * H}" rx="3" class="cr"/><text x="${i * bw + bw / 2}" y="${H + 16}" text-anchor="middle">${esc(x.l)}</text></g>`).join('')}</svg>`;
    return `<section class="apanel"><div class="aph"><h3>${esc(t('d_f'))}</h3></div><div class="dfil">${sel('city', cities.map(c => [c, nm(c)]))}${sel('rid', rs.filter(r => r.status === 'approved').map(r => [r.id, r.name || r.id]))}${sel('fleet', fls.map(f => [f.id, f.name || f.id]))}
        <select data-df="per">${[[1, t('per_today')], [7, t('per_7')], [30, t('per_30')], [365, '365']].map(([v, l]) => `<option value="${v}" ${F.per === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
      <div class="tiles">${tl('d_cli', (S.privs || []).filter(x => x.client).length)}${tl('d_drv', pros.filter(p => p.status === 'approved').length)}${tl('d_rst', rs.filter(r => r.status === 'approved').length)}${tl('d_flt', fls.filter(f => f.status === 'approved').length)}</div>
      <div class="tiles">${tl('d_live', per.filter(o => o.status === 1 || o.status === 2).length)}${tl('d_done', done.length)}${tl('d_canc', per.filter(o => o.status === -1).length)}${tl('d_late', late, late ? 'warn' : '')}</div>
      ${canR('finance') || isOwner() ? `<div class="tiles">${tl('d_gmv', eur(gmv))}${tl('d_rev', eur(rev), 'hi')}${tl('d_promo', '−' + eur(promo))}${tl('d_net', eur(rev - promo), 'hi')}</div><p class="note">${esc(t('d_note'))} · ${esc(t('d_tips'))}: ${esc(eur(tips))}</p>
      <div class="aph"><h3>${esc(t('d_chart'))}</h3>${chipsD()}</div>${svg}<p class="note"><span class="lg cg"></span> ${esc(t('d_gmv'))} <span class="lg cr"></span> ${esc(t('d_rev'))}</p>` : ''}</section>`;
  }
  const chipsD = () => `<div class="fchips">${t('d_gran').map((l, i) => `<button data-aa="d-gran" data-id="${i}" class="${(S.df || {}).gran === i ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
  function ledgerHtml() {
    const L = (S.ledger || []).slice().sort((a, b) => b.at - a.at);
    return `<section class="apanel"><h3>📒 ${esc(t('lg_t'))}</h3><p class="note">${esc(t('lg_s'))}</p>${L.length ? `<div class="scroll"><table class="stack"><thead><tr><th>${esc(t('lg_id'))}</th><th>${esc(t('lg_date'))}</th><th>${esc(t('lg_kind'))}</th><th>${esc(t('lg_amt'))}</th><th>${esc(t('lg_who'))}</th><th>${esc(t('lg_why'))}</th><th></th></tr></thead><tbody>${L.slice(0, 300).map(x => `<tr><td><code>${esc(x.id)}</code></td><td>${esc(fdt(x.at))}</td><td>${esc(t('lg_k_' + x.kind) || x.kind)}${x.no ? ' · ' + noW() + ' ' + esc(x.no) : ''}</td><td class="n">${usd(x.amtc)}</td><td>${esc(who(x.uid))}</td><td>${esc(x.why || '')} <span class="note">${esc(x.byName || '')}</span></td><td>${x.kind !== 'rev' && !L.some(y => y.id === 'rv_' + x.id) && can('finance') ? `<button class="txtb" data-aa="lg-rev" data-id="${esc(x.id)}">${esc(t('lg_rev'))}</button>` : x.kind !== 'rev' ? `<span class="st s9">${esc(t('lg_reversed'))}</span>` : ''}</td></tr>`).join('')}</tbody></table></div>` : `<p class="note">${esc(t('none'))}</p>`}</section>`;
  }
  function finance() {
    const list = periodOrders();
    const sum = f => list.reduce((s, o) => s + f(o), 0);
    const vol = sum(o => +o.total || 0), cm = sum(commOf), drv = sum(o => base(o) - dcomm(o) + tipA(o)), rest = sum(o => o.service === 'food' ? (+o.sub || 0) - rcomOf(o) : 0);
    const group = (key, label) => { const m = new Map(); list.forEach(o => { const k = key(o); if (!k) return; const g = m.get(k) || { l: label(o), n: 0, v: 0, c: 0, d: 0, r: 0 }; g.n++; g.v += +o.total || 0; g.c += commOf(o); g.d += base(o) - dcomm(o); g.r += o.service === 'food' ? (+o.sub || 0) - rcomOf(o) : 0; m.set(k, g); }); return [...m.values()].sort((a, b) => b.v - a.v); };
    const tbl = (rows, cols) => rows.length ? `<div class="scroll"><table class="stack"><thead><tr>${cols.map(c => `<th>${esc(c[0])}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${cols.map(c => `<td class="${c[2] ? 'n' : ''}" data-l="${esc(c[0])}">${c[1](r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : `<div class="empty">${esc(t('none'))}</div>`;
    const ppl = people(); const sm = ctx.stm && ctx.stm(); if (sm) setTimeout(() => sm.freeze(ppl), 0);
    return `<div class="fbar">${chips('per', [['today', t('per_today')], ['7', t('per_7')], ['30', t('per_30')], ['all', t('per_all')]])}</div>`
      + `<div class="kpis4"><div class="card kpi"><span class="note">${esc(t('fin_count'))}</span><strong>${list.length}</strong></div><div class="card kpi"><span class="note">${esc(t('fin_vol'))}</span><strong>${eur(vol)}</strong></div><div class="card kpi gold"><span class="note">${esc(t('fin_comm'))} (${comm()} %)</span><strong>${eur(cm)}</strong></div><div class="card kpi"><span class="note">${esc(t('fin_drv'))}</span><strong>${eur(drv)}</strong></div><div class="card kpi"><span class="note">${esc(t('fin_rest'))}</span><strong>${eur(rest)}</strong></div></div>`
      + `<p class="note">${esc(t('fin_note'))}</p>`
      + `<h3>${esc(t('fin_bySvc'))}</h3>` + tbl(group(o => o.service, o => T[lang()].svc[o.service]), [[t('thS'), r => esc(r.l)], [t('fin_count'), r => r.n, 1], [t('fin_vol'), r => eur(r.v), 1], [t('fin_comm'), r => eur(r.c), 1]])
      + `<h3>${esc(t('fin_byDrv'))}</h3>` + tbl(group(o => o.pid, o => o.pname), [[t('provider'), r => esc(r.l)], [t('fin_count'), r => r.n, 1], [t('fin_drv'), r => eur(r.d), 1], [t('fin_comm'), r => eur(r.c), 1]])
      + `<h3>${esc(t('fin_byRest'))}</h3>` + tbl(group(o => o.rid, o => o.rname), [[t('resto'), r => esc(r.l)], [t('fin_count'), r => r.n, 1], [t('fin_rest'), r => eur(r.r), 1]])
      + `<button class="pri" data-aa="csv">${esc(t('fin_csv'))}</button>` + ledgerHtml() + walletAdmin() + (sm ? sm.adminHtml(ppl) : '');
  }
  function team() {
    // rôle affiché = celui choisi (en cours de modification), sinon celui enregistré, sinon celui qui correspond exactement aux droits
    const presetOf = (perms, idp, saved) => { const e = S.edit[idp]; if (e && '__preset' in e) return e.__preset; if (saved && ROLES[saved]) return saved;
      const on = PERMS.filter(p => perms && perms[p]); return Object.keys(ROLES).find(k => ROLES[k].length === on.length && ROLES[k].every(p => on.includes(p))) || ''; };
    const permBoxes = (perms, idp, saved) => { const cur = presetOf(perms, idp, saved); return `<label class="rolesel"><span>${esc(t('role_l'))}</span><select data-role="${esc(idp)}"><option value="" ${cur ? '' : 'selected'}>${esc(t('role_custom'))}</option>${Object.keys(ROLES).map(k => `<option value="${k}" ${cur === k ? 'selected' : ''}>${esc(t('role_' + k))}</option>`).join('')}</select></label><div class="chips">${PERMS.map(p => { const e = S.edit[idp] && p in S.edit[idp] ? S.edit[idp][p] : perms && perms[p]; return `<label><input type="checkbox" data-perm="${p}" data-pid="${esc(idp)}" ${e ? 'checked' : ''}>${esc(t('s_' + p))}</label>`; }).join('')}</div>` };
    const list = S.admins.map(a => {
      const owner = a.role === 'owner' && a.id === ownerId();
      return `<div class="card"><div class="oh"><span>${esc(a.name || a.nom || '')}${a.email ? ' · <span class="note">' + esc(a.email) + '</span>' : ''}</span><span class="st ${owner ? 's3' : a.active === false ? 's9' : 's1'}">${esc(owner ? t('team_owner') : (a.job || '') + ' · ' + (a.active === false ? t('team_inactive') : t('team_active')))}</span></div>
      <div class="row tpub"><label><span>${esc(t('team_pub'))}</span><input data-tpub="${esc(a.id)}" maxlength="30" value="${esc(a.pub || '')}" placeholder="${esc(pubName({ name: a.name }))}"></label><button data-aa="t-pub" data-id="${esc(a.id)}">${esc(t('save'))}</button></div><p class="note">${esc(t('team_pubS'))}</p>
      ${owner ? '' : permBoxes(a.perms, a.id, a.preset) + `<div class="acts"><button class="pri" data-aa="t-save" data-id="${esc(a.id)}">${esc(t('team_save'))}</button><button data-aa="t-act" data-id="${esc(a.id)}">${esc(a.active === false ? t('team_act') : t('team_deact'))}</button>${S.confirm === 't' + a.id ? `<button class="danger" data-aa="t-del" data-id="${esc(a.id)}">${esc(t('a_confirm'))}</button>` : `<button data-aa="ask" data-k="t" data-id="${esc(a.id)}">${esc(t('team_remove'))}</button>`}</div>`}</div>`;
    }).join('');
    if (S.listOnly) return list;
    const alog = isOwner() ? `<div class="card"><b>${esc(t('al_t'))}</b><p class="note">${esc(t('al_s'))}</p><div class="alog">${(S.alog || []).length ? S.alog.slice(0, 150).map(l => `<div class="alr"><span class="note">${esc(new Date(l.at).toLocaleString(lang() === 'ar' ? 'ar-SY' : lang()))}</span> <b>${esc(l.em || l.by)}</b> · ${esc(l.act)} <code>${esc(l.c)}/${esc(l.id)}</code><small>${esc(l.v || '')}</small></div>`).join('') : `<p class="note">${esc(t('al_none'))}</p>`}</div></div>` : '';
    const perf = isOwner() ? `<div class="card"><b>${esc(t('pf_t'))}</b><p class="note">${esc(t('pf_s'))}</p><div class="alog">${(S.perf || []).length ? S.perf.map(r => `<div class="alr"><span class="note">${esc(new Date(r.at).toLocaleString(lang() === 'ar' ? 'ar-SY' : lang()))}</span> <b>${esc((r.tot / 1000).toFixed(1))} s</b> · ${esc(r.app)} · ${esc(r.net)} · html ${esc((r.html / 1000).toFixed(1))} s<small>${esc(r.s)}</small><small>${esc(r.ua)}</small></div>`).join('') : `<p class="note">${esc(t('pf_none'))}</p>`}</div></div>` : '';
    // contrôle des comptes de l'équipe (affichage seulement : aucune permission n'est modifiée automatiquement)
    const AN = S.admins.filter(a => a.id !== ctx.uid()).map(a => { const P = a.perms || {}, on = PERMS.filter(p => P[p]), W = [];
      if (!a.role) W.push(t('an_norole')); else if (a.role !== 'staff' && a.role !== 'owner') W.push(t('an_badrole', a.role));
      if (a.role === 'owner') W.push(a.id === ownerId() ? t('an_owner') : t('an_fakeowner'));
      const unk = Object.keys(P).filter(k => !PERMS.includes(k)); if (unk.length) W.push(t('an_unk', unk.join(', ')));
      if (a.role === 'staff' && !on.length && a.active !== false) W.push(t('an_none'));
      if (a.preset && ROLES[a.preset] && !(ROLES[a.preset].length === on.length && ROLES[a.preset].every(p => on.includes(p)))) W.push(t('an_mismatch', t('role_' + a.preset)));
      if (P.audit && on.some(p => p !== 'audit' && p !== 'tech')) W.push(t('an_audit'));
      return W.length ? `<div class="alr"><b>${esc(a.name || a.email || a.id)}</b> · ${W.map(esc).join(' · ')}</div>` : ''; }).filter(Boolean);
    const anom = `<div class="card tanom"><b>🛡️ ${esc(t('an_t'))}</b><p class="note">${esc(t('an_s'))}</p>${AN.length ? `<div class="alog">${AN.join('')}</div>` : `<p class="note">✓ ${esc(t('an_ok'))}</p>`}</div>`;
    return `<p class="note">${esc(t('team_note'))}</p>${S.msg || S.terr ? `<p class="tbanner ${S.terr ? 'err' : 'ok'}" role="status">${esc(S.terr || S.msg)}</p>` : ''}<div id="tlist" class="alist">${list}</div>${anom}${perf}${alog}
      <div class="card" id="tnew"><b>${esc(t('team_add'))}</b>
      <div class="row"><label><span>${esc(t('team_name'))}</span><input id="tnm" maxlength="60"></label><label><span>${esc(t('team_job'))}</span><select id="tjob">${T[lang()].jobs.map(j => `<option>${esc(j)}</option>`).join('')}</select></label></div>
      <div class="row"><label><span>${esc(t('em'))}</span><input id="tem" type="email" autocomplete="off"></label><label><span>${esc(t('team_pw'))}</span><input id="tpw" autocomplete="off"></label></div>
      <button data-aa="t-gen">${esc(t('team_gen'))}</button>
      <div style="font-weight:600;font-size:14px">${esc(t('team_perms'))}</div>${permBoxes({}, 'new')}
      <p class="err" id="terr" role="alert">${esc(S.terr || '')}</p><p class="note" id="tmsg" aria-live="polite">${esc(S.msg)}</p>
      <button class="pri" data-aa="t-new">${esc(t('team_create'))}</button></div>`;
  }

  // ---------- carte en direct des chauffeurs en ligne ----------
  let amap = null, amk = {}, afit = false;
  // tous les chauffeurs « en ligne » : position GPS si récente, sinon leur village (marqué en jaune « pas de signal récent »)
  const onlinePros = () => { const now = Date.now(), PL = ctx.P || {};
    return (S.allPros.length ? S.allPros : ctx.pros()).filter(p => p.online && p.status === 'approved' && now - (p.seen || p.gpsAt || p.updatedAt || 0) < 3 * 3600e3)
      .map(p => { const m = Math.max(0, Math.round((now - (p.seen || p.gpsAt || p.updatedAt || 0)) / 60e3)), g = p.lat != null && now - (p.gpsAt || p.seen || 0) < 30 * 60e3;
        const pos = g ? [p.lat, p.lon] : PL[p.at] ? [PL[p.at].lat, PL[p.at].lon] : p.lat != null ? [p.lat, p.lon] : null; return { p, m, pos, stale: m >= 4 || !g }; })
      .filter(x => x.pos).sort((a, b) => a.stale - b.stale || a.m - b.m); };
  function drawMap() {
    const el = document.getElementById('amap'); if (!el || !window.L) return;
    if (!amap || amap.getContainer() !== el) { amap = L.map(el).setView([32.709, 36.566], 10); baseLayers(amap); amk = {}; afit = false; }
    setTimeout(() => amap.invalidateSize(), 60);
    const ps = onlinePros(), seen = new Set();
    const st = x => x.p.busy ? t('map_busy') : x.stale ? t('map_stale') : t('map_free');
    ps.forEach(x => { const p = x.p; seen.add(p.id); const c = p.busy ? '#00c2ff' : x.stale ? '#f5b400' : '#1f9d55', tip = esc(p.name || '') + ' · ' + esc(st(x));
      const ic = L.divIcon({ className: 'mk veh', html: carIcon(p.veh, p.hd).options.html.replace('class="vt"', `class="vt" data-c="${c}"`) + `<i class="vst" style="background:${c}"></i>`, iconSize: [44, 44], iconAnchor: [22, 22] });
      if (amk[p.id]) { amk[p.id].setLatLng(x.pos).setIcon(ic); amk[p.id].setTooltipContent(tip); }
      else amk[p.id] = L.marker(x.pos, { icon: ic }).addTo(amap).bindTooltip(tip, { permanent: true, direction: 'top', offset: [0, -22] }); });
    Object.keys(amk).forEach(id => { if (!seen.has(id)) { amk[id].remove(); delete amk[id]; } });
    if (!afit && ps.length) { amap.fitBounds(ps.map(x => x.pos), { maxZoom: 14, padding: [40, 40] }); afit = true; }
    const l = document.getElementById('amapl');
    if (l) l.innerHTML = `<p class="note"><b>${esc(t('map_n', ps.length))}</b> · ${esc(t('map_live'))}</p>` + (ps.length ? `<div class="frows">${ps.map(x => `<div class="frow2"><span class="sdot ${x.p.busy ? 'busy' : x.stale ? 'stale' : 'on'}"></span><span class="fnm">${esc(x.p.name || '')}</span><span class="note">${esc(st(x))} · ${esc(t('map_seen', x.m))}</span></div>`).join('')}</div>` : `<div class="empty">${esc(t('map_none'))}</div>`);
  }
  // mise à jour en direct même si aucune donnée ne change (« vu il y a X min »)
  setInterval(() => { if (S.sec === 'map' && document.getElementById('amap')) drawMap(); }, 20000);

  // ---------- rendu ----------
  let posStop = null, posSync = () => {};
  function legacyScreen() {
    $('#anav').innerHTML = ''; $$('.asec').forEach(e => e.hidden = true); const n = $('#anoacc'); n.hidden = false;
    n.innerHTML = `<div class="card"><b>🛡️ ${esc(t('lg_t'))}</b><p class="note">${esc(t('lg_s'))}</p><p>${esc(t('lg_uid'))} <code dir="ltr">${esc(ctx.uid())}</code></p></div>`;
  }
  function render() {
    if (legacy()) return legacyScreen();
    const ss = secs(); if (!ss.includes(S.sec)) S.sec = ss[0] || 'dash'; try { posSync(); } catch (e) {}
    const pendD = S.allPros.filter(p => (p.status || 'pending') === 'pending').length, pendR = ctx.restos().filter(r => (r.status || 'pending') === 'pending').length, pendF = S.fleets.filter(x => (x.status || 'pending') === 'pending').length;
    const pendFin = S.buys.filter(x => x.status === 'pending').length + S.wds.filter(x => x.status === 'pending').length, pendDash = todoItems().reduce((a, x) => a + x.n, 0) + S.alerts.filter(x => !x.seen).length;
    const ivN = ctx.inv ? ctx.inv().list().filter(i => i.status === 'pending' || i.status === 'dispute').length : 0;
    const badge = { contracts: KA.badge(), billing: ivN, dash: pendDash, drivers: pendD, restos: pendR, fleets: pendF, finance: pendFin, support: supN.msgs || 0 };
    // menu latéral structuré par domaine (pilotage, opérations, finance, configuration)
    const GR = [['g_pilot', ['dash', 'map']], ['g_sup', ['support', 'connect', 'help']], ['g_ops', ['orders', 'contracts', 'drivers', 'fleets', 'restos', 'clients']], ['g_fin', ['finance', 'billing', 'treso', 'cash']], ['g_mkt', ['growth']], ['g_conf', ['cities', 'company', 'settings', 'team', 'tech']]];
    const nb = s => `<button data-asec="${s}" class="${s === S.sec ? 'on' : ''}" ${s === S.sec ? 'aria-current="page"' : ''}>${ico(s)}<span>${esc(t('s_' + s))}</span>${badge[s] ? `<i>${badge[s]}</i>` : ''}</button>`;
    // menu redessiné seulement s'il change : sinon le bouton disparaissait entre l'appui et le relâchement, et le premier clic après une saisie était perdu
    { const nv = $('#anav'), h =GR.map(([g, L]) => { const x = L.filter(s => ss.includes(s)); return x.length ? `<div class="cx-nav-group">${esc(t(g))}</div>${x.map(nb).join('')}` : ''; }).join('') + ss.filter(s => !GR.some(([, L]) => L.includes(s))).map(nb).join(''); if (nv.__h !== h || !nv.firstChild) { nv.innerHTML = h; nv.__h = h; } }
    const grp = (GR.find(([, L]) => L.includes(S.sec)) || [''])[0];
    const gsOld = $('#agq') ? $('#agq').value : '', hk = S.sec + lang() + roOnly();
    if ($('#ahead').dataset.k !== hk) { $('#ahead').dataset.k = hk; $('#ahead').innerHTML = `<div><div class="crumb">Speed Admin${grp ? ' › ' + esc(t(grp)) : ''}</div><h2>${esc(t('s_' + S.sec))}</h2><p class="note">${esc(t('sd_' + S.sec))}</p></div>
      <div class="agsr"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="agq" type="search" autocomplete="off" placeholder="${esc(t('gs_ph'))}" value="${esc(gsOld)}"><div class="asr" id="agr" hidden></div></div>${roOnly() ? `<p class="banner">🔒 ${esc(t('ro_note'))}</p>` : ''}`; }
    $$('.asec').forEach(e => e.hidden = e.id !== 'as-' + S.sec);
    if (S.sec === 'settings') lockTar();
    const dkBack = S.dkPrev !== S.sec; S.dkPrev = S.sec; // retour dans Speed Support : la conversation affichée est marquée lue
    $('#anoacc').hidden = ss.length > 1 || can('orders');
    const el = $('#as-' + S.sec), typ = typingIn(el), focus = !typ && document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.aq : null, tvF = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.tv : null;
    if (S.sec === 'map') { if (!el.querySelector('#amap')) el.innerHTML = `<div class="amapw"><div id="amap"></div></div><div id="amapl" class="fpanel"></div>`; drawMap(); }
    if (S.sec === 'tech' && !S.bugW && ctx.store) { S.bugW = true; const st = ctx.store(); st.watch('errlog', [['at', '>=', Date.now() - 14 * 864e5]], d => { S.errlog = d || []; if (S.sec === 'tech') render(); }, 1000); st.watch('bugs', [], d => { S.bugs = d || []; if (S.sec === 'tech') render(); }, 500); }
    const fn = S.sec === 'map' ? null : { dash, orders, drivers, fleets, restos, clients, finance: () => topupTestCard() + books() + finance(), treso: () => TR.html(), billing: () => (ctx.inv ? ctx.inv().adminHtml() : ''), company: () => (ctx.inv ? ctx.inv().companyHtml() : ''), secu: secuSec, contracts: () => KA.html(), help: () => HA.html(), support: () => SP.html(), connect: () => CXA.html(), dispatch: () => DP.html(), profit: () => DP.profit(), team, cash: cashSec, cities, tech, growth }[S.sec];
    { const v = document.getElementById('v-admin'); if (v) v.classList.toggle('ro', roOnly()); }
    if (S.sec === 'team' && el.querySelector('#tnew') && el.dataset.lang === lang()) { S.listOnly = true; $('#tlist').innerHTML = team(); S.listOnly = false; $('#tmsg').textContent = S.msg; }
    else if (S.sec === 'support' && SP.tab() === 'conv' && dkRoot && el.contains(dkRoot) && el.dataset.lang === lang()) { if (dkBack && DK.state.sel) DK.select(DK.state.sel); const ch = el.querySelector('.sptabs'); if (ch) { const tmp = document.createElement('div'); tmp.innerHTML = fn(); const nt = tmp.querySelector('.sptabs'); if (nt && nt.innerHTML !== ch.innerHTML) ch.innerHTML = nt.innerHTML; } }
    else if (S.sec === 'contracts' && KA.typing() && el.dataset.lang === lang()) { /* saisie en cours : rien n'est redessiné */ }
    else if (fn) { morph(el, fn()); el.dataset.lang = lang(); if (S.sec === 'support') { const slot = el.querySelector('#spdesk'); if (slot) { startDesk(); slot.replaceWith(dkRoot); DK.draw(); if (DK.state.sel) DK.select(DK.state.sel); } } }
    const bk = $('#v-admin .back'); if (bk) bk.hidden = true;
    if (tvF && S.sec === 'treso') { const i = el.querySelector(`[data-tv="${tvF}"]`); if (i && i.type !== 'file') i.focus(); }
  }

  // ---------- actions ----------
  document.addEventListener('change', e => { const c = e.target.closest('#v-admin [data-perm]'); if (c) { const E = (S.edit[c.dataset.pid] = S.edit[c.dataset.pid] || {}); E[c.dataset.perm] = c.checked;
    const on = PERMS.filter(p => (document.querySelector(`[data-perm="${p}"][data-pid="${CSS.escape(c.dataset.pid)}"]`) || {}).checked), sel = document.querySelector(`select[data-role="${CSS.escape(c.dataset.pid)}"]`);
    const k = Object.keys(ROLES).find(r => ROLES[r].length === on.length && ROLES[r].every(p => on.includes(p))) || '';   // droits = un rôle prédéfini ? sinon « Personnalisé »
    E.__preset = k; if (sel) sel.value = k; } });
  // recherche globale : commandes, chauffeurs, restaurants, clients, flottes (dans les données déjà chargées : aucune lecture Firebase en plus)
  function gsearch(q) {
    const box = $('#agr'); if (!box) return; q = String(q || '').trim().toLowerCase(); if (q.length < 2) { box.hidden = true; box.innerHTML = ''; return; }
    const hit = (...v) => v.some(x => String(x || '').toLowerCase().includes(q)), R = [];
    if (canR('orders')) ctx.orders().filter(o => hit(o.no, o.id, o.cname, o.pname, o.rname)).slice(0, 6).forEach(o => R.push(['orders', o.no || o.id, `#${o.no || o.id.slice(0, 6)}`, [o.cname, o.pname, o.rname].filter(Boolean).join(' · ')]));
    if (canR('drivers')) (S.allPros.length ? S.allPros : ctx.pros()).filter(p => hit(p.name, p.plate, priv(p.id).pro && priv(p.id).pro.ph)).slice(0, 5).forEach(p => R.push(['drivers', p.name, p.name, t('s_drivers')]));
    if (canR('restos')) ctx.restos().filter(x => hit(x.name, x.phone || (priv(x.id).resto || {}).ph, x.owner)).slice(0, 5).forEach(x => R.push(['restos', x.name, x.name, t('s_restos')]));
    if (canR('clients')) (S.privs || []).filter(x => x.client && hit(x.client.fn, x.client.ln, x.client.ph)).slice(0, 5).forEach(x => R.push(['clients', x.client.fn || '', ((x.client.fn || '') + ' ' + (x.client.ln || '')).trim(), t('s_clients')]));
    if (canR('drivers')) (S.fleets || []).filter(x => hit(x.name, x.owner, x.phone)).slice(0, 3).forEach(x => R.push(['fleets', x.name, x.name, t('s_fleets')]));
    box.hidden = false; box.innerHTML = R.length ? R.map(([k, v, a, b]) => `<button data-gs="${esc(k)}" data-gv="${esc(v)}">${ico(k)}<span><b>${esc(a)}</b> <small>${esc(b)}</small></span></button>`).join('') : `<p class="note" style="padding:12px">${esc(t('none'))}</p>`;
  }
  document.addEventListener('click', e => { const g = e.target.closest('[data-gs]'); if (g) { S.sec = g.dataset.gs; if (S.q && g.dataset.gs !== 'fleets') S.q[g.dataset.gs] = g.dataset.gv; if ($('#agq')) $('#agq').value = ''; render(); window.scrollTo(0, 0); return; }
    if (!e.target.closest('.agsr')) { const b = $('#agr'); if (b) b.hidden = true; } });
  document.addEventListener('input', e => { if (e.target.id === 'agq') { gsearch(e.target.value); return; } const q = e.target.closest('[data-aq]'); if (q) { S.q[q.dataset.aq] = q.value; render(); } });
  document.addEventListener('change', async e => { const f = e.target.closest('#v-admin [data-fperm]'); if (!f || !can('drivers') || !f.value) return;
    const svc = MODES[f.value]; try { await ctx.put('fleetperm', f.dataset.fperm, { svc, at: Date.now(), by: store().uid || '' }); ctx.rerender(); } catch (x) { console.warn(x); alert(x.message || String(x)); } });
  document.addEventListener('change', e => { const f = e.target.closest('#v-admin [data-rcm]'); if (!f || !isOwner()) return; const v = f.value.trim(), n = +v;
    if (v !== '' && !(n >= 0 && n <= 50)) { f.value = ''; return; } const r0 = ctx.restos().find(x => x.id === f.dataset.rcm) || {}, was = r0.comm ?? null;
    store().put('restos', f.dataset.rcm, { comm: v === '' ? null : n, commH: rateLog(r0.commH, was, v === '' ? null : n), updatedAt: Date.now() }).then(() => { if (window.__commLog) window.__commLog('resto', was, v === '' ? null : n, f.dataset.rcm); }).catch(err => alert(err.message || err)); });
  document.addEventListener('change', e => { const r = e.target.closest('#v-admin select[data-role]'); if (r) (S.edit[r.dataset.role] = S.edit[r.dataset.role] || {}).__preset = ROLES[r.value] ? r.value : ''; if (r && ROLES[r.value]) { const pid = r.dataset.role; S.edit[pid] = { ...Object.fromEntries(PERMS.map(p => [p, ROLES[r.value].includes(p)])), __preset: r.value }; $$(`[data-perm][data-pid="${CSS.escape(pid)}"]`).forEach(c => { c.checked = ROLES[r.value].includes(c.dataset.perm); }); } });
  document.addEventListener('change', e => { const f = e.target.closest('#v-admin [data-df]'); if (f) { S.df = S.df || {}; S.df[f.dataset.df] = f.dataset.df === 'per' ? +f.value : f.value; render(); } });
  document.addEventListener('change', async e => { const f = e.target.closest('#v-admin [data-clim]'); if (!f || !isOwner()) return; const v = f.value.trim(); await putPriv(store(), f.dataset.clim, { cashMax: v === '' ? null : Math.max(0, +v) }).catch(x => alert(x.message || x)); });
  document.addEventListener('change', e => { const f = e.target.closest('#v-admin [data-afs]'); if (f) { S.f[f.dataset.afs] = f.value; render(); } });
  // villes : enregistrement immédiat à chaque changement (un seul document config/cities)
  document.addEventListener('toggle', e => { const d = e.target; if (d && d.dataset && d.dataset.tkid) { if (d.open) S.tkOpen = d.dataset.tkid; else if (S.tkOpen === d.dataset.tkid) S.tkOpen = null; } }, true);
  document.addEventListener('change', async e => { const x = e.target.closest('[data-tkasg],[data-tkpri]'); if (!x) return; await new Promise(r => setTimeout(r, 0)); if (x.dataset.tkasg) await ctx.put('tickets', x.dataset.tkasg, { asg: x.value, upd: Date.now() }, true); else await ctx.put('tickets', x.dataset.tkpri, { pri: x.value }, true); });
  document.addEventListener('change', async e => { const c = e.target.closest('[data-cty]'); if (!c || !isOwner()) return;
    const k = c.dataset.cty, f = c.dataset.k, C = JSON.parse(JSON.stringify((S.conf && S.conf.cities) || {})); delete C.id; C[k] = C[k] || {};
    if (f === 'on') C[k].on = c.checked; else if (f === 'mgr') { if (!isOwner()) return; C[k].mgr = c.value; } else { if (c.value === '') delete C[k][f]; else C[k][f] = Math.max(0, +c.value); }
    await new Promise(r => setTimeout(r, 0)); // laisse finir l'événement avant de redessiner
    try { await ctx.put('config', 'cities', C, false); const m = $('#ctymsg'); if (m) m.textContent = '✓ ' + t('saved'); } catch (x) { alert(x.message || x); } });
  document.addEventListener('click', async e => {
    const b = e.target.closest('#v-admin button, #v-admin [data-ago]'); if (!b) return;
    if (b.dataset.asec || b.dataset.ago) { S.sec = b.dataset.asec || b.dataset.ago; S.open = null; S.confirm = null; render(); window.scrollTo(0, 0); return; }
    if (b.dataset.af) { S.f[b.dataset.af] = b.dataset.v; render(); return; }
    const a = b.dataset.aa, id = b.dataset.id; if (!a) return;
    const st = store();
    if (a === 'ask') { S.confirm = b.dataset.k + id; render(); return; }
    if (a === 'd-gran') { S.df.gran = +id; render(); return; }
    if (a === 'tk-f') { S.tkf = id; render(); return; }
    if (a === 'bug-f') { S.bugf = id; render(); return; }
    if ((a === 'bug-ok' || a === 'bug-ign' || a === 'bug-re') && isOwner()) { if (a === 'bug-ok' && !confirm(t('bg_okQ'))) return;
      await ctx.put('bugs', id, a === 'bug-ok' ? { approve: true, appAt: Date.now(), appBy: ctx.uid(), reapprove: false, ...((B0 => B0.prn && B0.prsha ? { appPr: B0.prn, appSha: B0.prsha } : {})((S.bugs || []).find(x => x.id === id) || {})) } : { status: a === 'bug-ign' ? 'ignored' : 'new', upd: Date.now() }, 'set'); return; }
    if (a === 'o-clr') { S.f.orders = 'all'; S.f.svc = 'all'; S.q.orders = ''; render(); return; }
    if (a === 'bn-add' && can('marketing')) { const ti = $('#bnti').value.trim().slice(0, 50); if (!ti) { $('#bnti').focus(); return; } const d = v => v ? new Date(v + 'T00:00').getTime() : 0;
      const ok = await ctx.put('banners', 'b' + Date.now().toString(36), { title: ti, txt: $('#bntx').value.trim().slice(0, 120), svc: $('#bnsv').value, city: $('#bnct').value, from: d($('#bnf').value), to: d($('#bnto').value) ? d($('#bnto').value) + 864e5 - 1 : 0, col: $('#bncol').value, on: true, by: ctx.uid(), at: Date.now() }); if (!ok) alert(t('refused')); return; }
    if (a === 'bn-tog' && can('marketing')) { const b = (S.ban || []).find(x => x.id === id); if (b) await ctx.put('banners', id, { on: !b.on }, true); return; }
    if (a === 'bk-csv') { const rows = [['mois', 'commandes', 'montant_commandes_usd', 'revenus_speed_usd', 'promotions_usd', 'resultat_usd']].concat((S.booksRows || []).map(m => [m.k, m.n, m.gmv.toFixed(2), m.rev.toFixed(2), m.pr.toFixed(2), m.res.toFixed(2)]));
      const csv = '\ufeff' + rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\r\n'), l = document.createElement('a'); l.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); l.download = `speed-comptabilite-${new Date().toISOString().slice(0, 10)}.csv`; document.body.appendChild(l); l.click(); l.remove(); return; }
    if (a === 'mnt-save' && isOwner()) { const M = { msg: ($('#mntmsg').value || '').trim().slice(0, 160), by: ctx.uid(), at: Date.now() }; document.querySelectorAll('[data-mnt]').forEach(x => { M[x.dataset.mnt] = x.checked; });
      const ok = await ctx.put('config', 'maint', M, false); const m = $('#mntok'); if (m) m.textContent = ok ? '✓ ' + t('saved') : t('refused'); return; }
    if (a === 'co-sim') { const v = ($('#cosim') || {}).value; S.costSim = v === '' ? null : Math.max(0, +v || 0); render(); return; }
    if (a === 'co-bud' && isOwner()) { costBud.set(($('#cobud') || {}).value); render(); return; }
    if (a === 'bk-json' && isOwner()) { const D = { at: new Date().toISOString(), orders: ctx.orders(), pros: S.allPros, restos: ctx.restos(), fleets: S.fleets, private: S.privs, wallets: S.wals, ledger: S.ledger, cashset: S.cash, admins: S.admins, config: S.conf };
      const a2 = document.createElement('a'); a2.href = URL.createObjectURL(new Blob([JSON.stringify(D, null, 1)], { type: 'application/json' })); a2.download = `speed-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`; document.body.appendChild(a2); a2.click(); a2.remove(); return; }
    if (a === 'ar-go' || a === 'ar-more') { const A = S.arch; A.open = true; A.from = $('#arf').value; A.to = $('#art').value; A.q = $('#arq').value.trim();
      const f = new Date(A.from + 'T00:00:00').getTime(), tt = new Date(A.to + 'T23:59:59').getTime(); if (!(f <= tt)) return;
      if (a === 'ar-go') A.rows = []; b.disabled = true;
      try { const L = await st.page('orders', [['createdAt', '>=', f], ['createdAt', '<=', tt]], 'createdAt', 'desc', 50, a === 'ar-more' && A.rows.length ? A.rows[A.rows.length - 1].createdAt : null); A.rows = A.rows.concat(L); A.more = L.length === 50; A.done = true; } catch (x) { alert(x.message || x); }
      b.disabled = false; render(); return; }
    if (a === 'ar-csv') { const A = S.arch, rows = [['no', 'date', 'service', 'statut', 'client', 'chauffeur', 'restaurant', 'de', 'vers', 'total_usd', 'paiement']].concat(A.rows.map(o => [o.no || '', new Date(o.createdAt).toISOString(), o.service, o.status, o.cname || '', o.pname || '', o.rname || '', nm(o.from), nm(o.to), (+o.total || 0).toFixed(2), o.paid === 'wallet' ? 'solde' : 'especes']));
      const csv = '\ufeff' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n'), u = document.createElement('a'); u.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); u.download = 'speed-commandes-' + A.from + '_' + A.to + '.csv'; document.body.appendChild(u); u.click(); u.remove(); return; }
    // contre-écritures : l'écriture d'origine reste, une écriture opposée l'annule (une seule fois, avec un motif)
    if (a === 'lg-rev') { const x = (S.ledger || []).find(y => y.id === id); if (!x || x.kind === 'rev') return; const w = why(); if (!w) return; b.disabled = true;
      try { const W = await st.get('wallets', x.uid), now = Date.now(), bal = (W ? +W.bal || 0 : 0) - (+x.amtc || 0); if (bal < 0) { alert(t('lg_neg')); b.disabled = false; return; }
        await st.batch([['ledger', 'rv_' + id, { kind: 'rev', orig: id, uid: x.uid, oid: x.oid || '', amt: -(+x.amt || 0), amtc: -(+x.amtc || 0), st: 'done', why: w, by: ctx.uid(), byName: (adm() || {}).name || '', at: now }], ['wallets', x.uid, { bal, op: 'rev', ref: 'rv_' + id, at: now }]]); } catch (e2) { alert(e2.message || e2); } b.disabled = false; return; }
    if (a === 'cs-rev') { const x = (S.cash || []).find(y => y.id === id); if (!x || !(x.amt > 0)) return; const w = why(); if (!w) return;
      await ctx.put('cashset', 'rv_' + id, { orig: id, who: x.who, kind: x.kind, name: x.name || '', amt: -x.amt, why: w, st: 'reversal', by: ctx.uid(), byName: (adm() || {}).name || '', at: Date.now() }, 'set'); render(); return; }
    if (a === 'c-open') { S.cp = S.cp && S.cp.who === id ? null : { who: id }; render(); return; }
    if (a === 'c-grp') { const g = GB[lang()] || GB.fr; if (!isOwner() || grpFrom() || !confirm(g.q)) return; const at = Date.now(); await ctx.put('config', 'cash', { grpFrom: at, at }, 'set'); render(); return; }
    if (a === 'tidy' || a === 'tidyf') { const f = a === 'tidyf'; if (!isOwner() || !confirm((TDY[lang()] || TDY.fr)[f ? 6 : 3])) return; b.disabled = true; const [A, B] = oldRec(), L = k => f ? S.tdiff.filter(x => x.kind === k) : null;
      try { const go = async (k, list) => (await tidy(store(), SEC_URL, k, f ? list.filter(d => L(k).some(x => x.id === d.id)) : list, f)).diff.map(x => ({ ...x, kind: k }));
        const D = [...await go('pros', A), ...await go('fleets', B)]; S.tdiff = D; if (!f) await srv(store(), SEC_URL, '/f/tidy', { kind: 'links' }); } catch (x) { alert(x.message || x); } render(); return; }
    if (a === 'c-grpsw') { const g = GB[lang()] || GB.fr, P = grpP(); if (!isOwner() || !P.from || !confirm(paused(P) ? g.reQ : g.paQ)) return; const at = Date.now(); await ctx.put('config', 'cash', { grpSw: [...P.sw, at], at }, 'set'); render(); return; }
    if (a === 'c-glim') { const v = Math.max(0, Math.round(+$('#cglim').value || 0)); await ctx.put('config', 'cash', { cashMax: v, at: Date.now() }, 'set'); S.cmsg = '✓'; render(); return; }
    if (a === 'c-save') { const amt = Math.round(+String($('#camt').value).replace(',', '.') * 100) / 100, ref = ($('#cref').value || '').trim().slice(0, 80), exp = +b.dataset.e || 0; if (!(amt > 0)) return;
      // identifiant séquentiel par compte : deux saisies simultanées du même versement donnent le même identifiant, la 2e est refusée
      const { L, RL } = cashData(), x = [...L, ...RL].find(y => y.id === id) || {}, cid = 'cs_' + id + '_' + ((S.cash || []).filter(y => y.who === id && String(y.id).startsWith('cs_')).length + 1);
      b.disabled = true; const okk = await ctx.put('cashset', cid, { who: id, kind: b.dataset.k, name: x.name || '', amt, exp: Math.max(0, +exp.toFixed(2)), gap: Math.abs(amt - Math.max(0, exp)) > 0.01, ref, st: 'recorded', by: ctx.uid(), byName: (adm() || {}).name || '', at: Date.now() }, 'set');
      b.disabled = false; if (okk !== false) { S.cp = null; S.cmsg = t('c_ok'); } render(); return; }
    if (a === 'rush') { if (waits(ctx.orders()).total < BUSY) return render(); /* jamais d'alerte sans commandes réellement en attente */ b.disabled = true; const ok = await ctx.put('rush', 'now', { at: Date.now(), vil: 'admin' }); const m = document.getElementById('rushmsg'); if (m) m.textContent = ok ? t('rushDone') : t('refused'); b.disabled = false; return; }
    if (a === 'o-det') { S.od = S.od === id ? null : id; render(); return; }
    if (a === 'o-cancel') { const o = ctx.orders().find(x => x.id === id), w = o && why(); if (!w) return; await ctx.put('orders', id, { status: -1, cancelBy: 'adm', ts: { ...(o.ts || {}), cx: Date.now() }, hist: hist(o, 'cancel', w) }, true); }
    if (a === 'o-edit') { const o = ctx.orders().find(x => x.id === id); if (!o) return; const v = +String(prompt(t('o_newp'), (+o.total || 0).toFixed(2)) || '').replace(',', '.'); if (!(v > 0) || v === +o.total) return; const w = why(); if (!w) return;
      const d = { total: +v.toFixed(4), hist: hist(o, 'price', w, { from: +o.total, to: +v.toFixed(4) }) }; if (o.service === 'food' && o.sub != null) d.fee = +Math.max(0, v - o.sub - (+o.tip || 0) + (+o.cdisc || 0)).toFixed(4);
      await ctx.put('orders', id, d, true); }
    if (a === 'o-ref') { const o = ctx.orders().find(x => x.id === id); if (!o || o.refund) return; const mx = +o.total || 0, v = +String(prompt(t('o_ref_q', mx.toFixed(2)), mx.toFixed(2)) || '').replace(',', '.'); if (!(v > 0 && v <= mx + 0.001)) return; const w = why(); if (!w) return;
      b.disabled = true; try { const W = await st.get('wallets', o.cid), now = Date.now(), amt = cents(v);
        await st.batch([['ledger', 'rf_' + id, { kind: 'refund', uid: o.cid, oid: id, no: o.no || '', amt: v, amtc: amt, st: 'done', why: w, by: ctx.uid(), byName: (adm() || {}).name || '', at: now }],
          ['wallets', o.cid, { bal: (W ? +W.bal || 0 : 0) + amt, op: 'refund', ref: 'rf_' + id, at: now }], ['orders', id, { refund: { amt: v, at: now, by: (adm() || {}).name || '', why: w }, hist: hist(o, 'refund', w, { to: v }) }]]); } catch (x) { alert(x.message || x); } b.disabled = false; }
    if (a === 'o-assign') {
      const sel = document.querySelector(`[data-asg="${CSS.escape(id)}"]`), pid = sel && sel.value, p = (S.allPros.length ? S.allPros : ctx.pros()).find(x => x.id === pid), o = ctx.orders().find(x => x.id === id);
      if (!p || !o || o.status !== 0) return;
      b.disabled = true;
      // proposée au chauffeur : il accepte ou refuse lui-même (2 min s'il est en ligne ; 20 min s'il est hors ligne, le temps que la notification arrive)
      const off = !p.online, now = Date.now();
      await ctx.put('orders', id, { disp: { pid: p.id, pname: p.name || '', until: now + (off ? 20 * 60e3 : 120e3), adm: 1, ...(off ? { off: 1 } : {}) }, tried: (o.tried || []).filter(x => x !== p.id), hist: hist(o, 'assign → ' + (p.name || p.id), '') }, true);
      if (off) await ctx.put('calls', p.id, { at: now });
    }
    if (a === 'o-unasg') ctx.put('orders', id, { disp: null }, true);
    if (a === 'tk-rep') { const k = (S.tk || []).find(x => x.id === id), inp = document.querySelector(`[data-tkr="${id}"]`), txt = inp ? inp.value.trim().slice(0, 600) : ''; if (k && txt) { const now = Date.now(); await ctx.put('tickets', id, { msgs: [...(k.msgs || []), { by: 'a', txt, at: now }].slice(-40), st: 'answered', upd: now }, true); } }
    if (a === 'tk-close') ctx.put('tickets', id, { st: 'closed', upd: Date.now() }, true);
    if (a === 'sos-done') ctx.put('sos', id, { done: true, by: ctx.uid ? ctx.uid() : '' }, true);
    if (a === 'del-ask') { S.confirm = 'del' + id; ctx.rerender(); }
    if (a === 'del-go') { S.confirm = null; await delAccount(id); ctx.rerender(); }
    if (a === 'o-del') { S.confirm = null; await st.del('orders', id).catch(() => {}); }
    if (a === 'd-st' || a === 'r-st') ctx.put(a === 'd-st' ? 'pros' : 'restos', id, { status: b.dataset.s, ...(b.dataset.s !== 'approved' ? (a === 'd-st' ? { online: false } : { open: false }) : {}) }, true);
    if (a === 'ctr-go') { S.sec = 'contracts'; S.open = null; KA.openFor(id); render(); window.scrollTo(0, 0); return; }
    if (a === 'r-close') ctx.put('restos', id, { open: false }, true);
    if (a === 'v-pre') { $('#vamt').value = b.dataset.v; return; }
    if (a === 'v-copy') { try { await navigator.clipboard.writeText(S.card.code); b.textContent = '✓'; } catch (x) {} return; }
    if (a === 'v-new') {
      const amt = cents($('#vamt').value); if (!(amt >= 50) || amt > 1000000) { $('#verr').textContent = t('w_bad'); return; }
      b.disabled = true; const code = newCode();
      try { await st.put('vouchers', await hashCode(code), { code, amt, at: Date.now(), by: st.uid, used: false }); S.card = { code, amt }; $('#vamt').value = ''; }
      catch (x) { console.warn(x); $('#verr').textContent = t('refused') + (x && x.code ? ' (' + x.code + ')' : ''); b.disabled = false; return; }
    }
    if (a === 'b-ok') {
      const x = S.buys.find(y => y.id === id); if (!x || x.status !== 'pending') return;
      b.disabled = true; const wl = await st.get('wallets', x.uid).catch(() => null);
      try { await st.batch([['buyreq', id, { status: 'done', doneAt: Date.now(), by: st.uid }], ['wallets', x.uid, { bal: ((wl && +wl.bal) || 0) + x.amt, op: 'adm', ref: id, at: Date.now() }]]); }
      catch (e) { console.warn(e); b.disabled = false; b.textContent = t('refused'); return; }
      pushPay(id);
    }
    if (a === 'b-no') await ctx.put('buyreq', id, { status: 'rejected', doneAt: Date.now() }, true);
    if (a === 'b-code') { const x = S.buys.find(y => y.id === id); if (x && x.status === 'pending' && confirm(t('tp_confirm', usd(x.amt), x.em))) await topupCall('/topup/approve', id); return; }
    if (a === 'b-re') { await topupCall('/topup/resend', id); return; }
    if (a === 'tp-test') { S.tpOk = ''; await topupCall('/topup/test', 'test'); if (!S.tpErr.test) S.tpOk = t('tp_testok'); ctx.rerender(); return; }
    if (a === 'v-del') await st.del('vouchers', id).catch(() => {});
    if (a === 'pv-ok' || a === 'pv-no') {
      if (!S.pxOk || !can('finance')) return; const x = pvx(), now = Date.now(); b.disabled = true;
      try {
        if (a === 'pv-ok') { const wl = await st.get('wallets', id), amt = wl ? +wl.bal : 0, p = S.allPros.find(y => y.id === id) || {}, k = pvId(id); if (!(amt > 0) || await st.get('wd', k)) throw new Error('déjà enregistré'); if (!confirm(x[3](p.name || id, usd(amt)))) { b.disabled = false; return; }
          await st.batch([['wd', k, { uid: id, amt, to: (S.wds.find(d => d.uid === id && d.to) || {}).to || '', name: p.name || '', role: 'pro', status: 'done', at: now, doneAt: now, wk: pvWeek(now), by: ctx.uid() }], ['wallets', id, { bal: 0, op: 'pv', ref: k, at: now }]]); }
        else { const d = await st.get('wd', id), why = isOwner() && d && d.status === 'done' ? String(prompt(x[6]) || '').trim().slice(0, 200) : ''; if (why.length < 3) { b.disabled = false; return; } const wl = await st.get('wallets', d.uid);
          await st.batch([['wd', id, { status: 'rejected', doneAt: now, why, by: ctx.uid() }], ['wallets', d.uid, { bal: ((wl && +wl.bal) || 0) + d.amt, op: 'adm', ref: id, at: now }]]); }
      } catch (e) { console.warn(e); alert(x[7]); } b.disabled = false; return;
    }
    if (a === 'wd-done') await ctx.put('wd', id, { status: 'done', doneAt: Date.now() }, true);
    if (a === 'wd-rej') {
      const x = S.wds.find(y => y.id === id); if (!x || x.status !== 'pending') return;
      b.disabled = true; const wl = await st.get('wallets', x.uid).catch(() => null);
      // retrait d'un restaurant refusé : l'argent revient sur son solde et sera repris une seule fois sur sa prochaine facture
      const isR = ctx.restos().some(r => r.id === x.uid);
      await st.batch([['wd', id, { status: 'rejected', doneAt: Date.now(), ...(isR ? { inv: '' } : {}) }], ['wallets', x.uid, { bal: ((wl && +wl.bal) || 0) + x.amt, op: 'adm', ref: id, at: Date.now() }]]).catch(e => console.warn(e));
    }
    if (a === 'f-ok') await ctx.put('fleets', id, { status: 'approved', okAt: Date.now() }, true);
    if (a === 'f-no') await ctx.put('fleets', id, { status: 'suspended' }, true);
    if (a === 'al-seen') await ctx.put('alerts', id, { seen: true, seenAt: Date.now() }, true);
    if (a === 'q-done') await ctx.put('chreq', id, { done: true, doneAt: Date.now() }, true);
    if (a === 'vc-save' || a === 'vc-del') {
      if (!can('drivers') || !S.open || S.open.id !== id) return; const x = S.allPros.find(y => y.id === id) || {};
      b.disabled = true;
      try {
        if (a === 'vc-del') { await st.del('vcard', id); S.open.vc = null; ctx.log && ctx.log('vcard-del', id); }
        else {
          const box = b.closest('.vcbox'), g = k => { const i = box.querySelector(`[data-vc="${k}"]`); return i ? (i.type === 'checkbox' ? i.checked : i.value.trim()) : ''; };
          const plate = g('plate').replace(/\s+/g, ' ').toUpperCase(), model = g('model'), color = g('color');
          if (plate.length < 2 || plate.length > 20) { $('#vcerr').textContent = vt('err'); b.disabled = false; return; }
          const c = { uid: id, name: String(x.name || '').slice(0, 60), plate, veh: +x.veh || 0, fv: String(x.fleetVeh || '') };
          if (model) c.model = model.slice(0, 40); if (color) c.color = color.slice(0, 30); if (g('av') && okPic(x.av) && x.av.length <= 300000) c.av = x.av;
          const d = { c, by: ctx.uid(), byn: pubName(adm()) || '', at: Date.now() };
          await st.put('vcard', id, d); S.open.vc = d;
        }
      } catch (e) { console.warn(e); b.disabled = false; const er = $('#vcerr'); if (er) er.textContent = t('refused') + (e && e.code ? ' (' + e.code + ')' : ''); return; }
      render(); return;
    }
    if (a === 'x-edit') { if (S.open && S.open.id === id) { S.open.ed = !S.open.ed; render(); } return; }
    if (a === 'x-save') {
      const role = b.dataset.k === 'd' ? 'pro' : 'resto', box = b.closest('.edbox'), v = {}; box.querySelectorAll('[data-ed]').forEach(i => v[i.dataset.ed] = i.value.trim());
      if (!v.fn || !v.ph || (role === 'resto' && !v.rn)) { $('#ederr').textContent = t('ed_err'); return; }
      const cur = (S.open.priv && S.open.priv[role]) || {}, nv = { ...cur, ...v, editedAt: Date.now() };
      b.disabled = true;
      try {
        await st.put('private', id, { [role]: nv }, true);
        if (role === 'pro') await st.put('pros', id, { name: (v.fn + ' ' + v.ln).trim(), updatedAt: Date.now() }, true);
        else await st.put('restos', id, { name: v.rn, phone: v.ph, owner: (v.fn + ' ' + v.ln).trim(), updatedAt: Date.now() }, true);
        if (S.reqs.some(r => r.id === id && !r.done)) await st.put('chreq', id, { done: true, doneAt: Date.now() }, true);
        S.open.priv = { ...(S.open.priv || {}), [role]: nv }; S.open.ed = false; S.msg = t('ed_ok');
      } catch (x) { console.warn(x); b.disabled = false; $('#ederr').textContent = t('refused') + (x && x.code ? ' (' + x.code + ')' : ''); return; }
    }
    if (a === 'c-file' || a === 'f-file') { S.open = S.open && S.open.id === id ? null : { id }; render(); return; }
    if (a === 'd-file' || a === 'r-file') {
      if (S.open && S.open.id === id) { S.open = null; render(); return; }
      if (b.dataset.rq != null) { const k = a === 'd-file' ? 'drivers' : 'restos'; S.f[k] = 'all'; S.q[k] = b.dataset.rq; }
      const x = (a === 'd-file' ? S.allPros : ctx.restos()).find(y => y.id === id) || {};
      const kinds = a === 'd-file' ? [...(x.docs && x.docs.length ? x.docs : ['id']), ...(x.chkAt ? ['check'] : [])] : [];
      const [pv, vc, ...ph] = await Promise.all([st.get('private', id).catch(() => null), a === 'd-file' ? st.get('vcard', id).catch(() => null) : null, ...kinds.map(k => st.get('ids/' + id + '/photos', k).catch(() => null))]);
      S.open = { id, priv: pv, vc, chkAt: x.chkAt, photos: kinds.map((k, i) => [k, ph[i] && ph[i].img]) }; render(); return;
    }
    if (a === 'd-del' || a === 'r-del' || a === 'c-del' || a === 'f-del') { S.confirm = null; await delAccount(id); render(); }

    if (a === 'csv') {
      const rows = [['date', 'service', 'client', 'telephone_client', 'prestataire', 'restaurant', 'depart', 'arrivee', 'total_usd', 'repas_usd', 'livraison_usd', 'commission_usd', 'note']]
        .concat(periodOrders().map(o => [new Date(o.doneAt || o.createdAt).toISOString(), o.service, o.cname, cph(o), o.pname, o.rname || '', nm(o.from), nm(o.to), (+o.total || 0).toFixed(2), (+o.sub || 0).toFixed(2), (+o.fee || 0).toFixed(2), commOf(o).toFixed(2), o.rating || '']));
      const csv = '﻿' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\n');
      const u = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), l = document.createElement('a');
      l.href = u; l.download = `speed-comptabilite-${S.f.per}.csv`; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000); return;
    }
    // équipe (propriétaire seulement)
    if (a.startsWith('t-') && !isOwner()) return;
    if (a === 't-gen') { const c = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789!@#%'; const r = crypto.getRandomValues(new Uint32Array(14)); $('#tpw').value = [...r].map(x => c[x % c.length]).join(''); return; }
    const perms = pid => Object.fromEntries(PERMS.map(p => [p, !!(document.querySelector(`[data-perm="${p}"][data-pid="${pid}"]`) || {}).checked]));
    // chaque changement d'un membre : écrit avec sa ligne d'historique « teamlog » dans la même opération (exigé par les règles)
    const teamWrite = async (uid, data, act) => { const now = Date.now(), x = S.admins.find(y => y.id === uid) || {};
      const snap = v => ({ role: v.role || '', preset: v.preset || '', perms: v.perms || {}, active: v.active !== false });
      await st.batch([['admins', uid, { ...data, updAt: now }], ['teamlog', uid + '_' + now, { uid, by: ctx.uid(), byName: (adm() || {}).name || '', at: now, act, before: snap(x), after: snap({ ...x, ...data }) }]]); };
    const teamErr = x => { const c = String((x && x.code) || x || ''); return /permission/i.test(c) ? t('team_errRules') : t('refused') + (c ? ' (' + c.slice(0, 60) + ')' : ''); };
    const teamDo = async (fn, okMsg) => { S.terr = ''; try { await fn(); S.msg = okMsg; } catch (x) { console.warn(x); S.msg = ''; S.terr = teamErr(x); } render(); };
    if (a === 't-pub' && isOwner()) { const i = document.querySelector(`[data-tpub="${CSS.escape(id)}"]`), v = (i ? i.value : '').trim().slice(0, 30);
      if (/@|https?:|www\./i.test(v)) { alert(t('team_pubS')); return; }
      return teamDo(() => id === ctx.uid() ? st.put('admins', id, { pub: v }, true) : teamWrite(id, { role: 'staff', pub: v }, 'pub'), t('team_saved')); }
    const presetSel = pid => { const v = ((document.querySelector(`select[data-role="${CSS.escape(pid)}"]`) || {}).value) || ''; return ROLES[v] ? v : ''; };
    if (a === 't-save') { const x = S.admins.find(y => y.id === id); if (!x || x.role === 'owner' || id === ctx.uid()) return;   // le propriétaire ne se modifie pas ici ; un compte sans rôle reçoit ici son rôle « équipe »
      const P = perms(id), k = presetSel(id); return teamDo(async () => { await teamWrite(id, { role: 'staff', perms: P, preset: k }, x.role === 'staff' ? 'role' : 'assign'); delete S.edit[id]; }, t('team_savedRole', k ? t('role_' + k) : t('role_custom'))); }
    if (a === 't-act') { const x = S.admins.find(y => y.id === id); if (!x || x.role === 'owner' || id === ctx.uid()) return;
      return teamDo(() => teamWrite(id, { role: 'staff', active: x.active === false, perms: x.perms || {}, preset: x.preset || '' }, x.active === false ? 'activate' : 'deactivate'), t('team_saved')); }
    if (a === 't-del') { S.confirm = null; const x = S.admins.find(y => y.id === id) || {}; if (x.role === 'owner' || id === ctx.uid()) return;
      return teamDo(async () => { const now = Date.now(); await st.put('teamlog', id + '_' + now, { uid: id, by: ctx.uid(), at: now, act: 'remove', before: { role: x.role || '', preset: x.preset || '', perms: x.perms || {} } }); await st.del('admins', id); }, t('team_saved')); }
    if (a === 't-new') {
      const name = $('#tnm').value.trim(), email = $('#tem').value.trim().toLowerCase(), pw = $('#tpw').value, job = $('#tjob').value, err = $('#terr');
      if (!name) { err.textContent = t('team_errName'); $('#tnm').focus(); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { err.textContent = t('team_errEmail'); return; }
      if (pw.length < 10) { err.textContent = t('team_errPw'); return; }
      b.disabled = true; err.textContent = '';
      try {
        const uid = await st.createUser(email, pw);
        await teamWrite(uid, { role: 'staff', name, email, job, perms: perms('new'), preset: presetSel('new'), active: true, createdAt: Date.now() }, 'create');
        S.msg = t('team_created', email, pw); delete S.edit.new; ['tnm', 'tem', 'tpw'].forEach(i => $('#' + i).value = ''); $$('[data-pid="new"]').forEach(c => c.checked = false);
      } catch (x) {
        console.warn(x); const c = (x && x.code) || '';
        err.textContent = c === 'auth/email-already-in-use' ? t('team_errExists') : c === 'auth/weak-password' ? t('team_errPw') : c === 'auth/invalid-email' ? t('team_errEmail')
          : c === 'auth/operation-not-allowed' ? t('team_errProvider') : teamErr(x);
      }
      finally { b.disabled = false; }
    }
    render();
  });

  // ---------- données ----------
  function watch(st) {
    if (!st.isAdmin) return;
    // positions précises : collection pos (seulement l'équipe, la flotte et le client de la course peuvent la lire)
    const mix = () => { S.allPros = (S.prosRaw || []).map(p0 => { let p = join(p0, S.px && S.px[p0.id]); if (S.pw && S.pw[p0.id]) p = { ...p, wk: S.pw[p0.id].wk || {} }; const q = S.pos && S.pos[p.id]; return q && q.on !== false && q.lat != null ? { ...p, lat: q.lat, lon: q.lon, hd: q.hd, gpsAt: q.at } : p; }).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)); ctx.rerender(); };
    if (can('drivers')) st.watch('pros', [], d => { S.prosRaw = d; mix(); });
    // données privées des chauffeurs (équipe « chauffeurs » ou « finances ») et heures de travail (équipe « chauffeurs »)
    if (canR('drivers') || canR('finance')) st.watch('prosx', [], d => { S.px = Object.fromEntries((d || []).map(x => [x.id, x])); S.pxOk = true; mix(); }, undefined, () => {});
    if (canR('drivers')) st.watch('proswk', [], d => { S.pw = Object.fromEntries((d || []).map(x => [x.id, x])); mix(); }, undefined, () => {});
    // positions GPS précises : écoutées seulement quand la carte est affichée (chaque position envoyée par un chauffeur en course
    // = 1 lecture par onglet d'administration qui l'écoute ; ailleurs, la position approchée des fiches chauffeurs suffit)
    if (can('drivers') || can('orders')) { const sync = () => { const on = S.sec === 'map' && !document.hidden;
        if (on && !posStop) posStop = st.watch('pos', [['on', '==', true]], d => { S.pos = Object.fromEntries((d || []).map(x => [x.id, x])); mix(); });
        if (!on && posStop) { posStop(); posStop = null; S.pos = {}; mix(); } };
      posSync = sync; document.addEventListener('visibilitychange', sync); sync(); }
    if (can('clients') || can('drivers') || can('restos')) st.watch('private', [], d => { S.privs = d; ctx.rerender(); });
    if (can('finance')) { st.watch('vouchers', [], d => { S.vch = d; ctx.rerender(); }); st.watch('wd', [], d => { S.wds = d.sort((a, b) => b.at - a.at); ctx.rerender(); }); st.watch('wallets', [], d => { S.wals = d; ctx.rerender(); }); st.watch('buyreq', [], d => { S.buys = d.sort((a, b) => b.at - a.at); topupAlert(S.buys); ctx.rerender(); }); st.watch('topuplog', [], d => { S.tplog = d.sort((a, b) => b.at - a.at); ctx.rerender(); }, 300); try { if (window.Notification && Notification.permission === 'default') Notification.requestPermission(); } catch (e) {} }
    if (can('drivers')) st.watch('fleets', [], d => { S.fleets = d; ctx.rerender(); });
    if (canR('drivers')) st.watch('fleetperm', [], d => { S.fperm = Object.fromEntries((d || []).map(x => [x.id, x])); ctx.rerender(); });
    st.watch('alerts', [], d => { S.alerts = d; ctx.rerender(); });
    // règles Firebase publiées à jour ? (lecture du marqueur refusée = anciennes règles : écritures refusées dans les applis)
    if (isOwner() && st.get) st.get('rulesv', 'v30-2026-12-17').then(() => { S.rulesOld = false; }).catch(e => { if (/permission/i.test(String((e && e.code) || e))) { S.rulesOld = true; ctx.rerender(); } });
    st.watch('config', [], d => { S.conf = Object.fromEntries((d || []).map(x => [x.id, x])); KA.start(); ctx.rerender(); });
    if (can('drivers') || can('orders')) st.watch('reviews', [], d => { S.revs = d.sort((a, b) => b.at - a.at); ctx.rerender(); });
    if (can('drivers') || can('restos')) st.watch('chreq', [], d => { S.reqs = d; ctx.rerender(); });
    if (isOwner()) st.watch('admins', [], d => { S.admins = d; ctx.rerender(); });
    if (can('orders') || can('clients') || can('support')) st.watch('tickets', [], d => { S.tk = d || []; ctx.rerender(); });
    if (can('support') || canR('orders') || can('clients')) startDesk();
    // anciens numéros client / chauffeur restés dans des commandes : nettoyés
    if (can('orders')) setTimeout(scrubPhones, 8000);
    if (can('marketing') || canR('settings')) st.watch('banners', [], d => { S.ban = d || []; ctx.rerender(); });
    if (can('marketing') || canR('finance')) st.watch('coupons', [], d => { S.cpns = d || []; ctx.rerender(); });
    if (can('orders')) st.watch('sos', [], d => { S.sos = d || []; ctx.rerender(); });
    // Smart Dispatch : décisions de la simulation et compteurs du jour
    if (canR('orders') || canR('settings')) { st.watch('dsim', [['at', '>=', Date.now() - 2 * 864e5]], d => { S.dsim = d || []; if (S.sec === 'dispatch' || S.sec === 'profit') ctx.rerender(); }, 200); st.watch('dstat', [['day', '>=', new Date(Date.now() - 32 * 864e5).toISOString().slice(0, 10)]], d => { S.dstat = d || []; if (S.sec === 'dispatch') ctx.rerender(); }, 60); }
    // Speed Support : employés disponibles et commandes accompagnées
    if (can('support') || can('orders') || can('clients')) { st.watch('agents', [], d => { S.agents = d || []; if (S.sec === 'support') ctx.rerender(); }); st.watch('assist', [], d => { S.assist = d || []; if (S.sec === 'support') ctx.rerender(); }, 200); }
    if (canR('finance') && ctx.inv) { ctx.inv().startAdmin(); st.watch('refresp', [], d => { S.resp = d || []; ctx.rerender(); }); }
    if (canR('finance')) { st.watch('cashset', [], d => { S.cash = d || []; if (S.sec === 'cash') ctx.rerender(); }, 5000); st.watch('ledger', [], d => { S.ledger = d || []; if (S.sec === 'finance') ctx.rerender(); }, 5000); }
    // sécurité des comptes : état de vérification et historique (lecture seule ; jamais de code ni de mot de passe)
    if (canR('clients') || can('support')) { st.watch('secacct', [], d => { S.secA = d || []; if (S.sec === 'secu') ctx.rerender(); }, 2000); st.watch('seclog', [['at', '>=', Date.now() - 30 * 864e5]], d => { S.secL = (d || []).sort((a, b) => b.at - a.at); if (S.sec === 'secu') ctx.rerender(); }, 1000); }
    if (isOwner()) st.watch('perf', [], d => { S.perf = (d || []).sort((a, b) => b.at - a.at).slice(0, 50); if (S.sec === 'team') ctx.rerender(); });
    if (isOwner()) st.watch('adminlog', [], d => { S.alog = (d || []).sort((a, b) => b.at - a.at).slice(0, 300); if (S.sec === 'team') ctx.rerender(); });
  }
  // chauffeurs et restaurants (pour les relevés hebdomadaires)
  function people() {
    const pr = (S.allPros.length ? S.allPros : ctx.pros()).map(p => { const x = priv(p.id).pro || {}; return { id: p.id, role: 'pro', name: p.name || ((x.fn || '') + ' ' + (x.ln || '')).trim(), phone: x.ph || '' }; });
    const rs = ctx.restos().filter(r => !String(r.id).startsWith('sample')).map(r => ({ id: r.id, role: 'resto', name: r.name || '', phone: r.phone || (priv(r.id).resto || {}).ph || '' }));
    return [...pr, ...rs];
  }
  return { resp: () => S.resp || [], wals: () => S.wals || [], wdsAll: () => S.wds || [], cashAll: () => S.cash || [], render, watch, can, canR, isOwner, people, priv: id => priv(id), billing: () => (S.conf || {}).billing || null, ordersFrom: () => Date.now() - 90 * 864e5,
    walC: rid => { const w = (S.wals || []).find(x => x.id === rid); return (w && +w.bal) || 0; } };
}
