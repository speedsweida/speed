// ---- base en mémoire avec versions de documents (mêmes refus que Firestore) ----
export function mem(seed) {
  const M = new Map(); let v = 1; const rd = (p, e) => ({ ...structuredClone(e.d), id: p.split('/').pop(), _path: p, _ut: e.v }), cnt = { q: 0, r: 0, w: 0 };
  Object.entries(seed).forEach(([p, d]) => M.set(p, { d, v: 'v' + v++ }));
  const ok = (d, [k, op, x]) => { const y = k === 'x' ? 0 : d[k]; return op === '==' ? y === x : op === 'in' ? x.includes(y) : op === '>=' ? typeof y === 'number' && y >= x : op === '<' ? typeof y === 'number' && y < x : op === '>' ? typeof y === 'number' && y > x : op === 'array-contains' ? (y || []).includes(x) : false; };
  const io = { hook: null, cnt, M,
    async get(p) { cnt.q++; const e = M.get(p); return e ? rd(p, e) : null; },
    async getAll(P) { cnt.q++; return Object.fromEntries(P.map(p => [p, M.has(p) ? rd(p, M.get(p)) : null])); },
    async query(q) { cnt.q++; if ((q.where || []).some(w => w[1] === 'in' && w[2].length > 30)) throw new Error('in > 30');
      let L = [...M].filter(([p, e]) => p.startsWith(q.coll + '/') && (q.where || []).every(w => ok(e.d, w))).map(([p, e]) => rd(p, e));
      const O = q.order || ['__name__'], key = d => O.map(k => k === '__name__' ? d.id : d[k]), cmp = (a, b) => { for (let i = 0; i < a.length; i++) { if (a[i] < b[i]) return -1; if (a[i] > b[i]) return 1; } return 0; };
      L.sort((a, b) => cmp(key(a), key(b))); if (q.after) L = L.filter(d => cmp(key(d), q.after) > 0); return L.slice(0, q.limit || 100); },
    async agg({ coll, where, sum }) { cnt.q++; const L = [...M].filter(([p, e]) => p.startsWith(coll + '/') && where.every(w => ok(e.d, w))); return { n: L.length, s: L.reduce((a, [, e]) => a + (+e.d[sum] || 0), 0) }; },
    async commit(W) { cnt.q++; if (io.hook) { const h = io.hook; io.hook = null; await h(); }
      const seen = new Set(); for (const w of W) { if (seen.has(w.path)) throw new Error('double écriture ' + w.path); seen.add(w.path); const e = M.get(w.path); if (w.pre && ((w.pre.exists === false && e) || (w.pre.updateTime && (!e || e.v !== w.pre.updateTime)))) throw Object.assign(new Error('refus'), { status: 409 }); }
      if (io.cut) { io.cut = false; throw new Error('coupure'); }
      for (const w of W) { cnt.w++; const e = M.get(w.path), d = w.mask ? { ...(e ? e.d : {}) } : {}; if (!w.mask) Object.assign(d, w.data); else w.mask.forEach(k => { const z = /^([ol])\.`(.+)`$/.exec(k); if (z) { d[z[1]] = { ...(d[z[1]] || {}), [z[2]]: w.data[z[1]][z[2]] }; } else d[k] = w.data[k]; }); M.set(w.path, { d: structuredClone(d), v: 'v' + v++ }); } } };
  io.d = p => (M.get(p) || {}).d; io.up = (p, x) => M.set(p, { d: { ...(io.d(p) || {}), ...x }, v: 'v' + v++ }); io.all = c => [...M].filter(([p]) => p.startsWith(c + '/')).map(([p, e]) => ({ id: p.split('/')[1], ...e.d })); return io;
}
