// Contrat → PDF, écrit directement (sans bibliothèque ni service extérieur). Le MÊME code sert au serveur (pièce jointe de l'e-mail)
// et aux applis (téléchargement) : c'est le même document. Arabe : liaison des lettres, voyelles, sens d'écriture mixte.
import { FD, FZ, LOGO } from './ctrfont.js?v=__V__';
const bin = b => { const s = atob(b), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
const G = cp => FD.g[cp], isMark = c => (c >= 0x64b && c <= 0x652) || c === 0x670, AR = /[؀-ۿ]/;
const MIR = { '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<', '«': '»', '»': '«' };
const joinsNext = c => { const f = FD.forms[c]; return c === 0x640 || !!(f && f[2]); }, joinsPrev = c => { const f = FD.forms[c]; return c === 0x640 || !!(f && f[1]); };
/** Mot arabe (ordre de lecture) → signes [{ g, w, marks }] en ordre de lecture */
function shape(t) {
  const C = []; for (const ch of t.normalize('NFC')) { const c = ch.codePointAt(0); if (isMark(c)) { if (C.length) C[C.length - 1].m.push(c); } else if (c >= 0x200b && c <= 0x200f) continue; else C.push({ c, m: [] }); }
  const out = []; for (let i = 0; i < C.length; i++) {
    const x = C[i], pv = i > 0 && joinsNext(C[i - 1].c) && joinsPrev(x.c); let cp, uni = [x.c], m = x.m;
    const L = x.c === 0x644 && C[i + 1] && FD.lig[C[i + 1].c];
    if (L) { cp = L[pv ? 1 : 0]; uni.push(C[i + 1].c); m = m.concat(C[i + 1].m); i++; }
    else { const f = FD.forms[x.c], nx = C[i + 1] && joinsNext(x.c) && joinsPrev(C[i + 1].c); cp = f ? f[pv && nx ? 3 : pv ? 1 : nx ? 2 : 0] || f[0] : x.c; }
    const g = G(cp); if (!g) { if (x.c > 0x20) out.push({ g: 0, w: 500, m: [], cp: 0, u: uni }); continue; }
    // chadda + voyelle : un seul signe
    if (m.length > 1 && m.includes(0x651)) { const v = m.find(k => FD.duo[k]); if (v) m = [FD.duo[v], ...m.filter(k => k !== 0x651 && k !== v)]; }
    const sh = m.includes(0x651); out.push({ g: g[0], w: g[1], cp, u: uni, m: m.map(k => { const d = FD.delta[k], a = d && (d[0] ? FD.dn : FD.up)[cp]; const q = G(k); return q && d ? { g: q[0], x: (a ? a[0] : g[1] / 2 - 180) + d[1], y: (a ? a[1] : 0) + d[2] + (sh && k !== 0x651 && !d[0] ? 230 : 0), u: [k] } : null; }).filter(Boolean) });
  } return out;
}
/** Ligne (ordre de lecture) → morceaux [{ ltr, t }] : mots latins, nombres, dates, adresses gardés de gauche à droite */
export function runs(line) {
  const out = [], at = /[A-Za-z0-9À-ÿ+](?:[A-Za-z0-9À-ÿ@._\-+/:#&'’]*[A-Za-z0-9À-ÿ])?/g; let i = 0, m;
  while ((m = at.exec(line))) { if (m.index > i) out.push({ ltr: false, t: line.slice(i, m.index) }); out.push({ ltr: true, t: m[0], a: /[A-Za-zÀ-ÿ]/.test(m[0]) }); i = m.index + m[0].length; }
  if (i < line.length) out.push({ ltr: false, t: line.slice(i) });
  // « Speed Sweida », « OS 12 » : suite latine réunie si seul un blanc ou un signe la coupe
  for (let k = 0; k + 2 < out.length;) { const [a, s, b] = out.slice(k, k + 3); if (a.ltr && a.a && !s.ltr && b.ltr && !AR.test(s.t) && s.t.length <= 3 && !/[()«»]/.test(s.t)) out.splice(k, 3, { ltr: true, a: true, t: a.t + s.t + b.t }); else k++; }
  return out;
}
/** Signes d'une ligne, de gauche à droite sur la page */
function visual(line) {
  const V = []; for (const r of runs(line).reverse()) { if (r.ltr) { for (const ch of r.t) { const g = G(ch.codePointAt(0)); V.push(g ? { g: g[0], w: g[1], m: [], u: [ch.codePointAt(0)] } : { g: 0, w: 500, m: [], u: [63] }); } } else V.push(...shape([...r.t].map(c => MIR[c] || c).join('')).reverse()); } return V;
}
const WC = new Map(); const width = (t, z) => { let w = WC.get(t); if (w === undefined) { w = visual(t).reduce((a, x) => a + x.w, 0); if (WC.size > 4000) WC.clear(); WC.set(t, w); } return w * z / 1000; };
export function wrap(t, z, W) {
  const L = []; let cur = ''; const sp = width(' ', z); let w = 0;
  for (let word of t.split(/\s+/)) { let ww = width(word, z); while (ww > W) { if (cur) { L.push(cur); cur = ''; w = 0; } let n = word.length; while (n > 1 && width(word.slice(0, n), z) > W) n--; L.push(word.slice(0, n)); word = word.slice(n); ww = width(word, z); }
    if (cur && w + sp + ww > W) { L.push(cur); cur = word; w = ww; } else { w += cur ? sp + ww : ww; cur = cur ? cur + ' ' + word : word; } }
  if (cur) L.push(cur); return L;
}
const h4 = n => n.toString(16).padStart(4, '0'), n2 = x => (Math.round(x * 100) / 100).toString();
const dt = ts => { const d = new Date(ts + 3 * 3600000), p = x => String(x).padStart(2, '0'); return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} الساعة ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`; };
const okPath = d => typeof d === 'string' && d.length < 60000 && /^(?:[ML]\d{1,3} \d{1,3})+$/.test(d);

/** c : contrat ; s : signature (ou null) ; o.mark : mention en tête (ex. modèle à relire). → octets du PDF */
export function contractPdf(c, s, o = {}) {
  const PW = 595, PH = 842, M = 44, W = PW - 2 * M, TOP = 92, BOT = 56, pages = [], used = new Map(); let P, y;
  const page = () => { P = []; pages.push(P); y = TOP; };
  const hex = (x) => { used.set(x.g, x); return h4(x.g); };
  // texte aligné à droite en xr (ou centré / à gauche) ; gras = même police, contour épaissi
  const text = (t, xr, yy, z, { bold, al = 'r', col = '0.08 0.08 0.08' } = {}) => {
    const V = visual(t), w = V.reduce((a, x) => a + x.w, 0) * z / 1000; let x = al === 'r' ? xr - w : al === 'c' ? xr - w / 2 : xr; const Y = PH - yy;
    P.push(`BT ${col} rg ${col} RG /F1 ${z} Tf ${bold ? `2 Tr ${n2(z * 0.035)} w` : '0 Tr'} 1 0 0 1 ${n2(x)} ${n2(Y)} Tm <${V.map(hex).join('')}> Tj`);
    for (const v of V) { for (const k of v.m) P.push(`1 0 0 1 ${n2(x + k.x * z / 1000)} ${n2(Y + k.y * z / 1000)} Tm <${hex({ ...k, w: 0 })}> Tj`); x += v.w * z / 1000; } P.push('ET'); };
  const room = h => { if (y + h > PH - BOT) page(); };
  const para = (t, z, lh, x = {}) => { const L = wrap(t, z, W); L.forEach((l, i) => { room(i === 0 && x.keep ? lh * x.keep : lh); text(l, x.al === 'c' ? PW / 2 : PW - M, y, z, x); y += lh; }); y += x.after ?? 3; };
  page(); if (o.mark) para(o.mark, 10, 15, { al: 'c', bold: true, col: '0.7 0.14 0.09', after: 12 });
  para(c.title, 17, 26, { al: 'c', bold: true, after: 6 });
  for (const l of c.body.split('\n')) { if (!l.trim()) continue; if (/^المادة\s/.test(l)) { y += 6; para(l.trim(), 12, 18, { bold: true, keep: 3, after: 1 }); } else para(l.trim(), 10.8, 17); }
  // signatures et preuve : jamais coupées entre deux pages
  const R = s ? [['هوية الموقّع (معرّف الحساب)', s.uid], ...(s.email ? [['البريد الإلكتروني', s.email]] : []), ['رقم العقد', c.no], ['إصدار العقد', String(c.rev)], ['بصمة العقد SHA-256', s.hash], ['ختم الخادم', s.seal]] : [], HB = 180 + R.length * 17; y += 10; room(HB);
  const y0 = y, mid = PW / 2 - 8; P.push(`0.72 0.72 0.72 RG 0.8 w ${M} ${PH - y0 - HB + 14} ${W} ${HB - 14} re S`); const xr = PW - M - 14;
  text('التوقيعات', xr, y0 + 24, 13, { bold: true }); text('الطرف الأول', xr, y0 + 48, 11, { bold: true }); text('الطرف الثاني', mid, y0 + 48, 11, { bold: true });
  const fit = (t, x, yy) => text(wrap(t, 10.5, W / 2 - 26)[0] || '—', x, yy, 10.5); fit(c.co.name, xr, y0 + 66); fit(c.co.rep, xr, y0 + 83);
  if (c.sentAt && !o.mark) { text('صدر العقد إلكترونياً عن Speed بتاريخ', xr, y0 + 102, 9.5); text(dt(c.sentAt), xr, y0 + 117, 9.5); }
  if (s) { fit(s.name, mid, y0 + 66); if (okPath(s.path)) { const k = 0.33, ox = mid - 198, oy = y0 + 70; P.push('0.04 0.12 0.29 RG 1.3 w 1 J 1 j ' + s.path.replace(/([ML])(\d+) (\d+)/g, (m, q, a, b) => `${n2(ox + a * k)} ${n2(PH - oy - b * k)} ${q === 'M' ? 'm' : 'l'} `) + 'S 0 J 0 j'); } text('وُقّع إلكترونياً (توقيت دمشق) بتاريخ', mid, y0 + 138, 9.5); text(dt(s.at), mid, y0 + 152, 9.5); }
  else text('غير موقّع', mid, y0 + 66, 10.5, { col: '0.7 0.14 0.09' });
  R.forEach(([k, v], i) => { const yy = y0 + 174 + i * 17; P.push(`0.87 0.87 0.87 RG 0.5 w ${M + 12} ${PH - yy + 11.5} m ${PW - M - 12} ${PH - yy + 11.5} l S`); text(k, xr, yy, 8.5, { col: '0.35 0.35 0.35' }); text(String(v), M + 14, yy, v.length > 50 ? 7.6 : 8.5, { al: 'l' }); });
  pages.forEach((p, i) => { P = p; P.unshift(`q 26 0 0 26 ${PW - M - 26} ${PH - 58} cm /I1 Do Q 0 0.76 1 RG 1.4 w ${M} ${PH - 66} m ${PW - M} ${PH - 66} l S`); text('Speed', PW - M - 34, 51, 15, { bold: true }); text(c.no, M, 50, 10, { al: 'l', col: '0.35 0.35 0.35' });
    P.push(`0.8 0.8 0.8 RG 0.6 w ${M} 40 m ${PW - M} 40 l S`); text(`العقد ${c.no} — الإصدار ${c.rev} — صفحة ${i + 1} من ${pages.length}`, PW / 2, PH - 26, 8.5, { al: 'c', col: '0.35 0.35 0.35' }); });
  // ---------- fichier ----------
  const font = bin(FZ), logo = bin(LOGO), E = new TextEncoder(), parts = [], offs = []; let pos = 0; const add = x => { const b = typeof x === 'string' ? E.encode(x) : x; parts.push(b); pos += b.length; };
  const obj = (n, d, st) => { offs[n] = pos; add(`${n} 0 obj\n${d}`); if (st) { add('\nstream\n'); add(st); add('\nendstream'); } add('\nendobj\n'); };
  const U = [...used.values()].filter(x => x.g).sort((a, b) => a.g - b.g), u16 = t => '<feff' + [...t].map(ch => h4(ch.charCodeAt(0))).join('') + '>';
  add('%PDF-1.5\n'); add(new Uint8Array([37, 226, 227, 207, 211, 10])); obj(1, '<</Type/Catalog/Pages 2 0 R/Lang(ar)/ViewerPreferences<</Direction/R2L/DisplayDocTitle true>>>>'); const K = pages.map((p, i) => 10 + 2 * i); obj(2, `<</Type/Pages/Count ${pages.length}/Kids[${K.map(k => k + ' 0 R').join(' ')}]>>`);
  obj(3, '<</Type/Font/Subtype/Type0/BaseFont/SPEEDA+Cairo-Regular/Encoding/Identity-H/DescendantFonts[4 0 R]/ToUnicode 7 0 R>>');
  obj(4, `<</Type/Font/Subtype/CIDFontType2/BaseFont/SPEEDA+Cairo-Regular/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/FontDescriptor 5 0 R/CIDToGIDMap/Identity/DW 500/W[${U.map(x => `${x.g}[${x.w}]`).join('')}]>>`);
  obj(5, `<</Type/FontDescriptor/FontName/SPEEDA+Cairo-Regular/Flags 4/FontBBox[${FD.bbox.join(' ')}]/ItalicAngle 0/Ascent ${FD.asc}/Descent ${FD.desc}/CapHeight 700/StemV 80/FontFile2 6 0 R>>`); obj(6, `<</Length ${font.length}/Length1 ${FD.len}/Filter/FlateDecode>>`, font);
  let cmap = '/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /S def /CMapType 2 def 1 begincodespacerange <0000> <ffff> endcodespacerange\n'; for (let i = 0; i < U.length; i += 100) { const q = U.slice(i, i + 100); cmap += `${q.length} beginbfchar\n${q.map(x => `<${h4(x.g)}> <${x.u.map(h4).join('')}>`).join('\n')}\nendbfchar\n`; } cmap += 'endcmap end end'; obj(7, `<</Length ${cmap.length}>>`, cmap);
  obj(8, `<</Type/XObject/Subtype/Image/Width 128/Height 128/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${logo.length}>>`, logo);
  obj(9, `<</Title${u16(c.title + ' ' + c.no)}/Author${u16(c.co.name || 'Speed')}/Subject(SHA-256 ${/^[0-9a-f]*$/.test(c.hash || '') ? c.hash || '' : ''})/Producer(Speed)>>`);
  pages.forEach((p, i) => { const t = p.join('\n'); obj(K[i], `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${PW} ${PH}]/Resources<</Font<</F1 3 0 R>>/XObject<</I1 8 0 R>>>>/Contents ${K[i] + 1} 0 R>>`); obj(K[i] + 1, `<</Length ${t.length}>>`, t); });
  const N = 10 + 2 * pages.length, x0 = pos; add(`xref\n0 ${N}\n0000000000 65535 f \n${Array.from({ length: N - 1 }, (_, i) => String(offs[i + 1]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${N}/Root 1 0 R/Info 9 0 R>>\nstartxref\n${x0}\n%%EOF\n`);
  const out = new Uint8Array(pos); let q = 0; for (const b of parts) { out.set(b, q); q += b.length; } return out;
}
export const pdfName = (c, s) => `Speed-contract-${String(c.no).replace(/[^\w-]/g, '')}${s ? '-signed' : ''}.pdf`;
/** Octets → base64 par paquets (grands fichiers) */
export const toB64 = a => { let s = ''; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); };
