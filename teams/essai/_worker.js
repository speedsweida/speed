// Site d'ESSAI de Speed Teams seulement : code d'accès avant toute page, et barrière réseau contre la production (même principe que essai/_worker.js de la PR #71).
// Ce fichier n'existe pas sur speedsweida.com. Le code n'est écrit nulle part ici : seulement l'empreinte d'une empreinte (code aléatoire de 50 bits et plus).
const OK = '__HASH__', CI = { h: '__HASHCI__', until: +'__UNTILCI__' }, // CI : code unique du contrôle automatique après mise en ligne, jeté au bout de 15 minutes
  CSP = '__CSP__', hex = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(x => x.toString(16).padStart(2, '0')).join('');
const norm = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 40), token = c => hex('speed-teams-essai|' + norm(c));
const good = async t => { if (!/^[0-9a-f]{64}$/.test(t || '')) return false; const h = await hex(t); return h === OK || (h === CI.h && Date.now() < CI.until); };
const PAGE = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Speed Teams ESSAI</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:18px/1.6 system-ui,Tahoma,sans-serif;background:#0a55d9;color:#fff;text-align:center;padding:20px;box-sizing:border-box}main{width:min(360px,100%)}b.e{display:block;background:#b00020;border-radius:10px;padding:8px;margin-bottom:18px}input,button{width:100%;box-sizing:border-box;font:inherit;min-height:54px;border-radius:12px;border:0;padding:0 14px;margin-top:10px}input{background:#fff;color:#0c1b33;text-align:center;direction:ltr;letter-spacing:2px;text-transform:uppercase}button{background:#fff;color:#063a9b;font-weight:700}p{margin:6px 0;color:#e8f1ff}#m{color:#ffd27a;min-height:1.6em}</style></head>
<body><main><b class="e">ESSAI · نسخة تجريبية</b><h1>Speed Teams</h1><p>اكتب رمز الدخول الخاص بفريق الاختبار</p><p dir="ltr">Code d’accès de l’équipe d’essai</p><form id="f"><input id="c" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="رمز الدخول"><button>دخول · Entrer</button></form><p id="m" role="alert"></p></main>
<script>const c=document.getElementById('c'),m=document.getElementById('m'),f=document.getElementById('f');
const send=async v=>{const x=/TEAMS[^A-Z0-9]*(?:[A-Z0-9][^A-Z0-9]*){15}/.exec(v.toUpperCase());v=(x?x[0]:v).trim();if(!v){m.textContent='اكتب الرمز أولاً · Écrivez d’abord le code';c.focus();return}m.textContent='…';try{const r=await fetch('/__essai',{method:'POST',body:v,cache:'no-store'});if(r.ok)location.replace('/');else m.textContent='رمز غير صحيح · Code incorrect'}catch(e){m.textContent='لا يوجد اتصال · Pas de connexion'}};
f.onsubmit=e=>{e.preventDefault();send(c.value)};const go=()=>{if(location.hash.startsWith('#code=')){const v=decodeURIComponent(location.hash.slice(6));c.value=v;history.replaceState(null,'','/');send(v)}};go();addEventListener('hashchange',go);</script></body></html>`;
const H = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
export default {
  async fetch(req, env) {
    const u = new URL(req.url), c = (/(?:^|;\s*)teamsessai=([0-9a-f]{64})/.exec(req.headers.get('Cookie') || '') || [])[1];
    if (u.pathname === '/__essai') {
      if (req.method !== 'POST' || (req.headers.get('Origin') && req.headers.get('Origin') !== u.origin)) return new Response('', { status: 405 });
      const t = await token(await req.text()); if (!await good(t)) return new Response('', { status: 403, headers: { 'Cache-Control': 'no-store' } });
      return new Response('', { status: 204, headers: { 'Set-Cookie': `teamsessai=${t}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`, 'Cache-Control': 'no-store' } });
    }
    if (!await good(c)) return new Response(PAGE, { status: 401, headers: { ...H, 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; base-uri 'none'" } });
    if (u.pathname === '/api/push') return teamsPush(req, env); // ajouté par build.py (teams/push/push.js)
    const r = await env.ASSETS.fetch(req), h = new Headers(r.headers); h.set('Content-Security-Policy', CSP); h.set('X-Robots-Tag', 'noindex, nofollow'); h.set('X-Frame-Options', 'SAMEORIGIN'); h.set('Cache-Control', 'no-cache');
    return new Response(r.body, { status: r.status, headers: h });
  }
};
