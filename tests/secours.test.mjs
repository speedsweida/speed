// Speed Secours : chemins, redirections internes, en-têtes de sécurité et de cache, méthodes refusées
import assert from 'node:assert/strict';
import { handle, ORIGIN } from '../workers/secours/index.js';
const calls = [];
globalThis.fetch = async (url, init) => {
  calls.push([url, init]);
  if (url.endsWith('/speed/store')) return new Response(null, { status: 301, headers: { Location: 'https://speedsweida.github.io/speed/store/?x=1' } });
  if (url.endsWith('/speed/ailleurs')) return new Response(null, { status: 302, headers: { Location: 'https://exemple.org/' } });
  return new Response('ok:' + url, { status: 200, headers: { 'Content-Type': 'text/html', 'x-github-request-id': 'a', 'Cache-Control': 'max-age=600' } });
};
let r = await handle(new Request('https://speedsweida.com/?app=store'));
assert.equal(calls.at(-1)[0], ORIGIN + '/?app=store'); assert.equal(r.status, 200);
assert.equal(r.headers.get('Cache-Control'), 'no-cache'); assert.equal(r.headers.get('X-Frame-Options'), 'SAMEORIGIN');
assert.equal(calls.at(-1)[1].cache, 'no-store'); assert.equal(calls.at(-1)[1].cf, undefined);
assert.equal(r.headers.get('x-github-request-id'), null); assert.equal(r.headers.get('X-Speed-Secours'), '1');
r = await handle(new Request('https://driver.speedsweida.com/js/app.js?v=abc'));
assert.equal(calls.at(-1)[0], ORIGIN + '/js/app.js?v=abc'); assert.match(r.headers.get('Cache-Control'), /immutable/);
assert.equal(calls.at(-1)[1].cf.cacheEverything, true); assert.equal(calls.at(-1)[1].cf.cacheTtlByStatus['300-599'], 0);
r = await handle(new Request('https://speedsweida.com/store'));
assert.equal(r.status, 301); assert.equal(r.headers.get('Location'), '/store/?x=1');
r = await handle(new Request('https://speedsweida.com/ailleurs'));
assert.equal(r.headers.get('Location'), 'https://exemple.org/');
r = await handle(new Request('https://speedsweida.com/x', { method: 'POST', body: 'a' }));
assert.equal(r.status, 405);
r = await handle(new Request('https://speedsweida.com/firestore.rules'));
assert.equal(r.headers.get('Content-Type'), 'text/plain; charset=utf-8');
console.log('secours ✔');
