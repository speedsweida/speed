// Documents : envoi par morceaux (Firestore, 900 Ko par morceau), versions, scan avec la caméra, aperçu PDF / image / Word / Excel
import { X, $, t, esc, ic, btn, act, FILES, save, g, sheet, toast, NOW, download, fdt, who, can, errTxt } from './core.js?v=__V__';
import { rid, words, guessCat, dayOf } from './logic.js?v=__V__';
import { imagesPdf } from './pdf.js?v=__V__';
export const MAXB = 8400000; const CH = 940000;
const OKT = /^(image\/(jpeg|png|webp|gif)|application\/pdf|text\/(plain|csv)|application\/(msword|vnd\.ms-excel|vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet|presentationml\.presentation)))$/;
const EXT = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', txt: 'text/plain', csv: 'text/csv', doc: 'application/msword', xls: 'application/vnd.ms-excel', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
const mimeOf = f => OKT.test(f.type) ? f.type : EXT[(f.name.split('.').pop() || '').toLowerCase()] || '';
export const fsize = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const bmp = async f => { if (window.createImageBitmap) try { return await createImageBitmap(f, { imageOrientation: 'from-image' }); } catch (e) {} return new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('§' + t('eImg'))); i.src = URL.createObjectURL(f); }); };
/** Photo réduite (réseau lent) ; doc = scan : contraste renforcé, noir et blanc */
export async function shrink(f, max = 1600, ql = .78, doc) {
  const b = await bmp(f), k = Math.min(1, max / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
  const x = c.getContext('2d', { willReadFrequently: !!doc }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height);
  if (doc) { const im = x.getImageData(0, 0, c.width, c.height), d = im.data, W = c.width, H = c.height, B = 32, bw = Math.ceil(W / B), bh = Math.ceil(H / B), m = new Float32Array(bw * bh), n = new Float32Array(bw * bh);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) { const l = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; d[i] = l; const q = ((p / W | 0) / B | 0) * bw + ((p % W) / B | 0); if (l > 60) { m[q] += l; n[q]++; } }
    for (let i = 0; i < m.length; i++) m[i] = n[i] ? m[i] / n[i] : 180; // fond local : efface les ombres
    for (let i = 0, p = 0; i < d.length; i += 4, p++) { const fx = Math.min(bw - 1, Math.max(0, (p % W) / B - .5)), fy = Math.min(bh - 1, Math.max(0, (p / W | 0) / B - .5)), x0 = fx | 0, y0 = fy | 0, x1 = Math.min(bw - 1, x0 + 1), y1 = Math.min(bh - 1, y0 + 1), u = fx - x0, v = fy - y0; const bg = (m[y0 * bw + x0] * (1 - u) + m[y0 * bw + x1] * u) * (1 - v) + (m[y1 * bw + x0] * (1 - u) + m[y1 * bw + x1] * u) * v; let l = d[i] / bg * 255; l = (l - 110) * 1.9; d[i] = d[i + 1] = d[i + 2] = l < 0 ? 0 : l > 255 ? 255 : l; } x.putImageData(im, 0, 0); }
  return new Promise((r, j) => c.toBlob(o => o ? r(Object.assign(o, { w: c.width, h: c.height })) : j(new Error('§' + t('eImg'))), 'image/jpeg', ql));
}
const bytes = async b => new Uint8Array(await b.arrayBuffer());
async function ready(f) { const mime = mimeOf(f); if (!mime) throw new Error('§' + t('eType', f.name)); if (/^image\/(jpeg|png|webp)$/.test(mime) && f.size > 350000) { const s = await shrink(f); return { b: await bytes(s), mime: 'image/jpeg', name: f.name.replace(/\.\w+$/, '') + '.jpg' }; } if (f.size > MAXB) throw new Error('§' + t('eBig', f.name)); return { b: await bytes(f), mime, name: f.name }; }
const chunks = (id, v, b) => { const L = []; for (let i = 0; i * CH < b.length || i === 0; i++) L.push({ p: `tmFiles/${id}/c/${v}_${i}`, op: 'set', d: { b: b.slice(i * CH, (i + 1) * CH) } }); return L; };
/** Envoie des fichiers ; m : { pid, pname, cat, conf, lib, cid, vis } → [{ id, name, mime }] */
export async function upload(L, m = {}) {
  const R = []; for (const f of L) { const { b, mime, name } = await ready(f), id = rid(), now = Date.now(), C = chunks(id, 1, b), cat = m.cat || guessCat(name, mime);
    const d = { name: name.slice(0, 160), cat, mime, size: b.length, n: C.length, v: 1, cur: 1, vers: [{ v: 1, n: C.length, by: X.me.id, at: now, size: b.length, name: name.slice(0, 160), mime }], uid: X.me.id, updBy: X.me.id, ts: NOW, upd: now, day: dayOf(now), pid: m.pid || '', pname: m.pname || '', cid: m.cid || '', conf: !!m.conf, lib: !!m.lib, arch: false, vis: [...new Set([X.me.id, ...(m.vis || [])])].slice(0, 60), words: words(name, m.pname, m.title) };
    await save([{ p: 'tmFiles/' + id, op: 'set', d, a: ['doc_add', d.name] }, ...C]); R.push({ id, name: d.name, mime }); } return R;
}
export async function newVersion(d, f) { const { b, mime, name } = await ready(f), v = d.v + 1, C = chunks(d.id, v, b); await save([{ p: 'tmFiles/' + d.id, op: 'upd', d: { v, cur: v, n: C.length, size: b.length, mime, name: name.slice(0, 160), vers: [...d.vers, { v, n: C.length, by: X.me.id, at: Date.now(), size: b.length, name: name.slice(0, 160), mime }], words: words(name, d.pname), upd: Date.now(), updBy: X.me.id }, a: ['doc_ver', `${name} · v${v}`] }, ...C], t('saved')); }
/** Revenir à une ancienne version = nouvelle ligne dans l'historique qui pointe vers l'ancien contenu */
export async function backTo(d, v) { const o = d.vers.find(x => x.v === v), c = o.c || o.v; await save([{ p: 'tmFiles/' + d.id, op: 'upd', d: { v: d.v + 1, cur: c, n: o.n, size: o.size, mime: o.mime, name: o.name, vers: [...d.vers, { ...o, v: d.v + 1, c, from: v, by: X.me.id, at: Date.now() }], upd: Date.now(), updBy: X.me.id }, a: ['doc_back', `${o.name} · v${v}`] }], t('saved')); }
export async function content(d, c, n) { const P = await Promise.all(Array.from({ length: n || d.n }, (_, i) => g(`tmFiles/${d.id}/c/${c || d.cur}_${i}`, 600000))); if (P.some(x => !x)) throw new Error('§' + t('eGone')); const b = new Uint8Array(P.reduce((a, x) => a + x.b.length, 0)); let i = 0; for (const x of P) { b.set(x.b, i); i += x.b.length; } return b; }

// ---------- choix des pièces dans un formulaire ----------
const draw = k => { const u = $(`[data-files="${k}"] ul`); if (u) u.innerHTML = (FILES[k] || []).map((f, i) => `<li>${ic('docs', 16)}<span dir="auto">${esc(f.name)}</span><small>${fsize(f.size)}</small>${btn('fDel', '', { i: 'x', c: 'ico', v: k + ':' + i, z: 14, aria: t('remove') })}</li>`).join(''); };
export const pickFile = (o = {}) => new Promise(r => { const i = document.createElement('input'); i.type = 'file'; if (o.cam) { i.accept = 'image/*'; i.setAttribute('capture', 'environment'); } else i.accept = o.accept || Object.keys(EXT).map(e => '.' + e).join(','); i.multiple = !!o.multi; i.style.display = 'none'; i.id = 'picker'; i.onchange = () => { r([...i.files]); i.remove(); }; i.oncancel = () => { r([]); i.remove(); }; const old = $('#picker'); if (old) old.remove(); document.body.append(i); i.click(); });
act.fAdd = async v => { const [k, m] = v.split(':'); let L; if (m === 'scan') { const p = await scanPages(k); if (p) L = [p]; } else L = await pickFile({ cam: m === 'cam', multi: m === 'file' }); if (L && L.length) { FILES[k] = [...(FILES[k] || []), ...L].slice(0, 10); draw(k); } };
act.fDel = v => { const [k, i] = v.split(':'); FILES[k].splice(+i, 1); draw(k); };
/** Scanner : une ou plusieurs pages photographiées → un PDF. La zone s'affiche dans le formulaire déjà ouvert (rien n'est perdu). */
let SC = null;
async function scanPages(k) { const host = $(`[data-files="${k}"]`); if (!host) return null; if (SC) SC.done(null); const box = document.createElement('div'); box.className = 'scan'; host.append(box);
  return new Promise(r => { const S = SC = { P: [], bw: true, done: x => { box.remove(); SC = null; r(x); } };
    S.draw = () => { box.innerHTML = `<b>${esc(t('scanT'))}</b><div class="pgs">${S.P.map((p, i) => `<figure><img src="${p.u}" alt="${esc(t('page'))} ${i + 1}">${btn('scDel', '', { i: 'x', c: 'ico', v: i, z: 14, aria: t('remove') })}</figure>`).join('')}</div><label class="chk f"><input type="checkbox" data-a-change="scBw"${S.bw ? ' checked' : ''}><span>${esc(t('scanBw'))}</span></label><div class="row">${btn('scAdd', t('scanAdd'), { i: 'cam' })}${btn('scOk', t('scanOk', S.P.length), { c: 'pri', dis: !S.P.length })}${btn('scNo', t('cancel'))}</div>`; }; S.draw(); act.scAdd(); }); }
const proc = async p => { p.b = await shrink(p.f, 1700, .72, SC && SC.bw); if (p.u) URL.revokeObjectURL(p.u); p.u = URL.createObjectURL(p.b); };
act.scAdd = async () => { const S = SC, L = await pickFile({ cam: true }); for (const f of L) { const p = { f }; try { await proc(p); S.P.push(p); } catch (e) { toast(errTxt(e), 1); } } if (S === SC) S.draw(); };
act.scDel = v => { SC.P.splice(+v, 1); SC.draw(); }; act.scNo = () => SC.done(null); act.scBw = async (v, el) => { SC.bw = el.checked; for (const p of SC.P) await proc(p); SC.draw(); };
act.scOk = async () => { const b = imagesPdf(await Promise.all(SC.P.map(async p => ({ b: await bytes(p.b), w: p.b.w, h: p.b.h })))); SC.done(new File([b], `scan-${dayOf(Date.now())}-${rid().slice(-4)}.pdf`, { type: 'application/pdf' })); };

// ---------- aperçu ----------
const inflate = async b => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
/** Lit un fichier Word / Excel (archive ZIP) : { chemin: texte } pour les chemins demandés */
export async function unzip(b, want) { const v = new DataView(b.buffer, b.byteOffset, b.length), R = {}, D = new TextDecoder(); let e = b.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('zip'); let p = v.getUint32(e + 16, true); const n = v.getUint16(e + 10, true);
  for (let i = 0; i < n; i++) { const m = v.getUint16(p + 10, true), cs = v.getUint32(p + 20, true), us = v.getUint32(p + 24, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true), nm = D.decode(b.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl; if (!want.test(nm) || us > 2e7) continue; const s = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true), raw = b.subarray(s, s + cs); R[nm] = D.decode(m ? await inflate(raw) : raw); } return R; }
const xml = s => new DOMParser().parseFromString(s, 'application/xml'), tagN = (d, n) => [...d.getElementsByTagNameNS('*', n)];
export async function officeHtml(b, mime) {
  if (/wordprocessing/.test(mime)) { const z = await unzip(b, /^word\/document\.xml$/), d = xml(z['word/document.xml']), row = p => tagN(p, 't').map(x => x.textContent).join(''); const body = tagN(d, 'body')[0]; return `<div class="doc">${[...body.children].slice(0, 600).map(e => e.localName === 'tbl' ? `<table>${tagN(e, 'tr').map(r => `<tr>${tagN(r, 'tc').map(c => `<td dir="auto">${esc(row(c))}</td>`).join('')}</tr>`).join('')}</table>` : `<p dir="auto">${esc(row(e))}</p>`).join('')}</div>`; }
  const z = await unzip(b, /^xl\/(sharedStrings|worksheets\/sheet1)\.xml$/), S = z['xl/sharedStrings.xml'] ? tagN(xml(z['xl/sharedStrings.xml']), 'si').map(x => tagN(x, 't').map(y => y.textContent).join('')) : [];
  const col = r => { let n = 0; for (const c of r.replace(/\d+/g, '')) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
  return `<div class="doc tblw"><table>${tagN(xml(z['xl/worksheets/sheet1.xml']), 'row').slice(0, 300).map(r => { const A = []; for (const c of tagN(r, 'c')) { const v = tagN(c, 'v')[0], ty = c.getAttribute('t'); A[Math.min(40, col(c.getAttribute('r') || 'A'))] = ty === 's' ? S[+v.textContent] : ty === 'inlineStr' ? tagN(c, 't').map(x => x.textContent).join('') : v ? v.textContent : ''; } return `<tr>${Array.from(A, x => `<td dir="auto">${esc(x ?? '')}</td>`).join('')}</tr>`; }).join('')}</table></div>`;
}
let URLS = []; const url = (b, m) => { const u = URL.createObjectURL(new Blob([b], { type: m })); URLS.push(u); return u; };
export async function preview(id, ver) {
  sheet('…', `<p class="load">${esc(t('loading'))}</p>`, { wide: 1 }); let d; try { d = await g('tmFiles/' + id); if (!d) throw new Error('§' + t('eGone')); const v = ver ? d.vers.find(x => x.v === +ver) : null, o = v || d, b = await content(d, v ? v.c || v.v : d.cur, o.n); URLS.forEach(URL.revokeObjectURL); URLS = []; let h;
    if (/^image\//.test(o.mime)) h = `<img class="pv" alt="${esc(o.name)}" src="${url(b, o.mime)}">`;
    else if (o.mime === 'application/pdf') h = `<iframe class="pv" title="${esc(o.name)}" src="${url(b, o.mime)}"></iframe>`;
    else if (/^text\//.test(o.mime)) h = `<pre class="doc" dir="auto">${esc(new TextDecoder().decode(b.subarray(0, 200000)))}</pre>`;
    else if (/wordprocessingml|spreadsheetml/.test(o.mime)) h = await officeHtml(b, o.mime).catch(() => `<p class="lead">${esc(t('noPrev'))}</p>`); else h = `<p class="lead">${esc(t('noPrev'))}</p>`;
    act._dl = () => download(b, o.name, o.mime); act._op = () => window.open(url(b, o.mime), '_blank');
    sheet(o.name, `<div class="row">${btn('_dl', t('download'), { i: 'dl', c: 'pri' })}${/pdf|^image/.test(o.mime) ? btn('_op', t('openTab'), { i: 'go' }) : ''}</div><p class="mut">${esc(who(o.by || d.uid))} · ${fdt(o.at || d.upd)} · ${fsize(o.size)} · v${o.v}</p>${h}`, { wide: 1 });
  } catch (e) { sheet(t('docs'), `<p class="err">${esc(errTxt(e))}</p>`); }
}
act.fView = v => { const [id, ver] = v.split(':'); preview(id, ver); };
export const chips = L => (L || []).length ? `<div class="chips">${L.map(f => `<button type="button" class="chip" data-a="fView" data-v="${f.id}">${ic('clip', 14)}<span dir="auto">${esc(f.name)}</span></button>`).join('')}</div>` : '';
export const canEditFile = d => (can('docs_all') && (!d.conf || can('docs_conf'))) || (can('docs') && d.uid === X.me.id && !d.lib) || (d.lib && can('library'));
