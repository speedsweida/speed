// Contrat → pages A4 → PDF (arabe dessiné par le navigateur, comme les factures). Contenu : uniquement le contrat enregistré par le serveur.
const LIB = ['js/vendor/pdf/html2canvas.min.js', 'js/vendor/pdf/jspdf.umd.min.js'];
const load = src => new Promise((ok, ko) => { if (src.includes('html2canvas') ? window.html2canvas : window.jspdf) return ok(); const e = document.createElement('script'); e.src = src; e.onload = ok; e.onerror = ko; document.head.appendChild(e); });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const when = ts => new Date(ts).toLocaleString('ar-SY-u-nu-latn', { timeZone: 'Asia/Damascus', dateStyle: 'long', timeStyle: 'medium' });
const okPath = d => typeof d === 'string' && d.length < 60000 && /^(?:[ML]\d{1,3} \d{1,3})+$/.test(d);
export const css = () => { if (document.getElementById('ctrcss')) return; const l = document.createElement('link'); l.id = 'ctrcss'; l.rel = 'stylesheet'; l.href = new URL('../css/contracts.css?v=__V__', import.meta.url).href; document.head.appendChild(l); return new Promise(r => { l.onload = l.onerror = r; }); };
/** Signature (chemin vérifié) → image PNG */
export function sigImg(path) {
  if (!okPath(path)) return ''; const c = document.createElement('canvas'); c.width = 1200; c.height = 400; const g = c.getContext('2d'); g.scale(2, 2); g.lineWidth = 3; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#0b1f4b';
  g.stroke(new Path2D(path)); return c.toDataURL('image/png');
}
const proof = (c, s) => `<div class="cd-sig"><h3>التوقيعات</h3><div class="cd-2"><div><b>الطرف الأول</b><p>${esc(c.co.name)}</p><p>${esc(c.co.rep)}</p><p>صدر العقد عن Speed بتاريخ ${esc(when(c.sentAt))}</p></div>
  <div><b>الطرف الثاني</b>${s ? `<p>${esc(s.name)}</p><img alt="" src="${sigImg(s.path)}"><p>وُقّع إلكترونياً بتاريخ ${esc(when(s.at))} (توقيت دمشق)</p>` : '<p class="cd-no">غير موقّع بعد</p>'}</div></div>
  ${s ? `<table><tr><td>هوية الموقّع (معرّف الحساب)</td><td dir="ltr">${esc(s.uid)}</td></tr>${s.email ? `<tr><td>البريد الإلكتروني</td><td dir="ltr">${esc(s.email)}</td></tr>` : ''}<tr><td>إصدار العقد</td><td>${esc(c.rev)}</td></tr><tr><td>بصمة العقد SHA-256</td><td dir="ltr">${esc(s.hash)}</td></tr><tr><td>ختم الخادم</td><td dir="ltr">${esc(s.seal)}</td></tr></table>` : ''}</div>`;
// mise en pages : les paragraphes sont posés un par un ; un paragraphe trop long est coupé entre deux mots
function paginate(host, c, s) {
  const H = 1123, pages = []; let box = null;
  const page = () => { const p = document.createElement('div'); p.className = 'cd-page'; p.dir = 'rtl'; p.innerHTML = `<header><img src="icons/speed-logo-512.png" alt=""><b>Speed</b><span dir="ltr">${esc(c.no)}</span></header><div class="cd-body"></div><footer></footer>`; host.appendChild(p); pages.push(p); box = p.querySelector('.cd-body'); };
  const full = () => box.scrollHeight > box.clientHeight + 1;
  const add = el => { box.appendChild(el); if (!full()) return; el.remove(); if (box.children.length) { page(); box.appendChild(el); if (!full()) return; el.remove(); }
    const w = el.textContent.split(' '); if (w.length < 2) { box.appendChild(el); return; }
    let lo = 1, hi = w.length - 1; box.appendChild(el); while (lo < hi) { const m = (lo + hi + 1) >> 1; el.textContent = w.slice(0, m).join(' '); if (full()) hi = m - 1; else lo = m; }
    el.textContent = w.slice(0, lo).join(' '); const n = el.cloneNode(); n.textContent = w.slice(lo).join(' '); page(); add(n); };
  const P = (cls, t) => { const e = document.createElement(cls === 'h' ? 'h1' : 'p'); if (cls === 'a') e.className = 'cd-art'; e.textContent = t; return e; };
  page(); add(P('h', c.title)); const L = c.body.split('\n');
  L.forEach((l, i) => { if (!l.trim()) return; const art = /^المادة\s/.test(l); add(P(art ? 'a' : 'p', l)); void i; });
  const d = document.createElement('div'); d.innerHTML = proof(c, s); add(d.firstElementChild);
  // un titre d'article ne reste jamais seul en bas d'une page
  pages.forEach((p, i) => { const b = p.querySelector('.cd-body'), z = b.lastElementChild; if (z && z.className === 'cd-art' && pages[i + 1]) pages[i + 1].querySelector('.cd-body').prepend(z); p.querySelector('footer').textContent = `العقد ${c.no} — الإصدار ${c.rev} — صفحة ${i + 1} من ${pages.length}`; void H; });
  return pages;
}
/** c : contrat ; s : signature ou null ; native : enregistrement par l'appli Android (ou null) */
export async function contractPdf(c, s, native) {
  await css(); const host = document.createElement('div'); host.className = 'cd-host'; document.body.appendChild(host);
  const name = `Speed-contract-${c.no}${s ? '-signed' : ''}.pdf`;
  try {
    if (document.fonts) await document.fonts.ready; const pages = paginate(host, c, s);
    await Promise.all([...host.querySelectorAll('img')].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
    window.__lastCtrPdf = { name, text: host.innerText, pages: pages.length };
    for (const x of LIB) await load(x);
    const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true });
    for (let i = 0; i < pages.length; i++) { const cv = await window.html2canvas(pages[i], { scale: 2, backgroundColor: '#ffffff' }); if (i) doc.addPage(); doc.addImage(cv.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, 210, 297); }
    doc.setProperties({ title: c.no, author: c.co.name, subject: 'SHA-256 ' + c.hash, creator: 'Speed' }); window.__lastCtrPdf.real = doc.getNumberOfPages();
    if (native) await native({ name, data: doc.output('datauristring').split(',')[1] }); else doc.save(name);
    return true;
  } finally { host.remove(); }
}
