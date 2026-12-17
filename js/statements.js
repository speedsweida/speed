// Relevés hebdomadaires automatiques (lundi 00:00 → dimanche 24:00, heure de Syrie) :
// pour chaque chauffeur et restaurant : brut, commission Speed, net ; espèces (commission à verser à Speed) et solde Speed (déjà crédité).
// PDF généré dans le navigateur (le texte arabe est rendu par le navigateur puis mis en page en PDF).
import { split } from './money.js?v=__V__'; // formule unique de l'argent
const TX = {
  fr: { title: 'Relevé hebdomadaire', list: 'Relevés hebdomadaires (automatiques, chaque semaine)', week: (a, b) => `Semaine du ${a} au ${b}`, cur: 'en cours', pdf: 'PDF', none: 'Aucune course terminée pour le moment.',
    drv: 'Chauffeur / prestataire', rst: 'Restaurant / commerce', date: 'Date', no: 'N°', svc: 'Service', gross: 'Montant', comm: 'Commission Speed', net: 'Net', mode: 'Paiement', cash: 'Espèces', wal: 'Solde Speed',
    tGross: 'Total brut', tComm: 'Commission Speed', tNet: 'Votre bénéfice net', tCash: 'Commission à verser à Speed (courses payées en espèces)', tWal: 'Déjà crédité sur votre solde Speed', orders: 'Commandes',
    gen: d => `Calculé automatiquement par Speed le ${d}. Document récapitulatif, sans valeur de facture.`, rate: (c, r) => `Commission : ${c} % (courses, livraison) · ${r} % (restaurants)`, all: 'Tous les relevés de la semaine', allT: 'Récapitulatif de la semaine', who: 'Nom', prov: 'Semaine en cours : montants provisoires.', wait: 'Préparation du PDF…', fail: 'PDF impossible ici. Réessayez ou mettez à jour l’application.' },
  ar: { title: 'كشف أسبوعي', list: 'الكشوف الأسبوعية (تلقائية كل أسبوع)', week: (a, b) => `الأسبوع من ${a} إلى ${b}`, cur: 'جارٍ', pdf: 'PDF', none: 'لا توجد طلبات منتهية بعد.',
    drv: 'سائق / مقدّم خدمة', rst: 'مطعم / متجر', date: 'التاريخ', no: 'رقم', svc: 'الخدمة', gross: 'المبلغ', comm: 'عمولة Speed', net: 'الصافي', mode: 'الدفع', cash: 'نقداً', wal: 'رصيد Speed',
    tGross: 'الإجمالي', tComm: 'عمولة Speed', tNet: 'ربحك الصافي', tCash: 'عمولة يجب دفعها لـ Speed (طلبات مدفوعة نقداً)', tWal: 'أضيف مسبقاً إلى رصيدك في Speed', orders: 'الطلبات',
    gen: d => `حُسب تلقائياً من Speed بتاريخ ${d}. كشف ملخّص وليس فاتورة.`, rate: (c, r) => `العمولة: ${c}٪ (التوصيل والخدمات) · ${r}٪ (المطاعم)`, all: 'كل كشوف الأسبوع', allT: 'ملخّص الأسبوع', who: 'الاسم', prov: 'الأسبوع الجاري: مبالغ مؤقتة.', wait: 'جارٍ تحضير PDF…', fail: 'تعذّر إنشاء PDF هنا. حاول مجدداً أو حدّث التطبيق.' },
  en: { title: 'Weekly statement', list: 'Weekly statements (automatic, every week)', week: (a, b) => `Week ${a} – ${b}`, cur: 'in progress', pdf: 'PDF', none: 'No completed orders yet.',
    drv: 'Driver / provider', rst: 'Restaurant / shop', date: 'Date', no: 'No.', svc: 'Service', gross: 'Amount', comm: 'Speed commission', net: 'Net', mode: 'Payment', cash: 'Cash', wal: 'Speed balance',
    tGross: 'Gross total', tComm: 'Speed commission', tNet: 'Your net profit', tCash: 'Commission to pay Speed (cash orders)', tWal: 'Already credited to your Speed balance', orders: 'Orders',
    gen: d => `Calculated automatically by Speed on ${d}. Summary document, not an invoice.`, rate: (c, r) => `Commission: ${c}% (rides, delivery) · ${r}% (restaurants)`, all: 'All statements of the week', allT: 'Week summary', who: 'Name', prov: 'Current week: provisional amounts.', wait: 'Preparing PDF…', fail: 'PDF not possible here. Try again or update the app.' }
};
const DAY = 864e5, TZ = 3 * 36e5; // heure de Syrie (UTC+3)
export const weekStart = ts => { const d = new Date(ts + TZ), wd = (d.getUTCDay() + 6) % 7; return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - wd * DAY - TZ; };
const r2 = n => Math.round(n * 100) / 100;

export function initStatements(ctx) {
  const { esc } = ctx;
  const s = (k, ...x) => { const v = (TX[ctx.lang()] || TX.fr)[k] ?? TX.fr[k]; return typeof v === 'function' ? v(...x) : v; };
  const dfmt = ts => new Date(ts + TZ).toLocaleDateString(ctx.lang() === 'ar' ? 'ar-SY' : ctx.lang() === 'en' ? 'en-GB' : 'fr-FR', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' });
  const span = wk => s('week', dfmt(wk), dfmt(wk + 6 * DAY));
  let frozen = {};

  // ---- calcul ----
  function compute(uid, role, wk, orders) {
    const c = ctx.comm(), rc = ctx.rcomm(), end = wk + 7 * DAY;
    const mine = orders.filter(o => o.status === 3 && (o.doneAt || 0) >= wk && (o.doneAt || 0) < end && (role === 'resto' ? o.rid === uid : o.pid === uid))
      .sort((a, b) => (a.doneAt || 0) - (b.doneAt || 0));
    const lines = mine.map(o => {
      const food = o.service === 'food' && o.fee != null;
      // commande téléphone / WhatsApp envoyée par le restaurant : pas de commission sur son montant, seulement sur la livraison (chauffeur)
      const gross = role === 'resto' ? (o.src === 'store' ? 0 : +o.sub || 0) : food ? +o.fee || 0 : (+o.total || 0) + (+o.cdisc || 0) - Math.max(0, +o.tip || 0), tip = role === 'resto' ? 0 : Math.max(0, +o.tip || 0);
      const rcx = role === 'resto' && ctx.restoComm ? ctx.restoComm(uid) : null, cm = role === 'resto' ? r2(gross * (rcx != null ? rcx : rc) / 100) : split(o, ctx.commOf ? ctx.commOf(o) : c).speed;
      return { at: o.doneAt, no: o.no || '', svc: o.service, gross: r2(gross + tip), comm: cm, net: r2(gross + tip - cm), wal: o.paid === 'wallet' };
    });
    const sum = f => r2(lines.reduce((a, l) => a + f(l), 0));
    return { uid, role, wk, lines, c, rc, gross: sum(l => l.gross), comm: sum(l => l.comm), net: sum(l => l.net), cashComm: sum(l => l.wal ? 0 : l.comm), walNet: sum(l => l.wal ? l.net : 0), at: Date.now() };
  }
  const get = (uid, role, wk) => { const f = frozen[wk + '_' + uid]; return f && f.role === role ? f : compute(uid, role, wk, ctx.orders()); };
  const weeks = (n = 10) => { const w0 = weekStart(Date.now()); return Array.from({ length: n }, (_, i) => w0 - i * 7 * DAY); };

  // ---- document (HTML puis PDF) ----
  function docHtml(st, info) {
    const L = ctx.lang(), m = n => esc(ctx.money(n));
    const rows = st.lines.map(l => `<tr><td>${esc(dfmt(l.at))}</td><td>${esc(l.no)}</td><td>${esc(ctx.svName(l.svc))}</td><td class="n">${m(l.gross)}</td><td class="n">${m(l.comm)}</td><td class="n">${m(l.net)}</td><td>${esc(l.wal ? s('wal') : s('cash'))}</td></tr>`).join('');
    return `<div class="stdoc" dir="${L === 'ar' ? 'rtl' : 'ltr'}" lang="${L}">
      <div class="sth"><div><div class="stlogo">⚡ Speed</div><div class="stsub">Soueïda</div></div><div class="stt"><b>${esc(s('title'))}</b><span>${esc(span(st.wk))}</span>${st.wk === weekStart(Date.now()) ? `<em>${esc(s('prov'))}</em>` : ''}</div></div>
      <div class="stwho"><div><span>${esc(st.role === 'resto' ? s('rst') : s('drv'))}</span><b>${esc(info.name || '—')}</b>${info.phone ? `<span>${esc(info.phone)}</span>` : ''}</div><div><span>${esc(s('orders'))}</span><b>${st.lines.length}</b></div></div>
      ${st.lines.length ? `<table><thead><tr><th>${esc(s('date'))}</th><th>${esc(s('no'))}</th><th>${esc(s('svc'))}</th><th>${esc(s('gross'))}</th><th>${esc(s('comm'))}</th><th>${esc(s('net'))}</th><th>${esc(s('mode'))}</th></tr></thead><tbody>${rows}</tbody></table>` : `<p>${esc(s('none'))}</p>`}
      <div class="sttot"><div><span>${esc(s('tGross'))}</span><b>${m(st.gross)}</b></div><div><span>${esc(s('tComm'))}</span><b>− ${m(st.comm)}</b></div><div class="big"><span>${esc(s('tNet'))}</span><b>${m(st.net)}</b></div>
        <div><span>${esc(s('tWal'))}</span><b>${m(st.walNet)}</b></div><div class="due"><span>${esc(s('tCash'))}</span><b>${m(st.cashComm)}</b></div></div>
      <p class="stfoot">${esc(s('rate', st.c, st.rc))}<br>${esc(s('gen', dfmt(st.at) + ' ' + new Date(st.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })))}</p></div>`;
  }
  function sumHtml(wk, list) {
    const L = ctx.lang(), m = n => esc(ctx.money(n));
    const rows = list.map(x => `<tr><td>${esc(x.info.name || x.st.uid.slice(0, 8))}</td><td>${esc(x.st.role === 'resto' ? s('rst') : s('drv'))}</td><td class="n">${x.st.lines.length}</td><td class="n">${m(x.st.gross)}</td><td class="n">${m(x.st.comm)}</td><td class="n">${m(x.st.net)}</td><td class="n">${m(x.st.cashComm)}</td></tr>`).join('');
    const t = f => list.reduce((a, x) => a + x.st[f], 0);
    return `<div class="stdoc" dir="${L === 'ar' ? 'rtl' : 'ltr'}" lang="${L}"><div class="sth"><div><div class="stlogo">⚡ Speed</div><div class="stsub">Soueïda</div></div><div class="stt"><b>${esc(s('allT'))}</b><span>${esc(span(wk))}</span></div></div>
      <table><thead><tr><th>${esc(s('who'))}</th><th></th><th>${esc(s('orders'))}</th><th>${esc(s('gross'))}</th><th>${esc(s('comm'))}</th><th>${esc(s('net'))}</th><th>${esc(s('tCash'))}</th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr><td colspan="3"></td><td class="n">${m(t('gross'))}</td><td class="n">${m(t('comm'))}</td><td class="n">${m(t('net'))}</td><td class="n">${m(t('cashComm'))}</td></tr></tfoot></table>
      <p class="stfoot">${esc(s('gen', dfmt(Date.now())))}</p></div>`;
  }
  const load = src => new Promise((ok, ko) => { if (document.querySelector(`script[src="${src}"]`)) return ok(); const e = document.createElement('script'); e.src = src; e.onload = ok; e.onerror = ko; document.head.appendChild(e); });
  async function makePdf(html, name, btn) {
    const old = btn ? btn.textContent : ''; if (btn) { btn.disabled = true; btn.textContent = s('wait'); }
    const host = document.createElement('div'); host.className = 'sthost'; host.innerHTML = html; document.body.appendChild(host);
    try {
      await load('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
      await load('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
      await (document.fonts ? document.fonts.ready : Promise.resolve());
      const cv = await window.html2canvas(host.firstElementChild, { scale: 2, backgroundColor: '#ffffff' });
      const { jsPDF } = window.jspdf, pdf = new jsPDF({ unit: 'mm', format: 'a4' }), W = 210, H = 297, ph = cv.width * H / W;
      for (let y = 0, i = 0; y < cv.height; y += ph, i++) {
        const part = document.createElement('canvas'); part.width = cv.width; part.height = Math.min(ph, cv.height - y);
        part.getContext('2d').drawImage(cv, 0, y, cv.width, part.height, 0, 0, cv.width, part.height);
        if (i) pdf.addPage(); pdf.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, W, part.height * W / cv.width);
      }
      if (ctx.native && ctx.native()) await ctx.native()({ name, data: pdf.output('datauristring').split(',')[1] });
      else pdf.save(name);
    } catch (e) { console.warn(e); alert(s('fail')); }
    finally { host.remove(); if (btn) { btn.disabled = false; btn.textContent = old; } }
  }
  const fname = (st, info) => `Speed-releve-${new Date(st.wk + TZ).toISOString().slice(0, 10)}-${String(info.name || st.uid).normalize('NFKD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'compte'}.pdf`;

  // ---- liste pour le chauffeur / restaurant ----
  function listHtml(uid, role) {
    const w0 = weekStart(Date.now());
    const rows = weeks().map(wk => ({ wk, st: get(uid, role, wk) })).filter(x => x.wk === w0 || x.st.lines.length);
    return `<div class="card stlist"><b>📄 ${esc(s('list'))}</b>${rows.map(x => `<div class="strow"><div><b>${esc(span(x.wk))}</b>${x.wk === w0 ? ` <span class="pill">${esc(s('cur'))}</span>` : ''}<div class="note">${x.st.lines.length} · ${esc(s('net'))} ${esc(ctx.money(x.st.net))}${x.st.cashComm ? ` · ${esc(s('comm'))} ${esc(ctx.money(x.st.cashComm))}` : ''}</div></div>
      <button data-stpdf="${x.wk}" data-uid="${esc(uid)}" data-role="${role}">⬇️ ${esc(s('pdf'))}</button></div>`).join('')}</div>`;
  }
  // ---- admin : semaine choisie, tous les comptes ----
  let aw = null, lastPeople = [];
  function adminHtml(people) {
    lastPeople = people;
    const w0 = weekStart(Date.now()); if (aw == null) aw = w0 - 7 * DAY;
    const list = people.map(p => ({ info: p, st: get(p.id, p.role, aw) })).filter(x => x.st.lines.length).sort((a, b) => b.st.gross - a.st.gross);
    return `<div class="card stlist"><h3>📄 ${esc(s('list'))}</h3><div class="fchips">${weeks(8).map(wk => `<button data-stwk="${wk}" class="${wk === aw ? 'on' : ''}">${esc(dfmt(wk))}${wk === w0 ? ' · ' + esc(s('cur')) : ''}</button>`).join('')}</div>
      <div class="note">${esc(span(aw))}</div>
      ${list.length ? `<button class="pri" data-stall="${aw}">⬇️ ${esc(s('all'))}</button>` + list.map(x => `<div class="strow"><div><b>${esc(x.info.name || x.st.uid.slice(0, 8))}</b> <span class="note">${esc(x.st.role === 'resto' ? s('rst') : s('drv'))}</span><div class="note">${x.st.lines.length} · ${esc(s('gross'))} ${esc(ctx.money(x.st.gross))} · ${esc(s('comm'))} ${esc(ctx.money(x.st.comm))} · ${esc(s('net'))} ${esc(ctx.money(x.st.net))}</div></div><button data-stpdf="${aw}" data-uid="${esc(x.st.uid)}" data-role="${x.st.role}">⬇️ ${esc(s('pdf'))}</button></div>`).join('') : `<div class="empty">${esc(s('none'))}</div>`}</div>`;
  }
  // Les semaines terminées sont figées (enregistrées) par l'admin : les montants ne changent plus si la commission change ensuite
  let freezing = false;
  async function freeze(people) {
    if (freezing || !ctx.canFreeze()) return; freezing = true;
    try {
      const w0 = weekStart(Date.now());
      for (const wk of weeks(5).filter(w => w < w0)) for (const p of people) {
        const k = wk + '_' + p.id; if (frozen[k]) continue;
        const st = compute(p.id, p.role, wk, ctx.orders()); if (!st.lines.length) continue;
        await ctx.store().put('stmts', k, { ...st, name: p.name || '', phone: p.phone || '' }).catch(e => console.warn('stmt', e));
      }
    } finally { freezing = false; }
  }
  function watch(uid, all) {
    const st = ctx.store(); if (!st) return;
    st.watch('stmts', all ? [] : [['uid', '==', uid]], d => { frozen = {}; d.forEach(x => frozen[x.id] = x); ctx.rerender(); });
  }

  document.addEventListener('click', e => {
    const w = e.target.closest('[data-stwk]'); if (w) { aw = +w.dataset.stwk; ctx.rerender(); return; }
    const b = e.target.closest('[data-stpdf]');
    if (b) { const st = get(b.dataset.uid, b.dataset.role, +b.dataset.stpdf), info0 = ctx.info(b.dataset.uid, b.dataset.role, frozen[b.dataset.stpdf + '_' + b.dataset.uid]), info = info0 && info0.name ? info0 : (lastPeople.find(p => p.id === b.dataset.uid) || info0 || {}); makePdf(docHtml(st, info), fname(st, info), b); return; }
    const a = e.target.closest('[data-stall]');
    if (a) { const wk = +a.dataset.stall, list = (lastPeople.length ? lastPeople : ctx.people()).map(p => ({ info: p, st: get(p.id, p.role, wk) })).filter(x => x.st.lines.length).sort((x, y) => y.st.gross - x.st.gross);
      makePdf(sumHtml(wk, list), `Speed-releves-${new Date(wk + TZ).toISOString().slice(0, 10)}.pdf`, a); }
  });
  return { listHtml, adminHtml, freeze, watch, compute, weekStart, key: () => Object.keys(frozen).length + '' + aw };
}
