// Speed Support — messagerie instantanée interne (Live Chat), côté utilisateur : Speed Go, Driver, Store, Fleet et Pro.
// Temps réel (Firestore) : messages, photos, documents, messages vocaux, « lu », « en train d'écrire », historique, notifications.
// L'assistant automatique répond d'abord aux questions simples ; « التحدث مع موظف الدعم » transmet toute la conversation
// et les informations de la commande à un employé. Hors connexion : les messages partent automatiquement au retour du réseau.
// Données : sup/{id} (conversation), sup/{id}/m (messages), sup/{id}/f (pièces jointes) — chacun ne voit que ses conversations.
import { morph } from './morph.js?v=__V__';
const UI = {
  ar: { ordT: 'الطلب المعني', ordSt: 'الحالة', ordTot: 'المجموع', start: 'اكتب مشكلتك هون، وموظف من فريق Speed رح يرد عليك بهالمحادثة.', sentTeam: 'وصلت رسالتك لفريق الدعم ✓ رح نرد عليك هون بأسرع وقت.', endC: 'إنهاء المحادثة', endQ: 'بدك تنهي هالمحادثة؟ فيك ترجع تكتب بأي وقت.', endedU: 'أنهيت المحادثة.', resolved: 'تم حل المشكلة ✓ إذا لسا في شي، اكتب هون.', more: 'خيارات', old: 'شكاوى سابقة', stx: { bot: 'مع المساعد', wait: 'بانتظار الرد', open: 'جارية', res: 'محلولة', closed: 'منتهية' }, gone: 'ما قدرنا نبعت الرسالة. جرّب مرة تانية.', mine: 'محادثاتي', title: 'دعم Speed', bot: 'المساعد الآلي', wait: 'بانتظار موظف الدعم…', agent: n => `${n} · فريق دعم Speed`, human: 'التحدث مع موظف الدعم', ph: 'اكتب رسالتك…', send: 'إرسال', hist: 'محادثاتي', newC: 'محادثة جديدة', typing: 'موظف الدعم عم يكتب…', read: 'مقروءة', sent: 'أُرسلت', ord: n => `طلب رقم ${n}`, hello: 'أهلين! أنا مساعد Speed 🤖 كيف فيني ساعدك؟ إذا بدك تحكي مع موظف، اضغط «التحدث مع موظف الدعم».', helloO: n => `أهلين! وصلتنا رسالتك عن الطلب رقم ${n}. اكتب شو المشكلة، وموظف من Speed رح يرد عليك هون.`, toHuman: 'تمام، حوّلنا المحادثة لموظف من فريق الدعم مع كل التفاصيل. رح يرد عليك هون بأسرع وقت 🙏', dunno: 'ما قدرت افهم عليك منيح 🙏 عم حوّلك لموظف من فريق الدعم.', closed: 'انتهت المحادثة. اكتب رسالة لتفتحها من جديد.', photo: '📷 صورة', doc: '📄 ملف', voice: '🎤 رسالة صوتية', rec: 'جارٍ التسجيل… اضغط للإرسال', big: 'الملف كبير جداً (الحد 650 كيلوبايت).', micNo: 'ما في إذن للميكروفون.', none: 'ما في محادثات بعد.', newMsg: 'رسالة جديدة من دعم Speed', back: 'رجوع', offline: 'غير متصل: رح تنبعت رسالتك لما يرجع الانترنت.', att: 'إرفاق', you: 'أنت', team: 'فريق دعم Speed' },
  en: { ordT: 'Order concerned', ordSt: 'Status', ordTot: 'Total', start: 'Describe your problem here; a Speed agent will answer in this conversation.', sentTeam: 'Your message reached the support team ✓ We will answer here very soon.', endC: 'End conversation', endQ: 'End this conversation? You can write again at any time.', endedU: 'You ended the conversation.', resolved: 'Problem solved ✓ If anything is left, write here.', more: 'Options', old: 'Previous complaints', stx: { bot: 'with assistant', wait: 'awaiting reply', open: 'ongoing', res: 'resolved', closed: 'closed' }, gone: 'The message could not be sent. Please try again.', mine: 'My conversations', title: 'Speed Support', bot: 'Automatic assistant', wait: 'Waiting for a support agent…', agent: n => `${n} · Speed Support team`, human: 'Talk to a support agent', ph: 'Type your message…', send: 'Send', hist: 'My conversations', newC: 'New conversation', typing: 'The support agent is typing…', read: 'Read', sent: 'Sent', ord: n => `Order #${n}`, hello: 'Hi! I am the Speed assistant 🤖 How can I help? To talk to a person, tap “Talk to a support agent”.', helloO: n => `Hi! We received your message about order #${n}. Tell us the problem and a Speed agent will answer here.`, toHuman: 'OK, the conversation and all details were passed to a support agent. They will answer here very soon 🙏', dunno: 'Sorry, I did not understand 🙏 I am passing you to a support agent.', closed: 'This conversation is closed. Write a message to reopen it.', photo: '📷 Photo', doc: '📄 File', voice: '🎤 Voice message', rec: 'Recording… tap to send', big: 'File too large (650 KB max).', micNo: 'No microphone permission.', none: 'No conversation yet.', newMsg: 'New message from Speed Support', back: 'Back', offline: 'Offline: your message will be sent when the connection is back.', att: 'Attach', you: 'You', team: 'Speed Support team' },
  fr: { ordT: 'Commande concernée', ordSt: 'État', ordTot: 'Total', start: 'Décrivez votre problème ici : un employé Speed vous répond dans cette conversation.', sentTeam: 'Votre message est arrivé à l’équipe du support ✓ Nous vous répondons ici très vite.', endC: 'Terminer la conversation', endQ: 'Terminer cette conversation ? Vous pourrez écrire à nouveau à tout moment.', endedU: 'Vous avez terminé la conversation.', resolved: 'Problème réglé ✓ S’il reste quelque chose, écrivez ici.', more: 'Options', old: 'Réclamations précédentes', stx: { bot: 'avec l’assistant', wait: 'en attente de réponse', open: 'en cours', res: 'réglée', closed: 'terminée' }, gone: 'Le message n’a pas pu partir. Réessayez.', mine: 'Mes conversations', title: 'Speed Support', bot: 'Assistant automatique', wait: 'En attente d’un employé…', agent: n => `${n} · Équipe Speed Support`, human: 'Parler à un employé du support', ph: 'Écrivez votre message…', send: 'Envoyer', hist: 'Mes conversations', newC: 'Nouvelle conversation', typing: 'L’employé écrit…', read: 'Lu', sent: 'Envoyé', ord: n => `Commande n° ${n}`, hello: 'Bonjour ! Je suis l’assistant Speed 🤖 Comment puis-je vous aider ? Pour parler à une personne, touchez « Parler à un employé du support ».', helloO: n => `Bonjour ! Nous avons reçu votre message sur la commande n° ${n}. Décrivez le problème, un employé Speed vous répond ici.`, toHuman: 'C’est noté : la conversation et tous les détails ont été transmis à un employé. Il vous répond ici très vite 🙏', dunno: 'Je n’ai pas bien compris 🙏 Je vous passe un employé du support.', closed: 'Conversation terminée. Écrivez un message pour la rouvrir.', photo: '📷 Photo', doc: '📄 Fichier', voice: '🎤 Message vocal', rec: 'Enregistrement… touchez pour envoyer', big: 'Fichier trop lourd (650 Ko au maximum).', micNo: 'Micro non autorisé.', none: 'Aucune conversation.', newMsg: 'Nouveau message de Speed Support', back: 'Retour', offline: 'Hors connexion : le message partira au retour du réseau.', att: 'Joindre', you: 'Vous', team: 'Équipe Speed Support' } };
const esc0 = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// nom de l'agent : jamais une adresse e-mail (anciennes données comprises) ; sinon « فريق دعم Speed »
const safeName = n => { n = String(n || '').trim(); return !n || /@|https?:|www\./i.test(n) ? '' : n.slice(0, 40); };
const nid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const MAXF = 650 * 1024;
// WebP quand le téléphone sait l'écrire : photos ≈ 30 % plus légères (stockage et transfert)
let webp_; const WEBP = () => webp_ ?? (webp_ = (() => { try { const c = document.createElement('canvas'); c.width = c.height = 1; return c.toDataURL('image/webp').startsWith('data:image/webp'); } catch (e) { return false; } })());

// photo : réduite à 1280 px, JPEG ; garantit moins de 650 Ko
export async function shrinkImage(file, max = 1280) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
    let w = img.naturalWidth, h = img.naturalHeight, q = .72; const k = Math.min(1, max / Math.max(w, h)); w = Math.round(w * k); h = Math.round(h * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h);
    const ty = WEBP() ? 'image/webp' : 'image/jpeg'; let d = c.toDataURL(ty, q); while (d.length * .75 > MAXF && q > .35) { q -= .12; d = c.toDataURL(ty, q); }
    return d;
  } finally { URL.revokeObjectURL(url); }
}
const readData = f => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r.readAsDataURL(f); });

export function initLiveChat(ctx) {
  // ctx : { store(), uid(), lang(), role(), name(), app(), answer(q) → { txt, human } | null, onUnread(n), toast(msg), push(id),
  //         order(oid) → { no, svc, st, when, total, what } | null (en-tête de la commande), legacy() → anciennes réclamations }
  // Règles : rien n'est enregistré ni notifié tant que l'utilisateur n'a pas écrit ; une seule conversation ouverte par commande.
  const L = () => (UI[ctx.lang()] ? ctx.lang() : 'ar'), U = k => UI[L()][k], esc = esc0;
  let convs = [], stopC = null, cur = null, msgs = [], stopM = null, view = 'chat', files = {}, auds = {}, rec = null, lastTyping = 0, unread = 0, seenCA = {}, menu = false;
  let ready = false, waiters = [], q = Promise.resolve(), opening = false;
  const st = () => ctx.store();
  const conv = () => cur && cur.id ? (convs.find(c => c.id === cur.id) || cur.doc || null) : null;
  const live = c => c && c.st !== 'closed';

  // ----- conversations de l'utilisateur (une seule écoute, légère : pas les messages) -----
  function watch() {
    if (stopC || !st() || !ctx.uid()) return;
    stopC = st().watch('sup', [['uid', '==', ctx.uid()]], d => {
      convs = (d || []).sort((a, b) => (b.upd || b.at || 0) - (a.upd || a.at || 0));
      // nouveaux messages de l'équipe : notification si la conversation n'est pas ouverte à l'écran
      let n = 0; convs.forEach(c => { const u = Math.max(0, (c.cA || 0) - (c.rU || 0)); n += u; const was = seenCA[c.id]; seenCA[c.id] = c.cA || 0;
        if (was != null && (c.cA || 0) > was && !(isOpen() && cur && cur.id === c.id && !document.hidden)) alertNew(c); });
      unread = n; ctx.onUnread && ctx.onUnread(n);
      if (!ready) { ready = true; waiters.splice(0).forEach(f => f()); }
      if (isOpen()) { if (cur && cur.id) markRead(); draw(); }
    });
  }
  // la liste des conversations doit être chargée avant de choisir entre reprendre et commencer (sinon : doublons)
  const whenReady = () => ready ? Promise.resolve() : new Promise(r => { waiters.push(r); setTimeout(r, 5000); });
  function alertNew(c) {
    const t = (c.last && c.last.txt) || U('newMsg');
    try { navigator.vibrate && navigator.vibrate([120, 60, 120]); } catch (e) {}
    ctx.toast && ctx.toast('💬 ' + U('title') + ' : ' + t.slice(0, 80));
    try { if (document.hidden && 'Notification' in window && Notification.permission === 'granted') { if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.ready.then(r => r.showNotification(U('newMsg'), { body: t.slice(0, 120), tag: 'sup' + c.id, icon: 'icons/icon-192.png' })).catch(() => {}); else new Notification(U('newMsg'), { body: t.slice(0, 120), tag: 'sup' + c.id }); } } catch (e) {}
    if (ctx.nativeAlert) ctx.nativeAlert(U('newMsg'), t.slice(0, 120));
  }
  const isOpen = () => !!document.getElementById('lchat');

  // ----- ouvrir : depuis une commande (numéro et infos joints automatiquement), le bouton d'aide ou l'historique -----
  // Ouvrir n'écrit RIEN : la conversation n'existe dans la base qu'au premier message de l'utilisateur.
  async function open(o = {}) {
    if (opening) return; opening = true;
    try {
      watch(); draft(o); view = 'chat'; menu = false; draw(); // affichage immédiat, même avant le chargement
      await whenReady();
      let ex = null;
      if (o.id) ex = convs.find(c => c.id === o.id) || null;
      else if (o.oid) ex = convs.find(c => c.oid === o.oid && live(c)) || null; // reprendre la conversation ouverte de cette commande
      else ex = convs.find(c => !c.oid && live(c)) || null;
      if (ex) { cur = { id: ex.id, human: !!o.human, transcript: o.transcript || [] }; listen(); }
      draw();
      if (o.text) await send(o.text);
      setTimeout(() => { const i = document.getElementById('lcin'); if (i) i.focus(); }, 50);
    } finally { opening = false; }
  }
  function draft(o) { if (stopM) { stopM(); stopM = null; } msgs = []; cur = { id: null, oid: o.oid || '', ono: o.ono || '', human: !!o.human || !!o.oid, transcript: o.transcript || [] }; }
  // création au premier message : la conversation part avec ce message (jamais vide), en attente d'un employé si besoin
  async function create(first) {
    const tr = cur.transcript || [], now = Date.now(), stt = cur.human ? 'wait' : 'bot';
    // identifiant fixe par commande : deux appuis ou deux téléphones ne créent pas deux conversations
    const n = cur.oid ? convs.filter(c => c.oid === cur.oid).length : 0;
    const id = cur.oid ? ('so' + String(cur.oid).replace(/[^\w-]/g, '').slice(0, 60) + '_' + n + '_' + String(ctx.uid()).slice(0, 8)) : nid('s');
    const c = { uid: ctx.uid(), role: ctx.role(), name: ctx.name() || '', oid: cur.oid || '', ono: cur.ono || '', st: stt, at: now, upd: now, last: { txt: first, by: 'u', at: now }, cU: 1, cA: 0, rU: 0, rA: 0, tU: 0, pri: cur.oid ? 'h' : 'n', app: ctx.app() };
    try { await st().put('sup', id, c); }
    catch (e) { const ex = await st().get('sup', id).catch(() => null); if (!ex || ex.uid !== ctx.uid()) throw e; cur = { id, doc: ex }; listen(); return false; }
    cur = { id, doc: { id, ...c } }; listen();
    // accueil de l'assistant et, si l'on vient de l'aide, l'échange avec l'assistant (pour l'employé), juste avant le message
    await addMsg({ by: 'bot', txt: stt === 'wait' ? U('start') : U('hello'), at: now - 3 });
    for (const [i, m] of tr.slice(-8).entries()) await addMsg({ by: m.me ? 'u' : 'bot', txt: String(m.t || '').slice(0, 2000), q: 1, at: now - 2 + i / 100 });
    return true;
  }
  function listen() {
    if (stopM) { stopM(); stopM = null; } msgs = [];
    if (!cur || !cur.id) return;
    const id = cur.id;
    stopM = st().watch('sup/' + id + '/m', [], d => { if (!cur || cur.id !== id) return; msgs = (d || []).sort((a, b) => (a.at || 0) - (b.at || 0)); markRead(); draw(); }, 500);
  }
  async function addMsg(m) { m = { at: Date.now(), txt: '', ...m }; m.at = Math.round(m.at); msgs.push({ id: 'tmp', ...m }); draw(); await st().put('sup/' + cur.id + '/m', nid('m'), m); return m; }
  async function bumpConv(extra) { await st().put('sup', cur.id, { upd: Date.now(), ...extra }, true); }
  function markRead() { const c = conv(); if (!c || !isOpen()) return; if ((c.rU || 0) < (c.cA || 0) || !c.rUt || (c.last && c.last.by === 'a' && c.last.at > (c.rUt || 0))) st().put('sup', c.id, { rU: c.cA || 0, rUt: Date.now() }, true).catch(() => {}); }

  // ----- envoyer (un envoi à la fois : un double appui ne crée pas deux conversations) -----
  let pend = [];
  function send(txt, att) {
    const w = String(txt || '').trim() && cur && cur.id ? { id: 'tmp', by: 'u', txt: String(txt).trim().slice(0, 2000), at: Date.now(), c: cur.id } : null;
    if (w) { pend.push(w); draw(); }
    const p = q.then(() => { pend = pend.filter(x => x !== w); return doSend(txt, att); }).catch(e => { console.warn(e); ctx.toast && ctx.toast(U('gone')); }); q = p; return p; }
  async function doSend(txt, att) {
    txt = String(txt || '').trim().slice(0, 2000); if ((!txt && !att) || !cur) return;
    const label = txt || (att ? U(att.kind === 'img' ? 'photo' : att.kind === 'voice' ? 'voice' : 'doc') : '');
    let fresh = false;
    if (!cur.id) fresh = await create(label);
    let c = conv() || {}; const st0 = c.st;
    // conversation terminée ou réglée : le message la rouvre (en attente d'un employé)
    if (!fresh && (c.st === 'closed' || c.st === 'res')) { await bumpConv({ st: 'wait' }).catch(() => bumpConv({})); c = { ...c, st: 'wait' }; }
    // « parler à un employé » demandé sur une conversation avec l'assistant
    if (!fresh && cur.human && c.st === 'bot') { await bumpConv({ st: 'wait' }); c = { ...c, st: 'wait' }; }
    const m = await addMsg({ by: 'u', txt, ...(att ? { att } : {}) });
    if (!fresh) { const cU = Math.max(c.cU || 0, cur.cU || 0) + 1; cur.cU = cU; await bumpConv({ last: { txt: label, by: 'u', at: m.at }, cU, tU: 0 }); } else cur.cU = 1;
    const isBot = (c.st || 'bot') === 'bot';
    if (!isBot) { if (fresh || st0 !== c.st) await addMsg({ by: 'sys', txt: U('sentTeam') }).catch(() => {}); if (ctx.push) ctx.push(cur.id); }
    // l'assistant automatique répond tant qu'aucun employé n'a été demandé
    if (isBot && txt) {
      const r = ctx.answer ? ctx.answer(txt) : null;
      if (r && r.human) await toHuman();
      else if (r) await addMsg({ by: 'bot', txt: r.txt });
      // pas compris : transfert automatique à un employé (avec toute la conversation)
      else { await addMsg({ by: 'bot', txt: U('dunno') }); await toHuman(); }
    }
  }
  async function toHuman() {
    if (!cur.id) { cur.human = true; draw(); return; } // rien n'est envoyé tant que l'utilisateur n'a pas écrit
    const c = conv() || {}; if (c.st !== 'bot') return;
    await bumpConv({ st: 'wait', last: { txt: U('toHuman'), by: 'u', at: Date.now() } }); await addMsg({ by: 'sys', txt: U('toHuman') }); if (ctx.push) ctx.push(cur.id);
  }
  // terminer la conversation (l'utilisateur) : elle reste dans l'historique et se rouvre s'il écrit de nouveau
  async function end() {
    const c = conv(); if (!c || !live(c)) { closeUI(); return; }
    if (!confirm(U('endQ'))) return;
    try { await bumpConv({ st: 'closed' }); await addMsg({ by: 'sys', txt: U('endedU') }); } catch (e) { console.warn(e); }
    closeUI();
  }
  async function attach(file, kind) {
    if (!file) return;
    try {
      let data, mime = file.type || 'application/octet-stream';
      if (kind === 'img' && /^image\//.test(mime)) { data = await shrinkImage(file); mime = data.slice(5, data.indexOf(';')); }
      else { if (file.size > MAXF) { ctx.toast && ctx.toast(U('big')); return; } data = await readData(file); }
      const k = kind === 'img' ? 'img' : kind === 'voice' ? 'voice' : 'doc', fid = nid('f'), name = String(file.name || kind).slice(0, 80);
      // la pièce jointe part avec la conversation : créée au besoin par ce premier envoi
      q = q.then(async () => { if (!cur.id) await create(U(k === 'img' ? 'photo' : k === 'voice' ? 'voice' : 'doc'));
        await st().put('sup/' + cur.id + '/f', fid, { data, mime, name, size: Math.round(data.length * .75), by: 'u', at: Date.now() }); files[fid] = data; })
        .catch(e => { console.warn(e); ctx.toast && ctx.toast(U('gone')); });
      await q; if (!files[fid]) return;
      await send('', { fid, kind: k, name: String(file.name || '').slice(0, 80), size: file.size || 0, dur: file.dur || 0 });
    } catch (e) { console.warn(e); ctx.toast && ctx.toast(String(e.message || e)); }
  }
  // (messages vocaux supprimés : plus d'enregistrement ni d'envoi ; les anciens restent lisibles)
  function typing() { const now = Date.now(); if (cur && cur.id && now - lastTyping > 3000) { lastTyping = now; st().put('sup', cur.id, { tU: now }, true).catch(() => {}); } }
  function closeUI() { const o = document.getElementById('lchat'); if (o) o.remove(); if (stopM) { stopM(); stopM = null; } cur = null; menu = false; document.documentElement.classList.remove('lcopen'); }

  // ----- affichage -----
  const loc = () => L() === 'ar' ? 'ar-SY' : L();
  const fmt = t => new Date(t).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' });
  const day = t => new Date(t).toLocaleDateString(loc(), { day: 'numeric', month: 'long' });
  function attHtml(m) {
    const a = m.att; if (!a) return ''; const d = files[a.fid];
    if (!d && a.fid && cur && cur.id && !files['_' + a.fid]) { files['_' + a.fid] = 1; st().get('sup/' + cur.id + '/f', a.fid).then(x => { if (x) { files[a.fid] = x.data; draw(); } }).catch(() => {}); }
    if (a.kind === 'img') return d ? `<a href="${esc(d)}" target="_blank" rel="noopener"><img class="lcimg" src="${esc(d)}" alt="${esc(U('photo'))}" loading="lazy"></a>` : `<div class="lcload">${esc(U('photo'))}…</div>`;
    if (a.kind === 'voice') return d ? `<span data-aud="${esc(a.fid)}"></span>` : `<div class="lcload">${esc(U('voice'))}…</div>`;
    return d ? `<a class="lcdoc" href="${esc(d)}" download="${esc(a.name || 'speed')}">📄 ${esc(a.name || U('doc'))}</a>` : `<div class="lcload">${esc(U('doc'))}…</div>`;
  }
  const colon = () => L() === 'fr' ? ' : ' : ': ';
  function ordHtml(oid, ono) {
    if (!oid) return ''; const o = ctx.order ? ctx.order(oid) : null;
    return `<div class="lcord"><span class="lcoi">🧾</span><div><b>${esc(U('ord')(o && o.no || ono || ''))}</b>${o ? `<small>${esc([o.svc, o.what].filter(Boolean).join(' · '))}</small><small>${o.st ? esc(U('ordSt')) + colon() + '<b>' + esc(o.st) + '</b>' : ''}${o.total ? ' · ' + esc(U('ordTot')) + colon() + esc(o.total) : ''}${o.when ? ' · ' + esc(o.when) : ''}</small>` : ''}</div></div>`;
  }
  const grow = i => { if (!i) return; i.style.height = 'auto'; i.style.height = Math.min(120, i.scrollHeight) + 'px'; };
  function draw() {
    if (!cur && view !== 'list') return;
    let o = document.getElementById('lchat');
    if (!o) { o = document.createElement('div'); o.id = 'lchat'; o.className = 'lchat'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); document.body.appendChild(o); document.documentElement.classList.add('lcopen'); }
    o.dir = L() === 'ar' ? 'rtl' : 'ltr'; o.setAttribute('aria-label', U('title'));
    if (view === 'list') {
      const old = (ctx.legacy && ctx.legacy()) || [];
      o.innerHTML = `<div class="lchead"><button type="button" class="lcx" data-lc="close" aria-label="${esc(U('back'))}">←</button><b class="lcti">${esc(U('mine'))}</b><button type="button" class="lcnew" data-lc="new">＋ ${esc(U('newC'))}</button></div>
        <div class="lclist">${convs.length ? convs.map(c => { const n = Math.max(0, (c.cA || 0) - (c.rU || 0)); return `<button type="button" class="lcitem" data-lc="pick" data-id="${esc(c.id)}"><b>${c.ono ? esc(U('ord')(c.ono)) : esc(U('title'))}</b><span class="lcst ${esc(c.st)}">${esc((U('stx') || {})[c.st] || '')}</span><span class="note">${esc(((c.last || {}).txt || '').slice(0, 70))}</span><small>${esc(new Date(c.upd || c.at).toLocaleString(loc()))}</small>${n ? `<i class="lcbadge">${n}</i>` : ''}</button>`; }).join('') : `<p class="note">${esc(U('none'))}</p>`}
        ${old.length ? `<h4 class="lcoldh">${esc(U('old'))}</h4>${old.map(k => `<details class="lcitem lcold"><summary><b>${esc(((k.msgs || [])[0] || {}).txt || '').slice(0, 60)}</b><small>${esc(new Date(k.upd || k.at).toLocaleString(loc()))}</small></summary>${(k.msgs || []).map(m => `<div class="lcm ${m.by === 'a' ? 'a' : 'me'}"><p>${esc(m.txt)}</p><small class="lct">${esc(new Date(m.at).toLocaleString(loc()))}</small></div>`).join('')}</details>`).join('')}` : ''}</div>`;
      return;
    }
    const c = conv() || { st: cur.human ? 'wait' : 'bot', oid: cur.oid, ono: cur.ono }, ag = safeName(c.aname), now = Date.now();
    const status = !cur.id ? (cur.oid || cur.human ? '' : U('bot')) : c.st === 'open' && ag ? U('agent')(ag) : c.st === 'wait' || c.st === 'open' ? U('wait') : c.st === 'bot' ? U('bot') : (U('stx') || {})[c.st] || '';
    const greet = !cur.id ? [{ by: 'bot', txt: cur.oid ? U('start') : cur.human ? U('start') : U('hello'), at: now }] : [];
    const list = [...greet, ...msgs, ...pend.filter(x => x.c === cur.id)], rAt = c.rAt || 0;
    const keep = (document.getElementById('lcin') || {}).value || '';
    let lastDay = '';
    const bubbles = list.map(m => { const d = day(m.at), sep = d !== lastDay ? `<div class="lcday">${esc(d)}</div>` : ''; lastDay = d;
      return sep + (m.by === 'sys' ? `<div class="lcsys">${esc(m.txt)}</div>` : `<div class="lcm ${m.by === 'u' ? 'me' : m.by}">${m.by === 'a' ? `<small class="lcwho">${safeName(m.aname) ? esc(safeName(m.aname)) + ' · ' : ''}${esc(U('team'))}</small>` : m.by === 'bot' ? `<small class="lcwho">🤖 ${esc(U('bot'))}</small>` : ''}${attHtml(m)}${m.txt ? `<p dir="auto">${esc(m.txt)}</p>` : ''}<small class="lct">${esc(fmt(m.at))}${m.by === 'u' && m.id !== 'tmp' ? ` <span class="lcrd ${rAt >= m.at ? 'on' : ''}" title="${esc(rAt >= m.at ? U('read') : U('sent'))}">${rAt >= m.at ? '✓✓' : '✓'}</span>` : m.by === 'u' ? ' <span class="lcrd">🕓</span>' : ''}</small></div>`); }).join('');
    const box0 = document.getElementById('lcmsgs'), bot = !box0 || box0.dataset.c !== (cur.id || '') || box0.scrollTop + box0.clientHeight >= box0.scrollHeight - 40, top0 = box0 ? box0.scrollTop : 0;
    // le champ de saisie n'est jamais recréé pendant la frappe (curseur, clavier et mot en cours conservés)
    morph(o, `<div class="lchead"><button type="button" class="lcx" data-lc="close" aria-label="${esc(U('back'))}">←</button>
      <div class="lcav" aria-hidden="true">S</div><div class="lcti"><b>${esc(U('title'))}</b><small>${esc(status)}</small></div>
      ${cur.id && c.asg && ctx.canCall && ctx.canCall() ? `<button type="button" class="lch" data-lc="call" aria-label="📞">📞</button>` : ''}<button type="button" class="lch" data-lc="hist" aria-label="${esc(U('mine'))}">☰</button>${cur.id && live(c) ? `<button type="button" class="lch" data-lc="menu" aria-label="${esc(U('more'))}" aria-expanded="${menu}">⋮</button>` : ''}
      ${menu ? `<div class="lcmenu" role="menu"><button type="button" role="menuitem" data-lc="end">✕ ${esc(U('endC'))}</button></div>` : ''}</div>
      ${ordHtml(c.oid || cur.oid, c.ono || cur.ono)}
      ${c.st === 'bot' && !cur.human ? `<button type="button" class="lchuman" data-lc="human">🙋 ${esc(U('human'))}</button>` : ''}
      <div class="lcmsgs" id="lcmsgs" data-c="${esc(cur.id || '')}" aria-live="polite">${bubbles}
      ${c.tA && now - c.tA < 6000 ? `<div class="lctyping"><i></i><i></i><i></i> ${esc(U('typing'))}</div>` : ''}${c.st === 'res' ? `<div class="lcsys">${esc(U('resolved'))}</div>` : c.st === 'closed' && cur.id ? `<div class="lcsys">${esc(U('closed'))}</div>` : ''}</div>
      ${navigator.onLine === false ? `<div class="lcoff">${esc(U('offline'))}</div>` : ''}
      <div class="lcfoot"><label class="lcbtn" aria-label="${esc(U('photo'))}">📷<input type="file" accept="image/*" data-lcf="img" hidden></label><label class="lcbtn" aria-label="${esc(U('doc'))}">📎<input type="file" accept="application/pdf,image/*,.doc,.docx,.txt" data-lcf="doc" hidden></label>
      <textarea id="lcin" rows="1" dir="auto" enterkeyhint="send" maxlength="2000" placeholder="${esc(U('ph'))}">${esc(keep)}</textarea><button type="button" class="pri lcsend" data-lc="send" aria-label="${esc(U('send'))}">➤</button></div>`);
    // on suit la conversation, sauf si la personne relit des messages plus haut
    const box = document.getElementById('lcmsgs'); if (box) box.scrollTop = bot ? box.scrollHeight : top0;
    // anciens messages vocaux : même lecteur conservé d'un affichage à l'autre (sinon la lecture s'interrompt)
    if (box) box.querySelectorAll('[data-aud]').forEach(x => { const id = x.dataset.aud; let au = auds[id]; if (!au) { au = auds[id] = document.createElement('audio'); au.controls = true; au.preload = 'metadata'; au.src = files[id]; } x.replaceWith(au); });
    if (keep) grow(document.getElementById('lcin'));
  }

  document.addEventListener('click', async e => {
    const b = e.target.closest('#lchat [data-lc]'); if (!b) { if (menu && !e.target.closest('#lchat .lcmenu')) { menu = false; if (isOpen()) draw(); } return; }
    const k = b.dataset.lc;
    if (k === 'close') { if (view === 'list' && cur) { view = 'chat'; draw(); return; } closeUI(); view = 'chat'; return; }
    if (k === 'hist') { view = 'list'; menu = false; draw(); return; }
    if (k === 'menu') { menu = !menu; draw(); return; }
    if (k === 'call') { if (ctx.call && cur && cur.id) ctx.call(cur.id); return; }
    if (k === 'end') { menu = false; await end(); return; }
    if (k === 'new') { draft({}); view = 'chat'; draw(); return; }
    if (k === 'pick') { if (stopM) { stopM(); stopM = null; } cur = { id: b.dataset.id }; view = 'chat'; listen(); draw(); return; }
    if (k === 'human') { b.disabled = true; cur.human = true; await toHuman(); draw(); return; }
    if (k === 'send') { const i = document.getElementById('lcin'), v = i ? i.value : ''; if (!v.trim()) return; if (i) { i.value = ''; grow(i); } await send(v); return; }
  });
  // toucher « envoyer » ne ferme pas le clavier
  document.addEventListener('pointerdown', e => { if (e.target.closest('#lchat .lcsend') && document.activeElement && document.activeElement.id === 'lcin') e.preventDefault(); });
  document.addEventListener('mousedown', e => { if (e.target.closest('#lchat .lcsend')) e.preventDefault(); });
  document.addEventListener('keydown', e => { if (e.target.id === 'lcin' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); const v = e.target.value; if (!v.trim()) return; e.target.value = ''; grow(e.target); send(v); }
    if (e.key === 'Escape' && isOpen()) { if (menu) { menu = false; draw(); } else closeUI(); } });
  document.addEventListener('input', e => { if (e.target.id === 'lcin') { typing(); grow(e.target); } });
  document.addEventListener('change', e => { const f = e.target.closest('#lchat [data-lcf]'); if (f && f.files && f.files[0]) { attach(f.files[0], f.dataset.lcf); f.value = ''; } });
  window.addEventListener('online', () => { if (isOpen()) draw(); }); window.addEventListener('offline', () => { if (isOpen()) draw(); });
  setInterval(() => { if (isOpen() && cur && cur.id) { const c = conv(); if (c && c.tA && Date.now() - c.tA < 7000) draw(); } }, 2500);
  return { open, watch, unread: () => unread, convs: () => convs, close: closeUI, unreadFor: oid => convs.filter(c => c.oid === oid).reduce((a, c) => a + Math.max(0, (c.cA || 0) - (c.rU || 0)), 0) };
}
