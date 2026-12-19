// Speed Admin › Réglages : Speed Moto Taxi — bouton marche / arrêt, tarifs et commission du service (propriétaire seulement ; règles Firebase).
// Aucune lecture en plus : réglages et commandes déjà chargés par Speed Admin. Une seule écriture par enregistrement (pas une par frappe).
import { motoCfg, motoReady, motoOn, isMoto, motoVeh } from './moto.js?v=__V__';
import { rateLog } from './money.js?v=__V__';
const TX = {
  fr: { s: 'Même parcours que le taxi, réservé aux motos. Prix et commission séparés : ceux du taxi ne changent pas.', on: 'Service allumé : visible dans Speed Go', off: 'Service éteint : invisible pour les clients', bOn: 'Allumer Moto Taxi', bOff: 'Arrêter Moto Taxi',
    tb: c => `Prise en charge (${c})`, tk: c => `Prix par km (${c})`, min: c => `Prix minimum (${c})`, wm: c => `Minute d’attente (${c})`, comm: 'Commission Speed (%)', save: 'Enregistrer', saved: '✓ Enregistré', ko: 'Enregistrement refusé : rien n’a changé.', need: 'Fixez et enregistrez d’abord la prise en charge, le prix par km et la commission.', bad: 'Vérifiez les montants : prix par km supérieur à 0, commission entre 0 et 50 %.', dirty: 'Enregistrez d’abord vos changements.',
    qOn: 'Allumer Speed Moto Taxi ? Les clients pourront commander tout de suite.', qOff: 'Arrêter Speed Moto Taxi ? Plus aucune nouvelle demande. Les courses en cours se terminent normalement.', own: '🔒 Seul le propriétaire modifie ce service.', live: 'Motos en ligne', wait: 'En attente', run: 'En cours', done: 'Terminées aujourd’hui', hist: 'Une nouvelle commission vaut pour les prochaines courses seulement.' },
  ar: { s: 'نفس طريقة عمل التكسي، للدراجات النارية فقط. السعر والعمولة منفصلان: أسعار التكسي لا تتغير.', on: 'الخدمة مفعّلة: ظاهرة في Speed Go', off: 'الخدمة متوقفة: لا تظهر للزبائن', bOn: 'تفعيل موتو تاكسي', bOff: 'إيقاف موتو تاكسي',
    tb: c => `فتح العداد (${c})`, tk: c => `سعر الكيلومتر (${c})`, min: c => `أقل سعر (${c})`, wm: c => `دقيقة الانتظار (${c})`, comm: 'عمولة Speed (٪)', save: 'حفظ', saved: '✓ تم الحفظ', ko: 'رُفض الحفظ: لم يتغير شيء.', need: 'حدّد واحفظ أولاً فتح العداد وسعر الكيلومتر والعمولة.', bad: 'تحقق من المبالغ: سعر الكيلومتر أكبر من 0، والعمولة بين 0 و50٪.', dirty: 'احفظ تغييراتك أولاً.',
    qOn: 'تفعيل سبيد موتو تاكسي؟ سيتمكن الزبائن من الطلب فوراً.', qOff: 'إيقاف سبيد موتو تاكسي؟ لا طلبات جديدة، والرحلات الحالية تكتمل بشكل طبيعي.', own: '🔒 المالك فقط يعدّل هذه الخدمة.', live: 'موتو متصل', wait: 'بالانتظار', run: 'قيد التنفيذ', done: 'مكتملة اليوم', hist: 'العمولة الجديدة تُطبّق على الرحلات القادمة فقط.' },
  en: { s: 'Same flow as the taxi, motorbikes only. Separate price and commission: taxi prices do not change.', on: 'Service on: visible in Speed Go', off: 'Service off: hidden from customers', bOn: 'Turn Moto Taxi on', bOff: 'Turn Moto Taxi off',
    tb: c => `Pick-up fee (${c})`, tk: c => `Price per km (${c})`, min: c => `Minimum price (${c})`, wm: c => `Waiting minute (${c})`, comm: 'Speed commission (%)', save: 'Save', saved: '✓ Saved', ko: 'Saving was refused: nothing changed.', need: 'First set and save the pick-up fee, the price per km and the commission.', bad: 'Check the amounts: price per km above 0, commission between 0 and 50 %.', dirty: 'Save your changes first.',
    qOn: 'Turn Speed Moto Taxi on? Customers can order right away.', qOff: 'Turn Speed Moto Taxi off? No new requests. Current rides finish normally.', own: '🔒 Only the owner changes this service.', live: 'Motorbikes online', wait: 'Waiting', run: 'In progress', done: 'Completed today', hist: 'A new commission applies to future rides only.' }
};
const F = ['tb', 'tk', 'min', 'wm', 'comm'];
export function initMotoAdmin(c) {
  const x = (k, ...a) => { const v = (TX[c.lang()] || TX.fr)[k]; return typeof v === 'function' ? v(...a) : v; }, box = () => document.getElementById('amoto');
  let dirty = false, busy = false, msg = '', last = '';
  const show = (k, v) => v === null || v === undefined ? '' : k === 'comm' ? String(v) : String(+(v * c.R()).toFixed(2));
  function render() {
    const el = box(); if (!el) return; if (dirty && el.childElementCount) { stats(el); return; } // saisie en cours : jamais effacée
    const m = motoCfg(c.cfg()), raw = (c.cfg() || {}).moto || {}, on = motoOn(c.cfg()), own = c.isOwner(), dis = own ? '' : ' disabled';
    const inp = k => `<label><span>${esc(x(k, c.sym()))}</span><input data-mt="${k}" type="number" step="any" min="0"${k === 'comm' ? ' max="50"' : ''} inputmode="decimal" value="${esc(show(k, raw[k] === undefined || raw[k] === '' ? null : m[k]))}"${dis}></label>`;
    const h = `<div class="mth"><b>🏍️ Speed Moto Taxi — موتو تاكسي</b><span class="mtst ${on ? 'on' : ''}">${esc(x(on ? 'on' : 'off'))}</span></div><p class="note">${esc(x('s'))}</p>
      <button type="button" id="mtsw" class="${on ? 'mtoff' : 'pri'}" role="switch" aria-checked="${on}"${own ? '' : ' disabled'}>${esc(x(on ? 'bOff' : 'bOn'))}</button>
      <div class="row">${inp('tb')}${inp('tk')}</div><div class="row">${inp('min')}${inp('wm')}</div><div class="row">${inp('comm')}</div><p class="note">${esc(x('hist'))}</p>
      <button type="button" id="mtsave"${dis}>${esc(x('save'))}</button><p class="note" id="mtmsg" role="status">${esc(own ? msg : x('own'))}</p><div class="mtk" id="mtk"></div>`;
    if (h !== last || !el.childElementCount) { last = h; el.innerHTML = h; } stats(el);
  }
  function stats(el) {
    const k = el.querySelector('#mtk'); if (!k) return; const d0 = new Date(); d0.setHours(0, 0, 0, 0);
    const O = c.orders().filter(o => isMoto(o.service)), now = Date.now(), live = c.pros().filter(p => p.status === 'approved' && p.online && motoVeh(p, 'moto') && (p.skills || []).includes('taxi') && now - Math.max(+p.seen || 0, +p.gpsAt || 0, +p.updatedAt || 0) < 15 * 60e3).length;
    const t = [['live', live], ['wait', O.filter(o => o.status === 0).length], ['run', O.filter(o => o.status === 1 || o.status === 2).length], ['done', O.filter(o => o.status === 3 && (o.doneAt || 0) >= +d0).length]];
    const h = t.map(([a, n]) => `<span><b>${n}</b><small>${esc(x(a))}</small></span>`).join(''); if (k.__h !== h) { k.__h = h; k.innerHTML = h; }
  }
  const esc = c.esc, say = (t, bad) => { msg = t; const e = document.getElementById('mtmsg'); if (e) { e.textContent = t; e.classList.toggle('err', !!bad); } };
  function read() { const o = {}; for (const k of F) { const s = document.querySelector(`#amoto [data-mt="${k}"]`).value.trim(); if (s === '') { o[k] = k === 'min' || k === 'wm' ? 0 : null; continue; } const v = +s; if (!Number.isFinite(v) || v < 0) return null; o[k] = k === 'comm' ? v : +(v / c.R()).toFixed(8); } return o; }
  async function save() {
    const v = read(), old = (c.cfg() || {}).moto || {}; if (!v || !motoReady({ moto: v })) { say(x('bad'), true); return; }
    const was = old.comm ?? null, d = { ...v, on: old.on === true }; if (was !== null && +was !== v.comm) d.commH = rateLog(old.commH, was, v.comm); else if (old.commH) d.commH = old.commH;
    await write(d); if (was !== v.comm && !msg.startsWith('✗')) c.log('moto', was, v.comm);
  }
  async function write(moto) {
    if (busy) return; busy = true; document.querySelectorAll('#amoto button').forEach(b => { b.disabled = true; });
    let ok = false; try { ok = await c.save(moto); } catch (e) { ok = false; }
    busy = false; last = ''; if (ok) dirty = false; msg = ok ? x('saved') : '✗ ' + x('ko'); if (ok) render(); else { document.querySelectorAll('#amoto button').forEach(b => { b.disabled = false; }); say(msg, true); }
  }
  document.addEventListener('input', e => { if (e.target.closest && e.target.closest('#amoto [data-mt]')) { dirty = true; say(''); } });
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('#amoto button'); if (!b || busy || !c.isOwner()) return;
    if (b.id === 'mtsave') { save(); return; }
    if (b.id === 'mtsw') { const m = (c.cfg() || {}).moto || {}, on = motoOn(c.cfg()); if (dirty) { say(x('dirty'), true); return; } if (!on && !motoReady(c.cfg())) { say(x('need'), true); return; }
      if (!confirm(x(on ? 'qOff' : 'qOn'))) return; write({ ...m, on: !on }); }
  });
  return { render };
}
