// Speed Teams — démarrage, connexion, menu, notifications
import { X, act, $, $$, t, esc, ic, btn, toast, can, who, save, notify, sheet, sheetClosed, closeSheet, errTxt, drop, fdt, fday, NOW, loadUsers, g, q, rtl, empty, holders } from './core.js?v=__V__';
import * as CFG from '../../js/config.js?v=__V__';
import { openDb } from './db.js?v=__V__';
import { PERMS, dayOf, hourOf, rid, missing, addDays } from './logic.js?v=__V__';
const MENU0 = [['home', 'home'], ['ok', 'ok', 'reports,expenses'], ['tasks', 'tasks'], ['team', 'team'], ['work', 'work'], ['stats', 'chart', 'stats'], ['crm', 'crm'], ['docs', 'docs'], ['rep', 'rep'], ['exp', 'exp'], ['cal', 'cal'], ['chat', 'chat'], ['set', 'set']], menu = () => MENU0.filter(m => !m[2] || m[2].split(',').some(can)), boss = () => can('stats') && can('tasks');
const MOD = { home: 'home', ok: 'home', stats: 'home', work: 'work', tasks: 'tasks', crm: 'crm', docs: 'docs', rep: 'rep', exp: 'exp', cal: 'tasks', chat: 'chat', team: 'team', set: 'team' };
const TEAMS_VAPID = CFG.TEAMS_VAPID || ''; const CACHE = {}; let cur = '', off = null, seq = 0; const N = { L: [], stop: null, calc: [] };
export const route = () => { const [p, ...a] = location.hash.slice(1).split('/'); return [MOD[p] ? p : 'home', a.map(decodeURIComponent)]; };
export const go = h => { if (location.hash.slice(1) === h) paint(); else location.hash = h; }; X.go = go; act.go = v => { closeSheet(); go(v); };

function shell() {
  document.documentElement.lang = X.lang; document.documentElement.dir = rtl() ? 'rtl' : 'ltr';
  $('#app').innerHTML = `<aside><a class="logo" href="#home"><img src="teams/icons/teams.svg" alt="" width="36" height="36"><bdi dir="ltr">Speed <i>Teams</i></bdi></a><nav aria-label="${esc(t('menu'))}">${menu().map(([k, i]) => `<a href="#${k}" data-m="${k}">${ic(i)}<span>${esc(t('m_' + k))}</span><b class="dot" hidden></b></a>`).join('')}</nav></aside>
  <div class="main"><header class="top"><a class="logo sm" href="#home" aria-label="Speed Teams"><img src="icons/icon.svg" alt="" width="38" height="38"></a><div class="tt"><h1 id="ttl"></h1><small id="sub"></small></div><span id="net"></span><button type="button" class="ico" data-a="theme" aria-label="${esc(t('theme'))}" title="${esc(t('theme'))}">${ic(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon', 22)}</button><button type="button" class="ico bell" data-a="bell" aria-label="${esc(t('notifs'))}">${ic('bell', 22)}<b class="dot" hidden></b></button></header><main id="pg" tabindex="-1"></main></div>
  <nav class="bot" style="--n:${boss() ? 3 : 4}" aria-label="${esc(t('menu'))}">${[['home', 'home', 'm_home'], ...(boss() ? [] : [['tasks', 'tasks', 'myT']]), ['chat', 'chat', 'm_chat']].map(([k, i, l]) => `<a href="#${k}" data-m="${k}">${ic(i, 26)}<span>${esc(t(l))}</span>${k === 'chat' ? '<b class="dot" hidden></b>' : ''}</a>`).join('')}<button type="button" data-a="menu">${ic('menu', 26)}<span>${esc(t('moreM'))}</span></button></nav>`;
  net(); dots();
}
act.menu = () => sheet(t('moreM'), `<div class="menu">${menu().map(([k, i]) => `<button type="button" data-a="go" data-v="${k}">${ic(i, 24)}<span>${esc(t('m_' + k))}</span></button>`).join('')}</div><p class="mut ctr">${esc(X.me.name)} · ${esc(t('r_' + X.me.role))}</p>`);
act.theme = () => { tmTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); shell(); paint(); };
act.themeS = v => { tmTheme(v); shell(); paint(); };

export async function paint() {
  const [p, a] = route(), n = ++seq; if (off) { off(); off = null; } const pg = $('#pg'); if (!pg) return; const same = cur === location.hash, y = scrollY; cur = location.hash;
  $$('[data-m]').forEach(e => e.toggleAttribute('aria-current', e.dataset.m === p)); $('#ttl').textContent = t('m_' + p); document.title = t('m_' + p) + ' · Speed Teams';
  if (!same) pg.innerHTML = `<div class="skel" aria-busy="true"><i></i><i></i><i></i></div>`;
  try { const m = CACHE[MOD[p]] || (CACHE[MOD[p]] = await load(MOD[p])); const r = await m[p](a, () => n === seq); if (n !== seq) { if (r && r.off) r.off(); return; } const h = typeof r === 'string' ? r : r.html; pg.innerHTML = h; off = r.off || null; if (r.title) $('#ttl').textContent = r.title; $('#sub').textContent = (typeof r === 'object' && r.sub) || ''; if (r.after) r.after(); if (same) scrollTo(0, y); else scrollTo(0, 0); }
  catch (e) { console.warn(p, e); if (n === seq) pg.innerHTML = empty(errTxt(e), btn('retry', t('retry'), { c: 'pri' })); }
}
X.paint = paint; act.retry = () => { drop(); paint(); };
// modules chargés à la demande (démarrage rapide) ; les actions communes ont besoin de work, crm, exp et docs
const load = n => ({ home: () => import('./p-home.js?v=__V__'), work: () => import('./p-work.js?v=__V__'), tasks: () => import('./p-tasks.js?v=__V__'), crm: () => import('./p-crm.js?v=__V__'), docs: () => import('./p-docs.js?v=__V__'), rep: () => import('./p-rep.js?v=__V__'), exp: () => import('./p-exp.js?v=__V__'), chat: () => import('./p-chat.js?v=__V__'), team: () => import('./p-team.js?v=__V__') }[n]());
const NEED = { logAct: 'work', visit: 'work', endDay: 'rep', tNew: 'tasks', uNew: 'team', pNew: 'crm', eNew: 'exp', dNew: 'docs', repNew: 'rep', clock: 'work', pOpen: 'crm' };
document.addEventListener('click', async e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const k = b.dataset.a; if (!act[k] && NEED[k]) CACHE[NEED[k]] = CACHE[NEED[k]] || await load(NEED[k]).catch(x => { toast(errTxt(x), 1); }); if (!act[k]) return; if (b.dataset.busy) return; b.dataset.busy = 1; try { await act[k](b.dataset.v, b, e); } catch (x) { console.warn(k, x); toast(errTxt(x), 1); } finally { delete b.dataset.busy; } });
document.addEventListener('change', e => { const b = e.target.closest('[data-a-change]'); if (b && act[b.dataset.aChange]) Promise.resolve(act[b.dataset.aChange](b.value, b)).catch(x => toast(errTxt(x), 1)); });
$('#sheet').addEventListener('close', sheetClosed); $('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet' && !$('form', e.target)) closeSheet(); });
addEventListener('hashchange', () => { closeSheet(); if (X.me) paint(); });

// ---------- réseau ----------
const net = () => { const e = $('#net'); if (!e) return; const n = X.db.pending(), o = navigator.onLine === false; e.className = o ? 'off' : n ? 'wait' : ''; e.textContent = o ? (n ? t('offN', n) : t('offline')) : n ? t('sending') : ''; };
addEventListener('online', () => { net(); if (X.me) toast(t('online')); }); addEventListener('offline', net);

// ---------- notifications : 1 écoute sur ses propres alertes non lues, coupée quand l'écran est caché ----------
const sys = (title, body) => { try { if (X.pushOn) return; /* déjà affichée par sw.js */ if (window.Notification && Notification.permission === 'granted' && document.hidden) navigator.serviceWorker ? navigator.serviceWorker.ready.then(r => r.showNotification(title, { body, icon: 'teams/icons/teams-192.png', tag: body })) : new Notification(title, { body }); } catch (e) {} };
// application fermée : cet appareil s'inscrit une fois (renouvelé chaque semaine) ; titres des alertes gardés dans la langue de la personne
const un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), dev = () => { let d = ''; try { d = localStorage.getItem('tm-dev') || ''; if (!d) localStorage.setItem('tm-dev', d = rid().replace(/[^A-Za-z0-9]/g, '').slice(0, 16)); } catch (e) {} return d; };
const push = async () => { try {
  if (!TEAMS_VAPID || X.db.mode !== 'firebase' || !X.me || !window.PushManager || !navigator.serviceWorker || Notification.permission !== 'granted') return; const id = dev(); if (!id) return;
  const c = await caches.open('tcfg'); await c.put('/__n', new Response(JSON.stringify(Object.fromEntries(['task', 'late', 'report', 'partner', 'signed', 'goal', 'event', 'msg', 'annonce'].map(k => [k, t('n_' + k)])))));
  const r = await navigator.serviceWorker.ready; let s = await r.pushManager.getSubscription(); const sk = s && s.options && s.options.applicationServerKey, me = un64(TEAMS_VAPID); if (s && sk && new Uint8Array(sk).some((b, i) => b !== me[i])) { await s.unsubscribe(); s = null; } s = s || await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: me });
  const j = s.toJSON(), v = { e: j.endpoint, p: j.keys.p256dh, a: j.keys.auth, at: Date.now() }; X.pushOn = true; const old = ((await X.db.get('tmPush/' + X.me.id)) || {}).d || {}; if (old[id] && old[id].e === v.e && v.at - old[id].at < 6048e5) return;
  const L = Object.entries({ ...old, [id]: v }).filter(([k, x]) => v.at - x.at < 5184e6 && (k === id || x.e !== v.e)).sort((a, b) => b[1].at - a[1].at).slice(0, 5); await X.db.commit([{ p: 'tmPush/' + X.me.id, op: 'set', d: { d: Object.fromEntries(L) } }]); } catch (e) {} };
const pushOff = async () => { try { if (!X.pushOn || !X.me) return; const s = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); const { [dev()]: _, ...d } = ((await X.db.get('tmPush/' + X.me.id)) || {}).d || {}; await X.db.commit([{ p: 'tmPush/' + X.me.id, op: 'set', d: { d } }]); if (s) await s.unsubscribe(); } catch (e) {} X.pushOn = false; };
const listen = () => { if (N.stop || !X.me) return; let first = true; N.stop = X.db.watch('tmNotif', { eq: { to: X.me.id, read: false }, lim: 30 }, L => { const old = new Set(N.L.map(x => x.id + x.ts)), nw = L.filter(x => !old.has(x.id + x.ts)); N.L = L; dots(); if (!first && nw.length) drop(); /* une alerte = quelque chose a changé ailleurs : les lectures gardées en mémoire sont refaites */ if (!first) for (const x of nw.slice(0, 3)) { const s = t('n_' + x.kind); toast(s + (x.txt ? ' : ' + x.txt : '')); sys(s, x.txt); } first = false; X.bus && X.bus(L); }, () => { N.stop = null; }); };
const mute = () => { if (N.stop) N.stop(); N.stop = null; };
document.addEventListener('visibilitychange', () => { if (!X.me) return; clearTimeout(N.tm); if (document.hidden) N.tm = setTimeout(mute, 120000); else { listen(); reminders(); } });
const dots = () => { const n = N.L.length + N.calc.length, c = N.L.filter(x => x.kind === 'msg').length; $$('.bell .dot').forEach(e => { e.hidden = !n; e.textContent = n > 9 ? '9+' : n; }); $$('[data-m=chat] .dot').forEach(e => { e.hidden = !c; e.textContent = c; }); };
X.read = async f => { const L = N.L.filter(f); if (L.length) await X.db.commit(L.map(x => ({ p: 'tmNotif/' + x.id, op: 'del' }))).catch(() => {}); };
act.bell = () => sheet(t('notifs'), `${N.calc.map(x => `<button type="button" class="nt warn" data-a="go" data-v="${esc(x.go)}">${ic('warn')}<span><b>${esc(x.t)}</b></span></button>`).join('')}${[...N.L].sort((a, b) => b.ts - a.ts).map(x => `<button type="button" class="nt" data-a="nOpen" data-v="${x.id}">${ic('bell')}<span><b>${esc(t('n_' + x.kind))}</b><em dir="auto">${esc(x.txt)}</em><small>${esc(who(x.by))} · ${fdt(x.ts)}</small></span></button>`).join('') || (N.calc.length ? '' : empty(t('noNotif')))}${N.L.length ? `<div class="row end">${btn('nAll', t('readAll'))}</div>` : ''}${window.Notification && Notification.permission === 'default' ? `<div class="box">${esc(t('askNotif'))} ${btn('nPerm', t('allow'), { c: 'pri' })}</div>` : ''}`);
act.nOpen = async v => { const x = N.L.find(n => n.id === v); closeSheet(); if (x) { X.read(n => n.id === v); go(x.go || 'home'); } }; act.nAll = async () => { await X.read(() => true); closeSheet(); }; act.nPerm = async () => { await Notification.requestPermission(); push(); closeSheet(); };
/** Rappels calculés sur l'appareil : rapport non envoyé, missions en retard */
async function reminders() {
  try { const now = Date.now(), td = dayOf(now), from = addDays(td, -7), me = X.me.id, [D, R, T] = await Promise.all([q('tmDay', { eq: { uid: me }, ids: [me + '_' + from, me + '_' + td] }, 600000), q('tmReports', { eq: { uid: me }, ids: [me + '_d' + from, me + '_d' + td] }, 600000), q('tmTasks', { has: ['to', me], lim: 200 }, 600000)]);
    const m = missing(D, R, td, hourOf(now), X.conf.repH || 18), fix = R.filter(r => r.st === 'fix'), late = T.filter(x => x.open && (x.st[me] || 0) < 100 && x.due && x.due < now); N.calc = [];
    for (const d of m.slice(-3)) N.calc.push({ t: t('remRep', fday(d.day)), go: 'rep/new/' + d.day }); for (const r of fix) N.calc.push({ t: t('remFix', r.per === 'm' ? r.key : fday(r.key)), go: 'rep/' + r.id }); for (const x of late.slice(0, 5)) N.calc.push({ t: t('remLate', x.title), go: 'tasks/' + x.id }); if (can('tasks')) { const n = (await q('tmTasks', { eq: { open: true }, lim: 300 }, 600000)).filter(x => x.due && x.due < now && !(x.to.length === 1 && x.to[0] === me)).length; if (n) N.calc.push({ t: t('remTeam', n), go: 'tasks' }); } X.calc = N.calc; dots();
    const k = td + N.calc.map(x => x.go).join(); if (N.calc.length && X.ls.get('tm-rem') !== k) { X.ls.set('tm-rem', k); toast(N.calc[0].t); sys('Speed Teams', N.calc[0].t); }
  } catch (e) { console.warn('rappels', e); }
}
X.sheet = sheet; X.remind = reminders; addEventListener('beforeinstallprompt', e => { e.preventDefault(); X.install = e; }); setInterval(() => { if (X.me && !document.hidden) reminders(); }, 1800000);

// ---------- connexion ----------
const LG = [['ar', 'العربية'], ['fr', 'Français'], ['en', 'English']];
export const langs = () => `<div class="langs">${LG.map(([k, l]) => `<button type="button" data-a="lang" data-v="${k}" aria-pressed="${X.lang === k}" lang="${k}">${l}</button>`).join('')}</div>`; X.langs = langs;
act.lang = async v => { X.lang = v; X.ls.set('tm-lang', v); if (X.me) { shell(); paint(); if (X.me.lang !== v && X.users[X.me.id]) { X.me.lang = v; X.db.commit([{ p: 'tmUsers/' + X.me.id, op: 'upd', d: { lang: v } }]).catch(() => {}); } } else loginView(); };
function loginView(err) {
  document.documentElement.lang = X.lang; document.documentElement.dir = rtl() ? 'rtl' : 'ltr'; document.title = 'Speed Teams'; const demo = X.db.mode === 'local';
  $('#app').innerHTML = `<div class="login"><section class="lh"><img src="icons/icon.svg" alt="" width="64" height="64"><h1><bdi dir="ltr">Speed Teams</bdi></h1><p>${esc(t('tagline'))}</p></section><section class="lf">${langs()}${demo ? `<h2>${esc(t('demoT'))}</h2><p class="mut">${esc(t('demoS'))}</p><div class="demo">${X.db.users().filter(u => u.active).map(u => `<button type="button" data-a="demo" data-v="${u.id}"><span class="av">${esc(u.name[0])}</span><span><b>${esc(u.name)}</b><small>${esc(t('r_' + u.role))}</small></span>${ic('go')}</button>`).join('')}</div><p class="mut">${btn('wipe', t('demoWipe'), { c: 'lnk' })}</p>`
    : `<h2>${esc(t('login'))}</h2><form id="lg"><label class="f" for="em"><span>${esc(t('email'))}</span><input id="em" type="email" dir="ltr" autocomplete="username" required></label><label class="f" for="pw"><span>${esc(t('pass'))}</span><input id="pw" type="password" dir="ltr" autocomplete="current-password" required></label><p class="err" role="alert">${esc(err || '')}</p><button class="b pri big" type="submit">${esc(t('login'))}</button></form>${btn('forgot', t('forgot'), { c: 'lnk' })}<p class="mut">${esc(t('noSelf'))}</p>`}</section></div>`;
  const f = $('#lg'); if (f) f.onsubmit = async e => { e.preventDefault(); const b = $('[type=submit]', f); b.disabled = true; try { await X.db.login($('#em').value.trim(), $('#pw').value); await enter(); } catch (x) { $('.err', f).textContent = errTxt(x); } finally { b.disabled = false; } };
}
act.demo = async v => { X.db.as(v); await enter(); }; act.wipe = async () => { await X.db.wipe(); location.reload(); };
act.forgot = async () => { const m = $('#em').value.trim(); if (!m) return toast(t('eReqF', t('email')), 1); await X.db.reset(m).catch(() => {}); toast(t('resetOk')); };
X.logout = async () => { if (X.db.pending() && navigator.onLine === false) { toast(t('outWait'), 1); return; } mute(); await Promise.race([pushOff(), new Promise(r => setTimeout(r, 4000))]); await X.db.logout(); location.hash = ''; location.reload(); };
/** Session : fiche d'équipe obligatoire. Premier passage du propriétaire : sa fiche et les deux espaces communs sont créés. */
async function enter() {
  const a = X.db.me(); if (!a) return loginView(); let u = null; try { u = await X.db.get('tmUsers/' + a.uid); } catch (e) { if (!/permission|denied/.test(e.code || '')) throw e; }
  if (!u && a.uid === X.owner) { X.me = { id: a.uid, name: 'Speed', role: 'owner', perms: PERMS, active: true }; await save([{ p: 'tmUsers/' + a.uid, op: 'set', d: { name: a.email.split('@')[0], role: 'owner', perms: PERMS, active: true, title: '', lang: X.lang, upd: Date.now() }, a: ['user_add', 'owner'] }, { p: 'tmPriv/' + a.uid, op: 'set', d: { email: a.email, phone: '', upd: Date.now() } }]);
    for (const id of ['general', 'annonces']) if (!await X.db.get('tmConv/' + id).catch(() => null)) await X.db.commit([{ p: 'tmConv/' + id, op: 'set', d: { type: id, name: id, all: true, mem: [], by: a.uid, at: Date.now() } }]); u = await X.db.get('tmUsers/' + a.uid); }
  if (!u || !u.active) { await X.db.logout(); X.me = null; if (X.db.mode !== 'local') { X.db = await openDb(X.emu); } return loginView(t('noAccess')); }
  X.me = u; if (!X.ls.get('tm-lang') && u.lang) X.lang = u.lang; X.db.onPending((n, e) => { net(); if (e) toast(t('lost') + ' ' + errTxt(e), 1); });
  const [, c] = await Promise.all([loadUsers(), g('tmConf/main', 600000).catch(() => null)]); X.conf = c || {}; shell(); listen(); await paint(); setTimeout(reminders, 1500); push();
}
(async () => { try { X.db = await openDb(X.emu); await enter(); } catch (e) { console.error(e); $('#app').innerHTML = `<div class="login"><section class="lf">${empty(errTxt(e))}<button type="button" class="b pri" onclick="location.reload()">${esc(t('retry'))}</button></section></div>`; } document.documentElement.classList.add('ready'); if ('serviceWorker' in navigator && !X.emu && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {}); })();
