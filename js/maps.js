// Cartes réelles (Leaflet + OpenStreetMap) et calcul d'itinéraire (OSRM).
import { TILES, ROUTERS, START } from './config.js?v=__V__';
// itinéraire : serveur principal, puis serveur de secours (8 s chacun) ; le dernier serveur qui a répondu est essayé en premier
let RI = 0;
// serveur en panne ou saturé : mis de côté 2 min (5 min s'il répond « trop de demandes ») au lieu de faire attendre 8 s à chaque trajet
const REST = ROUTERS.map(() => 0); export const routersDown = () => REST.every(t => t > Date.now()); export const resetRouters = () => { RI = 0; REST.fill(0); };
const FLY = new Map(); // même trajet demandé plusieurs fois au même instant : une seule demande
export async function osrm(path, f = fetch) {
  if (FLY.has(path)) return FLY.get(path); const p = ask(path, f); FLY.set(path, p); try { return await p; } finally { FLY.delete(path); }
}
async function ask(path, f) {
  let err;
  for (let k = 0; k < ROUTERS.length; k++) {
    const i = (RI + k) % ROUTERS.length; if (REST[i] > Date.now()) continue;
    const ac = typeof AbortController !== 'undefined' ? new AbortController() : null, to = ac ? setTimeout(() => ac.abort(), 8000) : 0;
    try { const r = await f(ROUTERS[i] + path, ac ? { signal: ac.signal } : {}); if (!r.ok) throw Object.assign(new Error('http ' + r.status), { st: r.status }); const j = await r.json(); clearTimeout(to); if (j.code && j.code !== 'Ok') throw Object.assign(new Error(j.code), { st: 1 }); RI = i; return j; }
    catch (e) { clearTimeout(to); err = e; if (e.st !== 1 && e.st !== 400 && !(typeof navigator !== 'undefined' && navigator.onLine === false)) REST[i] = Date.now() + (e.st === 429 ? 300e3 : 120e3); }
  }
  throw err || new Error('no-router');
}
import { liteMode } from './guide.js?v=__V__';
/* global L */

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Fond de carte : « nuit » (style Apple Plans : vert-bleu foncé, routes claires) par défaut, satellite, ou plan clair
const STY = ['sat', 'plan'];
// mode léger (téléphone ancien, Internet faible) : plan clair par défaut, beaucoup plus léger que le satellite
let STYLE = 'sat'; try { const v = localStorage.getItem('osgo-map'); if (STY.includes(v)) STYLE = v; else if (document.documentElement.classList.contains('lite') || liteMode()) STYLE = 'plan'; } catch (e) {}
export function baseLayers(m) {
  const E = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
  // écran haute définition : images satellite plus fines (la carte paraissait floue), sauf mode léger, économie de données ou réseau lent
  const C0 = (typeof navigator !== 'undefined' && navigator.connection) || {}, hd = L.Browser.retina && !liteMode() && !C0.saveData && (!C0.effectiveType || C0.effectiveType === '4g'), Z = hd ? { maxZoom: 20, maxNativeZoom: 17, detectRetina: true } : { maxZoom: 19, maxNativeZoom: 18 };
  const L3 = {
    sat: L.layerGroup([
      L.tileLayer(E + 'World_Imagery/MapServer/tile/{z}/{y}/{x}', { ...Z, attribution: 'Imagery © Esri' }),
      L.tileLayer(E + 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { ...Z })]),
    plan: L.tileLayer(TILES.url, { maxZoom: TILES.maxZoom, attribution: TILES.attribution })
  };
  // fond de carte en panne (6 carrés refusés de suite, réseau présent) : l'autre fond prend le relais, sans changer le choix de la personne
  const swap = { sat: 'plan', plan: 'sat' }, bad = { sat: 0, plan: 0 }; let shown = STYLE, relabel = () => {}, until = 0, later = 0;
  // choix fait à la main : gardé 5 s au moins, puis relais seulement si ce fond ne répond toujours pas
  const relay = k => { if (bad[k] < 6 || shown !== k || navigator.onLine === false || bad[swap[k]] >= 6) return; const w = until - Date.now(); if (w > 0) { clearTimeout(later); later = setTimeout(() => relay(k), w); return; }
    m.removeLayer(L3[k]); shown = swap[k]; L3[shown].addTo(m); m.getContainer().dataset.sty = shown; relabel(); };
  Object.entries(L3).forEach(([k, g]) => (g.getLayers ? g.getLayers().slice(0, 1) : [g]).forEach(x => { x.on('tileload', () => { bad[k] = 0; }); x.on('tileerror', () => { bad[k]++; relay(k); }); }));
  L3[STYLE].addTo(m); m.getContainer().dataset.sty = STYLE;
  const ICO = { sat: '🛰️', plan: '🗺️' };
  const C = L.Control.extend({ options: { position: 'bottomleft' }, onAdd() {
    const b = L.DomUtil.create('button', 'mapsw'); b.type = 'button'; b.title = 'Satellite / Plan';
    const nx = () => STY[(STY.indexOf(shown) + 1) % STY.length]; b.textContent = ICO[nx()]; relabel = () => { b.textContent = ICO[nx()]; }; // selon le fond réellement affiché (relais compris)
    L.DomEvent.disableClickPropagation(b);
    b.onclick = () => { m.removeLayer(L3[shown]); STYLE = nx(); shown = STYLE; bad[STYLE] = 0; until = Date.now() + 5000; try { localStorage.setItem('osgo-map', STYLE); } catch (e) {} L3[STYLE].addTo(m); m.getContainer().dataset.sty = STYLE; b.textContent = ICO[nx()]; };
    return b; } });
  new C().addTo(m);
}
export function makeMap(el) {
  const m = L.map(el, { zoomControl: false, attributionControl: false }).setView([START.lat, START.lon], START.zoom);
  baseLayers(m);
  const layer = L.layerGroup().addTo(m);
  return { m, layer, key: '' };
}

const icon = (cls, html, w = 0, h = 0) => L.divIcon({ className: 'mk ' + cls, html, iconSize: [w, h], iconAnchor: [w / 2, h] });
export const meIcon = () => L.divIcon({ className: 'mk me', html: '<i></i>', iconSize: [22, 22], iconAnchor: [11, 11] });
// véhicule du chauffeur (0 voiture, 1 moto, 2 vélo, 3 camionnette, 4 camion)
export const VEHE = ['🚗', '🏍️', '🚲', '🚐', '🚚', '🚗'];
// voiture / moto / camionnette vues de dessus, comme Uber et Bolt (le haut de l'image = l'avant du véhicule)
const TOP = {
  car: '<svg viewBox="0 0 44 44"><rect x="13" y="5" width="18" height="34" rx="7" fill="#f4f6fb" stroke="#1b2440" stroke-width="1.2"/><rect x="15.5" y="11" width="13" height="7" rx="2.5" fill="#1b2440"/><rect x="15.5" y="28" width="13" height="5.5" rx="2" fill="#1b2440"/><rect x="15" y="19.5" width="14" height="7.5" rx="1.5" fill="#dfe5f2"/><rect x="11.3" y="13" width="2.4" height="4" rx="1" fill="#1b2440"/><rect x="30.3" y="13" width="2.4" height="4" rx="1" fill="#1b2440"/><rect x="16" y="5.6" width="4" height="1.6" rx=".8" fill="#ffd54f"/><rect x="24" y="5.6" width="4" height="1.6" rx=".8" fill="#ffd54f"/></svg>',
  moto: '<svg viewBox="0 0 44 44"><rect x="19" y="5" width="6" height="9" rx="3" fill="#1b2440"/><rect x="18" y="14" width="8" height="16" rx="4" fill="#f4f6fb" stroke="#1b2440" stroke-width="1.2"/><rect x="12" y="15" width="20" height="2.4" rx="1.2" fill="#1b2440"/><rect x="19" y="30" width="6" height="9" rx="3" fill="#1b2440"/><circle cx="22" cy="22" r="3.2" fill="#00c2ff"/></svg>',
  van: '<svg viewBox="0 0 44 44"><rect x="12" y="4" width="20" height="36" rx="5" fill="#f4f6fb" stroke="#1b2440" stroke-width="1.2"/><rect x="14.5" y="9" width="15" height="6" rx="2" fill="#1b2440"/><rect x="14.5" y="17" width="15" height="20" rx="1.5" fill="#dfe5f2"/><rect x="16" y="4.6" width="4" height="1.6" rx=".8" fill="#ffd54f"/><rect x="24" y="4.6" width="4" height="1.6" rx=".8" fill="#ffd54f"/></svg>'
};
const topOf = veh => +veh === 1 || +veh === 2 ? TOP.moto : +veh === 3 || +veh === 4 ? TOP.van : TOP.car;
export const carIcon = (veh, hd) => L.divIcon({ className: 'mk veh', html: `<div class="vt" style="transform:rotate(${Math.round(+hd || 0)}deg)">${topOf(veh)}</div>`, iconSize: [44, 44], iconAnchor: [22, 22] });
export const placeIcon = (label, kind) => icon('pl ' + kind, `<b>${esc(label)}</b><em></em>`, 0, 0);
// adresse longue (« point précis près de… ») : seulement le lieu sur la carte
const short = p => p.s && p.label === p.l0 ? p.s : p.label;
export const pinIcon = (label, sel) => icon('pin' + (sel ? ' sel' : ''), `<b>${esc(label)}</b><em></em>`, 0, 0);

/**
 * Dessine une scène sur une carte.
 * s = { from:{lat,lon,label}, to:{...}, route:[[lat,lon]...], me:{lat,lon}, car:{lat,lon}, pins:[{id,lat,lon,label,sel}], dots:[{lat,lon}], fitPad:[t,r,b,l], onPin }
 * key : si identique à l'appel précédent, la vue n'est pas recadrée (le chauffeur peut déplacer la carte).
 */
export function draw(map, s, key) {
  const { m, layer } = map;
  layer.clearLayers();
  const pts = [];
  if (s.route && s.route.length > 1) {
    L.polyline(s.route, { color: '#0b0b0b', weight: 9, opacity: .55 }).addTo(layer);
    L.polyline(s.route, { color: '#00c2ff', weight: 5 }).addTo(layer);
    s.route.forEach(p => pts.push(p));
  }
  (s.dots || []).forEach(d => L.circleMarker([d.lat, d.lon], { radius: 6, color: '#0b0b0b', weight: 2, fillColor: '#00c2ff', fillOpacity: 1 }).addTo(layer));
  // restaurants et zones de demande : halo jaune (calme) → orange → rouge (beaucoup de commandes)
  (s.heat || []).forEach(h => {
    const c = ['#f5c400', '#ff8a00', '#ff3b1f'][h.lvl] || '#f5c400';
    // halo en pixels : même taille à tous les zooms (ne recouvre pas toute la ville en zoom proche)
    [[h.lvl === 2 ? 46 : h.lvl === 1 ? 38 : 28, .18], [h.lvl === 2 ? 28 : h.lvl === 1 ? 22 : 17, .28]].forEach(([r, o]) => L.circleMarker([h.lat, h.lon], { radius: r, stroke: false, fillColor: c, fillOpacity: o, interactive: false }).addTo(layer));
    const mk = L.marker([h.lat, h.lon], { icon: L.divIcon({ className: 'mk rst l' + h.lvl, html: `<i style="background:${c}"><svg viewBox="0 0 24 24"><path d="M7 3v8a2 2 0 0 0 2 2v8M11 3v8M9 3v6M17 21V3c-2 1-3 4-3 7h3"/></svg></i>${h.label ? `<b>${String(h.label).replace(/[&<>"]/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[x])}</b>` : ''}`, iconSize: [30, 30], iconAnchor: [15, 15] }), zIndexOffset: 100 + h.lvl * 10 }).addTo(layer);
    if (s.onHeat) mk.on('click', () => s.onHeat(h));
    if (s.fitHeat) pts.push([h.lat, h.lon]);
  });
  // étapes numérotées : restaurants en bleu, clients en vert
  (s.stops || []).forEach(p => { L.marker([p.lat, p.lon], { icon: L.divIcon({ className: 'mk stp ' + p.kind, html: `${p.label ? `<b>${esc(p.label)}</b>` : ''}<i>${p.kind === 'r' && !p.n ? '<svg viewBox="0 0 24 24"><path d="M4 10h16l-1-5H5zM5 10v9h14v-9M10 19v-5h4v5"/></svg>' : esc(p.n)}</i>`, iconSize: [34, 34], iconAnchor: [17, 17] }), zIndexOffset: 600 }).addTo(layer); pts.push([p.lat, p.lon]); });
  if (s.from) { L.marker([s.from.lat, s.from.lon], { icon: placeIcon(short(s.from), 'a') }).addTo(layer); pts.push([s.from.lat, s.from.lon]); }
  if (s.to) { L.marker([s.to.lat, s.to.lon], { icon: placeIcon(short(s.to), 'b') }).addTo(layer); pts.push([s.to.lat, s.to.lon]); }
  (s.pins || []).forEach(p => {
    const mk = L.marker([p.lat, p.lon], { icon: pinIcon(p.label, p.sel), zIndexOffset: p.sel ? 500 : 0 }).addTo(layer);
    if (s.onPin) mk.on('click', () => s.onPin(p.id));
    if (s.fitPins) pts.push([p.lat, p.lon]);
  });
  if (s.car) { L.marker([s.car.lat, s.car.lon], { icon: carIcon(s.car.veh, s.car.hd), zIndexOffset: 800 }).addTo(layer); pts.push([s.car.lat, s.car.lon]); }
  if (s.me) { L.marker([s.me.lat, s.me.lon], { icon: s.meVeh != null ? carIcon(s.meVeh, s.meHd) : meIcon(), zIndexOffset: 900 }).addTo(layer); pts.push([s.me.lat, s.me.lon]); }
  m.invalidateSize();
  if (key !== map.key) {
    map.key = key;
    const [t, r, b, l] = s.fitPad || [40, 40, 40, 40];
    if (pts.length > 1) m.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [l, t], paddingBottomRight: [r, b], maxZoom: 15, ...(s.still ? { animate: false } : {}) }); // still : cadrage immédiat (une animation interrompue laissait le trajet caché)
    else if (pts.length === 1) m.setView(pts[0], s.zoom || 13);
  }
  setTimeout(() => m.invalidateSize(), 0);
}

// ---- Itinéraire par la route (OSRM), avec cache ----
const cache = new Map();
// trajets réels gardés 30 jours sur le téléphone (120 au plus) : moins de demandes aux serveurs gratuits, et prix / distance identiques s'ils tombent.
// Jamais de position de chauffeur ici : seulement les trajets départ → arrivée (keep = false pour la route du chauffeur).
const RK = 'osgo-routes-v1'; let kept = null;
const keptR = () => { if (kept) return kept; try { const j = JSON.parse(localStorage.getItem(RK) || '{}'), min = Date.now() - 30 * 864e5; kept = Object.fromEntries(Object.entries(j).filter(([, v]) => v && v.t > min)); } catch (e) { kept = {}; } return kept; };
const keepR = (k, v) => { try { const K = keptR(); K[k] = { km: v.km, min: v.min, line: v.line.map(([a, b]) => [+a.toFixed(5), +b.toFixed(5)]), t: Date.now() }; const L = Object.entries(K); if (L.length > 120) { L.sort((a, b) => b[1].t - a[1].t); kept = Object.fromEntries(L.slice(0, 100)); } localStorage.setItem(RK, JSON.stringify(kept)); } catch (e) { try { localStorage.removeItem(RK); } catch (x) {} } };
export function haversine(a, b) {
  const r = Math.PI / 180, dl = (b.lat - a.lat) * r, dn = (b.lon - a.lon) * r;
  const h = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
/** Retourne tout de suite {km, min, line, real}; si la route réelle n'est pas encore connue, la demande et appelle onReady. */
export function route(a, b, onReady, keep = true) {
  const k = [a.lat, a.lon, b.lat, b.lon].map(v => (+v).toFixed(4)).join(',');
  const c = cache.get(k);
  if (c && c.km != null) return c;
  if (!c && keptR()[k]) { const v = { ...keptR()[k], real: true }; cache.set(k, v); return v; }
  const est = haversine(a, b) * 1.3 + 0.3;
  const guess = { km: est, min: Math.round(4 + est * 1.6), line: [[a.lat, a.lon], [b.lat, b.lon]], real: false };
  if (!c) {
    cache.set(k, { pending: true });
    osrm(`${a.lon},${a.lat};${b.lon},${b.lat}?overview=full&geometries=geojson`)
      .then(j => {
        const rt = j.routes && j.routes[0];
        if (!rt) throw 0;
        // point « accroché » à une route trop loin du village, ou détour absurde (frontière fermée, piste) : on garde la ligne directe
        const snapKm = (j.waypoints || []).reduce((m, w) => Math.max(m, (+w.distance || 0) / 1000), 0), km = rt.distance / 1000, straight = haversine(a, b);
        if (snapKm > 1.5 || km > straight * 2.6 + 4) throw 0;
        // la ligne part du point exact et arrive au point exact : elle passe toujours par les repères numérotés
        const line = [[a.lat, a.lon], ...rt.geometry.coordinates.map(([x, y]) => [y, x]), [b.lat, b.lon]];
        cache.set(k, { km, min: Math.round(rt.duration / 60), line, real: true }); if (keep) keepR(k, cache.get(k));
        onReady && onReady();
      })
      .catch(() => { cache.set(k, guess); onReady && onReady(); });
  }
  return guess;
}

// Tournée à plusieurs arrêts : UN seul itinéraire qui passe par tous les repères dans l'ordre (1, 2, 3…).
// Un arrêt loin de toute route (point posé dans la campagne) ou un détour absurde : ligne droite pour ce tronçon seulement.
export function multiRoute(pts, onReady) {
  if (!pts || pts.length < 2) return { line: [], real: false, km: 0 };
  const k = 'm' + pts.map(p => (+p.lat).toFixed(4) + ',' + (+p.lon).toFixed(4)).join(';'), c = cache.get(k);
  if (c && c.line) return c;
  const straight = { line: pts.map(p => [p.lat, p.lon]), real: false, km: pts.slice(1).reduce((a, p, i) => a + haversine(pts[i], p), 0) };
  if (!c) {
    cache.set(k, { pending: true });
    osrm(`${pts.map(p => p.lon + ',' + p.lat).join(';')}?overview=false&geometries=geojson&steps=true`)
      .then(j => {
        const rt = j.routes && j.routes[0], W = j.waypoints || []; if (!rt || !rt.legs || rt.legs.length !== pts.length - 1) throw 0;
        const line = []; let km = 0;
        rt.legs.forEach((lg, i) => { const a = pts[i], b = pts[i + 1], sa = (+(W[i] || {}).distance || 0) / 1000, sb = (+(W[i + 1] || {}).distance || 0) / 1000, d = lg.distance / 1000, st = haversine(a, b);
          line.push([a.lat, a.lon]);
          if (sa <= 1.5 && sb <= 1.5 && d <= st * 2.6 + 4) { (lg.steps || []).forEach(s => (s.geometry && s.geometry.coordinates || []).forEach(([x, y]) => line.push([y, x]))); km += d; } else km += st * 1.3;
          line.push([b.lat, b.lon]); });
        cache.set(k, { line, real: true, km }); onReady && onReady();
      }).catch(() => { cache.set(k, straight); onReady && onReady(); });
  }
  return straight;
}
// Navigation dans l'appli : itinéraire détaillé (OSRM) avec les manœuvres
export async function navRoute(a, b) {
  const j = await osrm(`${a.lon},${a.lat};${b.lon},${b.lat}?overview=full&geometries=geojson&steps=true`), rt = j.routes && j.routes[0]; if (!rt) throw new Error('no-route');
  const steps = (rt.legs[0] && rt.legs[0].steps || []).map(st => ({ lat: st.maneuver.location[1], lon: st.maneuver.location[0], type: st.maneuver.type, mod: st.maneuver.modifier || '', exit: st.maneuver.exit || 0, name: st.name || '', dist: st.distance }));
  return { line: rt.geometry.coordinates.map(([x, y]) => [y, x]), km: rt.distance / 1000, min: Math.round(rt.duration / 60), steps };
}
