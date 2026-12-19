// Firebase App Check (workers/security/acheck.js) : prouve à Firebase que la demande vient de nos pages. ÉTEINT tant que APPCHECK.sitekey est vide (js/config.js).
// Turnstile de Cloudflare : invisible dans presque tous les cas, sans services Google (Huawei compris). Chargé après l'affichage ; un échec ne bloque jamais l'appli ici :
// tant que la console Firebase est en mode « observation », une demande sans preuve est seulement comptée.
let W = null, busy = null;
const script = () => W = W || new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.async = true; s.onload = () => ok(window.turnstile); s.onerror = () => { W = null; s.remove(); ko(new Error('turnstile')); }; document.head.appendChild(s); });
/** preuve Turnstile, une seule demande à la fois ; la petite fenêtre n'apparaît que si Cloudflare demande un geste */
function proof(sitekey) {
  return busy = busy || script().then(T => new Promise((ok, ko) => { const d = document.createElement('div'); d.className = 'actsl'; d.style.cssText = 'position:fixed;inset-inline:0;bottom:84px;z-index:99999;display:flex;justify-content:center;pointer-events:none'; const in_ = document.createElement('div'); in_.style.pointerEvents = 'auto'; d.appendChild(in_); document.body.appendChild(d);
    const end = (f, v) => { clearTimeout(tm); try { T.remove(id); } catch (e) {} d.remove(); f(v); }, tm = setTimeout(() => end(ko, new Error('turnstile délai')), 60000);
    const id = T.render(in_, { sitekey, appearance: 'interaction-only', callback: t => end(ok, t), 'error-callback': () => { end(ko, new Error('turnstile refus')); return true; } }); })).finally(() => { busy = null; });
}
export async function startAppCheck(app, cfg, url, FB) {
  if (!cfg || !cfg.sitekey || !url) return false; const C = await import(FB + 'firebase-app-check.js');
  const getToken = async () => { const t = await proof(cfg.sitekey), r = await fetch(url + '/ac/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ t }) }), j = await r.json(); if (!j.token) throw new Error('app check ' + r.status); return { token: j.token, expireTimeMillis: Date.now() + (+j.ms || 3600e3) - 60000 }; };
  C.initializeAppCheck(app, { provider: new C.CustomProvider({ getToken }), isTokenAutoRefreshEnabled: true }); return true; // jeton gardé 1 jour dans le téléphone par Firebase
}
