// Sécurité des comptes (Speed Go, Driver, Store, Fleet, Pro) : confirmation de l'e-mail à l'inscription
// et « mot de passe oublié », par code à 6 chiffres envoyé depuis noreply@speedsweida.com (« Speed Security »).
// Toute la vérification est faite par le service « speed-security » : l'appli n'a jamais le code attendu.
// Les comptes existants ne sont pas concernés ; les comptes « téléphone » n'ont pas d'e-mail.
import { SEC_URL } from './config.js?v=__V__';
const TELDOM = '@tel.speed-sy.app';
const L = {
  fr: { vT: 'Confirmez votre adresse e-mail', vS: e => `Nous avons envoyé un code à 6 chiffres à ${e}. Il est valable 5 minutes.`, code: 'Code à 6 chiffres', vGo: 'Confirmer', resend: 'Renvoyer le code', resendIn: s => `Renvoyer le code (${s} s)`, sent: 'Nouveau code envoyé.', out: 'Se déconnecter', spam: 'Rien reçu ? Regardez dans les courriers indésirables.',
    fT: 'Mot de passe oublié', fS: 'Indiquez l’adresse e-mail de votre compte : nous vous enverrons un code à 6 chiffres.', email: 'Adresse e-mail', fGo: 'Envoyer le code', f2S: 'Si un compte existe pour cette adresse, un code à 6 chiffres vient d’y être envoyé (valable 5 minutes).', pw: 'Nouveau mot de passe (6 caractères minimum)', pw2: 'Confirmer le nouveau mot de passe', f2Go: 'Changer le mot de passe', back: 'Retour à la connexion',
    dT: 'Mot de passe modifié ✅', dS: 'Vous pouvez maintenant vous connecter avec votre nouveau mot de passe. Un e-mail de confirmation vous a été envoyé.', dGo: 'Se connecter', eCode: 'Entrez les 6 chiffres du code.', eEm: 'Adresse e-mail invalide.', ePw: 'Mot de passe trop court (6 caractères minimum).', ePw2: 'Les deux mots de passe sont différents.', eNet: 'Connexion impossible, réessayez.', eTel: 'La récupération par e-mail concerne les comptes créés avec une adresse e-mail. Pour un compte par numéro de téléphone, contactez l’assistance Speed.', eOff: 'Service momentanément indisponible, réessayez plus tard.', demo: c => `Mode démo : votre code est ${c}` },
  ar: { vT: 'تأكيد بريدك الإلكتروني', vS: e => `أرسلنا رمزاً من 6 أرقام إلى ${e}. الرمز صالح لمدة 5 دقائق.`, code: 'الرمز المكوّن من 6 أرقام', vGo: 'تأكيد', resend: 'إعادة إرسال الرمز', resendIn: s => `إعادة إرسال الرمز (${s} ث)`, sent: 'تم إرسال رمز جديد.', out: 'تسجيل الخروج', spam: 'لم يصلك شيء؟ تحقّق من مجلد الرسائل غير المرغوب فيها.',
    fT: 'نسيت كلمة المرور؟', fS: 'أدخل البريد الإلكتروني لحسابك وسنرسل إليك رمزاً من 6 أرقام.', email: 'البريد الإلكتروني', fGo: 'إرسال الرمز', f2S: 'إذا كان هناك حساب بهذا البريد، فقد أُرسل إليه الآن رمز من 6 أرقام (صالح لمدة 5 دقائق).', pw: 'كلمة المرور الجديدة (6 أحرف على الأقل)', pw2: 'تأكيد كلمة المرور الجديدة', f2Go: 'تغيير كلمة المرور', back: 'العودة إلى تسجيل الدخول',
    dT: 'تم تغيير كلمة المرور ✅', dS: 'يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة. أرسلنا إليك رسالة تأكيد.', dGo: 'تسجيل الدخول', eCode: 'أدخل الأرقام الستة للرمز.', eEm: 'بريد إلكتروني غير صحيح.', ePw: 'كلمة المرور قصيرة جداً (6 أحرف على الأقل).', ePw2: 'كلمتا المرور غير متطابقتين.', eNet: 'تعذّر الاتصال، أعد المحاولة.', eTel: 'الاستعادة عبر البريد خاصة بالحسابات المسجّلة ببريد إلكتروني. لحساب برقم الهاتف تواصل مع دعم Speed.', eOff: 'الخدمة غير متاحة حالياً، أعد المحاولة لاحقاً.', demo: c => `وضع التجربة: رمزك هو ${c}` },
  en: { vT: 'Confirm your e-mail address', vS: e => `We sent a 6-digit code to ${e}. It is valid for 5 minutes.`, code: '6-digit code', vGo: 'Confirm', resend: 'Resend code', resendIn: s => `Resend code (${s} s)`, sent: 'New code sent.', out: 'Sign out', spam: 'Nothing received? Check your spam folder.',
    fT: 'Forgot password', fS: 'Enter your account e-mail address: we will send you a 6-digit code.', email: 'E-mail address', fGo: 'Send code', f2S: 'If an account exists for this address, a 6-digit code has just been sent to it (valid for 5 minutes).', pw: 'New password (at least 6 characters)', pw2: 'Confirm new password', f2Go: 'Change password', back: 'Back to sign in',
    dT: 'Password changed ✅', dS: 'You can now sign in with your new password. A confirmation e-mail has been sent.', dGo: 'Sign in', eCode: 'Enter the 6 digits of the code.', eEm: 'Invalid e-mail address.', ePw: 'Password too short (at least 6 characters).', ePw2: 'The two passwords differ.', eNet: 'Connection failed, try again.', eTel: 'E-mail recovery is for accounts created with an e-mail address. For a phone-number account, contact Speed support.', eOff: 'Service temporarily unavailable, try again later.', demo: c => `Demo mode: your code is ${c}` } };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const EMRX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const lsg = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, lss = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };
const ssg = k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, sss = (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch (e) {} };
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');

let ST = null, LANG = () => 'ar', V = {}, timer = null;
const T = k => (L[LANG()] || L.ar)[k] || L.fr[k];

// ---------- appels au service (ou simulation en mode démo) ----------
async function api(path, body, auth) {
  if (ST.mode === 'demo') return demoApi(path, body);
  const h = { 'Content-Type': 'application/json' }; if (auth) h.Authorization = 'Bearer ' + await ST.token();
  try { const r = await fetch(SEC_URL + path, { method: 'POST', headers: h, body: JSON.stringify(body || {}) }); const j = await r.json().catch(() => ({})); return { s: r.status, ...j }; }
  catch (e) { return { s: 0, ok: false, err: T('eNet') }; }
}
async function health() {
  if (ST.mode === 'demo') return lsg('osgo-demo-sec') === '1';
  try { const j = await (await fetch(SEC_URL + '/health', { cache: 'no-store' })).json(); return !!(j.ok && j.smtp && j.key && j.sa); } catch (e) { return false; }
}
// mode démo : même comportement (validité 5 min, renvoi 60 s, 5 essais), code affiché à l'écran
async function demoApi(path, b) {
  const now = Date.now(), cur = JSON.parse(ssg('osgo-demo-code') || 'null'), acc = JSON.parse(lsg('osgo-demo-acc') || '{}');
  const mk = (kind, em) => { if (cur && cur.kind === kind && cur.em === em && now - cur.sent < 60000) return { s: 429, ok: false, wait: Math.ceil((60000 - (now - cur.sent)) / 1000), err: '' };
    const code = String(Math.floor(Math.random() * 1e6)).padStart(6, '0'); sss('osgo-demo-code', JSON.stringify({ kind, em, code, exp: now + 300000, sent: now, tries: 0 })); return { s: 200, ok: true, sent: true, demo: code }; };
  const chk = (kind, em, code) => { if (!cur || cur.kind !== kind || cur.em !== em || !cur.code) return 'none'; if (now > cur.exp) return 'expired';
    if (cur.code !== code) { cur.tries++; if (cur.tries >= 5) cur.code = ''; sss('osgo-demo-code', JSON.stringify(cur)); return cur.code ? 'bad' : 'locked'; } sss('osgo-demo-code', null); return 'ok'; };
  const msg = { none: 'code invalide ou expiré', expired: 'code expiré : demandez-en un nouveau', bad: 'code incorrect', locked: 'trop d’essais : demandez un nouveau code' };
  const em = (ST.curEmail() || '').toLowerCase();
  if (path === '/v/send') return mk('v', em);
  if (path === '/v/check') { const r = chk('v', em, b.code); if (r !== 'ok') return { s: 400, ok: false, err: msg[r] }; const ev = JSON.parse(lsg('osgo-demo-ev') || '{}'); ev[em] = true; lss('osgo-demo-ev', JSON.stringify(ev)); return { s: 200, ok: true, verified: true }; }
  const re = String(b.email || '').trim().toLowerCase();
  if (path === '/r/start') { if (acc[re]) { const r = mk('r', re); if (r.s === 429) return r; return r; } return { s: 200, ok: true, sent: true }; }
  if (path === '/r/finish') { if (String(b.pw || '').length < 6) return { s: 400, ok: false, err: T('ePw') }; const r = chk('r', re, b.code); if (r !== 'ok') return { s: 400, ok: false, err: msg[r] };
    acc[re].h = await sha(b.pw); lss('osgo-demo-acc', JSON.stringify(acc)); return { s: 200, ok: true, changed: true }; }
  return { s: 404, ok: false };
}

// ---------- écran par-dessus l'appli ----------
function shell(inner) {
  let o = document.getElementById('secov');
  if (!o) { o = document.createElement('div'); o.id = 'secov'; o.className = 'secov'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); document.body.appendChild(o); }
  o.dir = LANG() === 'ar' ? 'rtl' : 'ltr';
  o.innerHTML = `<div class="authbox secbox"><div class="authlogo"><img src="icons/icon.svg" alt="Speed" width="64" height="64"></div>${inner}</div>`;
  return o;
}
const close = () => { clearInterval(timer); const o = document.getElementById('secov'); if (o) o.remove(); V = {}; };
const codeIn = () => `<label><span>${esc(T('code'))}</span><input data-sec="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]*" dir="ltr" placeholder="••••••" class="seccode"></label>`;
const demoNote = c => c ? `<p class="note secdemo" data-sec="demo">${esc(T('demo')(c))}</p>` : '';
function countdown(o, until) {
  clearInterval(timer);
  const b = o.querySelector('[data-sec="resend"]'); if (!b) return;
  const tick = () => { const s = Math.ceil((until - Date.now()) / 1000); if (s > 0) { b.disabled = true; b.textContent = T('resendIn')(s); } else { b.disabled = false; b.textContent = T('resend'); clearInterval(timer); } };
  tick(); timer = setInterval(tick, 1000);
}
const err = (o, m) => { const e = o.querySelector('[data-sec="err"]'); if (e) { e.textContent = m || ''; e.classList.remove('ok'); } };
const info = (o, m) => { const e = o.querySelector('[data-sec="err"]'); if (e) { e.textContent = m || ''; e.classList.add('ok'); } };
const val = (o, k) => ((o.querySelector(`[data-sec="${k}"]`) || {}).value || '').trim();
const digits = s => String(s).replace(/\D/g, '');

// ---------- 1) confirmation de l'e-mail ----------
function drawVerify() {
  const o = shell(`<h2>${esc(T('vT'))}</h2><p class="note">${esc(T('vS')(V.email))}</p>${demoNote(V.demo)}${codeIn()}<p class="err" data-sec="err" role="alert"></p>
    <button class="pri" data-sec="vgo" style="min-height:54px">${esc(T('vGo'))}</button><button type="button" data-sec="resend">${esc(T('resend'))}</button>
    <p class="note">${esc(T('spam'))}</p><button type="button" class="linkb" data-sec="out">${esc(T('out'))}</button>`);
  countdown(o, V.until || 0); const i = o.querySelector('[data-sec="code"]'); if (i) i.focus();
  return o;
}
async function vSend(o) {
  const r = await api('/v/send', {}, true);
  if (r.verified) return done();
  // trop d'inscriptions cette heure (la boîte e-mail est limitée à 200 envois) : la personne entre quand même, l'adresse sera confirmée plus tard
  if (r.full) { sss('osgo-evfull', String(Date.now() + 3600e3)); close(); return; }
  if (r.ok) { V.until = Date.now() + 60000; V.demo = r.demo || ''; sss('osgo-evsent', String(Date.now())); }
  else if (r.wait) V.until = Date.now() + r.wait * 1000;
  o = drawVerify(); if (r.ok && o) info(o, T('sent')); else if (!r.ok && !r.wait) err(o, r.err || T('eNet'));
}
async function done() { try { await ST.reloadUser(); } catch (e) {} lss('osgo-ev', null); close(); location.reload(); }
// à l'ouverture de l'appli : un compte créé depuis cette version doit confirmer son adresse avant d'utiliser Speed
export async function secGate(store, getLang, justRegistered) {
  ST = store; LANG = getLang;
  const i = store.secInfo ? await store.secInfo() : null;
  if (!i || i.verified || !EMRX.test(i.email || '') || i.email.endsWith(TELDOM)) return false;
  if (justRegistered) lss('osgo-ev', i.uid);
  let need = lsg('osgo-ev') === i.uid;
  if (!need && store.mode === 'firebase') { const d = await store.get('secacct', i.uid).catch(() => null); need = !!(d && d.ev === false); }
  // tant que le service n'est pas configuré (mot de passe de noreply@, compte de service), on ne bloque personne
  if (!need || !await health()) return false;
  if (+ssg('osgo-evfull') > Date.now()) return false;
  V = { mode: 'v', email: i.email, until: 0 }; const o = drawVerify();
  const last = +ssg('osgo-evsent') || 0;
  if (Date.now() - last > 60000) await vSend(o); else { V.until = last + 60000; countdown(o, V.until); }
  return true;
}

// ---------- 2) mot de passe oublié ----------
function drawF1(pre) {
  const o = shell(`<h2>${esc(T('fT'))}</h2><p class="note">${esc(T('fS'))}</p><label><span>${esc(T('email'))}</span><input data-sec="em" type="email" inputmode="email" autocomplete="username" dir="ltr" value="${esc(pre || '')}"></label>
    <p class="err" data-sec="err" role="alert"></p><button class="pri" data-sec="fgo" style="min-height:54px">${esc(T('fGo'))}</button><button type="button" class="linkb" data-sec="back">${esc(T('back'))}</button>`);
  const i = o.querySelector('[data-sec="em"]'); if (i) i.focus(); return o;
}
function drawF2() {
  const o = shell(`<h2>${esc(T('fT'))}</h2><p class="note">${esc(T('f2S'))}</p><p class="note" dir="ltr">${esc(V.email)}</p>${demoNote(V.demo)}${codeIn()}
    <label><span>${esc(T('pw'))}</span><input data-sec="pw" type="password" minlength="6" autocomplete="new-password"></label>
    <label><span>${esc(T('pw2'))}</span><input data-sec="pw2" type="password" minlength="6" autocomplete="new-password"></label>
    <p class="err" data-sec="err" role="alert"></p><button class="pri" data-sec="f2go" style="min-height:54px">${esc(T('f2Go'))}</button>
    <button type="button" data-sec="resend">${esc(T('resend'))}</button><p class="note">${esc(T('spam'))}</p><button type="button" class="linkb" data-sec="back">${esc(T('back'))}</button>`);
  countdown(o, V.until || 0); return o;
}
export function secForgot(store, getLang, pre) {
  ST = store; LANG = getLang; V = { mode: 'f' };
  const p = String(pre || ''); drawF1(EMRX.test(p) && !p.endsWith(TELDOM) ? p : '');
  if (p && p.endsWith(TELDOM)) err(document.getElementById('secov'), T('eTel'));
}
async function fStart(o, again) {
  const raw = again ? V.email : val(o, 'em'), em = raw.toLowerCase();
  if (!again && /^[\d\s+()-]{8,}$/.test(raw)) return err(o, T('eTel'));
  if (!EMRX.test(em)) return err(o, T('eEm'));
  const r = await api('/r/start', { email: em });
  if (r.s === 0 || r.s >= 500) return err(o, r.err || T('eOff'));
  if (r.s === 429 && !r.wait) return err(o, r.err || T('eOff'));
  V.email = em; V.demo = r.demo || V.demo || ''; V.until = Date.now() + (r.wait ? r.wait * 1000 : 60000);
  o = drawF2(); if (again && r.ok) info(o, T('sent')); const c = o.querySelector('[data-sec="code"]'); if (c) c.focus();
}
async function fFinish(o) {
  const code = digits(val(o, 'code')), pw = (o.querySelector('[data-sec="pw"]') || {}).value || '', pw2 = (o.querySelector('[data-sec="pw2"]') || {}).value || '';
  if (code.length !== 6) return err(o, T('eCode'));
  if (pw.length < 6) return err(o, T('ePw'));
  if (pw !== pw2) return err(o, T('ePw2'));
  const r = await api('/r/finish', { email: V.email, code, pw });
  if (!r.ok) return err(o, r.err || T('eNet'));
  const em = V.email; clearInterval(timer);
  shell(`<div class="secok">✅</div><h2>${esc(T('dT'))}</h2><p class="note">${esc(T('dS'))}</p><button class="pri" data-sec="login" data-em="${esc(em)}" style="min-height:54px">${esc(T('dGo'))}</button>`);
}

// ---------- boutons ----------
document.addEventListener('click', async e => {
  const b = e.target.closest('#secov [data-sec]'); if (!b || b.tagName === 'INPUT') return;
  const o = document.getElementById('secov'), k = b.dataset.sec;
  if (b.disabled) return;
  if (k === 'out') { lss('osgo-ev', null); try { await ST.userLogout(); } catch (x) {} close(); location.reload(); return; }
  if (k === 'back') { close(); return; }
  if (k === 'login') { const em = b.dataset.em; close(); const id = document.querySelector('[data-au="id"]'); if (id) { id.value = em; const pw = document.querySelector('[data-au="pw"]'); if (pw) pw.focus(); } return; }
  b.disabled = true;
  try {
    if (k === 'vgo') { const c = digits(val(o, 'code')); if (c.length !== 6) err(o, T('eCode')); else { const r = await api('/v/check', { code: c }, true); if (r.ok) { await done(); return; } err(o, r.err || T('eNet')); } }
    else if (k === 'resend') { if (V.mode === 'v') await vSend(o); else await fStart(o, true); return; }
    else if (k === 'fgo') { await fStart(o); }
    else if (k === 'f2go') { await fFinish(o); }
  } finally { const x = document.querySelector(`#secov [data-sec="${k}"]`); if (x && k !== 'resend') x.disabled = false; }
});
document.addEventListener('keydown', e => { if (e.key !== 'Enter') return; const i = e.target.closest('#secov input'); if (!i) return; const b = document.querySelector('#secov [data-sec="vgo"],#secov [data-sec="f2go"],#secov [data-sec="fgo"]'); if (b) { e.preventDefault(); b.click(); } });
document.addEventListener('input', e => { const i = e.target.closest('#secov [data-sec="code"]'); if (i) { const d = digits(i.value).slice(0, 6); if (i.value !== d) i.value = d; } });
