import { noW } from './num.js?v=__V__';
// Speed — messagerie interne par commande (Speed Connect) : client ↔ prestataire / chauffeur, restaurant ↔ livreur, client ↔ restaurant.
// Messages instantanés, photos, messages vocaux, partage de position, « lu », « écrit… », notifications, historique par commande.
// Les numéros de téléphone et e-mails sont masqués tant que la demande n'est pas acceptée par ce prestataire (offres Speed Pro).
// Les messages ne sont plus possibles quand la commande est terminée ou annulée (l'historique reste lisible) — vérifié aussi par les règles.
// Firestore : chats/{commande_prestataire[_r|_c]} { oid, cid, pid, at, last, by, rc, rp, tc, tp } ; msgs/{id} { from, txt, at, att?, loc? } ; f/{id} (fichiers)
export const maskContacts = s => String(s || '')
  .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '•••')
  .replace(/(?:\+|00)?[\d٠-٩][\d٠-٩\s().\-]{5,}[\d٠-٩]/g, '•••');
const MAXF = 650 * 1024;
// WebP quand le téléphone sait l'écrire : photos ≈ 30 % plus légères (stockage et transfert)
let webp_; const WEBP = () => webp_ ?? (webp_ = (() => { try { const c = document.createElement('canvas'); c.width = c.height = 1; return c.toDataURL('image/webp').startsWith('data:image/webp'); } catch (e) { return false; } })());
async function shrink(file, max = 1280) {
  const url = URL.createObjectURL(file);
  try { const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
    let w = img.naturalWidth, h = img.naturalHeight, q = .72; const k = Math.min(1, max / Math.max(w, h)); w = Math.round(w * k); h = Math.round(h * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h);
    const ty = WEBP() ? 'image/webp' : 'image/jpeg'; let d = c.toDataURL(ty, q); while (d.length * .75 > MAXF && q > .35) { q -= .12; d = c.toDataURL(ty, q); } return d;
  } finally { URL.revokeObjectURL(url); }
}

export function initChat(ctx) {
  // ctx : { store(), uid(), t, esc, avImg, order(id), onChange(), call(o, with) (facultatif : bouton 📞), pos() (facultatif : position), toast(m) }
  const chats = {}; let cur = null, stop = null, msgs = [], box = null, files = {}, auds = {}, lastT = 0, seenBy = {};
  // client ↔ prestataire : « commande_prestataire » ; restaurant ↔ livreur : « …_r » ; client ↔ restaurant : « commande_restaurant_c »
  const key = (oid, pid, r) => oid + '_' + pid + (r === 'c' ? '_c' : r ? '_r' : '');
  const accepted = (o, pid, r) => r === 'c' || !!o && o.pid === pid && o.status >= 1;
  const activeO = o => !!o && [0, 1, 2].includes(o.status);
  const mineF = c => ctx.uid() === c.cid ? 'c' : 'p';

  function watch() {
    const st = ctx.store(), u = ctx.uid();
    const set = d => { const first = !Object.keys(seenBy).length; d.forEach(c => { const was = chats[c.id]; chats[c.id] = c;
      // nouveau message de l'autre personne : notification si la conversation n'est pas ouverte
      if (!first && c.by && c.by !== u && (!was || (c.at || 0) > (was.at || 0)) && !(cur && cur.k === c.id && !document.hidden)) note(c); seenBy[c.id] = 1; });
      ctx.onChange(); if (cur) { markRead(); draw(); } };
    st.watch('chats', [['cid', '==', u]], set);
    st.watch('chats', [['pid', '==', u]], set);
  }
  function note(c) {
    const txt = c.last || '💬'; try { navigator.vibrate && navigator.vibrate([100, 50, 100]); } catch (e) {}
    ctx.toast && ctx.toast('💬 ' + txt.slice(0, 80));
    try { if (document.hidden && 'Notification' in window && Notification.permission === 'granted') new Notification('Speed 💬', { body: txt.slice(0, 120), tag: 'chat' + c.id }); } catch (e) {}
  }
  function unread(oid, pid, r) {
    const c = chats[key(oid, pid, r)], u = ctx.uid(); if (!c || !c.by || c.by === u) return false;
    return (c.at || 0) > (c[u === c.cid ? 'rc' : 'rp'] || 0);
  }
  const anyUnread = () => Object.values(chats).some(c => unread(c.oid, c.pid, c.id.endsWith('_r') ? 1 : c.id.endsWith('_c') ? 'c' : 0));

  function markRead() {
    if (!cur) return; const c = chats[cur.k]; if (!c || !unread(c.oid, c.pid, cur.r)) return;
    const f = ctx.uid() === c.cid ? 'rc' : 'rp'; c[f] = Date.now();
    ctx.store().put('chats', cur.k, { [f]: c[f] }, true).catch(() => {});
  }
  const fmt = t => new Date(t || 0).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  function attHtml(m) {
    const { esc, t } = ctx, a = m.att; if (!a) return ''; const d = files[a.fid];
    if (!d && !files['_' + a.fid]) { files['_' + a.fid] = 1; ctx.store().get('chats/' + cur.k + '/f', a.fid).then(x => { if (x) { files[a.fid] = x.data; draw(); } }).catch(() => {}); }
    if (!d) return `<span class="note">…</span>`;
    return a.kind === 'img' ? `<a href="${esc(d)}" target="_blank" rel="noopener"><img class="chimg" src="${esc(d)}" alt="${esc(t('chPhoto'))}"></a>` : `<span class="chaud" data-aud="${esc(a.fid)}"></span>`;   // ancien message vocal : lecteur gardé entre deux affichages
  }
  function draw() {
    if (!box) return;
    const { t, esc } = ctx, u = ctx.uid(), o = ctx.order(cur.o.id) || cur.o, ok = accepted(o, cur.pid, cur.r), c = chats[cur.k] || {}, open = activeO(o);
    const other = mineF(c) === 'c' ? 'p' : 'c', rOther = c['r' + other] || 0, tOther = c['t' + other] || 0;
    box.querySelector('.chatnote').hidden = ok;
    box.querySelector('.chatclosed').hidden = open;
    box.querySelector('.chatf').hidden = !open;
    const ty = box.querySelector('.chatty'); ty.hidden = !(tOther && Date.now() - tOther < 6000);
    const l = box.querySelector('.chatl'), keep = l.scrollTop + l.clientHeight >= l.scrollHeight - 30;
    const h = msgs.length ? msgs.map(m => `<div class="msg ${m.from === u ? 'me' : ''}">${attHtml(m)}${m.loc ? `<a class="chloc" href="https://www.openstreetmap.org/?mlat=${+m.loc.lat}&mlon=${+m.loc.lon}#map=17/${+m.loc.lat}/${+m.loc.lon}" target="_blank" rel="noopener">📍 ${esc(t('chLoc'))}</a>` : ''}${m.txt ? `<span class="chtx" dir="auto">${esc(ok ? m.txt : maskContacts(m.txt))}</span>` : ''}<small>${fmt(m.at)}${m.from === u ? ` <span class="chrd ${rOther >= m.at ? 'on' : ''}">${rOther >= m.at ? '✓✓' : '✓'}</span>` : ''}</small></div>`).join('')
      : `<div class="empty">${esc(t('chatEmpty'))}</div>`;
    if (l.__h === h) return; l.__h = h; l.innerHTML = h; // rien n'a changé (« écrit… », « lu ») : la liste ne clignote pas
    // anciens messages vocaux : le même lecteur est remis à sa place (le recréer à chaque mise à jour empêchait la lecture)
    l.querySelectorAll('[data-aud]').forEach(x => { const id = x.dataset.aud; let au = auds[id]; if (!au) { au = auds[id] = document.createElement('audio'); au.controls = true; au.preload = 'metadata'; au.src = files[id]; } x.replaceWith(au); });
    if (keep) l.scrollTop = l.scrollHeight;
  }
  async function post(m) {
    const o = ctx.order(cur.o.id) || cur.o; if (!activeO(o)) return false;
    const st = ctx.store(), now = Date.now(), u = ctx.uid();
    // les deux écritures partent ensemble : en connexion lente, la conversation est signalée « non lue » sans attendre la première réponse
    const k = cur.k, cid = cur.cid, a1 = st.put('chats/' + k + '/msgs', 'm' + now.toString(36) + Math.random().toString(36).slice(2, 6), { from: u, at: now, txt: '', ...m });
    const a2 = st.put('chats', k, { at: now, last: (m.txt || (m.att ? (m.att.kind === 'img' ? '📷' : '🎤') : m.loc ? '📍' : '')).slice(0, 80), by: u, [u === cid ? 'rc' : 'rp']: now, [u === cid ? 'tc' : 'tp']: 0 }, true);
    a2.catch(e => console.warn('chat', e)); await a1; return true;
  }
  async function send() {
    const inp = box.querySelector('.chatf input:not([type=file])'); let txt = inp.value.trim().slice(0, 500); if (!txt) return;
    const o = ctx.order(cur.o.id) || cur.o; if (!accepted(o, cur.pid, cur.r)) txt = maskContacts(txt);
    inp.value = '';
    try { await post({ txt }); } catch (e) { console.warn(e); inp.value = inp.value ? txt + ' ' + inp.value : txt; ctx.toast && ctx.toast(ctx.t('chFail')); } // rien n'est perdu, même si la personne a continué d'écrire
  }
  async function attach(file, kind) {
    try {
      if (kind !== 'img') return; const data = await shrink(file); if (data.length * .75 > MAXF) { ctx.toast && ctx.toast(ctx.t('chBig')); return; }
      const fid = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), st = ctx.store();
      await st.put('chats/' + cur.k + '/f', fid, { data, mime: data.slice(5, data.indexOf(';')), by: ctx.uid(), at: Date.now() }); files[fid] = data;
      await post({ att: { fid, kind } });
    } catch (e) { console.warn(e); ctx.toast && ctx.toast(ctx.t('chFail')); }
  }
  // (messages vocaux supprimés : plus d'enregistrement ni d'envoi ; les anciens restent lisibles)
  async function shareLoc() {
    const p = ctx.pos ? await ctx.pos() : await new Promise(ok => { if (!navigator.geolocation) return ok(null); navigator.geolocation.getCurrentPosition(x => ok({ lat: x.coords.latitude, lon: x.coords.longitude }), () => ok(null), { enableHighAccuracy: true, timeout: 10000 }); });
    if (!p) { ctx.toast && ctx.toast(ctx.t('chNoLoc')); return; }
    await post({ loc: { lat: Math.round(p.lat * 1e5) / 1e5, lon: Math.round(p.lon * 1e5) / 1e5 } }).catch(() => {});
  }
  function typing() { const now = Date.now(); if (cur && now - lastT > 3000) { lastT = now; const c = chats[cur.k]; if (c) ctx.store().put('chats', cur.k, { [ctx.uid() === c.cid ? 'tc' : 'tp']: now }, true).catch(() => {}); } }
  function close() { if (stop) stop(); stop = null; if (box) box.remove(); box = null; cur = null; msgs = []; Object.values(auds).forEach(x => { try { x.pause(); } catch (e) {} }); auds = {}; ctx.onChange(); }

  // r : 1 = restaurant ↔ livreur, 'c' = client ↔ restaurant ; w = rôle de l'autre personne pour l'appel (c, p, r)
  async function open({ o, pid, name, av, r, w }) {
    close();
    const st = ctx.store(), { t, esc } = ctx, k = key(o.id, pid, r), cid = r === 'c' ? o.cid : r ? o.rid : o.cid;
    cur = { o, pid, k, r: r || 0, cid, w };
    box = document.createElement('div'); box.className = 'chatm'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    box.innerHTML = `<div class="chatin"><div class="chath">${ctx.avImg(av, name)}<div class="chatwho"><b>${esc(name || '')}</b>${o.no ? `<small class="note">${noW()} ${esc(o.no)}</small>` : ''}</div>${ctx.call && w && (!ctx.canCall || ctx.canCall()) ? `<button type="button" class="chcall" data-ch="call" aria-label="${esc(t('cxCall'))}">📞</button>` : ''}<button type="button" class="chatx" aria-label="${esc(t('closeCam'))}">✕</button></div>
      <div class="note chatnote">${esc(t('chatNote'))}</div><div class="chatl" aria-live="polite"></div><div class="chatty note" hidden>${esc(t('chTyping'))}</div><div class="note chatclosed" hidden>🔒 ${esc(t('chClosed'))}</div>
      <form class="chatf"><label class="chb" aria-label="${esc(t('chPhoto'))}">📷<input type="file" accept="image/*" data-chf="img" hidden></label><button type="button" class="chb" data-ch="loc" aria-label="${esc(t('chLoc'))}">📍</button><input maxlength="500" dir="auto" enterkeyhint="send" placeholder="${esc(t('chatPh'))}" aria-label="${esc(t('chatPh'))}" autocomplete="off"><button class="pri">${esc(t('chatSend'))}</button></form></div>`;
    document.body.append(box);
    box.addEventListener('click', e => { if (e.target === box || e.target.closest('.chatx')) close(); const b = e.target.closest('[data-ch]'); if (!b) return;
      if (b.dataset.ch === 'loc') shareLoc(); else if (b.dataset.ch === 'call' && ctx.call) ctx.call(ctx.order(cur.o.id) || cur.o, cur.w, name); });
    box.addEventListener('change', e => { const f = e.target.closest('[data-chf]'); if (f && f.files && f.files[0]) { attach(f.files[0], 'img'); f.value = ''; } });
    box.addEventListener('input', e => { if (e.target.matches('.chatf input:not([type=file])')) typing(); });
    box.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    // toucher « envoyer » ne ferme pas le clavier ; le dernier message reste visible quand le clavier s'ouvre
    ['pointerdown', 'mousedown'].forEach(ev => box.addEventListener(ev, e => { if (e.target.closest('.chatf .pri')) e.preventDefault(); }));
    box.addEventListener('focusin', e => { if (e.target.matches('.chatf input')) setTimeout(() => { const l = box && box.querySelector('.chatl'); if (l) l.scrollTop = l.scrollHeight; }, 350); });
    box.querySelector('form').addEventListener('submit', e => { e.preventDefault(); send(); });
    draw();
    if (!chats[k] && activeO(o)) {
      const d = { oid: o.id, cid, pid, at: 0, last: '', by: '' };
      try { await st.put('chats', k, d); chats[k] = { id: k, ...d }; } catch (e) { console.warn(e); }
    }
    if (!cur || cur.k !== k) return;
    stop = st.watch('chats/' + k + '/msgs', [], d => { msgs = d.sort((a, b) => (a.at || 0) - (b.at || 0)); draw(); markRead(); });
    markRead();
    const i = box.querySelector('.chatf input:not([type=file])'); if (i && activeO(o)) i.focus();
  }
  setInterval(() => { if (cur && box) { const c = chats[cur.k] || {}, ot = c[(mineF(c) === 'c' ? 't' + 'p' : 't' + 'c')] || 0; const ty = box.querySelector('.chatty'); if (ty) ty.hidden = !(ot && Date.now() - ot < 6000); } }, 2000);
  return { watch, open, unread, anyUnread, refresh: () => cur && draw(), close };
}
