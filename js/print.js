// Impression des tickets de commande (Speed Store) — imprimantes thermiques 58 mm et 80 mm
// 4 façons d'imprimer :
//  • « system »    : impression du téléphone / ordinateur (imprimantes USB, Wi-Fi ou Bluetooth installées dans le système)
//  • « bt »        : Bluetooth direct (ESC/POS) — Chrome sur Android ou ordinateur
//  • « usb »       : USB direct (ESC/POS, Web Serial) — Chrome / Edge sur ordinateur
//  • « rawbt »     : application gratuite RawBT (Android) qui envoie le ticket à l'imprimante Bluetooth / USB / Wi-Fi
// Le texte arabe est dessiné en image (comme une photo) : il s'imprime correctement sur toutes les imprimantes ESC/POS.

const PRN_KEY = 'osgo-prn';
export const prnCfg = () => { try { return { mm: 58, via: 'system', auto: false, copies: 1, ...(JSON.parse(localStorage.getItem(PRN_KEY) || '{}')) }; } catch (e) { return { mm: 58, via: 'system', auto: false, copies: 1 }; } };
export const prnSave = c => { try { localStorage.setItem(PRN_KEY, JSON.stringify(c)); } catch (e) {} };
export const prnSupport = () => ({ bt: !!(navigator.bluetooth && navigator.bluetooth.requestDevice), usb: !!(navigator.serial && navigator.serial.requestPort), android: /Android/i.test(navigator.userAgent) });

// ---- contenu du ticket (lignes) ----
// L : { t: texte, s: taille (1 normal, 2 grand), b: gras, a: 'c' | 's' (centre / début), inv: blanc sur noir, kv: [gauche, droite], hr: trait }
export function ticketLines(o, x) {
  const L = [], t = x.t, money = x.money, d = new Date(o.createdAt || Date.now());
  L.push({ t: x.shop || 'Speed', s: 2, b: 1, a: 'c' });
  if (x.branch) L.push({ t: x.branch, a: 'c' });
  L.push({ hr: 1 });
  L.push({ t: (o.no ? (String(x.loc || 'ar').startsWith('ar') ? 'رقم ' : 'n° ') + o.no : '') + (x.test ? ' · TEST' : ''), s: 2, b: 1, a: 'c' });
  L.push({ t: d.toLocaleString(x.loc || 'ar-SY', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }), a: 'c' });
  if (o.sched) L.push({ t: '⏰ ' + new Date(o.sched).toLocaleString(x.loc || 'ar-SY', { weekday: 'short', hour: '2-digit', minute: '2-digit' }), b: 1, a: 'c' });
  L.push({ hr: 1 });
  (o.items || []).forEach(i => { L.push({ kv: [`${i.q || 1}× ${i.n || ''}`, i.p != null ? money((+i.p || 0) * (i.q || 1)) : ''], b: 1 }); });
  L.push({ hr: 1 });
  if (o.rnote) { L.push({ t: '⚠ ' + t('rnoteR'), b: 1, inv: 1 }); L.push({ t: o.rnote, b: 1 }); }
  if (o.note) L.push({ t: '📝 ' + o.note });
  L.push({ kv: [t('rSub'), money(o.sub ?? o.total)], b: 1 });
  if (o.paid === 'wallet' || o.pay === 'wallet') L.push({ t: t('prnPaid'), a: 'c' }); else L.push({ t: t('prnCash'), a: 'c' });
  L.push({ hr: 1 });
  if (o.cname) L.push({ t: '👤 ' + o.cname });
  if (x.to) L.push({ t: '📍 ' + x.to });
  if (o.pname) L.push({ t: '🛵 ' + o.pname });
  L.push({ hr: 1 });
  L.push({ t: 'Speed · speedsweida.com', a: 'c' });
  return L;
}

// ---- dessin du ticket en image (largeur 384 points = 58 mm, 576 = 80 mm) ----
export function ticketCanvas(lines, mm, rtl) {
  const W = mm === 80 ? 576 : 384, pad = 6, fs = mm === 80 ? 24 : 20, c = document.createElement('canvas'), g = c.getContext('2d');
  const font = (s, b) => `${b ? 'bold ' : ''}${Math.round(fs * (s || 1))}px Cairo, Tahoma, Arial, sans-serif`;
  const wrap = (txt, s, b, w) => { g.font = font(s, b); const out = []; let cur = ''; String(txt).split(/\s+/).forEach(wd => { const tr = cur ? cur + ' ' + wd : wd; if (g.measureText(tr).width > w && cur) { out.push(cur); cur = wd; } else cur = tr; }); if (cur) out.push(cur); return out.length ? out : ['']; };
  // 1re passe : hauteur
  const items = []; let h = pad;
  lines.forEach(l => { if (l.hr) { items.push({ hr: 1, y: h }); h += 14; return; }
    if (l.kv) { const right = String(l.kv[1] || ''); g.font = font(1, l.b); const rw = right ? g.measureText(right).width + 12 : 0, rows = wrap(l.kv[0], 1, l.b, W - 2 * pad - rw); rows.forEach((r, i) => { items.push({ txt: r, right: i === 0 ? right : '', s: 1, b: l.b, y: h }); h += fs * 1.45; }); return; }
    const rows = wrap(l.t, l.s, l.b, W - 2 * pad); rows.forEach(r => { items.push({ txt: r, s: l.s, b: l.b, a: l.a, inv: l.inv, y: h }); h += fs * (l.s || 1) * 1.45; }); });
  h += pad * 3; c.width = W; c.height = Math.ceil(h);
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, c.height); g.fillStyle = '#000'; g.textBaseline = 'top'; g.direction = rtl ? 'rtl' : 'ltr';
  items.forEach(it => {
    if (it.hr) { g.fillRect(pad, it.y + 6, W - 2 * pad, 2); return; }
    g.font = font(it.s, it.b); const lh = fs * (it.s || 1) * 1.45;
    if (it.inv) { g.fillRect(pad, it.y, W - 2 * pad, lh); g.fillStyle = '#fff'; }
    if (it.a === 'c') { g.textAlign = 'center'; g.fillText(it.txt, W / 2, it.y + 2); }
    else { g.textAlign = rtl ? 'right' : 'left'; g.fillText(it.txt, rtl ? W - pad : pad, it.y + 2); }
    if (it.right) { g.textAlign = rtl ? 'left' : 'right'; g.fillText(it.right, rtl ? pad : W - pad, it.y + 2); }
    g.fillStyle = '#000';
  });
  return c;
}

// ---- image → commandes ESC/POS (raster GS v 0), noir et blanc ----
export function escposFromCanvas(c, copies = 1) {
  const W = c.width, H = c.height, bw = Math.ceil(W / 8), px = c.getContext('2d').getImageData(0, 0, W, H).data, img = new Uint8Array(bw * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, lum = px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11; if (lum < 150 && px[i + 3] > 100) img[y * bw + (x >> 3)] |= 0x80 >> (x & 7); }
  const one = [0x1b, 0x40, 0x1b, 0x61, 0x01]; // init, centré
  for (let y0 = 0; y0 < H; y0 += 255) { const h = Math.min(255, H - y0); one.push(0x1d, 0x76, 0x30, 0x00, bw & 255, bw >> 8, h & 255, h >> 8); for (let k = y0 * bw; k < (y0 + h) * bw; k++) one.push(img[k]); }
  one.push(0x1b, 0x64, 0x04, 0x1d, 0x56, 0x42, 0x00); // avance de 4 lignes + coupe (si l'imprimante a un massicot)
  const out = []; for (let n = 0; n < Math.max(1, copies); n++) out.push(...one); return new Uint8Array(out);
}

// ---- Bluetooth direct (BLE) ----
const BT_SERVICES = ['000018f0-0000-1000-8000-00805f9b34fb', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2', '49535343-fe7d-4ae5-8fa9-9fafd205e455', '0000ff00-0000-1000-8000-00805f9b34fb', '0000fee7-0000-1000-8000-00805f9b34fb'];
let btChar = null, btDev = null;
async function btConnect(ask) {
  if (btChar && btDev && btDev.gatt.connected) return btChar;
  if (!btDev || ask) btDev = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: BT_SERVICES });
  const srv = await btDev.gatt.connect();
  for (const uuid of BT_SERVICES) { try { const s = await srv.getPrimaryService(uuid); for (const ch of await s.getCharacteristics()) if (ch.properties.write || ch.properties.writeWithoutResponse) { btChar = ch; return ch; } } catch (e) {} }
  throw new Error('no-writable-characteristic');
}
async function btWrite(bytes) { const ch = await btConnect(false); for (let i = 0; i < bytes.length; i += 180) { const part = bytes.slice(i, i + 180); if (ch.properties.writeWithoutResponse) await ch.writeValueWithoutResponse(part); else await ch.writeValue(part); } }
// ---- USB direct (Web Serial) ----
let usbPort = null;
async function usbWrite(bytes, ask) { if (!usbPort || ask) { usbPort = await navigator.serial.requestPort(); await usbPort.open({ baudRate: 9600 }); } const w = usbPort.writable.getWriter(); try { await w.write(bytes); } finally { w.releaseLock(); } }
// ---- RawBT (Android) ----
function rawbt(bytes) { let s = ''; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); location.href = 'rawbt:base64,' + btoa(s); }
// ---- impression système (fenêtre d'impression) ----
function systemPrint(c, mm, copies) {
  const url = c.toDataURL('image/png'), f = document.createElement('iframe'); f.style.cssText = 'position:fixed;inset-inline-end:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
  document.body.appendChild(f);
  const imgs = Array.from({ length: Math.max(1, copies) }, () => `<img src="${url}" style="width:${mm}mm;display:block;page-break-after:always">`).join('');
  f.srcdoc = `<!DOCTYPE html><html><head><style>@page{size:${mm}mm auto;margin:0}html,body{margin:0}</style></head><body>${imgs}</body></html>`;
  f.onload = () => { setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) {} setTimeout(() => f.remove(), 60000); }, 200); };
}

// ---- point d'entrée : imprime une commande avec les réglages de cet appareil ----
export async function printTicket(o, x, opt = {}) {
  const c0 = { ...prnCfg(), ...opt }, cv = ticketCanvas(ticketLines(o, x), +c0.mm === 80 ? 80 : 58, !!x.rtl);
  if (c0.via === 'system' || !c0.via) { systemPrint(cv, +c0.mm === 80 ? 80 : 58, +c0.copies || 1); return 'system'; }
  const bytes = escposFromCanvas(cv, +c0.copies || 1);
  if (c0.via === 'bt') { await btWrite(bytes); return 'bt'; }
  if (c0.via === 'usb') { await usbWrite(bytes, !!opt.ask); return 'usb'; }
  if (c0.via === 'rawbt') { rawbt(bytes); return 'rawbt'; }
  throw new Error('via');
}
export async function pairPrinter(via) { if (via === 'bt') { await btConnect(true); return btDev && btDev.name || 'Bluetooth'; } if (via === 'usb') { usbPort = null; await usbWrite(new Uint8Array([0x1b, 0x40]), true); return 'USB'; } return ''; }
