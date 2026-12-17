// OFFLINE candidate only: no database, network, UI or production writer.
// Operational projection contract for Fleet orders. Source remains authoritative.
// This does NOT prove that source fleet attribution is historically correct.
// An authorized migration must flag ambiguous history, not infer a fleet from
// the driver's current membership, nor change source orders or balances.
const SERVICES = new Set(['taxi','food','parcel','move','handy','clean','garden','plumb','elec','paint','ac','biz','mech','other']);
const ID = /^[A-Za-z0-9_-]{1,128}$/;
const ACTIVE = new Set([1,2]);
const validId = x => typeof x === 'string' && ID.test(x);
const isRecord = x => !!x && typeof x === 'object' &&
  (Object.getPrototypeOf(x) === Object.prototype || Object.getPrototypeOf(x) === null);
// A malformed privileged transport response is not proof of an absent order.
// This prototype uses the namespaced/Admin-style DocumentSnapshot contract
// (boolean exists, data()). A future adapter must reject all read errors.
function snapshotRecord(snap, expectedRef) {
  if (!snap || typeof snap.exists !== 'boolean' || typeof snap.data !== 'function')
    throw new Error('invalid order snapshot');
  // Bind even a missing snapshot to the requested document and database.
  // A swapped response must never be treated as absence or copied to another order.
  if (expectedRef && (!expectedRef.firestore || snap.ref?.path !== expectedRef.path ||
      snap.ref?.firestore !== expectedRef.firestore))
    throw new Error('unexpected order snapshot identity');
  if (!snap.exists) {
    if (snap.data() !== undefined) throw new Error('inconsistent missing order snapshot');
    return null;
  }
  const data = snap.data();
  if (!isRecord(data)) throw new Error('invalid existing order document');
  return data;
}
function projectFleetOrder(id, source, knownPlaces) {
  if (!validId(id) || !isRecord(source) || !(knownPlaces instanceof Set))
    throw new Error('invalid projection input');
  if (source.fleet === undefined || source.fleet === null || source.fleet === '') return null;
  if (!validId(source.fleet) || !validId(source.pid) || ![-1,0,1,2,3].includes(source.status) || !SERVICES.has(source.service))
    throw new Error('unrecognized attributed order; review required');
  // No spreads from source. Only scalar fields expressly required by Fleet.
  // The actual document ID is the separate id argument, not an untrusted source.id.
  const projected = {id, fleet:source.fleet, pid:source.pid, status:source.status, service:source.service};
  for (const k of ['createdAt','doneAt']) {
    if (source[k] === undefined || source[k] === null) continue;
    if (!Number.isSafeInteger(source[k]) || source[k] < 0) throw new Error('invalid order timestamp');
    projected[k] = source[k];
  }
  if (source.km !== undefined && source.km !== null) {
    if (typeof source.km !== 'number' || !Number.isFinite(source.km) || source.km < 0) throw new Error('invalid order distance');
    projected.km = source.km;
  }
  // Existing driver's current-route display needs only named localities. Never
  // copy coordinates, addresses, user labels, intermediate stops or free text.
  // Completed/cancelled orders do not need route labels in operational reports.
  if (ACTIVE.has(source.status)) {
    if (typeof source.from !== 'string' || !knownPlaces.has(source.from)) throw new Error('unknown active origin');
    projected.from = source.from;
    if (source.to !== undefined && source.to !== null && source.to !== '') {
      if (typeof source.to !== 'string' || !knownPlaces.has(source.to)) throw new Error('unknown active destination');
      projected.to = source.to;
    }
  }
  return projected;
}
function verifyFleetOrderProjection(id, source, actual, knownPlaces) {
  const expected = projectFleetOrder(id, source, knownPlaces);
  if (expected === null) return actual === null;
  if (!isRecord(actual)) return false;
  const keys = Object.keys(expected);
  return Object.keys(actual).length === keys.length && keys.every(k => Object.hasOwn(actual,k) && Object.is(actual[k],expected[k]));
}

// Pure reconciliation plan, NOT a database writer. The caller must read both
// documents in the same transaction, verify the migration snapshot and retry
// on concurrent writes. A missing source is represented explicitly by null.
// Never delete an orphan or move a historical order to another fleet silently.
const PROJECTION_KEYS = new Set(['id','fleet','pid','status','service','createdAt','doneAt','km','from','to']);
function planFleetOrderProjection(id, source, current, knownPlaces) {
  if (!validId(id) || !(knownPlaces instanceof Set) || source === undefined || current === undefined)
    throw new Error('incomplete reconciliation inputs');
  const next = source === null ? null : projectFleetOrder(id, source, knownPlaces);
  if (current === null) return next === null ? {action:'noop'} : {action:'create', data:next};
  if (!isRecord(current) ||
      current.id !== id || !validId(current.fleet) ||
      Object.keys(current).some(k => !PROJECTION_KEYS.has(k)))
    throw new Error('unexpected projection; manual reconciliation required');
  if (next === null || next.fleet !== current.fleet)
    throw new Error('orphan or historical fleet mismatch; manual reconciliation required');
  if (verifyFleetOrderProjection(id, source, current, knownPlaces)) return {action:'noop'};
  // Replace, never merge: obsolete route fields must not survive completion.
  return {action:'replace', data:next};
}
// Candidate transaction adapter. Caller must supply a privileged transaction
// and an independently verified historical fleet (not the current driver fleet).
// No credentials, network initialization, production caller or migration runner.
// Only the projection may be written; the source is always read-only.
// Firestore retries the entire transaction when either read document changes.
async function reconcileFleetOrderInTransaction(tx, {sourceRef, projectionRef, id, expectedFleet, knownPlaces}) {
  if (!validId(id) || (expectedFleet !== null && !validId(expectedFleet)) ||
      !(knownPlaces instanceof Set) || sourceRef?.path !== 'orders/'+id ||
      projectionRef?.path !== 'fleetorderops/'+id || sourceRef.firestore !== projectionRef.firestore ||
      !tx || typeof tx.get !== 'function' || typeof tx.set !== 'function')
    throw new Error('invalid reconciliation transaction scope');
  // Pin the caller's trusted locality catalog before asynchronous reads.
  // Late changes must not turn a free-text source field into an allowed label.
  knownPlaces = new Set(knownPlaces);
  const source = await tx.get(sourceRef);
  const projection = await tx.get(projectionRef);
  const data = snapshotRecord(source, sourceRef);
  const rawFleet = data?.fleet;
  const actualFleet = rawFleet === undefined || rawFleet === null || rawFleet === '' ? null : rawFleet;
  if (actualFleet !== expectedFleet) throw new Error('unverified historical attribution');
  const plan = planFleetOrderProjection(id, data, snapshotRecord(projection, projectionRef), knownPlaces);
  if (plan.action === 'create' || plan.action === 'replace') tx.set(projectionRef, plan.data);
  return plan.action;
}


// Staging-only atomic writer for a NARROW subset of order lifecycle patches.
// No caller in the apps, no credentials, no production entry point. This is
// not an authorization boundary: an eventual trusted writer must validate
// existing business rules and include all related order/payment writes.
// Historical transfers, legacy backfill and financial patches are intentionally
// excluded; do not replace existing application writers with this prototype.
async function applyFleetProjectionPatchInTransaction(tx, {sourceRef, projectionRef, id, expectedFleetBefore, expectedFleetAfter, knownPlaces, patch}) {
  const validFleet=x=>x===null||validId(x);
  if(!validId(id)||!validFleet(expectedFleetBefore)||!validFleet(expectedFleetAfter)||
    !(knownPlaces instanceof Set)||sourceRef?.path!=='orders/'+id||
    projectionRef?.path!=='fleetorderops/'+id||sourceRef.firestore!==projectionRef.firestore||
    !tx||typeof tx.get!=='function'||typeof tx.update!=='function'||typeof tx.set!=='function')
    throw new Error('invalid atomic projection transaction scope');
  const allowed=new Set(['fleet','pid','status','from','to','km','doneAt']);
  if(!patch||Object.getPrototypeOf(patch)!==Object.prototype)
    throw new Error('unsupported lifecycle patch');
  // Capture the validated scalar patch before any asynchronous transaction read.
  // Never re-read a caller-owned mutable object after the allowlist check.
  const descriptors=Object.getOwnPropertyDescriptors(patch);
  const keys=Reflect.ownKeys(descriptors);
  if(!keys.length||keys.some(k=>typeof k!=='string'||!allowed.has(k)||
    !descriptors[k].enumerable||!Object.hasOwn(descriptors[k],'value')))
    throw new Error('unsupported lifecycle patch');
  patch=Object.freeze(Object.fromEntries(keys.map(k=>[k,descriptors[k].value])));
  if(Object.keys(patch).some(k=>!allowed.has(k)||patch[k]===undefined||
      (patch[k]!==null&&!['string','number'].includes(typeof patch[k]))||
      (typeof patch[k]==='number'&&!Number.isFinite(patch[k]))))
    throw new Error('unsupported lifecycle patch');
  if((Object.hasOwn(patch,'fleet')&&patch.fleet!==null&&patch.fleet!==''&&!validId(patch.fleet))||
    (Object.hasOwn(patch,'pid')&&!validId(patch.pid))||
    (Object.hasOwn(patch,'status')&&![-1,0,1,2,3].includes(patch.status))||
    (Object.hasOwn(patch,'km')&&patch.km!==null&&(typeof patch.km!=='number'||patch.km<0))||
    (Object.hasOwn(patch,'doneAt')&&patch.doneAt!==null&&(!Number.isSafeInteger(patch.doneAt)||patch.doneAt<0))||
    ['from','to'].some(k=>Object.hasOwn(patch,k)&&patch[k]!==null&&typeof patch[k]!=='string'))
    throw new Error('invalid lifecycle patch value');
  // Use one stable catalog for both old and new projections in this invocation.
  knownPlaces = new Set(knownPlaces);
  const source=await tx.get(sourceRef), projection=await tx.get(projectionRef);
  const original=snapshotRecord(source, sourceRef);
  if(original===null)throw new Error('source order missing');
  const next={...original,...patch};
  const fleetOf=o=>o.fleet===undefined||o.fleet===null||o.fleet===''?null:o.fleet;
  if(fleetOf(original)!==expectedFleetBefore||fleetOf(next)!==expectedFleetAfter)
    throw new Error('unverified lifecycle attribution');
  if(![-1,0,1,2,3].includes(original.status)||![-1,0,1,2,3].includes(next.status))
    throw new Error('unsupported lifecycle status');
  if([-1,3].includes(original.status)&&Object.keys(patch).some(k=>!Object.is(original[k],patch[k])))
    throw new Error('terminal order is immutable in prototype');
  if(expectedFleetBefore!==expectedFleetAfter&&
    !(expectedFleetBefore===null&&expectedFleetAfter!==null&&original.status===0&&next.status===1))
    throw new Error('historical transfer requires separate policy');
  if(expectedFleetBefore!==null&&next.pid!==original.pid)
    throw new Error('assigned driver change requires separate policy');
  const current=snapshotRecord(projection, projectionRef);
  // A stale or missing backfill cannot silently become valid after a live
  // transition. The caller must reconcile it before retrying the operation.
  if(!verifyFleetOrderProjection(id,original,current,knownPlaces))
    throw new Error('source projection not synchronized');
  const plan=planFleetOrderProjection(id,next,current,knownPlaces);
  // All reads above; both writes commit together or neither commits.
  // Never write a source financial field or copy any source field wholesale.
  // Replaying an already applied transition must not even bump updateTime.
  if(Object.keys(patch).some(k=>!Object.is(original[k],patch[k])))tx.update(sourceRef,patch);
  if(plan.action==='create'||plan.action==='replace')tx.set(projectionRef,plan.data);
  return plan.action;
}

// Staging-only group adapter: it does not choose, authorize or accept a
// dispatch offer. The eventual caller must validate group membership, offer,
// driver, financial writes and all existing business invariants in this same
// transaction. Never invoke this from a live application as-is.
// Buffer all writes until ALL source/projection reads and plans have succeeded.
// Firestore transactions prohibit reads after writes. A later invalid member
// therefore cannot leave an earlier member scheduled for mutation.
async function applyFleetProjectionGroupInTransaction(tx, entries, knownPlaces) {
  if (!Array.isArray(entries) || entries.length < 2 || entries.length > 5 ||
      !(knownPlaces instanceof Set) || !tx || typeof tx.get !== 'function' ||
      typeof tx.update !== 'function' || typeof tx.set !== 'function')
    throw new Error('invalid group projection transaction');
  const list = [...entries];
  const ids = new Set();
  const firestore = list[0]?.sourceRef?.firestore;
  if (!firestore) throw new Error('missing group database');
  for (const entry of list) {
    if (!entry || !validId(entry.id) || ids.has(entry.id) ||
        entry.sourceRef?.firestore !== firestore || entry.projectionRef?.firestore !== firestore ||
        entry.sourceRef?.path !== 'orders/'+entry.id ||
        entry.projectionRef?.path !== 'fleetorderops/'+entry.id)
      throw new Error('duplicate or invalid group scope');
    ids.add(entry.id);
  }
  const catalog = new Set(knownPlaces);
  const plans = list.map(entry => {
    const writes = [];
    // Each single-order adapter copies the validated scalar patch and catalog
    // before its first asynchronous read. No real write method is exposed.
    const action = applyFleetProjectionPatchInTransaction({
      get: ref => tx.get(ref),
      update: (...args) => { writes.push(['update', args]); },
      set: (...args) => { writes.push(['set', args]); }
    }, {...entry, knownPlaces: catalog});
    return action.then(result => ({result,writes}));
  });
  const settled = await Promise.allSettled(plans);
  if (settled.some(p => p.status !== 'fulfilled'))
    throw new Error('group projection plan rejected');
  const ready = settled.map(p => p.value);
  for (const p of ready)
    for (const [method,args] of p.writes) tx[method](...args);
  return ready.map(p => p.result);
}

function reconciliationSelfTest() {
  const places = new Set(['soueida-centre','shahba']);
  const source = {fleet:'old-fleet',pid:'driver',status:1,service:'taxi',createdAt:10,from:'soueida-centre',to:'shahba',total:90,fee:12};
  let checks=0;
  const assert = ok => {if(!ok) throw new Error('fleet reconciliation fixture failed'); checks++};
  const rejects = fn => {let failed=false;try{fn()}catch{failed=true}assert(failed)};
  const plan = (s,c) => planFleetOrderProjection('o1',s,c,places);
  const a=plan(source,null);
  assert(a.action==='create' && !Object.hasOwn(a.data,'total') && !Object.hasOwn(a.data,'fee'));
  assert(plan(source,a.data).action==='noop');
  const done={...source,status:3,doneAt:20};
  const b=plan(done,a.data);
  assert(b.action==='replace' && b.data.doneAt===20 && !Object.hasOwn(b.data,'from') && !Object.hasOwn(b.data,'to'));
  assert(plan(done,b.data).action==='noop');
  assert(a.data.status===1 && source.total===90);
  assert(plan(null,null).action==='noop');
  assert(plan({...source,fleet:''},null).action==='noop');
  rejects(()=>plan(null,a.data));
  rejects(()=>plan({...source,fleet:''},a.data));
  rejects(()=>plan({...source,fleet:'new-fleet'},a.data));
  rejects(()=>plan(source,{...a.data,total:90}));
  rejects(()=>plan(source,{...a.data,id:'other'}));
  rejects(()=>plan(source,undefined));
  rejects(()=>plan(undefined,null));
  return checks;
}

// Read-only gate for a complete, independently verified migration inventory.
// Arrays preserve duplicate IDs from a faulty paginated reader. All three
// inventories must be complete and pinned to the same quiescent cutover;
// this pure function cannot itself certify completeness or freeze writers.
// Attributions contain an explicit null for every unattributed source order.
// Never derive historical attribution from the driver's current fleet.
// On failure, return no partial plan and disclose no IDs or amounts in logs.
function verifyFleetOrderInventory(orders, projections, attributions, knownPlaces) {
  function index(rows) {
    if (!Array.isArray(rows)) throw new Error('incomplete order inventory');
    const map = new Map();
    for (const row of rows) {
      if (!Array.isArray(row) || row.length !== 2 || !validId(row[0]) || map.has(row[0]))
        throw new Error('invalid or duplicate inventory entry');
      map.set(row[0], row[1]);
    }
    return map;
  }
  if (!(knownPlaces instanceof Set)) throw new Error('missing locality catalog');
  const src=index(orders), dst=index(projections), verified=index(attributions);
  if (verified.size !== src.size) throw new Error('incomplete historical attribution inventory');
  let attributed=0;
  for (const [id, source] of src) {
    if (!isRecord(source) || !verified.has(id))
      throw new Error('invalid source or missing historical attribution');
    const expected=projectFleetOrder(id,source,knownPlaces);
    const fleet=expected===null ? null : expected.fleet;
    if (verified.get(id)!==fleet) throw new Error('unverified historical attribution');
    if (expected===null) {
      if (dst.has(id)) throw new Error('unexpected projection for unattributed order');
      continue;
    }
    attributed++;
    if (!dst.has(id) || !verifyFleetOrderProjection(id,source,dst.get(id),knownPlaces))
      throw new Error('missing or inconsistent order projection');
  }
  for (const id of dst.keys()) if (!src.has(id)) throw new Error('orphan order projection');
  if (dst.size!==attributed) throw new Error('projection inventory count mismatch');
  return {orders:src.size, projected:attributed, unattributed:src.size-attributed};
}

function inventorySelfTest() {
  const places=new Set(['soueida-centre','shahba']);
  const source={fleet:'old-fleet',pid:'driver',status:1,service:'taxi',from:'soueida-centre',to:'shahba',total:90,fee:12};
  const orders=[['o1',source],['o2',{status:0,service:'food'}]];
  const p=projectFleetOrder('o1',source,places);
  const projections=[['o1',p]], attrs=[['o1','old-fleet'],['o2',null]];
  const run=(o=orders,d=projections,a=attrs)=>verifyFleetOrderInventory(o,d,a,places);
  let checks=0;
  const assert=ok=>{if(!ok) throw new Error('fleet order inventory fixture failed'); checks++};
  const rejects=fn=>{let failed=false;try{fn()}catch{failed=true}assert(failed)};
  const before=JSON.stringify([orders,projections,attrs]);
  assert(JSON.stringify(run())===JSON.stringify({orders:2,projected:1,unattributed:1}));
  assert(JSON.stringify([orders,projections,attrs])===before);
  assert(run([['o1',{...source,total:120,fee:20}],orders[1]]).projected===1);
  assert(run([],[],[]).orders===0);
  rejects(()=>run(orders,[]));
  rejects(()=>run(orders,[...projections,['orphan',p]]));
  rejects(()=>run(orders,[['o1',{...p,total:90}]]));
  rejects(()=>run(orders,[['o1',{...p,status:3}]]));
  rejects(()=>run(orders,[['o1',{...p,fleet:'other-fleet'}]]));
  rejects(()=>run(orders,[...projections,['o2',{...p,id:'o2'}]]));
  rejects(()=>run(orders,projections,[['o1','old-fleet']]));
  rejects(()=>run(orders,projections,[['o1','other-fleet'],attrs[1]]));
  rejects(()=>run(orders,projections,[attrs[0],['unknown',null]]));
  rejects(()=>run([...orders,orders[0]]));
  rejects(()=>run(orders,[...projections,projections[0]]));
  rejects(()=>run(orders,projections,[...attrs,attrs[0]]));
  rejects(()=>run(orders,projections,[attrs[0],['o2',undefined]]));
  rejects(()=>run(null));
  return checks;
}

// Synthetic malformed transport and document fixtures. No network or database.
function orderSnapshotSelfTest() {
  const places=new Set(['soueida-centre']);
  let checks=0;
  const assert=ok=>{if(!ok)throw new Error('order snapshot fixture failed');checks++};
  const rejects=fn=>{let failed=false;try{fn()}catch{failed=true}assert(failed)};
  const missing={exists:false,data:()=>undefined};
  const real={status:0,service:'taxi'};
  assert(snapshotRecord(missing)===null);
  assert(snapshotRecord({exists:true,data:()=>real})===real);
  rejects(()=>snapshotRecord(null));
  rejects(()=>snapshotRecord({data:()=>undefined}));
  rejects(()=>snapshotRecord({exists:'false',data:()=>undefined}));
  rejects(()=>snapshotRecord({exists:true,data:()=>undefined}));
  rejects(()=>snapshotRecord({exists:true,data:()=>null}));
  rejects(()=>snapshotRecord({exists:true,data:()=>[]}));
  rejects(()=>snapshotRecord({exists:true,data:()=>new Date(0)}));
  rejects(()=>projectFleetOrder('o1',[],places));
  rejects(()=>projectFleetOrder('o1',new Date(0),places));
  rejects(()=>planFleetOrderProjection('o1',[],null,places));
  rejects(()=>verifyFleetOrderInventory([['o1',new Date(0)]],[],[['o1',null]],places));
  assert(projectFleetOrder('o1',real,places)===null);
  const db={}, ref={path:'orders/o1',firestore:db};
  assert(snapshotRecord({...missing,ref},ref)===null);
  assert(snapshotRecord({exists:true,data:()=>real,ref},ref)===real);
  rejects(()=>snapshotRecord({...missing,ref:{...ref,path:'orders/o2'}},ref));
  rejects(()=>snapshotRecord({exists:true,data:()=>real,ref:{...ref,firestore:{}}},ref));
  rejects(()=>snapshotRecord(missing,ref));
  rejects(()=>snapshotRecord({exists:false,data:()=>real,ref},ref));
  return checks;
}

function projectionSelfTest() {
  if (orderSnapshotSelfTest() !== 20) throw new Error('order snapshot fixture count mismatch');
  const places = new Set(['soueida-centre','shahba']);
  const source = {id:'wrong-id', fleet:'old-fleet', pid:'driver', status:1, service:'food', createdAt:10, km:2.5,
    from:'soueida-centre', to:'shahba', fromPos:{lat:1,lon:2}, toPos:{lat:2,lon:3}, total:40, fee:4, sub:36, tip:2,
    cdisc:3, paid:'wallet', pay:'cash', cid:'customer', cname:'fixture', cphone:'fixture', hist:[{amount:40}],
    customPrivate:{amt:100}, fleetName:'fixture', stops:[{lat:3,lon:4}], note:'fixture'};
  let checks = 0;
  const assert = ok => {if(!ok) throw new Error('order projection fixture failed'); checks++};
  const rejects = fn => {let failed=false;try{fn()}catch{failed=true}assert(failed)};
  const original=JSON.stringify(source), active=projectFleetOrder('o1',source,places);
  assert(JSON.stringify(source)===original);
  assert(JSON.stringify(active)===JSON.stringify({id:'o1',fleet:'old-fleet',pid:'driver',status:1,service:'food',createdAt:10,km:2.5,from:'soueida-centre',to:'shahba'}));
  assert(verifyFleetOrderProjection('o1',source,active,places));
  assert(!verifyFleetOrderProjection('o1',source,{...active,total:40},places));
  assert(!verifyFleetOrderProjection('o1',source,{...active,unknown:null},places));
  assert(!verifyFleetOrderProjection('o1',source,{...active,fleet:'new-fleet'},places));
  assert(!verifyFleetOrderProjection('o1',source,{...active,pid:'other'},places));
  const finished={...source,status:3,doneAt:20};
  const completed=projectFleetOrder('o1',finished,places);
  assert(completed.fleet==='old-fleet' && completed.doneAt===20 && !Object.hasOwn(completed,'from') && !Object.hasOwn(completed,'to'));
  assert(verifyFleetOrderProjection('o1',finished,completed,places));
  assert(!verifyFleetOrderProjection('o1',finished,active,places));
  assert(projectFleetOrder('o1',{...source,fleet:''},places)===null);
  assert(verifyFleetOrderProjection('o1',{...source,fleet:''},null,places));
  assert(!verifyFleetOrderProjection('o1',{...source,fleet:''},active,places));
  assert(projectFleetOrder('o1',{...source,service:'plumb'},places).service==='plumb');
  assert(projectFleetOrder('o1',{...source,status:-1},places).status===-1);
  rejects(()=>projectFleetOrder('o1',{...source,from:'untrusted free text'},places));
  rejects(()=>projectFleetOrder('o1',{...source,to:'untrusted free text'},places));
  rejects(()=>projectFleetOrder('o1',{...source,service:'unknown'},places));
  rejects(()=>projectFleetOrder('o1',{...source,pid:''},places));
  rejects(()=>projectFleetOrder('o1',{...source,km:NaN},places));
  rejects(()=>projectFleetOrder('o1',{...source,doneAt:'20'},places));
  rejects(()=>projectFleetOrder('o1',{...source,status:9},places));
  rejects(()=>projectFleetOrder('o1',{...source,fleet:'x/y'},places));
  assert(projectFleetOrder('o1',{...source,km:0,createdAt:0},places).km===0);
  if (reconciliationSelfTest() !== 14) throw new Error('fleet reconciliation count mismatch');
  if (inventorySelfTest() !== 18) throw new Error('fleet order inventory count mismatch');
  return checks;
}
export {applyFleetProjectionGroupInTransaction, applyFleetProjectionPatchInTransaction, projectFleetOrder, verifyFleetOrderProjection, planFleetOrderProjection, reconcileFleetOrderInTransaction, reconciliationSelfTest, projectionSelfTest, verifyFleetOrderInventory, inventorySelfTest};
