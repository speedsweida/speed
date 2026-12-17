// Suivi en direct du chauffeur pour le client (façon Uber Eats / Wolt) :
//  - voiture vue de dessus, déplacée en douceur d'une position à l'autre et tournée dans le sens de la route ;
//  - itinéraire turquoise sur les vraies routes (OSRM / OpenStreetMap, gratuit, couvre Soueïda) : chauffeur → restaurant,
//    puis chauffeur → client ; la partie déjà parcourue disparaît au fur et à mesure ;
//  - itinéraire recalculé seulement si le chauffeur quitte la route prévue (économe : pas un appel par position) ;
//  - distance restante et heure d'arrivée calculées sur l'itinéraire réel ; dernière position connue gardée si le signal se perd.
// Aucune ligne droite n'est dessinée : tant que la route réelle n'est pas connue, seule la voiture est affichée.
import { carIcon, placeIcon, haversine, osrm } from './maps.js?v=__V__';
/* global L */

const OFF_M = 55, REROUTE_GAP = 15000, RETRY_GAP = 20000;
const toRad = Math.PI / 180;
const brg = (a, b) => { const y = Math.sin((b.lon - a.lon) * toRad) * Math.cos(b.lat * toRad), x = Math.cos(a.lat * toRad) * Math.sin(b.lat * toRad) - Math.sin(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.cos((b.lon - a.lon) * toRad); return (Math.atan2(y, x) / toRad + 360) % 360; };
const km = (a, b) => haversine({ lat: a[0], lon: a[1] }, { lat: b[0], lon: b[1] });

// itinéraire réel (avec cumul des distances pour mesurer ce qui reste)
export async function fetchRoute(a, b, f = fetch) {
  const j = await osrm(`${a.lon},${a.lat};${b.lon},${b.lat}?overview=full&geometries=geojson`, f), rt = j.routes && j.routes[0]; if (!rt || !rt.geometry) throw new Error('no-route');
  const line = rt.geometry.coordinates.map(([x, y]) => [y, x]); if (line.length < 2) throw new Error('no-route');
  const cum = [0]; for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + km(line[i - 1], line[i]));
  const geo = cum[cum.length - 1] || rt.distance / 1000;
  return { line, cum, km: rt.distance / 1000, min: rt.duration / 60, kmh: rt.duration > 0 ? (rt.distance / 1000) / (rt.duration / 3600) : 30, geo };
}
// point de l'itinéraire le plus proche de la voiture : index du segment, point projeté, écart en mètres, distance parcourue
export function project(R, p) {
  let best = { d: Infinity, i: 0, pt: R.line[0], t: 0 };
  const cl = Math.cos(p.lat * toRad);
  for (let i = 0; i < R.line.length - 1; i++) {
    const [ay, ax] = R.line[i], [by, bx] = R.line[i + 1];
    const dx = (bx - ax) * cl, dy = by - ay, px = (p.lon - ax) * cl, py = p.lat - ay, L2 = dx * dx + dy * dy;
    const t = L2 ? Math.max(0, Math.min(1, (px * dx + py * dy) / L2)) : 0;
    const q = [ay + dy * t, ax + (bx - ax) * t], d = km(q, [p.lat, p.lon]) * 1000;
    if (d < best.d) best = { d, i, pt: q, t };
  }
  const done = R.cum[best.i] + (R.cum[best.i + 1] - R.cum[best.i]) * best.t;
  return { ...best, done, left: Math.max(0, R.geo - done) };
}

export function tracker(map) {
  const m = map.m, g = L.layerGroup().addTo(m);
  const casing = L.polyline([], { color: '#063b4c', weight: 10, opacity: .55, lineCap: 'round', lineJoin: 'round' }).addTo(g);
  const line = L.polyline([], { color: '#00c2ff', weight: 6, opacity: 1, lineCap: 'round', lineJoin: 'round' }).addTo(g);
  const next = L.polyline([], { color: '#00c2ff', weight: 4, opacity: .45, dashArray: '2 9', lineCap: 'round' }).addTo(g);
  let rest = null, dest = null, car = null, shown = null, anim = 0, angle = null, R = null, R2 = null, busy = false, lastFetch = 0, offN = 0, key = '', fitK = '', userAt = 0, onChange = null, lastPos = null, failAt = 0, padB = 46;
  // la personne touche la carte (glisser, pincer, molette) : on arrête de la recadrer pendant 30 s
  ['mousedown', 'touchstart', 'wheel'].forEach(ev => m.getContainer().addEventListener(ev, () => { userAt = Date.now(); }, { passive: true }));

  const mk = (old, p, icon, z) => { if (!p) { if (old) g.removeLayer(old); return null; } if (old) { old.setLatLng([p.lat, p.lon]); return old; } return L.marker([p.lat, p.lon], { icon, zIndexOffset: z, interactive: false }).addTo(g); };
  // rotation la plus courte (pas de tour complet quand on passe de 350° à 10°)
  function turn(hd) {
    if (hd == null || !car) return;
    angle = angle == null ? hd : angle + ((((hd - angle) % 360) + 540) % 360 - 180);
    const el = car.getElement && car.getElement(); const v = el && el.querySelector('.vt'); if (v) v.style.transform = `rotate(${Math.round(angle)}deg)`;
  }
  // déplacement fluide de la voiture entre deux positions (durée ≈ intervalle réel entre les positions)
  function glide(to, ms) {
    cancelAnimationFrame(anim);
    const from = shown || to, t0 = performance.now(), dur = Math.max(300, Math.min(5000, ms));
    if (!shown || km([from.lat, from.lon], [to.lat, to.lon]) > 2) { shown = to; car.setLatLng([to.lat, to.lon]); return; } // saut (reprise du signal) : pas d'animation absurde
    const step = now => { const k = Math.min(1, (now - t0) / dur), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      shown = { lat: from.lat + (to.lat - from.lat) * e, lon: from.lon + (to.lon - from.lon) * e }; car.setLatLng([shown.lat, shown.lon]); if (R) trim(shown); if (k < 1) anim = requestAnimationFrame(step); };
    anim = requestAnimationFrame(step);
  }
  // la ligne ne montre que ce qui reste à parcourir
  function trim(p) {
    if (!R) { casing.setLatLngs([]); line.setLatLngs([]); return null; }
    const pr = project(R, p), left = [pr.pt, ...R.line.slice(pr.i + 1)];
    casing.setLatLngs(left); line.setLatLngs(left); return pr;
  }
  async function reroute(from, to, k) {
    if (busy) return; busy = true; lastFetch = Date.now();
    try { const r = await fetchRoute(from, to); if (k === key) { R = r; offN = 0; failAt = 0; if (shown) trim(shown); onChange && onChange(); } }
    catch (e) { failAt = Date.now(); }
    finally { busy = false; }
  }
  function fit(pts, force) {
    if (!pts.length) return;
    if (!force && Date.now() - userAt < 30000) return; // la personne déplace la carte : on ne la reprend pas
    if (force) m.fitBounds(L.latLngBounds(pts.map(p => [p.lat, p.lon])), { paddingTopLeft: [46, 46], paddingBottomRight: [46, padB], maxZoom: 16 });
    // la voiture reste dans la partie visible de la carte (au-dessus de la fiche du chauffeur)
    else if (shown) { const z = m.getSize(), c = m.latLngToContainerPoint([shown.lat, shown.lon]); if (c.x < z.x * .12 || c.x > z.x * .88 || c.y < z.y * .12 || c.y > z.y - Math.max(padB, z.y * .12)) m.panBy([c.x - z.x / 2, c.y - (z.y - padB) / 2], { animate: true }); }
  }

  return {
    /**
     * s = { id, phase: 'pick' | 'drop', car: {lat,lon,hd,veh,at} | null, target: {lat,lon}, rest: {lat,lon,label} | null, dest: {lat,lon,label} | null }
     * renvoie { km, min, real, at } (km / min : null tant que l'itinéraire réel n'est pas connu)
     */
    update(s, cb) {
      onChange = cb || onChange; padB = +s.padB || 46;
      rest = mk(rest, s.rest, placeIcon(s.rest && s.rest.label, 'a'), 300);
      dest = mk(dest, s.dest, placeIcon(s.dest && s.dest.label, 'b'), 310);
      const k = s.id + '|' + s.phase + '|' + s.target.lat.toFixed(5) + ',' + s.target.lon.toFixed(5);
      if (k !== key) { key = k; R = null; offN = 0; casing.setLatLngs([]); line.setLatLngs([]); next.setLatLngs([]); R2 = null; }
      // avant le retrait : le trajet restaurant → client en pointillé (calculé une seule fois)
      if (s.phase === 'pick' && s.rest && s.dest && !R2 && haversine(s.rest, s.dest) > .05) { R2 = { pending: true }; fetchRoute(s.rest, s.dest).then(r => { if (key === k) { R2 = r; next.setLatLngs(r.line); } }).catch(() => { R2 = null; }); }
      if (s.car) {
        const p = { lat: +s.car.lat, lon: +s.car.lon }, isNew = !lastPos || lastPos.lat !== p.lat || lastPos.lon !== p.lon || lastPos.at !== s.car.at;
        if (!car) { car = L.marker([p.lat, p.lon], { icon: carIcon(s.car.veh, 0), zIndexOffset: 900, interactive: false }).addTo(g); shown = null; }
        if (isNew) {
          const ms = lastPos && s.car.at && lastPos.at ? s.car.at - lastPos.at : 1000;
          const hd = s.car.hd != null && s.car.hd !== 0 ? +s.car.hd : lastPos && km([lastPos.lat, lastPos.lon], [p.lat, p.lon]) > .004 ? brg(lastPos, p) : angle;
          lastPos = { ...p, at: s.car.at }; glide(p, ms * .95); turn(hd);
          // pas encore d'itinéraire, ou chauffeur sorti de l'itinéraire deux fois de suite : on recalcule (au plus toutes les 15 s)
          if (R) { const pr = project(R, p); offN = pr.d > OFF_M ? offN + 1 : 0; if (offN >= 2 && Date.now() - lastFetch > REROUTE_GAP) reroute(p, s.target, k); }
        }
        if (!R && lastPos && !busy && Date.now() - lastFetch > (failAt ? RETRY_GAP : 0)) reroute(lastPos, s.target, k);
        if (fitK !== k) { fitK = k; fit([p, s.target, ...(s.phase === 'pick' && s.dest ? [s.dest] : [])], true); } else fit([], false);
      } else {
        if (car) { g.removeLayer(car); car = null; shown = null; lastPos = null; angle = null; }
        if (fitK !== k + 'n') { fitK = k + 'n'; fit([s.target, ...(s.rest ? [s.rest] : []), ...(s.dest ? [s.dest] : [])].filter(Boolean), true); }
      }
      m.invalidateSize();
      if (!R || !lastPos) return { km: null, min: null, real: false, at: s.car && s.car.at };
      const pr = project(R, lastPos), kmLeft = pr.left * (R.km / (R.geo || R.km || 1));
      return { km: kmLeft, min: Math.max(1, Math.round(kmLeft / (R.kmh || 30) * 60)), real: true, at: s.car && s.car.at, off: pr.d };
    },
    // état pour les tests automatiques (aucune donnée personnelle)
    state() { const ll = line.getLatLngs(); return { pts: ll.length, first: ll[0] ? [ll[0].lat, ll[0].lng] : null, car: shown, angle, route: !!R, next: next.getLatLngs().length }; },
    stop() { cancelAnimationFrame(anim); g.clearLayers(); m.removeLayer(g); car = rest = dest = null; R = R2 = null; key = fitK = ''; }
  };
}
