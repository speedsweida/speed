// Employés (équipe Speed, employés de flotte, employés « Statistiques » d'un restaurant) : données sensibles hors connexion.
//  1. Rien n'est gardé par le téléphone : js/store.js ouvre la base sans mémoire locale pour ces comptes (noStore).
//  2. Les droits sont suivis en direct sur le serveur. Non vérifiés depuis LIMIT (3 min) : l'écran est masqué jusqu'à une nouvelle vérification.
//     Téléphone resté en veille plus longtemps : masqué tout de suite au réveil. Masqué depuis 15 min : la page est rechargée, la mémoire est vidée.
// Limite : ce qui a déjà été téléchargé ou copié (PDF, Excel, capture d'écran, photo) reste chez la personne. Voir docs/CONFIDENTIALITE.md.
export const LIMIT = 3 * 60e3, DROP = 15 * 60e3;
const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, js = k => { try { return JSON.parse(get(k) || 'null'); } catch (e) { return null; } };
/** Ce téléphone sert à un employé : la base reste en mémoire vive seulement. */
export const noStore = () => { const s = js('osgo-staff'); return get('speed-noperm') === '1' || !!js('osgo-fstaff') || !!(s && (s.perms || []).includes('stats')); };
/** Compte de l'équipe Speed reconnu (ou non) : renvoie true s'il faut vider la mémoire locale et recharger la page. */
export function markStaff(staff, persistent) { try { if (!staff) { localStorage.removeItem('speed-noperm'); return false; } localStorage.setItem('speed-noperm', '1'); } catch (e) { return false; } return persistent && get('speed-noperm') === '1'; }
/** Décision pure : faut-il masquer ? live : dernier état connu ; last : dernière vérification ; gap : durée sans exécution (veille). */
export const mustLock = (live, last, now, limit = LIMIT, gap = 0) => gap > limit || (!live && now - last > limit);

const TX = { ar: ['لا يمكن التحقق من صلاحياتك', 'أُخفيت البيانات لحمايتها لأن الاتصال مقطوع. اتصل بالإنترنت ثم حاول مجدداً.', 'حاول مجدداً'], fr: ['Vos droits ne peuvent pas être vérifiés', 'Les données sont masquées, car la connexion est coupée. Rétablissez Internet, puis réessayez.', 'Réessayer'], en: ['Your access cannot be verified', 'The data is hidden because the connection is down. Restore the Internet, then try again.', 'Try again'] };
export function guardRights(store, coll, id, o = {}) {
  const limit = window.__rightsLimit || LIMIT; let live = false, last = Date.now(), tick = Date.now(), at = 0, el = null;
  const show = on => { if (on === !!el) return; if (!on) { el.remove(); el = null; document.body.classList.remove('rlock'); return; }
    at = Date.now(); const x = TX[o.lang ? o.lang() : 'ar'] || TX.ar; if (!document.getElementById('rlockcss')) { const c = document.createElement('style'); c.id = 'rlockcss'; c.textContent = 'body.rlock>*:not(#rlock){display:none!important}#rlock{min-height:100dvh;display:grid;place-content:center;justify-items:center;gap:14px;padding:24px;text-align:center;font:500 16px/1.6 system-ui,sans-serif;background:#0b1324;color:#fff}#rlock h2{margin:0;font-size:20px}#rlock p{margin:0;max-width:34ch;color:#cbd5e1}#rlock button{min-height:48px;padding:0 24px;border:0;border-radius:12px;background:#0ea5e9;color:#fff;font:700 16px system-ui}'; document.head.appendChild(c); }
    el = document.createElement('div'); el.id = 'rlock'; el.setAttribute('role', 'alert'); el.innerHTML = '<h2></h2><p></p><button type="button"></button>'; el.children[0].textContent = x[0]; el.children[1].textContent = x[1]; el.children[2].textContent = x[2]; el.children[2].onclick = check; document.body.appendChild(el); document.body.classList.add('rlock'); };
  const good = d => { live = true; last = Date.now(); show(false); if (o.onDoc) o.onDoc(d); };
  async function check() { try { good(await store.fresh(coll, id)); } catch (e) { if (/permission/i.test(String((e && e.code) || e))) good(null); else live = false; } }
  store.watchRights(coll, id, (d, ok) => { if (ok) good(d); else { if (live) last = Date.now(); live = false; } });
  window.addEventListener('offline', () => { if (live) last = Date.now(); live = false; }); window.addEventListener('online', check);
  const beat = () => { const now = Date.now(), gap = now - tick; tick = now; if (live && gap <= 60e3) last = now; if (gap > limit) { live = false; show(true); check(); } else if (mustLock(live, last, now, limit)) show(true); if (el && now - at > DROP) location.reload(); };
  setInterval(beat, Math.min(5000, limit / 3)); document.addEventListener('visibilitychange', () => { if (!document.hidden) { beat(); if (!live) check(); } });
  return { check, locked: () => !!el };
}
