// Speed Driver : nouveau design. Ce module ne fait que de l'affichage : il pose la classe « drvui » (voir css/driver.css),
// complète le menu ☰ (gains du jour, raccourcis, outils) et renvoie chaque toucher vers les boutons déjà existants.
// Aucun calcul, aucune donnée écrite. Si ce fichier ne se charge pas, l'ancien affichage reste en place.
const TX = {
  ar: { day: 'أرباح اليوم', jobs: n => n ? `${n} بسعر مفتوح` : 'بسعر مفتوح', stats: 'رحلاتك وتقييمك', tools: 'أدوات', sat: 'قمر صناعي', plan: 'خريطة عادية', dem: 'حركة الطلب', guide: 'شرح التطبيق', diag: 'تشخيص', close: 'إغلاق' },
  en: { day: 'Today’s earnings', jobs: n => n ? `${n} open price` : 'Open price', stats: 'Trips and rating', tools: 'Tools', sat: 'Satellite', plan: 'Map', dem: 'Demand', guide: 'App guide', diag: 'Diagnostics', close: 'Close' },
  fr: { day: 'Gains du jour', jobs: n => n ? `${n} à prix libre` : 'Prix libre', stats: 'Courses et note', tools: 'Outils', sat: 'Satellite', plan: 'Plan', dem: 'Demande', guide: 'Aide rapide', diag: 'Diagnostic', close: 'Fermer' }
};
const IC = {
  sat: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>', dem: '<path d="M5 20v-5M12 20V9M19 20V4"/>',
  guide: '<path d="M4 5a3 3 0 0 1 3-2h5v17H7a3 3 0 0 0-3 2zM20 5a3 3 0 0 0-3-2h-5v17h5a3 3 0 0 1 3 2z"/>', diag: '<path d="M3 12h4l3-8 4 16 3-8h4"/>'
};
const $ = s => document.querySelector(s), root = document.documentElement;
const tx = () => TX[root.lang] || TX.ar;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const shut = () => { const b = $('#pdrawer [data-pdx]'); if (b) b.click(); };

// le menu est redessiné par l'appli à chaque ouverture : on le complète juste après
function menu() {
  const nav = $('#pdnav'), head = $('#pdhead'), me = $('#pdhead .pdme'); if (!nav || !me || !root.classList.contains('drvui')) return;
  const x = tx(); me.dataset.in = ((me.querySelector('b') || {}).textContent || 'S').trim().charAt(0).toUpperCase();
  if (!head.querySelector('.pdx2')) { const b = el('button', 'pdx2', '✕'); b.type = 'button'; b.setAttribute('aria-label', x.close); b.addEventListener('click', shut); head.append(b); }
  const sub = (id, small, label) => { const s = nav.querySelector(`[data-pd="${id}"] span`); if (!s || s.classList.contains('tx')) return; s.className = 'tx'; if (label) s.textContent = label; s.append(el('small', '', small)); };
  sub('p-earn', ($('#pday') || {}).textContent || '', x.day); sub('p-jobs', x.jobs(+($('#tjobsn') || {}).textContent || 0)); sub('p-stats', x.stats);
  let box = $('#pdrawer .pdtools'); if (box) box.remove();
  box = el('div', 'pdtools'); box.append(el('p', '', x.tools)); const row = el('div');
  const plan = ($('#pmap') || { dataset: {} }).dataset.sty === 'plan';
  [['sat', plan ? x.sat : x.plan], ['dem', x.dem], ['guide', x.guide], ['diag', x.diag]].forEach(([k, label]) => { const b = el('button'); b.type = 'button'; b.dataset.dtool = k; b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>`; b.append(label); row.append(b); });
  box.append(row); nav.after(box);
}
const TOOL = {
  sat() { const b = $('#pmap .mapsw'); if (b) b.click(); },
  dem() { root.classList.add('showdem'); const b = $('#pdem'); if (b) b.click(); },
  guide() { const b = $('#gfab'); if (b) b.click(); },
  diag() { const b = $('#v-pro .dgbtn'); if (b) b.click(); }
};
function boot() {
  const app = $('#v-pro'), dr = $('#pdrawer'); if (!app || !dr) return;
  const on = () => { root.classList.toggle('drvui', !app.hidden && !app.classList.contains('needreg')); };
  on(); new MutationObserver(on).observe(app, { attributes: true, attributeFilter: ['hidden', 'class'] });
  new MutationObserver(() => { if (!dr.hidden) menu(); }).observe(dr, { attributes: true, attributeFilter: ['hidden'] });
  dr.addEventListener('click', e => { const b = e.target.closest('[data-dtool]'); if (!b) return; shut(); const map = $('#v-pro .tabs [data-t="p-map"]'); if (map && map.getAttribute('aria-selected') !== 'true') map.click(); TOOL[b.dataset.dtool](); });
  // une seule commande : la liste des étapes répète le titre, on la cache ; à partir de deux commandes elle reste
  const sh = $('#psheet'), one = () => { const q = sh.querySelector('.stk.seq'); if (q) q.classList.toggle('one', q.querySelectorAll('.sq').length < 3); };
  if (sh) { one(); new MutationObserver(one).observe(sh, { childList: true, subtree: true }); }
}
boot();
