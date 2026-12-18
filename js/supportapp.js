// support.speedsweida.com : plateforme indépendante des employés Speed Support (connexion par compte d'employé autorisé).
import { OWNER_UID } from './config.js?v=__V__';
import { createStore } from './store.js?v=__V__';
import { initDesk, DESK_TX } from './supportdesk.js?v=__V__';
import { SEC_URL } from './config.js?v=__V__';
const $ = s => document.querySelector(s);
const lsg = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, lss = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
let lang = lsg('osgo-sdlang') || 'ar';
const T = k => (DESK_TX[lang] || DESK_TX.ar)[k];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const theme = t => { document.documentElement.dataset.theme = t; lss('osgo-sdtheme', t); $('#sdtheme').textContent = t === 'dark' ? '☀️' : '🌙'; };
theme(lsg('osgo-sdtheme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
const applyLang = () => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; $('#sdlang').textContent = lang === 'ar' ? 'Français' : lang === 'fr' ? 'English' : 'العربية'; $('#sdout').textContent = T('out'); };
(async () => {
  const store = await createStore(); applyLang();
  const a = store.admin || {}, ok = store.isAdmin && ((a.role === 'owner' && (store.mode === 'demo' || store.uid === OWNER_UID)) || (a.role === 'staff' && a.perms && (a.perms.support || a.perms.orders || a.perms.clients)));
  if (!ok) {
    const box = $('#sdlogin'); box.hidden = false;
    const form = () => { box.innerHTML = `<form class="card sdform"><img src="icons/icon.svg" alt="" width="56" height="56"><h2>${esc(T('login'))}</h2>${store.isAdmin ? `<p class="err">${esc(T('bad'))}</p>` : ''}<label><span>${esc(T('em'))}</span><input id="sdem" type="email" autocomplete="username" dir="ltr" required></label><label><span>${esc(T('pw'))}</span><input id="sdpw" type="password" autocomplete="current-password" required></label><p class="err" id="sderr"></p><button class="pri">${esc(T('go'))}</button></form>`; };
    form();
    box.addEventListener('submit', async e => { e.preventDefault(); const b = box.querySelector('button'); b.disabled = true; try { await store.signIn($('#sdem').value.trim(), $('#sdpw').value); location.reload(); } catch (x) { $('#sderr').textContent = T('bad'); b.disabled = false; } });
    $('#sdlang').onclick = () => { lang = lang === 'ar' ? 'fr' : lang === 'fr' ? 'en' : 'ar'; lss('osgo-sdlang', lang); applyLang(); form(); };
    $('#sdtheme').onclick = () => theme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
    return;
  }
  $('#desk').hidden = false; $('#sdout').hidden = false;
  const D = initDesk($('#desk'), { store: () => store, uid: () => store.uid, me: () => ({ ...a, email: store.email }), lang: () => lang,
    push: (type, id) => { if (store.mode !== 'firebase') return; store.token().then(tk => fetch(SEC_URL + '/push/ev', { method: 'POST', headers: { Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' }, body: JSON.stringify({ type, id }) })).catch(() => {}); } });
  window.__speedDesk = D;
  // clavier ouvert (iPhone) : hauteur réellement visible, comme dans js/app.js ; sans elle, le champ du message restait derrière le clavier
  { const vv = window.visualViewport; if (vv) vv.addEventListener('resize', () => { const r = document.documentElement, e = document.activeElement; if (window.innerHeight - vv.height > 90 && vv.scale <= 1.01) { r.style.setProperty('--vvh', Math.round(vv.height) + 'px'); if (e && e.id === 'dkin') window.scrollTo(0, 0); } else r.style.removeProperty('--vvh'); }); }
  $('#sdlang').onclick = () => { lang = lang === 'ar' ? 'fr' : lang === 'fr' ? 'en' : 'ar'; lss('osgo-sdlang', lang); applyLang(); D.draw(); };
  $('#sdtheme').onclick = () => theme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  $('#sdout').onclick = async () => { await store.signOut(); location.reload(); };
})();
