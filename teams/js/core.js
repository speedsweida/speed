// Socle de Speed Teams : session, droits, traductions, formulaires avec brouillon, enregistrement avec journal, réserve de lectures
import { openDb, NOW, M } from './db.js?v=__V__';
import { L10N } from './i18n.js?v=__V__';
import { OWNER_UID } from '../../js/config.js?v=__V__';
import { rid, dayOf, matches, qword, PERMS, norm, digits, toInput, fromInput } from './logic.js?v=__V__';
export { NOW, M };
const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} } };
export const X = { db: null, me: null, users: {}, conf: {}, lang: ls.get('tm-lang') || 'ar', ls, emu: !!window.__EMU, owner: window.__OWNER || OWNER_UID, newId: rid, NOW };
export const act = {}; // actions des boutons : data-a="nom" data-v="valeur"
export const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LI = { ar: 0, fr: 1, en: 2 };
export const t = (k, ...a) => { const s = L10N[k]; if (!s) { (window.__miss = window.__miss || new Set()).add(k); return k; } return String(s[LI[X.lang]] ?? s[0]).replace(/\{(\d)\}/g, (m, i) => a[i] ?? ''); };
export const rtl = () => X.lang === 'ar';
export const nf = n => new Intl.NumberFormat(X.lang === 'fr' ? 'fr-FR' : 'en-US', { maximumFractionDigits: 1 }).format(+n || 0);
export const money = n => nf(Math.round(n)) + ' ' + t('syp');
export const eur = n => X.conf.eur > 0 ? '≈ ' + new Intl.NumberFormat(X.lang === 'fr' ? 'fr-FR' : 'en-US', { maximumFractionDigits: 2 }).format(n / X.conf.eur) + ' €' : '';
export const dur = m => { const h = Math.floor(m / 60), x = String(Math.round(m) % 60).padStart(2, '0'); return rtl() ? h + ':' + x : h + 'h ' + x; };
const LOC = { ar: 'ar-SY-u-nu-latn', fr: 'fr-FR', en: 'en-GB' };
const DF = (ts, o) => new Intl.DateTimeFormat(LOC[X.lang], { timeZone: 'Etc/GMT-3', ...o }).format(ts);
const p2 = n => String(n).padStart(2, '0'), num = ts => { const x = new Date(ts + 3 * 3600000); return [p2(x.getUTCDate()), p2(x.getUTCMonth() + 1), x.getUTCFullYear(), p2(x.getUTCHours()) + ':' + p2(x.getUTCMinutes())]; };
export const fday = (d, long) => { const ts = typeof d === 'string' ? Date.parse(d + 'T09:00:00Z') : d; return long ? DF(ts, { weekday: 'long', day: 'numeric', month: 'long' }) : num(ts).slice(0, 3).join('/'); };
export const fmonth = d => DF(Date.parse(d.slice(0, 7) + '-10T09:00:00Z'), { month: 'long', year: 'numeric' });
export const fdt = ts => { if (!ts) return '—'; const [d, m, , h] = num(ts); return `${d}/${m} ${h}`; };
export const can = p => !!X.me && (X.me.role === 'owner' || (X.me.perms || []).includes(p));
export const who = u => (X.users[u] || {}).name || t('unknown');
export const team = all => Object.values(X.users).filter(u => all || u.active).sort((a, b) => a.name.localeCompare(b.name));

const P = { home: 'M3 11l9-8 9 8v10h-6v-6H9v6H3z', work: 'M9 6V4h6v2M3 6h18v14H3zM3 12h18', tasks: 'M4 6l2 2 3-4M4 14l2 2 3-4M13 6h7M13 14h7M13 20h7', crm: 'M4 21V8l8-5 8 5v13zM9 21v-6h6v6M9 11h.01M15 11h.01', docs: 'M6 2h8l5 5v15H6zM14 2v5h5M9 13h7M9 17h7', rep: 'M5 3h14v18H5zM9 8h6M9 12h6M9 16h3', exp: 'M3 6h18v12H3zM12 9a3 3 0 100 6 3 3 0 000-6M6 9v.01M18 15v.01', cal: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4', chat: 'M4 4h16v12H9l-5 4z', team: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-7 7-7s7 3 7 7M16 4a4 4 0 010 7M18 14c2.500 1 4 3.500 4 7', set: 'M12 9a3 3 0 100 6 3 3 0 000-6zM19 12l2-1-2-4-2 .6-1.700-1L15 4h-4l-.6 2.600-1.700 1L6.500 7l-2 4 2 1-2 1 2 4 2.200-.6 1.700 1L11 20h4l.4-2.600 1.700-1 2 .6 2-4z', plus: 'M12 5v14M5 12h14', sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500L19 19M19 5l-1.500 1.500M6.500 17.500L5 19', moon: 'M20 14A8.500 8.500 0 1110 4a7 7 0 0010 10z', chart: 'M4 20h16M7 16v-5M12 16V6M17 16v-8', bell: 'M6 16V10a6 6 0 0112 0v6l2 2H4zM10 21h4', menu: 'M4 6h16M4 12h16M4 18h16', x: 'M6 6l12 12M18 6L6 18', go: 'M9 5l7 7-7 7', back: 'M19 12H5M11 6l-6 6 6 6', phone: 'M5 3h4l2 5-2.500 2a12 12 0 005.500 5.500l2-2.500 5 2v4c0 1-1 2-2 2C10 21 3 14 3 5c0-1 1-2 2-2z', pin: 'M12 21s7-6.500 7-11a7 7 0 10-14 0c0 4.500 7 11 7 11zM12 8a2 2 0 100 4 2 2 0 000-4z', cam: 'M3 7h4l2-3h6l2 3h4v13H3zM12 10a3.500 3.500 0 100 7 3.500 3.500 0 000-7z', scan: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M4 12h16', clip: 'M8 12l6-6a3 3 0 014 4l-8 8a5 5 0 01-7-7l8-8', dl: 'M12 3v12M7 10l5 5 5-5M5 21h14', search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5', lock: 'M6 11h12v10H6zM8 11V7a4 4 0 018 0v4', ok: 'M4 12l5 5L20 6', warn: 'M12 3l10 18H2zM12 10v5M12 18v.01', send: 'M4 12l16-8-6 16-3-7z', goal: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 8a4 4 0 100 8 4 4 0 000-8z', play: 'M7 4l13 8-13 8z', pause: 'M7 4v16M17 4v16', stop: 'M6 6h12v12H6z', link: 'M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1', hist: 'M4 4v5h5M4 9a9 9 0 11-1 4M12 8v5l3 2', edit: 'M4 20h4L20 8l-4-4L4 16z', arch: 'M3 4h18v5H3zM5 9v11h14V9M10 13h4', meg: 'M4 10v4h3l8 5V5l-8 5zM18 9a4 4 0 010 6' };
export const ic = (n, z = 20) => `<svg class="ic ic-${n}" width="${z}" height="${z}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[n] || ''}"/></svg>`;
export const btn = (a, label, o = {}) => `<button type="button" class="b ${o.c || ''}" data-a="${a}"${o.v !== undefined ? ` data-v="${esc(o.v)}"` : ''}${o.dis ? ' disabled' : ''}${o.aria ? ` aria-label="${esc(o.aria)}" title="${esc(o.aria)}"` : ''}>${o.i ? ic(o.i, o.z || 18) : ''}${label ? `<span>${esc(label)}</span>` : ''}</button>`;
export const tag = (txt, c = '') => `<span class="tag ${c}">${esc(txt)}</span>`;
export const empty = (txt, b = '') => `<div class="empty"><p>${esc(txt)}</p>${b}</div>`;
export const tabs = (a, L, cur) => `<div class="seg" role="tablist">${L.map(([v, l, n]) => `<button type="button" role="tab" aria-selected="${v === cur}" data-a="${a}" data-v="${v}">${esc(l)}${n ? `<i>${n}</i>` : ''}</button>`).join('')}</div>`;
export const stat = (n, l, c = '') => `<div class="st ${c}"><b>${n}</b><span>${esc(l)}</span></div>`;
export const bar = p => `<span class="bar" role="img" aria-label="${p}%"><i style="inline-size:${p}%"></i></span>`;
let tt; export function toast(m, bad) { const e = $('#toast'); try { e.hidePopover(); } catch (x) {} try { e.showPopover(); } catch (x) {} e.textContent = m; e.className = 'on' + (bad ? ' bad' : ''); clearTimeout(tt); tt = setTimeout(() => e.className = '', bad ? 6000 : 3200); }
export const errTxt = e => { const c = String((e && (e.code || e.message)) || e); return /permission|denied/.test(c) ? t('eDenied') : /network|unavailable|offline/.test(c) ? t('eNet') : /quota|exhausted/.test(c) ? t('eQuota') : /email-already/.test(c) ? t('eMailUsed') : /invalid-cred|wrong-pass|user-not/.test(c) ? t('eLogin') : /too-many/.test(c) ? t('eMany') : /weak-pass/.test(c) ? t('ePw') : c.startsWith('§') ? c.slice(1) : t('eUnknown') + ' (' + c.slice(0, 80) + ')'; };

// ---------- lectures : réserve en mémoire (pas de relecture pendant ttl) ----------
const C = new Map();
export async function q(c, o = {}, ttl = 60000) { const k = c + JSON.stringify(o), h = C.get(k); if (h && Date.now() - h.at < ttl) return h.v; const v = await X.db.query(c, o); if (C.size > 200) C.clear(); C.set(k, { at: Date.now(), v }); return v; }
export async function g(p, ttl = 60000) { const h = C.get(p); if (h && Date.now() - h.at < ttl) return h.v; const v = await X.db.get(p); C.set(p, { at: Date.now(), v }); return v; }
export const drop = (...cols) => { for (const k of [...C.keys()]) if (!cols.length || cols.some(c => k.startsWith(c))) C.delete(k); };
/** Enregistre tout ou rien. Une opération avec a:[action, texte] écrit aussi sa ligne dans le journal (exigée par les règles). */
export async function save(ops, msg) {
  const L = []; for (const o of ops) { const { a, ...w } = o; if (a) { const id = rid(); w.d = { ...w.d, aud: id }; L.push({ p: 'tmAudit/' + id, op: 'set', d: { by: X.me.id, at: NOW, day: dayOf(Date.now()), op: a[0], ref: a[2] || o.p.split('/')[1], txt: String(a[1] || '').slice(0, 300) } }); } L.push(w); }
  const r = await X.db.commit(L); drop(...new Set(ops.map(o => o.p.split('/')[0]))); if (r === 'queued') toast(t('queued')); else if (msg) toast(msg); return r;
}
// une alerte par expéditeur : deux personnes qui écrivent à la même ne se remplacent pas (les règles l'interdisent)
export const notify = (to, kind, txt, go, id) => [...new Set(to)].filter(u => u && u !== X.me.id && X.users[u]).slice(0, 60).map(u => ({ p: 'tmNotif/' + (id ? u + '_' + X.me.id + '_' + id : rid()), op: 'set', d: { to: u, by: X.me.id, ts: NOW, kind, txt: String(txt || '').slice(0, 200), go, read: false } }));
export const holders = p => Object.values(X.users).filter(u => u.active && (u.role === 'owner' || (u.perms || []).includes(p))).map(u => u.id);
export async function loadUsers() { const L = await X.db.query('tmUsers', { lim: 500 }); X.users = Object.fromEntries(L.map(u => [u.id, u])); if (X.users[X.me.id]) X.me = X.users[X.me.id]; return L; }

// ---------- partenaires visibles ----------
export const myPartners = async () => can('crm_all') ? q('tmPartners', { order: ['upd', 'desc'], lim: 100 }, 120000) : q('tmPartners', { has: ['vis', X.me.id], lim: 500 }, 120000);
export async function findPartners(s) { const L = await myPartners(), f = x => matches(s, x.name, x.resp, x.phone, x.phoneN, x.addr); if (!s) return L.slice(0, 30); const A = L.filter(f); if (!can('crm_all') || norm(s).length < 2) return A.slice(0, 50); const w = qword(/^[\d\s+٠-٩]+$/.test(s) ? digits(s).replace(/\D/g, '') : s), B = await q('tmPartners', { has: ['words', w], lim: 60 }); return [...new Map([...A, ...B.filter(f)].map(x => [x.id, x])).values()].slice(0, 60); }

// ---------- fenêtre ----------
let closeFx = null, back = null;
export function sheet(title, html, o = {}) { const s = $('#sheet'); if (!s.open) back = document.activeElement; s.className = o.wide ? 'wide' : ''; s.innerHTML = `<header><h2 tabindex="-1" autofocus>${esc(title)}</h2>${btn('close', '', { i: 'x', c: 'ico', aria: t('close') })}</header><div class="sb">${html}</div>`; closeFx = o.onClose || null; if (!s.open) s.showModal(); $('.sb', s).scrollTop = 0; return s; }
export function closeSheet() { const s = $('#sheet'); if (s.open) s.close(); }
export const sheetClosed = () => { const f = closeFx; closeFx = null; $('#sheet').innerHTML = ''; if (f) f(); if (back && back.isConnected) back.focus(); };
act.close = closeSheet;
export const ask = (title, txt, yes, o = {}) => new Promise(r => { let v = false; sheet(title, `<p class="lead">${esc(txt)}</p>${o.reason ? `<label class="f"><span>${esc(o.reason)}</span><textarea id="askr" rows="3" maxlength="500"></textarea></label>` : ''}<div class="row end">${btn('close', t('cancel'))}${btn('_yes', yes, { c: o.bad ? 'bad' : 'pri' })}</div>`, { onClose: () => r(v) }); act._yes = () => { const x = $('#askr'); if (x && o.need && !x.value.trim()) return toast(t('eReq'), 1); v = x ? x.value.trim() || true : true; closeSheet(); }; });

/** Équipe connue : ouverture immédiate, relue en arrière-plan ; équipe vide : relue d'abord ; si personne d'autre n'existe, l'écran le dit et propose d'ajouter un employé */
export async function others(f = u => u.id !== X.me.id) { let L = team().filter(f); const r = loadUsers().catch(() => {}); if (!L.length) { await r; L = team().filter(f); } if (!L.length) sheet(t('noTeam'), `<p class="lead">${esc(t(can('team') ? 'noTeamA' : 'noTeamB'))}</p>${can('team') ? `<button type="button" class="b pri big" data-a="uNew">${ic('team')}<span>${esc(t('addE'))}</span></button>` : ''}`); return L; }

// ---------- formulaires : brouillon gardé sur l'appareil à chaque frappe, jusqu'à l'envoi ----------
const dk = k => 'tmd_' + X.me.id + '_' + k;
export function field(f, v) {
  const id = 'f_' + f.k, at = `id="${id}" name="${f.k}"${f.req ? ' required' : ''}${f.max ? ` maxlength="${f.max}"` : ''}${f.ph ? ` placeholder="${esc(f.ph)}"` : ''}`; let h;
  if (f.type === 'area') h = `<textarea ${at} rows="${f.rows || 3}" dir="auto">${esc(v)}</textarea>`;
  else if (f.type === 'select') h = `<select ${at}>${f.opts.map(([a, b]) => `<option value="${esc(a)}"${String(v ?? '') === String(a) ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select>`;
  else if (f.type === 'checks') h = `<div class="checks" data-k="${f.k}">${f.opts.map(([a, b, d]) => `<label><input type="checkbox" name="${f.k}" value="${esc(a)}"${(v || []).includes(a) ? ' checked' : ''}${d ? ' disabled' : ''}><span>${esc(b)}</span></label>`).join('')}</div>`;
  else if (f.type === 'radio' || f.type === 'chips') h = `<div class="ch2">${f.opts.map(([a, b]) => `<label><input type="${f.type === 'radio' ? 'radio' : 'checkbox'}" name="${f.k}" value="${esc(a)}"${(f.type === 'radio' ? String(v ?? '') === String(a) : (v || []).includes(a)) ? ' checked' : ''}><span>${esc(b)}</span></label>`).join('')}${f.all ? `<button type="button" class="all" data-a="chAll" data-v="${f.k}">${esc(f.all)}</button>` : ''}</div>`;
  else if (f.type === 'check') return `<label class="f chk"><input type="checkbox" ${at}${v ? ' checked' : ''}><span>${esc(f.label)}</span></label>`;
  else if (f.type === 'partner') h = `<div class="pick" data-pick="${f.k}"${f.fresh ? ' data-new' : ''}><input type="hidden" name="${f.k}" value="${esc((v && v.id) || '')}" data-n="${esc((v && v.name) || '')}"><input type="search" id="${id}" value="${esc((v && v.name) || '')}" placeholder="${esc(f.ph || t('pSearch'))}" autocomplete="off" dir="auto"><div class="pl"></div></div>`;
  else if (f.type === 'files') h = `<div class="fup" data-files="${f.k}"><div class="row">${btn('fAdd', t('photo'), { i: 'cam', v: f.k + ':cam' })}${btn('fAdd', t('scan'), { i: 'scan', v: f.k + ':scan' })}${btn('fAdd', t('file'), { i: 'clip', v: f.k + ':file' })}</div><ul></ul></div>`;
  else { const ty = { num: 'text', tel: 'tel', date: 'date', dt: 'datetime-local', email: 'email', pw: 'password', time: 'time' }[f.type] || 'text'; h = `<input type="${ty}" ${at} value="${esc(v ?? '')}"${f.type === 'num' ? ' inputmode="decimal" dir="ltr"' : ['tel', 'email', 'pw'].includes(f.type) ? ' dir="ltr"' : ' dir="auto"'}${f.ac ? ` autocomplete="${f.ac}"` : ' autocomplete="off"'}>`; }
  const group = ['checks', 'files', 'radio', 'chips'].includes(f.type);
  return `<${group ? 'div role="group" aria-label="' + esc(f.label) + '"' : 'label for="' + id + '"'} class="f ${f.c || ''}"><span>${esc(f.label)}${f.req ? ' <em>*</em>' : ''}</span>${h}${f.hint ? `<small>${esc(f.hint)}</small>` : ''}</${group ? 'div' : 'label'}>`;
}
export const FILES = {}; // pièces choisies, pas encore envoyées : { champ: [File] }
export function readForm(F, root) { const o = {}; for (const f of F) { if (f.type === 'html') continue; if (f.type === 'radio') o[f.k] = ($(`[name="${f.k}"]:checked`, root) || {}).value || ''; else if (f.type === 'checks' || f.type === 'chips') o[f.k] = $$(`[name="${f.k}"]:checked`, root).map(x => x.value); else if (f.type === 'files') o[f.k] = FILES[f.k] || []; else { const e = $(`[name="${f.k}"]`, root); if (!e) continue; o[f.k] = f.type === 'check' ? e.checked : f.type === 'partner' ? { id: e.value, name: e.dataset.n } : f.type === 'num' ? (e.value.trim() === '' ? null : parseFloat(digits(e.value).replace(/[\s\u202f,٬](?=\d{3}(\D|$))/g, '').replace(/[,٫]/, '.'))) : f.type === 'dt' ? fromInput(e.value) : e.value.trim(); } } return o; }
export function form(title, F, submit, o = {}) {
  let d = {}; const key = o.draft && dk(o.draft); if (key) try { d = JSON.parse(ls.get(key) || '{}'); } catch (e) {} const had = Object.keys(d).length > 0;
  for (const f of F) if (f.type === 'files') FILES[f.k] = [];
  const val = f => f.k in d ? d[f.k] : f.type === 'dt' && f.v ? toInput(f.v) : f.v;
  const s = sheet(title, `<form novalidate>${o.top || ''}${had ? `<p class="draft">${ic('edit', 16)} ${esc(t('draftBack'))} ${btn('_nod', t('draftDrop'), { c: 'lnk' })}</p>` : ''}${F.filter(f => !f.adv).map(f => f.type === 'html' ? f.html : field(f, val(f))).join('')}${F.some(f => f.adv) ? `<details class="adv"${had && F.some(f => f.adv && d[f.k] && String(d[f.k]) !== String(f.v ?? '')) ? ' open' : ''}><summary>${esc(t('moreO'))}</summary>${F.filter(f => f.adv).map(f => field(f, val(f))).join('')}</details>` : ''}<p class="err" role="alert"></p><div class="row end sticky">${btn('close', t('cancel'))}<button class="b pri" type="submit">${esc(o.ok || t('save'))}</button></div></form>`, { wide: o.wide, onClose: o.onClose });
  const fm = $('form', s); act._nod = () => { ls.set(key, null); form(title, F, submit, o); };
  const raw = () => { const r = {}; for (const f of F) { if (['files', 'html', 'pw'].includes(f.type)) continue; const e = $(`[name="${f.k}"]`, fm); if (f.type === 'radio') r[f.k] = ($(`[name="${f.k}"]:checked`, fm) || {}).value || ''; else if (f.type === 'checks' || f.type === 'chips') r[f.k] = $$(`[name="${f.k}"]:checked`, fm).map(x => x.value); else if (e) r[f.k] = f.type === 'check' ? e.checked : f.type === 'partner' ? { id: e.value, name: e.dataset.n } : e.value; } return r; };
  fm.addEventListener('input', () => { if (key) ls.set(key, JSON.stringify(raw())); }); if (o.live) { fm.addEventListener('change', () => o.live(readForm(F, fm), fm)); o.live(readForm(F, fm), fm); }
  fm.addEventListener('submit', async ev => { ev.preventDefault(); const b = $('[type=submit]', fm), er = $('.err', fm), v = readForm(F, fm); er.textContent = '';
    for (const f of F) { const x = v[f.k]; if (f.req && (x == null || x === '' || x === 0 || (Array.isArray(x) && !x.length) || (f.type === 'partner' && !x.id) || Number.isNaN(x))) { er.textContent = t('eReqF', f.label); const e = $('#f_' + f.k, fm); if (e) { const D = e.closest('details'); if (D) D.open = true; e.focus(); } return; } if (f.type === 'num' && x != null && !(x >= (f.min ?? 0) && x <= (f.maxv ?? 1e10))) { er.textContent = t('eNum', f.label); return; } }
    b.disabled = true; b.classList.add('busy'); try { const r = await submit(v); if (key) ls.set(key, null); if (r !== false) { closeSheet(); if (o.then) o.then(r); } } catch (e) { console.warn(e); er.textContent = errTxt(e); } finally { b.disabled = false; b.classList.remove('busy'); } });
  const first = $('input:not([type=hidden]):not([type=checkbox]):not([type=search]),textarea', fm); if (first && matchMedia('(pointer:fine)').matches) first.focus(); return fm;
}
let pt; document.addEventListener('input', e => { const b = e.target.closest && e.target.closest('[data-pick]'); if (!b || e.target.type !== 'search') return; const h = $('[type=hidden]', b); const nw = 'new' in b.dataset ? e.target.value.trim() : ''; h.value = nw ? '+' : ''; h.dataset.n = nw; clearTimeout(pt); pt = setTimeout(async () => { const L = await findPartners(e.target.value.trim()).catch(() => []); $('.pl', b).innerHTML = L.slice(0, 8).map(p => `<button type="button" data-a="_pick" data-v="${p.id}" data-n="${esc(p.name)}"><b>${esc(p.name)}</b><small>${esc([t('k_' + p.kind), p.addr].filter(Boolean).join(' · '))}</small></button>`).join('') || (nw ? `<small>${esc(t('newPl'))}</small>` : `<small>${esc(t('none'))}</small>`); if (nw && h.value === '+') h.dispatchEvent(new Event('change', { bubbles: true })); }, 250); });
act.chAll = k => { const L = $$(`#sheet [name="${k}"]`), on = !L.every(x => x.checked); L.forEach(x => { x.checked = on; }); L[0] && L[0].dispatchEvent(new Event('input', { bubbles: true })); };
export const big = (a, v, i, l, s, o = {}) => `<button type="button" class="bg ${o.c || ''}" data-a="${a}" data-v="${esc(v || '')}"><i>${ic(i, 28)}</i><span>${esc(l)}<small>${esc(s || '')}</small></span>${o.n ? `<em>${o.n}</em>` : ''}</button>`;
act._pick = (v, el) => { const b = el.closest('[data-pick]'), h = $('[type=hidden]', b); h.value = v; h.dataset.n = el.dataset.n; $('[type=search]', b).value = el.dataset.n; $('.pl', b).innerHTML = ''; h.dispatchEvent(new Event('input', { bubbles: true })); h.dispatchEvent(new Event('change', { bubbles: true })); };
export const download = (bytes, name, mime) => { const u = URL.createObjectURL(new Blob([bytes], { type: mime })), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); };
export const isOwner = () => X.me && X.me.role === 'owner';
export const permsFor = () => PERMS.filter(p => can(p));
