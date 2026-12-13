// OFFLINE candidate only: no database, network, UI or production writer.
// Operational projection contract for Fleet orders. Source remains authoritative.
// This does NOT prove that source fleet attribution is historically correct.
// An authorized migration must flag ambiguous history, not infer a fleet from
// the driver's current membership, nor change source orders or balances.
const SERVICES = new Set(['taxi','food','parcel','move','handy','clean','garden','plumb','elec','paint','ac','biz','mech','other']);
const ID = /^[A-Za-z0-9_-]{1,128}$/;
const ACTIVE = new Set([1,2]);
const validId = x => typeof x === 'string' && ID.test(x);
function projectFleetOrder(id, source, knownPlaces) {
  if (!validId(id) || !source || typeof source !== 'object' || !(knownPlaces instanceof Set))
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
  if (!actual || typeof actual !== 'object' || Array.isArray(actual)) return false;
  const keys = Object.keys(expected);
  return Object.keys(actual).length === keys.length && keys.every(k => Object.hasOwn(actual,k) && Object.is(actual[k],expected[k]));
}
function projectionSelfTest() {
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
  return checks;
}
export {projectFleetOrder, verifyFleetOrderProjection, projectionSelfTest};
