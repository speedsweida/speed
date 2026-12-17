// Le site EN LIGNE vu comme la surveillance (scripts/monitor.py) : lecture seule, SDK Firebase et services Google bloqués
// (aucune donnée de production lue ni écrite). Montre quel fichier retarde l'événement « load » attendu par la surveillance.
import { chromium } from 'playwright';
const base = process.argv[2] || 'https://speedsweida.com', N = +(process.env.N || 8), b = await chromium.launch(), med = L => [...L].sort((x, y) => x - y)[Math.floor(L.length / 2)], s = x => (x / 1000).toFixed(2);
for (const [n, p, sel] of [['Go', '/?app=go', '#v-client'], ['Driver', '/?app=driver', '#v-pro'], ['Store', '/?app=store', '#v-resto'], ['Fleet', '/?app=fleet', '#v-fleet'], ['Pro', '/?app=pro', '#v-spro'], ['Support', '/support.html', 'body']]) {
  const R = []; for (let i = 0; i < N; i++) { const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), g = await c.newPage();
    for (const x of ['**/vendor/firebase/**', '**/*googleapis.com/**', '**/tile.openstreetmap.org/**', '**/server.arcgisonline.com/**', '**/router.project-osrm.org/**', '**/*.speedsweida.com/**']) await g.route(x, r => r.abort());
    const t0 = Date.now(); let err = ''; try { await g.goto(base + p, { waitUntil: 'load', timeout: 45000 }); } catch (e) { err = String(e).split('\n')[0]; } const load = Date.now() - t0;
    const d = await g.evaluate(() => ({ fcp: (performance.getEntriesByName('first-contentful-paint')[0] || {}).startTime || 0, dcl: performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd, res: performance.getEntriesByType('resource').map(r => [r.name.replace(/^https?:\/\/|\?.*$/g, ''), Math.round(r.responseEnd), Math.round(r.duration)]) }));
    R.push({ load, err, ...d }); await c.close(); }
  const last = R.map(r => r.res.sort((x, y) => y[1] - x[1])[0]), ext = [...new Set(R.flatMap(r => r.res.map(x => x[0]).filter(x => !x.startsWith(new URL(base).host))))];
  console.log(`${n.padEnd(8)} 1er affichage ${s(med(R.map(r => r.fcp)))} s · prêt ${s(med(R.map(r => r.dcl)))} s · load ${s(med(R.map(r => r.load)))} s (max ${s(Math.max(...R.map(r => r.load)))}) · ${R[0].res.length} fichiers · dernier reçu : ${last[0].join(' ')} ms · hors Speed : ${ext.join(', ') || 'aucun'}${R.some(r => r.err) ? ' · ' + R.find(r => r.err).err : ''}`);
}
await b.close();
