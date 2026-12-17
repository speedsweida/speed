import { cryptoSelfTest } from './fleet_snapshot_crypto.mjs';
// Fleet privacy migration — OFFLINE prototype only, no credentials, no network, no file writes.
// Preserve Firestore REST typed documents without robot_sync.val() conversion.
// Scope covers only explicitly listed TOP-LEVEL collections. Not a complete backup.
// A future authorized adapter must pin the actual server readTime for every request,
// fail on all HTTP errors, inventory subcollections, encrypt/authenticate before any
// storage and verify restoration in the emulator. Never log the returned content.
// The callback in selfTest is synthetic. Do not invoke this module on production yet.
function canonical(value) {
  if (value === null || typeof value === "boolean" || typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value) || Object.is(value, -0)) throw new Error("non-roundtrippable JSON number");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object" && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)) {
    return "{" + Object.keys(value).sort().map(k => JSON.stringify(k) + ":" + canonical(value[k])).join(",") + "}";
  }
  throw new Error("non-JSON value");
}
function checkScope(scope) {
  if (!Array.isArray(scope) || !scope.length || scope.some(c => typeof c !== "string" || !/^[A-Za-z0-9_-]+$/.test(c)) || new Set(scope).size !== scope.length) throw new Error("invalid collection scope");
  return [...scope].sort();
}
function checkRoot(root) {
  if (typeof root !== "string" || !/^projects\/[^/]+\/databases\/[^/]+\/documents$/.test(root)) throw new Error("invalid document root");
}
// The injected transports must return the actual REST document shape. An
// error/status wrapper carrying a coincidental name is not a document.
function validDocumentEnvelope(doc) {
  return !!doc && typeof doc === 'object' && !Array.isArray(doc) &&
    (Object.getPrototypeOf(doc) === Object.prototype || Object.getPrototypeOf(doc) === null) &&
    Object.keys(doc).every(k => ['name','fields','createTime','updateTime'].includes(k)) &&
    Object.hasOwn(doc,'name') && typeof doc.name === 'string';
}
function checkDoc(doc, root, collection) {
  if (!validDocumentEnvelope(doc)) throw new Error("invalid document");
  const prefix = root + "/" + collection + "/";
  if (!doc.name.startsWith(prefix) || !doc.name.slice(prefix.length) || doc.name.slice(prefix.length).includes("/")) throw new Error("unexpected document path");
  if (doc.fields !== undefined && (!doc.fields || typeof doc.fields !== "object" || Array.isArray(doc.fields))) throw new Error("invalid fields");
  return JSON.parse(canonical(doc));
}
function normalizedServerStamp(t){
  if(typeof t!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/.test(t))
    throw Error('invalid server timestamp');
  const [whole,fraction='']=t.slice(0,-1).split('.');
  // Date is used only to validate the Gregorian calendar, not for comparison:
  // retain all nine fractional digits and reject normalized/impossible dates.
  const millis=Date.parse(whole+'Z');
  if(whole.startsWith('0000-')||!Number.isFinite(millis)||new Date(millis).toISOString().slice(0,19)!==whole)
    throw Error('invalid server calendar timestamp');
  return whole+'.'+fraction.padEnd(9,'0');
}
async function captureSnapshot({root, scope, readTime, readPage}) {
  checkRoot(root);
  const collections = checkScope(scope);
  if (typeof readTime !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/.test(readTime) || typeof readPage !== "function") throw new Error("pinned read time and adapter required");
  normalizedServerStamp(readTime); // validate even if every collection is empty
  const result = {};
  for (const collection of collections) {
    const pages = new Set(), names = new Set(), docs = [];
    let pageToken = "";
    do {
      if (pages.has(pageToken)) throw new Error("repeated page token");
      pages.add(pageToken);
      const page = await readPage({root, collection, pageToken, readTime});
      if (!page || typeof page !== "object" || Array.isArray(page) ||
          (Object.getPrototypeOf(page) !== Object.prototype && Object.getPrototypeOf(page) !== null) ||
          Object.keys(page).some(k => k !== "documents" && k !== "nextPageToken") ||
          (Object.hasOwn(page,"documents") && !Array.isArray(page.documents)) ||
          (Object.hasOwn(page,"nextPageToken") && typeof page.nextPageToken !== "string"))
        throw new Error("collection read failed");
      for (const doc of page.documents || []) {
        const copy = checkDoc(doc, root, collection);
        // A missing-parent placeholder is not an existing empty document.
        // A transport capture must carry actual server metadata at the pin;
        // the pure expected-split/restore comparators may still use fixtures.
        hierarchyVersion(copy, readTime);
        if (names.has(copy.name)) throw new Error("duplicate document");
        names.add(copy.name); docs.push(copy);
      }
      pageToken = page.nextPageToken || "";
    } while (pageToken);
    Object.defineProperty(result, collection, {value: docs.sort((a,b)=>a.name < b.name ? -1 : a.name > b.name ? 1 : 0), enumerable:true});
  }
  return {version:1, root, readTime, scope:collections, collections:result};
}
function contentForVerification(snapshot) {
  if (!snapshot || snapshot.version !== 1 || !snapshot.collections) throw new Error("invalid snapshot");
  checkRoot(snapshot.root);
  const scope = checkScope(snapshot.scope);
  if (canonical(scope) !== canonical(Object.keys(snapshot.collections).sort())) throw new Error("scope mismatch");
  return scope.map(collection => {
    const docs = snapshot.collections[collection];
    if (!Array.isArray(docs)) throw new Error("invalid collection");
    const names = new Set();
    const pairs = docs.map(d=>{
      const doc = checkDoc(d,snapshot.root,collection);
      const relative = doc.name.slice(snapshot.root.length+1);
      if (names.has(relative)) throw new Error("duplicate document");
      names.add(relative);
      return [relative, doc.fields || {}];
    }).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
    return [collection,pairs];
  });
}
function verifyRestoredContent(expected, actual) {
  // Document root may differ in the emulator. References inside fields are deliberately NOT rewritten:
  // a restore adapter must define and independently verify any necessary project-reference mapping.
  return canonical(contentForVerification(expected)) === canonical(contentForVerification(actual));
}
// Offline reconciliation: derive the only permitted result of a Fleet split from a
// complete pinned pre-migration snapshot. Reject ambiguous legacy/private overlap
// and orphan accounts. Never mutate the input or silently merge conflicting fields.
const fleetFinancialKeys = ['exp','share','shares','hmax','contracts'];
function expectedFleetSplit(before) {
  contentForVerification(before);
  if (!before.scope.includes('fleets') || !before.scope.includes('fleetaccounts')) throw new Error('incomplete fleet scope');
  const expected = JSON.parse(canonical(before)), root = expected.root;
  const fleets = expected.collections.fleets, accounts = expected.collections.fleetaccounts;
  const id = d => d.name.slice(d.name.lastIndexOf('/') + 1);
  const known = new Set(fleets.map(id)), byId = new Map(accounts.map(d => [id(d), d]));
  // The candidate retirement transaction intentionally preserves private accounts.
  // An absent public fleet is acceptable only with a typed permanent retirement
  // marker in the SAME pinned inventory. Generic deletion markers or omitted
  // scope cannot prove retirement. Never recreate the public fleet or its staff.
  const retired = new Set((expected.collections.deleted || [])
    .filter(d => canonical(d.fields?.fleetRetired ?? null) === canonical({booleanValue:true})).map(id));
  for (const fid of retired) if (known.has(fid)) throw new Error('retired public fleet still present');
  for (const account of accounts) {
    if (!known.has(id(account)) && !retired.has(id(account))) throw new Error('unverified orphan private fleet');
    if (Object.keys(account.fields || {}).some(k => !fleetFinancialKeys.includes(k))) throw new Error('unexpected private field');
  }
  // Empty-account initialization is only a pre-cutover operation. A missing
  // account after cutover is an integrity incident, not a balance of zero.
  // A missing scope is NOT proof that the marker is absent. Require the
  // marker collection even for legacy nonempty accounts and no-op verification.
  if (!before.scope.includes('fleetPrivacy')) throw new Error('unverified fleet privacy scope');
  const privacyState = (expected.collections.fleetPrivacy || []).find(d => id(d) === 'state');
  const complete = privacyState?.fields?.complete;
  // A malformed marker is not a verified migration state, even if every
  // account happens to exist. Refuse certification as well as planning.
  if (privacyState && canonical(complete ?? null) !== canonical({booleanValue:false}) &&
      canonical(complete ?? null) !== canonical({booleanValue:true}))
    throw new Error('invalid fleet privacy marker');
  const beforeCutover = !privacyState ||
    canonical(complete ?? null) === canonical({booleanValue:false});
  for (const fleet of fleets) {
    const fields = fleet.fields || {}, moved = Object.fromEntries(fleetFinancialKeys.filter(k => Object.hasOwn(fields,k)).map(k => [k,fields[k]]));
    const existing = byId.get(id(fleet));
    const hasLegacy = Object.keys(moved).length > 0;
    if (privacyState && !beforeCutover && (hasLegacy || !existing))
      throw new Error('fleet integrity incident after or outside verified cutover');
    if (hasLegacy && existing && canonical(existing.fields || {}) !== canonical(moved))
      throw new Error('conflicting private fleet');
    if (!existing) accounts.push({name:root+'/fleetaccounts/'+id(fleet),fields:moved});
    if (hasLegacy) for (const k of fleetFinancialKeys) delete fields[k];
  }
  return expected;
}
function verifyFleetSplit(before, after) {
  // A migration must be verified in the original database. The generic
  // restore comparator deliberately permits a different root for emulator
  // restoration, but must never certify a migration in the wrong project.
  const expected=expectedFleetSplit(before);
  if (!after || after.root !== expected.root) return false;
  return verifyRestoredContent(expected, after);
}
function splitSelfTest() {
  const root='projects/fixture/databases/(default)/documents';
  const d=(collection,id,fields)=>({name:root+'/'+collection+'/'+id,fields});
  const share={integerValue:'0'}, exp={arrayValue:{values:[]}}, status={stringValue:'approved'}, hmax={nullValue:null};
  const before={version:1,root,scope:['fleets','fleetaccounts','orders','fleetPrivacy'],collections:{
    fleetPrivacy:[],
    fleets:[d('fleets','a',{status,share,exp,hmax}),d('fleets','b',{status}),d('fleets','c',{status,share}),d('fleets','d',{status})],
    fleetaccounts:[d('fleetaccounts','b',{share}),d('fleetaccounts','c',{share})],
    orders:[d('orders','o',{total:{integerValue:'99'}})]
  }};
  const clone=x=>JSON.parse(canonical(x));
  const saved=canonical(before), after=expectedFleetSplit(before);
  let checks=0;
  const assert=ok=>{if(!ok)throw new Error('fleet split fixture failed');checks++};
  const rejects=fn=>{let failed=false;try{fn()}catch{failed=true}assert(failed)};
  assert(canonical(before)===saved);
  assert(verifyFleetSplit(before,after));
  assert(after.collections.fleetaccounts.length===4);
  assert(after.collections.fleets.every(x=>!fleetFinancialKeys.some(k=>Object.hasOwn(x.fields,k))));
  assert(canonical(after.collections.fleetaccounts.find(x=>x.name.endsWith('/a')).fields)===canonical({share,exp,hmax}));
  assert(verifyFleetSplit(after,after));
  const rebase=(snapshot,target)=>{
    const copy=clone(snapshot);
    for(const docs of Object.values(copy.collections))for(const doc of docs)
      doc.name=target+doc.name.slice(copy.root.length);
    copy.root=target;return copy;
  };
  const wrongProject=rebase(after,'projects/other-fixture/databases/(default)/documents');
  assert(!verifyFleetSplit(before,wrongProject));
  assert(!verifyFleetSplit(before,rebase(after,'projects/fixture/databases/other-db/documents')));
  // Cross-project restoration remains available for explicitly isolated tests.
  assert(verifyRestoredContent(after,wrongProject));
  let bad=clone(after);bad.collections.fleetaccounts.pop();assert(!verifyFleetSplit(before,bad));
  bad=clone(after);bad.collections.fleets[0].fields.share=share;assert(!verifyFleetSplit(before,bad));
  bad=clone(after);bad.collections.orders[0].fields.total={integerValue:'100'};assert(!verifyFleetSplit(before,bad));
  bad=clone(after);bad.collections.fleets[0].fields.status={stringValue:'suspended'};assert(!verifyFleetSplit(before,bad));
  bad=clone(before);bad.collections.fleetaccounts[1].fields.share={integerValue:'1'};rejects(()=>expectedFleetSplit(bad));
  bad=clone(before);bad.collections.fleetaccounts.push(d('fleetaccounts','orphan',{share}));rejects(()=>expectedFleetSplit(bad));
  bad=clone(before);bad.collections.fleetaccounts[0].fields.unexpected=share;rejects(()=>expectedFleetSplit(bad));
  bad=clone(before);bad.scope=bad.scope.filter(x=>x!=='fleetaccounts');delete bad.collections.fleetaccounts;rejects(()=>expectedFleetSplit(bad));
  return checks;
}

// Prepare Firestore REST Write arrays only, never send them. Each fleet is one
// atomic commit with optimistic version checks. The adapter must use a pinned
// read snapshot, freeze financial writers, and re-read on any failed precondition.
// No marker write, no credentials and no production entry point.
function planFleetWrites(before) {
  const expected = expectedFleetSplit(before);
  const accounts = new Map(before.collections.fleetaccounts.map(d => [d.name, d]));
  const targets = new Map(expected.collections.fleetaccounts.map(d => [d.name, d]));
  const version = d => {
    if (typeof d.updateTime !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/.test(d.updateTime))
      throw new Error('missing document version');
    normalizedServerStamp(d.updateTime);
    return {updateTime:d.updateTime};
  };
  return before.collections.fleets.flatMap(fleet => {
    const mask = fleetFinancialKeys.filter(k=>Object.hasOwn(fleet.fields || {},k));
    const name=before.root+'/fleetaccounts/'+fleet.name.slice(fleet.name.lastIndexOf('/')+1);
    const old=accounts.get(name), target=targets.get(name);
    if (!mask.length && old) return [];
    // An existing identical account is verified, not rewritten. If either
    // document changed since the snapshot the entire commit must fail.
    const writes=[old ? {verify:name,currentDocument:version(old)} :
      {update:{name,fields:target.fields},currentDocument:{exists:false}},
      mask.length ? {update:{name:fleet.name,fields:{}},updateMask:{fieldPaths:mask},currentDocument:version(fleet)} :
        {verify:fleet.name,currentDocument:version(fleet)}];
    return [{fleet:fleet.name,writes}];
  });
}
function planSelfTest() {
  const root='projects/fixture/databases/(default)/documents', at='2026-12-12T12:00:00.123456Z';
  const d=(c,id,fields)=>({name:root+'/'+c+'/'+id,fields,updateTime:at});
  const val={integerValue:'0'}, exp={arrayValue:{values:[]}};
  const before={version:1,root,scope:['fleets','fleetaccounts','fleetPrivacy'],collections:{
    fleetPrivacy:[],
    fleets:[d('fleets','a',{share:val,exp,status:{stringValue:'approved'}}),d('fleets','b',{share:val}),d('fleets','c',{status:{stringValue:'approved'}})],
    fleetaccounts:[d('fleetaccounts','b',{share:val})]
  }};
  let checks=0; const assert=ok=>{if(!ok)throw new Error('fleet write plan fixture failed');checks++};
  const rejects=fn=>{let failed=false;try{fn()}catch{failed=true}assert(failed)};
  const original=canonical(before), plans=planFleetWrites(before);
  assert(plans.length===3 && canonical(before)===original);
  assert(plans.every(p=>p.writes.length===2));
  assert(canonical(plans[0].writes[0])===canonical({update:{name:root+'/fleetaccounts/a',fields:{share:val,exp}},currentDocument:{exists:false}}));
  assert(canonical(plans[0].writes[1])===canonical({update:{name:root+'/fleets/a',fields:{}},updateMask:{fieldPaths:['exp','share']},currentDocument:{updateTime:at}}));
  assert(canonical(plans[1].writes[0])===canonical({verify:root+'/fleetaccounts/b',currentDocument:{updateTime:at}}));
  assert(plans[1].writes[1].currentDocument.updateTime===at);
  assert(planFleetWrites(expectedFleetSplit(before)).length===0);
  const clone=()=>JSON.parse(original);
  let bad=clone();delete bad.collections.fleets[0].updateTime;rejects(()=>planFleetWrites(bad));
  bad=clone();delete bad.collections.fleetaccounts[0].updateTime;rejects(()=>planFleetWrites(bad));
  bad=clone();bad.collections.fleetaccounts[0].fields.share={integerValue:'9'};rejects(()=>planFleetWrites(bad));
  bad=clone();bad.collections.fleets[0].updateTime='not-a-timestamp';rejects(()=>planFleetWrites(bad));
  bad=clone();bad.collections.fleets[0].updateTime='2026-12-12T12:00:00Z';assert(planFleetWrites(bad)[0].writes[1].currentDocument.updateTime===bad.collections.fleets[0].updateTime);
  return checks;
}

// Reusable RunQuery pagination adapter. No network or credentials here: the
// injected transport must reject HTTP errors, use a trusted endpoint and preserve
// the server pin. The adapter only covers explicitly scoped top-level collections.
function makePinnedQueryReader({root,scope,readTime,runQuery,pageSize=100}) {
  checkRoot(root);
  const allowed=new Set(checkScope(scope));
  // Compare exact instants, preserving sub-millisecond precision. The
  // requested point-in-time must be echoed by every response row; a
  // different instant cannot certify a multi-page, multi-collection backup.
  const instant=normalizedServerStamp;
  if(typeof readTime!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/.test(readTime)||typeof runQuery!=='function'||!Number.isInteger(pageSize)||pageSize<1||pageSize>500) throw new Error('invalid pinned reader configuration');
  const expectedInstant=instant(readTime);
  return async ({root:requestedRoot,collection,pageToken,readTime:pin})=>{
    if(requestedRoot!==root||!allowed.has(collection)||pin!==readTime||typeof pageToken!=='string')throw new Error('unexpected snapshot scope or pin');
    const prefix=root+'/'+collection+'/';
    const validName=name=>typeof name==='string'&&name.startsWith(prefix)&&name.length>prefix.length&&!name.slice(prefix.length).includes('/');
    if(pageToken&&!validName(pageToken))throw new Error('invalid snapshot cursor');
    const structuredQuery={from:[{collectionId:collection}],orderBy:[{field:{fieldPath:'__name__'},direction:'ASCENDING'}],limit:pageSize};
    if(pageToken)structuredQuery.startAt={values:[{referenceValue:pageToken}],before:false};
    const rows=await runQuery({structuredQuery,readTime:pin});
    if(!Array.isArray(rows)||!rows.length||rows.some(row=>!row||typeof row!=='object'||Array.isArray(row)||row.error||typeof row.readTime!=='string'||!row.readTime))throw new Error('invalid pinned query response');
    // This query has no offset, transaction or explain option. A response
    // suggesting skipped results, an unexpected transaction or an incomplete
    // empty page must not be interpreted as a complete backup.
    const responseKeys=new Set(['document','readTime','skippedResults','done']);
    for(const row of rows){
      if(Object.keys(row).some(k=>!responseKeys.has(k))||
         instant(row.readTime)!==expectedInstant||
         (Object.hasOwn(row,'skippedResults')&&row.skippedResults!==0)||
         (Object.hasOwn(row,'done')&&typeof row.done!=='boolean'))
        throw new Error('unexpected pinned query response');
    }
    const documents=[];let last=pageToken;
    // Firestore document IDs sort by UTF-8 bytes, not JS UTF-16 code units.
    const cmp=(a,b)=>Buffer.compare(Buffer.from(a,'utf8'),Buffer.from(b,'utf8'));
    for(const row of rows){
      if(!Object.hasOwn(row,'document'))continue;
      const doc=row.document;
      if(!doc||!validName(doc.name)||(last&&cmp(doc.name,last)<=0))throw new Error('invalid snapshot document order');
      documents.push(doc);last=doc.name;
    }
    if(documents.length>pageSize)throw new Error('snapshot page limit exceeded');
    // A continuation marker denotes the end of the response stream. Never
    // accept a contradictory marker or rows after a declared end, even if
    // the partial response contains valid documents.
    if(rows.some((row,i)=>Object.hasOwn(row,'done')&&(row.done!==true||i!==rows.length-1)))
      throw new Error('incomplete or contradictory query stream');
    // Keep reading until an authoritative empty page; never infer completion
    // from a short nonempty response.
    return {documents,...(documents.length?{nextPageToken:last}:{})};
  };
}
async function pinnedReaderSelfTest(){
  const root='projects/speed-test/databases/(default)/documents',readTime='2026-12-13T12:00:00.123456Z',scope=['fleets','fleetaccounts'];
  const name=id=>root+'/fleets/'+id;
  const row=id=>({readTime,document:{name:name(id),fields:{}}});
  const args={root,collection:'fleets',pageToken:'',readTime};
  const calls=[];let rows=[row('a'),row('b')],checks=0;
  const read=makePinnedQueryReader({root,scope,readTime,pageSize:2,runQuery:async body=>{calls.push(body);return rows;}});
  const assert=x=>{if(!x)throw new Error('pinned query fixture failed');checks++;};
  const rejects=async fn=>{let failed=false;try{await fn();}catch{failed=true;}assert(failed);};
  const p=await read(args);
  assert(p.documents.length===2&&p.nextPageToken===name('b')&&calls[0].readTime===readTime);
  assert(calls[0].structuredQuery.orderBy[0].field.fieldPath==='__name__'&&!calls[0].structuredQuery.startAt);
  rows=[row('c')];const next=await read({...args,pageToken:p.nextPageToken});
  assert(next.nextPageToken===name('c')&&calls[1].structuredQuery.startAt.before===false&&calls[1].structuredQuery.startAt.values[0].referenceValue===name('b'));
  rows=[{readTime}];assert((await read({...args,pageToken:next.nextPageToken})).nextPageToken===undefined);
  await rejects(()=>read({...args,readTime:'different'}));
  await rejects(()=>read({...args,collection:'orders'}));
  await rejects(()=>read({...args,pageToken:root+'/fleetaccounts/b'}));
  rows=[row('b'),row('a')];await rejects(()=>read(args));
  rows=[row('a'),row('a')];await rejects(()=>read(args));
  rows=[row('a'),row('b'),row('c')];await rejects(()=>read(args));
  rows=[{readTime,error:{code:403}}];await rejects(()=>read(args));
  rows=[{document:{name:name('a')}}];await rejects(()=>read(args));
  rows=[];await rejects(()=>read(args));
  rows=[{readTime,document:{name:root+'/fleetaccounts/a'}}];await rejects(()=>read(args));
  rows=[row('b')];await rejects(()=>read({...args,pageToken:name('b')}));
  rows=[row('\uE000'),row('\u{10000}')];assert((await read(args)).documents.length===2);
  rows=[{readTime,skippedResults:1}];await rejects(()=>read(args));
  rows=[{readTime,done:false}];await rejects(()=>read(args));
  rows=[{readTime,done:'true'}];await rejects(()=>read(args));
  rows=[{...row('a'),done:false}];await rejects(()=>read(args));
  rows=[{...row('a'),done:true},row('b')];await rejects(()=>read(args));
  rows=[{readTime,done:false},row('a')];await rejects(()=>read(args));
  rows=[{...row('a'),done:true}];assert((await read(args)).documents.length===1);
  rows=[row('a'),{readTime,done:true}];assert((await read(args)).nextPageToken===name('a'));
  rows=[{readTime,transaction:'unexpected'}];await rejects(()=>read(args));
  rows=[{readTime:'invalid'}];await rejects(()=>read(args));
  rows=[{readTime,skippedResults:0,done:true}];assert((await read(args)).documents.length===0);
  rows=[{...row('a'),readTime:'2026-12-13T12:00:00.123455Z'}];await rejects(()=>read(args));
  rows=[{...row('a'),readTime:'2026-12-13T12:00:00.123457Z'}];await rejects(()=>read(args));
  rows=[row('a'),{...row('b'),readTime:'2026-12-13T12:00:00.123457Z'}];await rejects(()=>read(args));
  rows=[{readTime:'2026-12-13T12:00:01.123456Z'}];await rejects(()=>read({...args,pageToken:name('b')}));
  rows=[{...row('a'),readTime:'2026-12-13T12:00:00.123456000Z'}];assert((await read(args)).documents.length===1);
  return checks;
}

// Offline hierarchy inventory for the migration backup scope. The injected
// transport must reject HTTP errors and preserve the same readTime on every page.
// REST contracts: listCollectionIds and listDocuments(showMissing=true).
// Never log the inventory, which contains document paths. No production caller.
// The required scope is deliberately a floor, not an exhaustive allowlist.
const fleetMigrationScope = Object.freeze(['fleets','fleetaccounts','fleetPrivacy','fleetorderops','fleetlog','reviews','fleetperm','fdsvc','fsinv','fleetcodes','fstaff','pros','orders','wallets','ledger','tx','private','restos','staff','cashset','buyreq','vouchers','coupons','config','inv','invlog','invprev','refresp','commlog','invgen','stmts','topuplog','cpnuse','treso','tresoproof','wd',
  // Preserve explicit empty scope too after #62/#63; deleted proves retirement.
  'deleted','ctpl','contracts','ctrsig','onb','ctrlog','ctrend','ctrcnt','pdocs','ids','dsim','dstat']);
// Normalize server timestamps for the independent inventory/capture comparison.
function hierarchyVersion(doc, readTime) {
  const stamp=normalizedServerStamp;
  const created=stamp(doc.createTime), updated=stamp(doc.updateTime);
  if(created>updated||updated>stamp(readTime))throw Error('hierarchy version outside pinned snapshot');
  return [created,updated];
}
async function inventoryHierarchy({root,scope,readTime,listDocuments,listCollectionIds,maxRequests=10000,fullDatabase=false}) {
  checkRoot(root);
  if(typeof fullDatabase!=='boolean'||(fullDatabase&&scope!==undefined))throw Error('ambiguous full inventory scope');
  let selected=fullDatabase?null:checkScope(scope);
  if(typeof readTime!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(readTime)||
    typeof listDocuments!=='function'||typeof listCollectionIds!=='function'||!Number.isSafeInteger(maxRequests)||maxRequests<1)throw Error('invalid hierarchy inventory configuration');
  normalizedServerStamp(readTime);
  let requests=0;
  const collections=[],documents=[],missing=[],versions=[];
  const validSegment=s=>typeof s==='string'&&s.length>0&&s!=='.'&&s!=='..'&&!s.includes('/');
  async function pages(adapter,params,key,consume){
    const tokens=new Set();let pageToken='';
    do{
      if(tokens.has(pageToken)||++requests>maxRequests)throw Error('hierarchy inventory budget or pagination failure');
      tokens.add(pageToken);
      const page=await adapter({...params,readTime,pageToken,pageSize:100});
      if(!page||typeof page!=='object'||Array.isArray(page)||
        (Object.getPrototypeOf(page)!==Object.prototype&&Object.getPrototypeOf(page)!==null)||
        Object.keys(page).some(k=>k!==key&&k!=='nextPageToken')||
        (Object.hasOwn(page,key)&&!Array.isArray(page[key]))||(Object.hasOwn(page,'nextPageToken')&&typeof page.nextPageToken!=='string'))throw Error('invalid hierarchy response');
      for(const row of page[key]||[])consume(row);
      pageToken=page.nextPageToken||'';
    }while(pageToken);
  }
  async function children(parent){
    const ids=new Set();
    await pages(listCollectionIds,{parent},'collectionIds',id=>{
      if(!validSegment(id)||ids.has(id))throw Error('invalid or duplicate collection id');
      ids.add(id);
    });
    return [...ids].sort();
  }
  const top=await children(root);
  // Unknown collections must never silently disappear from the migration
  // backup. Known empty collections remain explicit in the capture scope.
  if(fullDatabase)selected=checkScope([...new Set([...fleetMigrationScope,...top])]);
  async function visit(parent,collectionId,depth){
    if(depth>100)throw Error('hierarchy depth exceeded');
    const prefix=parent+'/'+collectionId+'/';
    collections.push(parent+'/'+collectionId);
    const rows=new Map();
    await pages(listDocuments,{parent,collectionId,showMissing:true},'documents',doc=>{
      if(!validDocumentEnvelope(doc)||!doc.name.startsWith(prefix)||!validSegment(doc.name.slice(prefix.length))||rows.has(doc.name)||
         (Object.hasOwn(doc,'fields')&&(!doc.fields||typeof doc.fields!=='object'||Array.isArray(doc.fields))))throw Error('invalid or duplicate hierarchy document');
      const absent=!Object.hasOwn(doc,'createTime')&&!Object.hasOwn(doc,'updateTime')&&!Object.hasOwn(doc,'fields');
      if(!absent&&(typeof doc.createTime!=='string'||typeof doc.updateTime!=='string'))throw Error('incomplete hierarchy document metadata');
      if(!absent)versions.push([doc.name,...hierarchyVersion(doc,readTime)]);
      rows.set(doc.name,absent);
    });
    for(const [name,absent] of rows){
      (absent?missing:documents).push(name);
      const ids=await children(name);
      if(absent&&!ids.length)throw Error('missing parent without descendants');
      for(const id of ids)await visit(name,id,depth+1);
    }
  }
  for(const id of selected)if(top.includes(id))await visit(root,id,1);
  // No document contents are returned. This is inventory, not backup.
  return {root,readTime,scope:selected,topLevelCollections:top,collections:collections.sort(),documents:documents.sort(),missingParents:missing.sort(),versions:versions.sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0),requests};
}
async function hierarchySelfTest(){
  const root='projects/fixture/databases/(default)/documents',readTime='2026-12-13T12:00:00.123456Z';
  const a=root+'/fleets/a',b=root+'/fleets/b',child=b+'/history/c';
  const row=name=>({name,createTime:readTime,updateTime:readTime,fields:{secret:{integerValue:'42'}}});
  let checks=0;const assert=x=>{if(!x)throw Error('hierarchy fixture failed');checks++};
  const rejects=async fn=>{let failed=false;try{await fn()}catch{failed=true}assert(failed)};
  const calls=[];
  const base={root,scope:['fleets','fleetaccounts'],readTime,
    listCollectionIds:async q=>{calls.push(q);if(q.parent===root)return q.pageToken?{collectionIds:['pros']}:{collectionIds:['fleets'],nextPageToken:'next'};if(q.parent===b)return {collectionIds:['history']};return {};},
    listDocuments:async q=>{calls.push(q);if(q.parent===root)return q.pageToken?{documents:[{name:b}]}:{documents:[row(a)],nextPageToken:'next'};if(q.parent===b)return {documents:[row(child)]};throw Error('unexpected fixture path');}};
  const i=await inventoryHierarchy(base);
  assert(i.documents.join('|')===[a,child].join('|'));
  assert(i.missingParents.length===1&&i.missingParents[0]===b);
  assert(i.collections.includes(b+'/history')&&!i.collections.includes(root+'/pros'));
  assert(i.topLevelCollections.join(',')==='fleets,pros');
  assert(!JSON.stringify(i).includes('secret'));
  assert(i.root===root&&i.versions.length===2&&i.versions.every(v=>v.length===3&&v[1]===v[2]));
  assert(calls.every(q=>q.readTime===readTime)&&calls.filter(q=>q.collectionId).every(q=>q.showMissing===true));
  await rejects(()=>inventoryHierarchy({...base,maxRequests:1}));
  await rejects(()=>inventoryHierarchy({...base,listCollectionIds:async()=>({collectionIds:['fleets'],nextPageToken:'loop'})}));
  await rejects(()=>inventoryHierarchy({...base,listDocuments:async()=>({documents:[row(root+'/pros/x')]})}));
  await rejects(()=>inventoryHierarchy({...base,listDocuments:async()=>({documents:[row(a),row(a)]})}));
  await rejects(()=>inventoryHierarchy({...base,listCollectionIds:async()=>({collectionIds:['fleets','fleets']})}));
  await rejects(()=>inventoryHierarchy({...base,listDocuments:async()=>({error:{code:403}})}));
  await rejects(()=>inventoryHierarchy({...base,listDocuments:async()=>({documents:[{name:a,fields:{}}]})}));
  // A named error wrapper or invalid fields must not certify a document.
  await rejects(()=>inventoryHierarchy({...base,listDocuments:async()=>({documents:[{...row(a),error:{code:403}}]})}));
  await rejects(()=>inventoryHierarchy({...base,listDocuments:async()=>({documents:[{...row(a),fields:[]}]})}));
  await rejects(()=>inventoryHierarchy({...base,listDocuments:async()=>Object.create({documents:[row(a)]})}));
  await rejects(()=>inventoryHierarchy({...base,listDocuments:async()=>({documents:[{...row(a),updateTime:'2026-12-13T12:00:01Z'}]})}));
  await rejects(()=>inventoryHierarchy({...base,listCollectionIds:async q=>q.parent===root?{collectionIds:['fleets']}:{}}));
  return checks;
}

// Cross-check the independent hierarchy inventory against the top-level
// snapshot and capture all descendant documents at the SAME pin. No transport
// or storage here; the injected reader must be administrative and pinned.
// A missing parent is not a document to restore. Never log the payload.
async function captureHierarchyDocuments({snapshot,inventory,readDocument}) {
  // Pin caller-owned top-level data before any descendant read awaits.
  // Otherwise a late mutation of a later top-level document could alter the
  // captured content while retaining the inventory's original version stamps.
  snapshot=JSON.parse(canonical(snapshot));
  contentForVerification(snapshot);
  const {root,readTime}=snapshot;
  const scope=checkScope(snapshot.scope);
  if(!inventory||inventory.root!==root||inventory.readTime!==readTime||canonical(checkScope(inventory.scope))!==canonical(scope)||
     typeof readDocument!=='function')throw Error('hierarchy snapshot pin or scope mismatch');
  const validatePaths=(paths,parity)=>{
    if(!Array.isArray(paths)||new Set(paths).size!==paths.length)throw Error('invalid hierarchy paths');
    for(const name of paths){
      if(typeof name!=='string'||!name.startsWith(root+'/'))throw Error('invalid hierarchy root');
      const p=name.slice(root.length+1).split('/');
      if(p.length%2!==parity||!scope.includes(p[0])||p.some(s=>!s||s==='.'||s==='..'))throw Error('invalid hierarchy path');
    }
    return new Set(paths);
  };
  const existing=validatePaths(inventory.documents,0),missing=validatePaths(inventory.missingParents,0),collections=validatePaths(inventory.collections,1);
  // Match versions as well as paths. A listing/get adapter that accidentally
  // returns a different revision must not certify a complete backup.
  if(!Array.isArray(inventory.versions)||inventory.versions.length!==existing.size)
    throw Error('incomplete hierarchy version inventory');
  const versions=new Map();
  for(const row of inventory.versions){
    if(!Array.isArray(row)||row.length!==3||!existing.has(row[0])||versions.has(row[0]))
      throw Error('invalid hierarchy version inventory');
    // Inventory entries are normalized strings without the Z suffix.
    if(!row.slice(1).every(t=>typeof t==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{9}$/.test(t)))
      throw Error('invalid hierarchy version inventory');
    versions.set(row[0],row.slice(1));
  }
  const verifyVersion=doc=>{
    if(canonical(hierarchyVersion(doc,readTime))!==canonical(versions.get(doc.name)))
      throw Error('hierarchy capture version mismatch');
  };
  const parentOf=name=>name.slice(0,name.lastIndexOf('/'));
  for(const name of [...existing,...missing]){
    if(existing.has(name)&&missing.has(name))throw Error('ambiguous hierarchy document');
    if(!collections.has(parentOf(name)))throw Error('missing hierarchy collection');
  }
  for(const name of collections){
    const parent=parentOf(name);
    if(parent!==root&&!existing.has(parent)&&!missing.has(parent))throw Error('missing hierarchy parent');
  }
  for(const name of missing){
    if(![...collections].some(c=>parentOf(c)===name))throw Error('missing parent without collection');
  }
  const top=new Map(scope.flatMap(c=>snapshot.collections[c].map(d=>[d.name,d])));
  const topNames=[...existing].filter(n=>n.slice(root.length+1).split('/').length===2).sort();
  if(canonical(topNames)!==canonical([...top.keys()].sort()))throw Error('top-level inventory mismatch');
  const documents=[];
  for(const name of [...existing].sort()){
    if(top.has(name)){const doc=top.get(name);verifyVersion(doc);documents.push(JSON.parse(canonical(doc)));continue;}
    const doc=await readDocument({name,readTime});
    if(!validDocumentEnvelope(doc)||doc.name!==name||typeof doc.createTime!=='string'||typeof doc.updateTime!=='string'||
       (Object.hasOwn(doc,'fields')&&(!doc.fields||typeof doc.fields!=='object'||Array.isArray(doc.fields))))
      throw Error('invalid descendant snapshot response');
    verifyVersion(doc);
    documents.push(JSON.parse(canonical(doc)));
  }
  return {version:1,root,readTime,scope,documents,missingParents:[...missing].sort()};
}
// Independent synthetic full-scope fixtures: unknown collections, pagination,
// and mandatory empty collections. No production transport or backup is run.
async function fullInventorySelfTest(){
  const root='projects/fixture/databases/(default)/documents',readTime='2026-12-13T12:00:00Z';
  const unexpected=root+'/unexpected_legacy/x',child=unexpected+'/history/y';
  const row=name=>({name,createTime:readTime,updateTime:readTime});
  let checks=0; const assert=x=>{if(!x)throw Error('full hierarchy fixture failed');checks++};
  const rejects=async fn=>{let failed=false;try{await fn()}catch{failed=true}assert(failed)};
  const calls=[];
  const base={root,readTime,fullDatabase:true,
    listCollectionIds:async q=>{calls.push(q);if(q.parent===root)return q.pageToken?{collectionIds:['unexpected_legacy']}:{collectionIds:['fleets'],nextPageToken:'next'};if(q.parent===unexpected)return {collectionIds:['history']};return {};},
    listDocuments:async q=>{calls.push(q);if(q.collectionId==='fleets')return {};if(q.collectionId==='unexpected_legacy')return {documents:[row(unexpected)]};if(q.collectionId==='history')return {documents:[row(child)]};throw Error('unexpected fixture collection');}};
  const i=await inventoryHierarchy(base);
  assert(i.scope.includes('unexpected_legacy'));
  assert(['deleted','ctpl','contracts','ctrsig','onb','ctrlog','ctrend','ctrcnt','pdocs','ids','dsim','dstat'].every(c=>i.scope.includes(c)));
  assert(['fleetlog','reviews','fleetperm','fdsvc','fsinv','fleetcodes'].every(c=>i.scope.includes(c)));
  assert(['fleets','fleetaccounts','orders','pros','wallets','ledger','tx','fleetPrivacy','fleetorderops'].every(c=>i.scope.includes(c)));
  assert(i.documents.length===2&&i.documents.includes(unexpected)&&i.documents.includes(child));
  assert(i.collections.includes(unexpected+'/history'));
  assert(calls.every(q=>q.readTime===readTime));
  assert(calls.filter(q=>q.collectionId).every(q=>q.showMissing===true));
  assert(i.topLevelCollections.join(',')==='fleets,unexpected_legacy');
  await rejects(()=>inventoryHierarchy({...base,scope:['fleets']}));
  await rejects(()=>inventoryHierarchy({...base,fullDatabase:'yes'}));
  await rejects(()=>inventoryHierarchy({...base,listDocuments:async q=>q.collectionId==='unexpected_legacy'?{error:{code:403}}:{}}));
  await rejects(()=>inventoryHierarchy({...base,maxRequests:1}));
  return checks;
}
async function hierarchyCaptureSelfTest(){
  const root='projects/fixture/databases/(default)/documents',readTime='2026-12-13T12:00:00Z';
  const a=root+'/fleets/a',b=root+'/fleets/b',child=b+'/history/c';
  const row=name=>({name,createTime:readTime,updateTime:readTime,fields:{x:{integerValue:'0'}}});
  const snapshot={version:1,root,readTime,scope:['fleets','fleetaccounts'],collections:{fleets:[row(a)],fleetaccounts:[]}};
  const inventory={root,readTime,scope:snapshot.scope,documents:[a,child],missingParents:[b],collections:[root+'/fleets',b+'/history'],versions:[a,child].map(name=>[name,...hierarchyVersion(row(name),readTime)])};
  const calls=[],args={snapshot,inventory,readDocument:async q=>{calls.push(q);return row(q.name);}};
  let checks=0;const assert=x=>{if(!x)throw Error('hierarchy capture fixture failed');checks++;};
  const rejects=async fn=>{let failed=false;try{await fn()}catch{failed=true}assert(failed);};
  const before=canonical(args.snapshot),out=await captureHierarchyDocuments(args);
  assert(canonical(out.documents)===canonical([row(a),row(child)]));
  assert(canonical(out.missingParents)===canonical([b]));
  assert(calls.length===1&&calls[0].name===child&&calls[0].readTime===readTime);
  assert(canonical(snapshot)===before);
  await rejects(()=>captureHierarchyDocuments({...args,inventory:{...inventory,readTime:'different'}}));
  await rejects(()=>captureHierarchyDocuments({...args,inventory:{...inventory,scope:['fleets']}}));
  await rejects(()=>captureHierarchyDocuments({...args,inventory:{...inventory,documents:[child]}}));
  await rejects(()=>captureHierarchyDocuments({...args,inventory:{...inventory,documents:[a,a,child]}}));
  await rejects(()=>captureHierarchyDocuments({...args,inventory:{...inventory,documents:[a,b,child]}}));
  await rejects(()=>captureHierarchyDocuments({...args,inventory:{...inventory,collections:[root+'/fleets']}}));
  await rejects(()=>captureHierarchyDocuments({...args,inventory:{...inventory,missingParents:[]}}));
  await rejects(()=>captureHierarchyDocuments({...args,readDocument:async()=>row(a)}));
  await rejects(()=>captureHierarchyDocuments({...args,readDocument:async()=>null}));
  await rejects(()=>captureHierarchyDocuments({...args,readDocument:async()=>({name:child,fields:{}})}));
  await rejects(()=>captureHierarchyDocuments({...args,inventory:{...inventory,documents:[a,root+'/pros/x']}}));
  await rejects(()=>captureHierarchyDocuments({...args,inventory:{...inventory,root:'projects/other/databases/(default)/documents'}}));
  await rejects(()=>captureHierarchyDocuments({...args,inventory:{...inventory,versions:[]}}));
  await rejects(()=>captureHierarchyDocuments({...args,inventory:{...inventory,versions:[inventory.versions[0],inventory.versions[0]]}}));
  await rejects(()=>captureHierarchyDocuments({...args,snapshot:{...snapshot,collections:{...snapshot.collections,fleets:[{...row(a),createTime:'2026-12-13T11:59:59Z'}]}}}));
  await rejects(()=>captureHierarchyDocuments({...args,readDocument:async()=>({...row(child),createTime:'2026-12-13T11:59:59Z'})}));
  await rejects(()=>captureHierarchyDocuments({...args,readDocument:async()=>({...row(child),updateTime:'2026-12-13T12:00:01Z'})}));
  assert((await captureHierarchyDocuments({...args,readDocument:async()=>({...row(child),updateTime:'2026-12-13T12:00:00.000000Z'})})).documents.length===2);
  const z=root+'/fleets/z';
  const mutable=JSON.parse(canonical(snapshot));
  mutable.collections.fleets.push(row(z));
  const mutableInventory={...inventory,documents:[a,child,z],versions:[a,child,z].map(name=>[name,...hierarchyVersion(row(name),readTime)])};
  const captured=await captureHierarchyDocuments({snapshot:mutable,inventory:mutableInventory,readDocument:async()=>{
    mutable.collections.fleets.find(d=>d.name===z).fields.x={integerValue:'999'};
    return row(child);
  }});
  assert(canonical(captured.documents.find(d=>d.name===z))===canonical(row(z)));
  assert(mutable.collections.fleets.find(d=>d.name===z).fields.x.integerValue==='999');
  return checks;
}

// A migration must verify the whole captured hierarchy, not just top-level
// financial fields. Both inputs must be independent, complete, pinned captures
// of the SAME database and declared scope, with financial writers frozen.
// Compare typed field values, not server-generated create/update timestamps.
// This is an offline verifier: no restore, marker write, or production access.
function hierarchyForSplit(snapshot) {
  if (!snapshot || snapshot.version!==1 || !Array.isArray(snapshot.documents) ||
      !Array.isArray(snapshot.missingParents) || typeof snapshot.readTime!=='string' || !snapshot.readTime)
    throw Error('invalid hierarchy split snapshot');
  const root=snapshot.root; checkRoot(root);
  const scope=checkScope(snapshot.scope);
  const docs=new Map(), missing=new Set();
  const relative=name=>{
    if(typeof name!=='string'||!name.startsWith(root+'/'))throw Error('invalid hierarchy split root');
    const parts=name.slice(root.length+1).split('/');
    if(parts.length%2!==0||!scope.includes(parts[0])||parts.some(s=>!s||s==='.'||s==='..'))
      throw Error('invalid hierarchy split path');
    return parts;
  };
  const top={version:1,root,readTime:snapshot.readTime,scope,collections:Object.fromEntries(scope.map(c=>[c,[]]))};
  for(const d of snapshot.documents){
    if(!validDocumentEnvelope(d))throw Error('invalid hierarchy split document envelope');
    const p=relative(d.name);
    if(docs.has(d.name)|| (Object.hasOwn(d,'fields')&&(!d.fields||typeof d.fields!=='object'||Array.isArray(d.fields))))
      throw Error('invalid or duplicate hierarchy split document');
    docs.set(d.name,JSON.parse(canonical(d.fields||{})));
    if(p.length===2)top.collections[p[0]].push(d);
  }
  for(const name of snapshot.missingParents){
    relative(name);
    if(docs.has(name)||missing.has(name))throw Error('ambiguous hierarchy split parent');
    missing.add(name);
  }
  const parents=new Set();
  for(const name of [...docs.keys(),...missing]){
    const p=relative(name);
    if(p.length>2){
      const parent=root+'/'+p.slice(0,-2).join('/');
      if(!docs.has(parent)&&!missing.has(parent))throw Error('unrecorded hierarchy split parent');
      parents.add(parent);
    }
  }
  for(const name of missing)if(!parents.has(name))throw Error('missing hierarchy split parent without child');
  // A missing marker parent with surviving descendants is not the same as
  // an untouched migration namespace. Stop instead of assuming pre-cutover.
  if(missing.has(root+'/fleetPrivacy/state'))
    throw Error('unresolved fleet privacy marker descendants');
  return {root,scope,docs,missing,top};
}
// Production must never plan writes from a top-level-only inventory: a missing
// fleetaccounts parent can still have existing subcollections. Validate that
// destination conflict before generating any writes, not only after migration.
// Pure planner; the caller must still verify exhaustive inventory, freeze writers
// and use authorized transactions. No production transport is provided.
function planFleetHierarchyWrites(before) {
  const a=hierarchyForSplit(before);
  const expected=expectedFleetSplit(a.top);
  for(const d of expected.collections.fleetaccounts)
    if(a.missing.has(d.name))throw Error('private destination has unresolved descendants');
  return planFleetWrites(a.top);
}
function hierarchyPlanSelfTest(){
  const root='projects/fixture/databases/(default)/documents',readTime='2026-12-14T00:00:00Z';
  const d=(p,fields)=>({name:root+'/'+p,fields,updateTime:readTime});
  const share={integerValue:'0'}, status={stringValue:'approved'};
  const a={version:1,root,readTime,scope:['fleets','fleetaccounts','orders','fleetPrivacy'],documents:[
    d('fleets/a',{share,status}),d('fleets/a/history/x',{share}),
    d('fleets/deleted/history/y',{share}),d('orders/o',{share})],
    missingParents:[root+'/fleets/deleted']};
  const clone=x=>JSON.parse(canonical(x));
  let checks=0;
  const assert=x=>{if(!x)throw Error('hierarchy write plan fixture failed');checks++;};
  const rejects=fn=>{let failed=false;try{fn()}catch{failed=true}assert(failed);};
  const original=canonical(a), plans=planFleetHierarchyWrites(a);
  assert(plans.length===1 && plans[0].writes.length===2);
  assert(canonical(a)===original);
  assert(plans[0].writes[0].update.name===root+'/fleetaccounts/a');
  assert(plans[0].writes[0].currentDocument.exists===false);
  assert(plans[0].writes[1].update.name===root+'/fleets/a' && canonical(plans[0].writes[1].updateMask.fieldPaths)===canonical(['share']));
  let b=clone(a);b.documents.push(d('fleetaccounts/a/history/x',{share}));b.missingParents.push(root+'/fleetaccounts/a');
  rejects(()=>planFleetHierarchyWrites(b));
  b=clone(a);b.documents.push(d('fleetaccounts/a/history/x',{share}));rejects(()=>planFleetHierarchyWrites(b));
  b=clone(a);b.documents.push(d('fleetaccounts/a',{share}));assert(planFleetHierarchyWrites(b)[0].writes[0].verify===root+'/fleetaccounts/a');
  b=clone(a);b.documents.push(d('fleetaccounts/a',{share:{integerValue:'1'}}));rejects(()=>planFleetHierarchyWrites(b));
  b=clone(a);delete b.documents[0].updateTime;rejects(()=>planFleetHierarchyWrites(b));
  b=clone(a);delete b.documents[0].fields.share;b.documents.push(d('fleetaccounts/a',{share}));assert(planFleetHierarchyWrites(b).length===0);
  b=clone(a);b.documents.push(clone(b.documents[0]));rejects(()=>planFleetHierarchyWrites(b));
  b=clone(a);b.documents[1].error={code:403};rejects(()=>planFleetHierarchyWrites(b));
  return checks;
}
function verifyFleetHierarchySplit(before,after){
  const a=hierarchyForSplit(before), b=hierarchyForSplit(after);
  if(a.root!==b.root||canonical(a.scope)!==canonical(b.scope))return false;
  const expected=expectedFleetSplit(a.top);
  const expectedDocs=new Map(a.docs);
  for(const collection of expected.scope)for(const d of expected.collections[collection]){
    if(a.missing.has(d.name))throw Error('private destination has unresolved descendants');
    expectedDocs.set(d.name,d.fields||{});
  }
  // Validate all source destination conflicts before comparing the observed result.
  // An absent private parent with descendants must be rejected even when the
  // observed post-migration hierarchy differs for other reasons.
  if(canonical([...a.missing].sort())!==canonical([...b.missing].sort()))return false;
  if(expectedDocs.size!==b.docs.size)return false;
  for(const [name,fields] of expectedDocs)
    if(!b.docs.has(name)||canonical(fields)!==canonical(b.docs.get(name)))return false;
  return true;
}
function hierarchySplitSelfTest(){
  const root='projects/fixture/databases/(default)/documents',readTime='2026-12-14T00:00:00Z';
  const d=(p,fields)=>({name:root+'/'+p,fields,updateTime:readTime});
  const share={integerValue:'0'}, status={stringValue:'approved'}, amount={integerValue:'9223372036854775807'};
  const a={version:1,root,readTime,scope:['fleets','fleetaccounts','orders','fleetPrivacy'],documents:[
    d('fleets/a',{share,status}),d('fleets/a/history/x',{amount}),
    d('fleets/deleted/history/y',{amount}),d('orders/o',{amount})],
    missingParents:[root+'/fleets/deleted']};
  const clone=x=>JSON.parse(canonical(x));
  const b=clone(a);b.readTime='2026-12-14T00:01:00Z';
  delete b.documents[0].fields.share;b.documents.push(d('fleetaccounts/a',{share}));
  const saved=canonical(a);let checks=0;
  const assert=x=>{if(!x)throw Error('hierarchy split fixture failed');checks++;};
  const rejects=fn=>{let failed=false;try{fn()}catch{failed=true}assert(failed);};
  assert(verifyFleetHierarchySplit(a,b));
  assert(canonical(a)===saved);
  assert(verifyFleetHierarchySplit(b,b));
  let c=clone(b);c.documents[1].fields.amount={integerValue:'1'};assert(!verifyFleetHierarchySplit(a,c));
  c=clone(b);c.documents.splice(1,1);assert(!verifyFleetHierarchySplit(a,c));
  c=clone(b);c.documents.push(d('fleets/a/history/z',{amount}));assert(!verifyFleetHierarchySplit(a,c));
  c=clone(b);c.missingParents=[];c.documents.push(d('fleets/deleted',{}));assert(!verifyFleetHierarchySplit(a,c));
  c=clone(b);c.documents[3].fields.amount={integerValue:'1'};assert(!verifyFleetHierarchySplit(a,c));
  c=clone(b);c.documents[0].fields.share=share;assert(!verifyFleetHierarchySplit(a,c));
  c=clone(b);c.documents.push(clone(c.documents[0]));rejects(()=>verifyFleetHierarchySplit(a,c));
  c=clone(b);c.documents[1].error={code:403};rejects(()=>verifyFleetHierarchySplit(a,c));
  c=clone(b);c.missingParents=[];rejects(()=>verifyFleetHierarchySplit(a,c));
  c=clone(a);c.missingParents.push(root+'/fleetaccounts/a');c.documents.push(d('fleetaccounts/a/history/x',{amount}));rejects(()=>verifyFleetHierarchySplit(c,b));
  return checks;
}

// A restart must remain anchored to the ORIGINAL authenticated backup.
// A new snapshot alone could accept a changed or lost financial value as truth.
// For every fleet, accept only its exact original pair or its exact completed
// pair; reject half-moves, unexpected documents, other field changes and orphan
// descendants. Fresh versions are used for pending writes. The caller must
// establish a complete, pinned inventory, a verified backup and a writer freeze.
// This deliberately rejects even unrelated concurrent writes; no network,
// mutation, marker write, or production runner is implemented here.
function planFleetHierarchyResume(original,current) {
  const a=hierarchyForSplit(original), b=hierarchyForSplit(current);
  if(a.root!==b.root||canonical(a.scope)!==canonical(b.scope)||
     canonical([...a.missing].sort())!==canonical([...b.missing].sort()))
    throw Error('resume hierarchy scope changed');
  const expected=expectedFleetSplit(a.top);
  const oldPlans=planFleetHierarchyWrites(original);
  const finalDocs=new Map(a.docs);
  for(const collection of expected.scope)for(const d of expected.collections[collection])
    finalDocs.set(d.name,d.fields||{});
  const equalAt=(left,right,name)=>left.has(name)===right.has(name)&&
    (!left.has(name)||canonical(left.get(name))===canonical(right.get(name)));
  const affected=new Set(), pending=new Set();
  for(const p of oldPlans){
    const pub=p.fleet, priv=a.root+'/fleetaccounts/'+pub.slice(pub.lastIndexOf('/')+1);
    affected.add(pub);affected.add(priv);
    const before=equalAt(a.docs,b.docs,pub)&&equalAt(a.docs,b.docs,priv);
    const after=equalAt(finalDocs,b.docs,pub)&&equalAt(finalDocs,b.docs,priv);
    if(!before&&!after)throw Error('resume fleet pair differs from authenticated backup');
    if(before)pending.add(pub);
  }
  for(const name of new Set([...a.docs.keys(),...b.docs.keys()]))
    if(!affected.has(name)&&!equalAt(a.docs,b.docs,name))throw Error('resume unrelated document changed');
  const plans=planFleetHierarchyWrites(current);
  if(plans.length!==pending.size||plans.some(p=>!pending.has(p.fleet)))
    throw Error('resume pending plan mismatch');
  return {pending:plans,completed:oldPlans.length-pending.size,total:oldPlans.length};
}
function hierarchyResumeSelfTest(){
  const root='projects/fixture/databases/(default)/documents',readTime='2026-12-14T00:00:00Z';
  const d=(p,fields)=>({name:root+'/'+p,fields,updateTime:readTime});
  const share={integerValue:'0'}, exp={arrayValue:{values:[]}}, status={stringValue:'approved'}, other={integerValue:'9223372036854775807'};
  const a={version:1,root,readTime,scope:['fleets','fleetaccounts','orders','fleetPrivacy'],documents:[
    d('fleets/a',{share,status}),d('fleets/b',{exp,status}),d('fleetaccounts/b',{exp}),
    d('fleets/c',{status}),d('orders/o',{other}),d('fleets/a/history/x',{other}),d('fleetaccounts/c',{})],missingParents:[]};
  const clone=x=>JSON.parse(canonical(x));
  const move=(s,id,fields)=>{
    const pub=s.documents.find(x=>x.name===root+'/fleets/'+id);
    for(const k of Object.keys(fields))delete pub.fields[k];
    if(!s.documents.some(x=>x.name===root+'/fleetaccounts/'+id))s.documents.push(d('fleetaccounts/'+id,fields));
  };
  let checks=0;
  const assert=x=>{if(!x)throw Error('hierarchy resume fixture failed');checks++;};
  const rejects=fn=>{let failed=false;try{fn()}catch{failed=true}assert(failed);};
  const saved=canonical(a);
  const start=planFleetHierarchyResume(a,a);
  assert(start.pending.length===2&&start.completed===0&&start.total===2);
  const mid=clone(a);move(mid,'a',{share});
  mid.documents[1].updateTime='2026-12-14T00:01:00Z';
  const m=planFleetHierarchyResume(a,mid);
  assert(m.completed===1&&m.pending.length===1&&m.pending[0].fleet===root+'/fleets/b');
  assert(m.pending[0].writes[1].currentDocument.updateTime===mid.documents[1].updateTime);
  const final=clone(mid);move(final,'b',{exp});
  const done=planFleetHierarchyResume(a,final);
  assert(done.completed===2&&done.pending.length===0&&verifyFleetHierarchySplit(a,final));
  assert(canonical(a)===saved);
  let b=clone(a);delete b.documents[0].fields.share;rejects(()=>planFleetHierarchyResume(a,b));
  b=clone(a);b.documents.push(d('fleetaccounts/a',{share}));rejects(()=>planFleetHierarchyResume(a,b));
  b=clone(mid);b.documents.find(x=>x.name===root+'/fleetaccounts/a').fields.share={integerValue:'1'};rejects(()=>planFleetHierarchyResume(a,b));
  b=clone(mid);b.documents[1].fields.exp={nullValue:null};rejects(()=>planFleetHierarchyResume(a,b));
  b=clone(mid);b.documents[4].fields.other={integerValue:'1'};rejects(()=>planFleetHierarchyResume(a,b));
  b=clone(mid);b.documents.splice(5,1);rejects(()=>planFleetHierarchyResume(a,b));
  b=clone(mid);b.documents.push(d('fleets/new',{status}));rejects(()=>planFleetHierarchyResume(a,b));
  b=clone(mid);b.documents[0].fields.status={stringValue:'suspended'};rejects(()=>planFleetHierarchyResume(a,b));
  b=clone(mid);b.documents.push(d('fleetaccounts/a/history/x',{other}));rejects(()=>planFleetHierarchyResume(a,b));
  b=clone(mid);b.documents[2].fields.exp={nullValue:null};rejects(()=>planFleetHierarchyResume(a,b));
  b=clone(mid);b.scope=b.scope.filter(x=>x!=='orders');b.documents.splice(4,1);rejects(()=>planFleetHierarchyResume(a,b));
  return checks;
}

// One migration step, restricted to a demo project. No network, credentials,
// production caller, or automatic retry. Both callbacks are injected by tests.
// An unknown commit outcome must be reconciled from the ORIGINAL backup and
// a fresh inventory, never retried blindly. No marker is written here.
// This is deliberately a full-inventory proof after one atomic pair; a real
// runner must measure the read cost and establish a trusted writer freeze.
async function demoFleetMigrationStep({original,current,commitAtomic,captureCurrent}) {
  if(!original||!current||!/^projects\/demo-[a-z0-9-]+\/databases\/\(default\)\/documents$/.test(original.root)||
     current.root!==original.root||typeof commitAtomic!=='function'||typeof captureCurrent!=='function')
    throw Error('demo migration step only');
  // Pin the verified inputs before any asynchronous callback. The injected
  // transport must not be able to change the backup baseline or the read pin
  // while a commit is in flight. Offline demo only; no production transport.
  original=JSON.parse(canonical(original));
  current=JSON.parse(canonical(current));
  // Compare fractional seconds without losing Firestore microsecond precision.
  const stamp=normalizedServerStamp;
  if(stamp(current.readTime)<stamp(original.readTime))throw Error('migration snapshot precedes backup');
  const before=planFleetHierarchyResume(original,current);
  // Validate both inventories, even when resuming an already completed split.
  // Content equality alone must not certify a snapshot with missing versions
  // or documents whose server version is later than the pinned read time.
  const snapshotVersions=snapshot=>{
    return new Map(snapshot.documents.map(d=>[d.name,hierarchyVersion(d,snapshot.readTime)[1]]));
  };
  const originalVersions=snapshotVersions(original);
  const observed=stamp(current.readTime);
  const beforeVersions=snapshotVersions(current);
  const originalCreated=new Map(original.documents.map(d=>[d.name,stamp(d.createTime)]));
  const assertCreationHistory=(snapshot,newNames)=>{
    for(const d of snapshot.documents){
      const created=stamp(d.createTime);
      if(originalCreated.has(d.name)){
        if(created!==originalCreated.get(d.name))throw Error('document creation identity changed');
      }else if(!newNames.has(d.name)||created!==stamp(d.updateTime))
        throw Error('unexpected new document creation identity');
    }
  };
  // A resumed invocation must still detect same-content writes made between
  // steps. Only a completed public split and a newly created private record
  // may have changed versions. Existing private records are verify-only.
  const pendingNames=new Set(before.pending.map(p=>p.fleet));
  const completedPlans=planFleetHierarchyWrites(original).filter(p=>!pendingNames.has(p.fleet));
  const completedNames=new Set(completedPlans.flatMap(p=>p.writes
    .filter(w=>w.update?.name===p.fleet).map(w=>w.update.name)));
  const newPrivateNames=new Set(completedPlans.flatMap(p=>p.writes
    .filter(w=>w.update && !originalVersions.has(w.update.name)).map(w=>w.update.name)));
  assertCreationHistory(current,newPrivateNames);
  const backupAt=stamp(original.readTime);
  for(const [name,version] of originalVersions){
    if(completedNames.has(name)){
      if(!(beforeVersions.get(name)>backupAt))
        throw Error('completed split version does not follow backup');
    }else if(beforeVersions.get(name)!==version)
      throw Error('document version changed between migration steps');
  }
  for(const name of newPrivateNames)
    if(!(beforeVersions.get(name)>backupAt))
      throw Error('new private record version does not follow backup');
  // A pair with two actual mutations must be consistent with a single
  // atomic commit, not a private copy followed later by public deletion.
  // This is a necessary check, not independent proof of a commit's origin.
  for(const p of completedPlans){
    const changed=p.writes.filter(w=>w.update);
    if(changed.length===2 &&
       beforeVersions.get(changed[0].update.name)!==beforeVersions.get(changed[1].update.name))
      throw Error('completed pair has inconsistent atomic versions');
  }
  if(!before.pending.length){
    if(!verifyFleetHierarchySplit(original,current))throw Error('final migration verification failed');
    return {completed:before.completed,total:before.total,pending:0};
  }
  const plan=before.pending[0];
  // A content-equal write outside the pair (including a verify-only private
  // record) also violates the assumed writer freeze. Compare versions below.
  // Never send separate writes. The callback contract is one Firestore Commit
  // with both writes and the optimistic preconditions from the fresh snapshot.
  // A thrown error or malformed receipt is ambiguous; no additional calls
  // or writes are permitted until the operator has captured a new snapshot.
  const receipt=await commitAtomic({root:current.root,writes:JSON.parse(canonical(plan.writes))});
  if(!receipt||receipt.error||!Array.isArray(receipt.writeResults)||
     receipt.writeResults.length!==plan.writes.length||
     receipt.writeResults.some(x=>!x||typeof x!=='object'||Array.isArray(x))||
     typeof receipt.commitTime!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/.test(receipt.commitTime))
    throw Error('ambiguous atomic commit receipt; recapture required');
  // A stale receipt or an update without its server-assigned version does not
  // prove this commit. Verify-only writes need not have an updateTime.
  const committed=stamp(receipt.commitTime);
  if(committed<=observed)throw Error('stale atomic commit receipt');
  const versions=new Map();
  for(const [i,write] of plan.writes.entries()){
    if(!write.update)continue;
    const version=stamp(receipt.writeResults[i].updateTime);
    if(version<=observed||version>committed)throw Error('invalid committed document version');
    versions.set(write.update.name,version);
  }
  if(versions.size===2 && new Set(versions.values()).size!==1)
    throw Error('inconsistent atomic write receipt; recapture required');
  const after=await captureCurrent();
  if(!after||stamp(after.readTime)<stamp(receipt.commitTime)||stamp(after.readTime)<stamp(current.readTime))
    throw Error('stale post-commit snapshot');
  const checked=planFleetHierarchyResume(original,after);
  // The exact committed versions must still be visible in the pinned snapshot.
  // Even an intervening write restoring identical field values violates the
  // writer freeze and must stop this demo migration rather than certify it.
  snapshotVersions(after);
  const allNewNames=new Set([...newPrivateNames,...[...versions.keys()].filter(name=>!originalVersions.has(name))]);
  assertCreationHistory(after,allNewNames);
  const afterByName=new Map(after.documents.map(d=>[d.name,d]));
  for(const [name,version] of versions)
    if(stamp(afterByName.get(name)?.updateTime)!==version)
      throw Error('post-commit document version mismatch');
  for(const [name,version] of beforeVersions)
    if(!versions.has(name)&&stamp(afterByName.get(name)?.updateTime)!==version)
      throw Error('unrelated document version changed during migration');
  const remaining=new Set(checked.pending.map(p=>p.fleet));
  if(checked.total!==before.total||checked.completed!==before.completed+1||
     remaining.has(plan.fleet)||before.pending.slice(1).some(p=>!remaining.has(p.fleet)))
    throw Error('post-commit migration pair mismatch');
  if(!checked.pending.length&&!verifyFleetHierarchySplit(original,after))
    throw Error('final migration verification failed');
  // Return counts only, never document IDs, money or backup contents.
  return {completed:checked.completed,total:checked.total,pending:checked.pending.length};
}
async function demoMigrationStepSelfTest(){
  const root='projects/demo-fleet/databases/(default)/documents', at='2026-12-14T00:00:00.000001Z', later='2026-12-14T00:00:00.000002Z';
  const d=(p,fields)=>({name:root+'/'+p,fields,createTime:at,updateTime:at});
  const share={integerValue:'0'},exp={arrayValue:{values:[]}},total={integerValue:'9223372036854775807'};
  const a={version:1,root,readTime:at,scope:['fleets','fleetaccounts','orders','fleetPrivacy'],documents:[
    d('fleets/a',{share}),d('fleets/b',{exp}),d('orders/o',{total})],missingParents:[]};
  const clone=x=>JSON.parse(canonical(x));
  const move=(s,id,key)=>{const b=clone(s),p=b.documents.find(x=>x.name===root+'/fleets/'+id);
    if(!b.documents.some(x=>x.name===root+'/fleetaccounts/'+id))
      b.documents.push({...d('fleetaccounts/'+id,{[key]:p.fields[key]}),createTime:later,updateTime:later});
    delete p.fields[key];p.updateTime=later;b.readTime=later;return b;};
  const mid=move(a,'a','share'),done=move(mid,'b','exp');
  // The second commit must occur strictly after the fresh mid-inventory pin.
  const later2='2026-12-14T00:00:00.000003Z';
  done.readTime=later2;
  done.documents.find(x=>x.name===root+'/fleets/b').updateTime=later2;
  const newB=done.documents.find(x=>x.name===root+'/fleetaccounts/b');
  newB.createTime=later2;newB.updateTime=later2;
  const secondReceipt={writeResults:[{updateTime:later2},{updateTime:later2}],commitTime:later2};
  const receipt={writeResults:[{updateTime:later},{updateTime:later}],commitTime:later};
  let checks=0,calls=0,reads=0,last;
  const assert=x=>{if(!x)throw Error('demo migration step fixture failed');checks++;};
  const rejects=async fn=>{let failed=false;try{await fn()}catch{failed=true}assert(failed);};
  const run=(over={})=>demoFleetMigrationStep({original:a,current:a,
    commitAtomic:async q=>{calls++;last=q;return receipt;},
    captureCurrent:async()=>{reads++;return mid;},...over});
  const original=canonical(a);
  assert(canonical(await run())===canonical({completed:1,total:2,pending:1}));
  assert(calls===1&&reads===1&&last.writes.length===2);
  assert(canonical(last.writes)===canonical(planFleetHierarchyResume(a,a).pending[0].writes));
  assert(canonical(a)===original);
  assert((await run({current:mid,commitAtomic:async()=>secondReceipt,captureCurrent:async()=>done})).pending===0);
  const oldCalls=calls,oldReads=reads;
  assert((await run({current:done})).completed===2&&calls===oldCalls&&reads===oldReads);
  const doneNoVersion=clone(done);delete doneNoVersion.documents.find(x=>x.name===root+'/orders/o').updateTime;
  await rejects(()=>run({current:doneNoVersion}));
  const doneFutureVersion=clone(done);doneFutureVersion.documents.find(x=>x.name===root+'/orders/o').updateTime='2026-12-14T00:00:00.000004Z';
  await rejects(()=>run({current:doneFutureVersion}));
  const badBackup=clone(a);delete badBackup.documents.find(x=>x.name===root+'/orders/o').updateTime;
  await rejects(()=>run({original:badBackup,current:done}));
  await rejects(()=>run({original:badBackup,current:a}));
  const missingCreation=clone(a);delete missingCreation.documents[0].createTime;
  await rejects(()=>run({original:missingCreation,current:a}));
  const futureCreation=clone(a);futureCreation.documents[0].createTime=later;
  await rejects(()=>run({current:futureCreation}));
  const recreated=clone(mid);recreated.documents.find(x=>x.name===root+'/fleets/a').createTime=later;
  await rejects(()=>run({current:recreated}));
  const inconsistentNew=clone(mid);inconsistentNew.documents.find(x=>x.name===root+'/fleetaccounts/a').createTime=at;
  await rejects(()=>run({current:inconsistentNew}));
  const splitAtDifferentTimes=clone(mid);
  splitAtDifferentTimes.readTime='2026-12-14T00:00:00.000003Z';
  splitAtDifferentTimes.documents.find(x=>x.name===root+'/fleets/a').updateTime=splitAtDifferentTimes.readTime;
  await rejects(()=>run({current:splitAtDifferentTimes}));
  const completedDifferentTimes=clone(done);
  completedDifferentTimes.readTime=splitAtDifferentTimes.readTime;
  completedDifferentTimes.documents.find(x=>x.name===root+'/fleets/a').updateTime=completedDifferentTimes.readTime;
  await rejects(()=>run({current:completedDifferentTimes}));
  assert(calls===oldCalls&&reads===oldReads);
  // Same-value writes between invocations must not certify a frozen inventory.
  const changedBetween=clone(mid);changedBetween.documents.find(x=>x.name===root+'/orders/o').updateTime=later;
  await rejects(()=>run({current:changedBetween}));
  const pendingBetween=clone(mid);pendingBetween.documents.find(x=>x.name===root+'/fleets/b').updateTime=later;
  await rejects(()=>run({current:pendingBetween}));
  const changedDone=clone(done);changedDone.documents.find(x=>x.name===root+'/orders/o').updateTime=later;
  await rejects(()=>run({current:changedDone}));
  const oldPublic=clone(mid);oldPublic.documents.find(x=>x.name===root+'/fleets/a').updateTime=at;
  await rejects(()=>run({current:oldPublic}));
  const oldPrivate=clone(mid);oldPrivate.documents.find(x=>x.name===root+'/fleetaccounts/a').updateTime=at;
  await rejects(()=>run({current:oldPrivate}));
  const existingBetween=clone(a);existingBetween.documents.push(d('fleetaccounts/a',{share}));
  const existingMid=move(existingBetween,'a','share');
  existingMid.documents.find(x=>x.name===root+'/fleetaccounts/a').updateTime=later;
  await rejects(()=>run({original:existingBetween,current:existingMid}));
  assert(calls===oldCalls&&reads===oldReads);
  await rejects(()=>run({original:{...a,root:'projects/real/databases/(default)/documents'}}));
  await rejects(()=>run({current:{...a,root:'projects/demo-other/databases/(default)/documents'}}));
  const beforeBad=calls;
  await rejects(()=>run({current:{...a,readTime:'invalid'}}));
  await rejects(()=>run({current:{...a,readTime:'2026-12-13T23:59:59Z'}}));
  assert(calls===beforeBad);
  await rejects(()=>run({commitAtomic:async()=>{throw Error('timeout');}}));
  await rejects(()=>run({commitAtomic:async()=>({writeResults:[{}],commitTime:later})}));
  await rejects(()=>run({commitAtomic:async()=>({writeResults:[{},{}],commitTime:'invalid'})}));
  await rejects(()=>run({commitAtomic:async()=>({writeResults:[{},{}],commitTime:later})}));
  await rejects(()=>run({commitAtomic:async()=>({writeResults:[{updateTime:later},{updateTime:later}],commitTime:at})}));
  await rejects(()=>run({commitAtomic:async()=>({writeResults:[{updateTime:at},{updateTime:at}],commitTime:'2026-12-13T23:59:59Z'})}));
  // A receipt at the pre-commit read pin cannot prove a new write. Reject
  // before requesting a post-commit snapshot, even after a resumed step.
  await rejects(()=>run({commitAtomic:async()=>({writeResults:[{updateTime:at},{updateTime:at}],commitTime:at})}));
  await rejects(()=>run({commitAtomic:async()=>({writeResults:[{updateTime:at},{updateTime:at}],commitTime:later})}));
  await rejects(()=>run({current:mid,captureCurrent:async()=>done}));
  await rejects(()=>run({commitAtomic:async()=>({writeResults:[{updateTime:later},{updateTime:'2026-12-14T00:00:00.000003Z'}],commitTime:'2026-12-14T00:00:00.000003Z'})}));
  assert(reads===oldReads);
  await rejects(()=>run({captureCurrent:async()=>({...mid,readTime:at})}));
  await rejects(()=>run({captureCurrent:async()=>({...a,readTime:later})}));
  await rejects(()=>run({captureCurrent:async()=>done}));
  await rejects(()=>run({captureCurrent:async()=>move(a,'b','exp')}));
  const tampered=clone(mid);tampered.documents.find(x=>x.name===root+'/orders/o').fields.total={integerValue:'1'};
  await rejects(()=>run({captureCurrent:async()=>tampered}));
  // Mutation of a caller-owned backup during an async commit cannot redefine
  // what constitutes an unchanged unrelated document in the post-commit proof.
  const mutableBackup=clone(a), forgedAfter=clone(mid);
  forgedAfter.documents.find(x=>x.name===root+'/orders/o').fields.total={integerValue:'1'};
  await rejects(()=>run({original:mutableBackup,commitAtomic:async()=>{
    mutableBackup.documents.find(x=>x.name===root+'/orders/o').fields.total={integerValue:'1'};
    return receipt;
  },captureCurrent:async()=>forgedAfter}));
  const mutableCurrent=clone(a);
  assert((await run({current:mutableCurrent,commitAtomic:async()=>{
    mutableCurrent.readTime='2026-12-15T00:00:00Z';return receipt;
  }})).completed===1);
  const wrongVersion=clone(mid);wrongVersion.documents.find(x=>x.name===root+'/fleets/a').updateTime=at;
  await rejects(()=>run({captureCurrent:async()=>wrongVersion}));
  const missingVersion=clone(mid);delete missingVersion.documents.find(x=>x.name===root+'/fleetaccounts/a').updateTime;
  await rejects(()=>run({captureCurrent:async()=>missingVersion}));
  const missingAfterCreation=clone(mid);delete missingAfterCreation.documents[0].createTime;
  await rejects(()=>run({captureCurrent:async()=>missingAfterCreation}));
  const recreatedAfter=clone(mid);recreatedAfter.documents.find(x=>x.name===root+'/fleets/a').createTime=later;
  await rejects(()=>run({captureCurrent:async()=>recreatedAfter}));
  const wrongNewCreation=clone(mid);wrongNewCreation.documents.find(x=>x.name===root+'/fleetaccounts/a').createTime=at;
  await rejects(()=>run({captureCurrent:async()=>wrongNewCreation}));
  const concurrent=clone(mid);concurrent.readTime='2026-12-14T00:00:00.000003Z';
  concurrent.documents.find(x=>x.name===root+'/fleets/a').updateTime=concurrent.readTime;
  await rejects(()=>run({captureCurrent:async()=>concurrent}));
  const existing=clone(a);existing.documents.push(d('fleetaccounts/a',{share}));
  assert((await run({original:existing,current:existing,commitAtomic:async()=>({writeResults:[{},{updateTime:later}],commitTime:later}),captureCurrent:async()=>move(existing,'a','share')})).completed===1);
  const untouched=clone(mid);untouched.readTime='2026-12-14T00:00:00.000003Z';
  untouched.documents.find(x=>x.name===root+'/orders/o').updateTime=untouched.readTime;
  await rejects(()=>run({captureCurrent:async()=>untouched}));
  const pendingChanged=clone(mid);pendingChanged.documents.find(x=>x.name===root+'/fleets/b').updateTime=later;
  await rejects(()=>run({captureCurrent:async()=>pendingChanged}));
  const verifyOnlyChanged=move(existing,'a','share');
  verifyOnlyChanged.documents.find(x=>x.name===root+'/fleetaccounts/a').updateTime=later;
  await rejects(()=>run({original:existing,current:existing,commitAtomic:async()=>({writeResults:[{},{updateTime:later}],commitTime:later}),captureCurrent:async()=>verifyOnlyChanged}));
  const invalidCurrent=clone(a);delete invalidCurrent.documents.find(x=>x.name===root+'/orders/o').updateTime;
  const callsBeforeInvalid=calls;
  await rejects(()=>run({current:invalidCurrent}));
  assert(calls===callsBeforeInvalid);
  // An ambiguous receipt after a committed transaction is reconciled, not
  // replayed. A new invocation starts from the fresh snapshot.
  assert((await run({current:mid,commitAtomic:async()=>secondReceipt,captureCurrent:async()=>done})).completed===2);
  return checks;
}

// Retirement is a separate, already authorized operation. Migration must
// preserve the archived private record and tombstone byte-for-byte, and
// reject ambiguous legacy orphans instead of repairing them automatically.
function retiredFleetSelfTest() {
  const root='projects/fixture/databases/(default)/documents',readTime='2026-12-14T00:00:00Z';
  const d=(p,fields)=>({name:root+'/'+p,fields,updateTime:readTime});
  const share={integerValue:'0'}, exp={arrayValue:{values:[]}};
  const a={version:1,root,readTime,scope:['fleets','fleetaccounts','deleted','orders','fleetPrivacy'],
    documents:[d('fleets/live',{share}),d('fleetaccounts/retired',{share,exp}),
      d('deleted/retired',{fleetRetired:{booleanValue:true}}),d('orders/o',{total:{integerValue:'99'}})],
    missingParents:[]};
  const clone=x=>JSON.parse(canonical(x));
  let checks=0;
  const assert=x=>{if(!x)throw Error('retired fleet fixture failed');checks++;};
  const rejects=fn=>{let failed=false;try{fn()}catch{failed=true}assert(failed);};
  const original=canonical(a), plan=planFleetHierarchyWrites(a);
  assert(plan.length===1 && plan[0].fleet===root+'/fleets/live');
  assert(canonical(a)===original);
  const b=clone(a); delete b.documents[0].fields.share;
  b.documents.push(d('fleetaccounts/live',{share}));
  assert(verifyFleetHierarchySplit(a,b));
  assert(planFleetHierarchyResume(a,b).pending.length===0);
  assert(planFleetHierarchyWrites(b).length===0);
  let c=clone(b);c.documents[1].fields.share={integerValue:'1'};assert(!verifyFleetHierarchySplit(a,c));
  c=clone(a);c.documents.splice(2,1);rejects(()=>planFleetHierarchyWrites(c));
  c=clone(a);c.documents[2].fields.fleetRetired={stringValue:'true'};rejects(()=>planFleetHierarchyWrites(c));
  c=clone(a);c.documents.push(d('fleets/retired',{}));rejects(()=>planFleetHierarchyWrites(c));
  c=clone(a);c.scope=c.scope.filter(x=>x!=='deleted');c.documents.splice(2,1);rejects(()=>planFleetHierarchyWrites(c));
  c=clone(a);c.documents[1].fields.unknown=share;rejects(()=>planFleetHierarchyWrites(c));
  c=clone(b);c.documents[2].fields.extra={booleanValue:true};assert(!verifyFleetHierarchySplit(a,c));
  return checks;
}

// An unexpected response wrapper must never be treated as an empty collection
// or a valid document. The genuine empty REST response remains supported.
async function snapshotEnvelopeSelfTest() {
  const root='projects/fixture/databases/(default)/documents', readTime='2026-12-16T00:00:00Z';
  const name=root+'/fleets/a', doc={name,createTime:readTime,updateTime:readTime};
  const base={root,scope:['fleets'],readTime};
  let checks=0;
  const assert=x=>{if(!x)throw Error('snapshot envelope fixture failed');checks++};
  const rejects=async fn=>{let failed=false;try{await fn()}catch{failed=true}assert(failed)};
  const run=readPage=>captureSnapshot({...base,readPage});
  assert((await run(async()=>({}))).collections.fleets.length===0);
  assert((await run(async()=>({documents:[doc]}))).collections.fleets.length===1);
  await rejects(()=>run(async()=>({status:403})));
  await rejects(()=>run(async()=>({documents:[],error:null})));
  await rejects(()=>run(async()=>({documents:undefined})));
  await rejects(()=>run(async()=>({documents:[{...doc,error:{code:403}}]})));
  await rejects(()=>run(async()=>({documents:[{name}]})));
  await rejects(()=>run(async()=>({documents:[{name,fields:{},updateTime:readTime}]})));
  await rejects(()=>run(async()=>({documents:[{...doc,updateTime:"2026-12-16T00:00:00.000001Z"}]})));
  await rejects(()=>run(async()=>({documents:[{...doc,createTime:"2026-12-16T00:00:00.000001Z"}]})));
  await rejects(()=>captureSnapshot({...base,readTime:"invalid",readPage:async()=>({})}));
  await rejects(()=>captureSnapshot({...base,readTime:"2026-02-29T00:00:00Z",readPage:async()=>({})}));
  await rejects(()=>captureSnapshot({...base,readTime:"2026-12-16T24:00:00Z",readPage:async()=>({})}));
  await rejects(()=>run(async()=>({documents:[{...doc,createTime:"2026-04-31T00:00:00Z"}]})));
  await rejects(()=>run(async()=>({documents:[{...doc,createTime:"0000-01-01T00:00:00Z"}]})));
  assert(normalizedServerStamp("2024-02-29T23:59:59.123456789Z")==="2024-02-29T23:59:59.123456789");
  await rejects(()=>run(async()=>Object.create({documents:[doc]})));
  const child=name+'/history/b';
  const snapshot=await run(async()=>({documents:[doc]}));
  const inventory={root,readTime,scope:base.scope,documents:[name,child],missingParents:[],
    collections:[root+'/fleets',name+'/history'],versions:[name,child].map(n=>[n,...hierarchyVersion(doc,readTime)])};
  const capture=readDocument=>captureHierarchyDocuments({snapshot,inventory,readDocument});
  assert((await capture(async()=>({...doc,name:child}))).documents.length===2);
  await rejects(()=>capture(async()=>({...doc,name:child,error:{code:403}})));
  return checks;
}

// No production transport: exercise empty legacy initialization, restart and
// post-cutover refusal on synthetic typed documents only.
async function emptyLegacyAccountSelfTest(){
  const root='projects/demo-empty-fleet/databases/(default)/documents';
  const at='2026-12-14T00:00:00.000001Z', later='2026-12-14T00:00:00.000002Z';
  const d=(p,fields,t=at)=>({name:root+'/'+p,fields,createTime:t,updateTime:t});
  const a={version:1,root,readTime:at,scope:['fleets','fleetaccounts','fleetPrivacy'],
    documents:[d('fleets/a',{status:{stringValue:'approved'}})],missingParents:[]};
  const clone=x=>JSON.parse(canonical(x));
  let checks=0;
  const assert=x=>{if(!x)throw Error('empty legacy account fixture failed');checks++;};
  const rejects=async fn=>{let failed=false;try{await fn()}catch{failed=true}assert(failed);};
  const plans=planFleetHierarchyWrites(a);
  assert(plans.length===1);
  assert(canonical(plans[0].writes)===canonical([
    {update:{name:root+'/fleetaccounts/a',fields:{}},currentDocument:{exists:false}},
    {verify:root+'/fleets/a',currentDocument:{updateTime:at}}]));
  const b=clone(a);b.readTime=later;b.documents.push(d('fleetaccounts/a',{},later));
  assert(verifyFleetHierarchySplit(a,b));
  assert(planFleetHierarchyWrites(b).length===0);
  assert(planFleetHierarchyResume(a,b).completed===1);
  let calls=0;
  const run=(over={})=>demoFleetMigrationStep({original:a,current:a,
    commitAtomic:async q=>{calls++;assert(canonical(q.writes)===canonical(plans[0].writes));return {writeResults:[{updateTime:later},{}],commitTime:later};},
    captureCurrent:async()=>b,...over});
  assert((await run()).completed===1&&calls===1);
  assert((await run({current:b})).pending===0&&calls===1);
  let bad=clone(b);bad.documents[0].updateTime=later;
  await rejects(()=>run({current:bad}));
  bad=clone(b);bad.documents.pop();assert(!verifyFleetHierarchySplit(a,bad));
  bad=clone(a);bad.scope=bad.scope.filter(c=>c!=='fleetPrivacy');await rejects(()=>planFleetHierarchyWrites(bad));
  bad=clone(a);bad.documents.push(d('fleetPrivacy/state',{complete:{booleanValue:true}}));await rejects(()=>planFleetHierarchyWrites(bad));
  bad=clone(a);bad.documents.push(d('fleetPrivacy/state',{complete:{stringValue:'false'}}));await rejects(()=>planFleetHierarchyWrites(bad));
  bad=clone(a);bad.documents.push(d('fleetPrivacy/state',{complete:{booleanValue:false}}));assert(planFleetHierarchyWrites(bad).length===1);
  bad=clone(a);bad.documents.push(d('fleetaccounts/a/history/x',{}));bad.missingParents.push(root+'/fleetaccounts/a');await rejects(()=>planFleetHierarchyWrites(bad));
  bad=clone(a);bad.documents.push(d('fleetaccounts/a',{share:{integerValue:'7'}}));assert(planFleetHierarchyWrites(bad).length===0);
  bad=clone(a);delete bad.documents[0].updateTime;await rejects(()=>planFleetHierarchyWrites(bad));
  // Existing accounts cannot turn a malformed state into a certified state.
  bad=clone(b);bad.documents.push(d('fleetPrivacy/state',{complete:{stringValue:'true'}}));await rejects(()=>planFleetHierarchyWrites(bad));
  bad=clone(b);bad.documents.push(d('fleetPrivacy/state',{}));await rejects(()=>verifyFleetHierarchySplit(bad,bad));
  bad=clone(b);bad.documents.push(d('fleetPrivacy/state',{complete:{booleanValue:true}}));assert(planFleetHierarchyWrites(bad).length===0&&verifyFleetHierarchySplit(bad,bad));
  bad=clone(a);bad.documents[0].fields.share={integerValue:'0'};bad.documents.push(d('fleetPrivacy/state',{complete:{booleanValue:true}}));await rejects(()=>planFleetHierarchyWrites(bad));
  bad=clone(a);bad.documents.push(d('fleetPrivacy/state/history/x',{}));bad.missingParents.push(root+'/fleetPrivacy/state');await rejects(()=>planFleetHierarchyWrites(bad));
  // Omitting the marker collection must fail even with legacy values or with
  // a complete-looking private destination and no writes to perform.
  bad=clone(a);bad.scope=bad.scope.filter(c=>c!=='fleetPrivacy');bad.documents[0].fields.share={integerValue:'0'};
  await rejects(()=>planFleetHierarchyWrites(bad));
  await rejects(()=>planFleetHierarchyResume(bad,bad));
  bad=clone(b);bad.scope=bad.scope.filter(c=>c!=='fleetPrivacy');
  await rejects(()=>planFleetHierarchyWrites(bad));
  await rejects(()=>verifyFleetHierarchySplit(bad,bad));
  return checks;
}
async function selfTest() {
  if(await emptyLegacyAccountSelfTest()!==26)throw Error('empty legacy account fixture count mismatch');
  if(await snapshotEnvelopeSelfTest()!==19)throw Error('snapshot envelope fixture count mismatch');
  if(retiredFleetSelfTest()!==12)throw Error('retired fleet fixture count mismatch');
  if(await demoMigrationStepSelfTest()!==60)throw Error('demo migration step fixture count mismatch');
  if(hierarchyResumeSelfTest()!==16)throw Error('hierarchy resume fixture count mismatch');
  if(await fullInventorySelfTest()!==13)throw Error('full inventory fixture count mismatch');
  if(hierarchyPlanSelfTest()!==13)throw Error('hierarchy write plan fixture count mismatch');
  if(hierarchySplitSelfTest()!==13)throw Error('hierarchy split fixture count mismatch');
  if(await hierarchyCaptureSelfTest()!==24)throw Error('hierarchy capture fixture count mismatch');
  if(await hierarchySelfTest()!==19)throw Error('hierarchy fixture count mismatch');
  if (await pinnedReaderSelfTest() !== 32) throw new Error('pinned reader checks failed');
  if (planSelfTest() !== 12) throw new Error('fleet write plan checks failed');
  if (splitSelfTest() !== 17) throw new Error('fleet split checks failed');
  // The existing CI entry point must also fail if any authenticated-envelope fixture fails.
  // Return the original count of typed-snapshot assertions for the current CI caller.
  if (cryptoSelfTest() !== 16) throw new Error('envelope fixture checks failed');
  let checks=0;
  const assert = (ok) => {if(!ok) throw new Error("fixture assertion failed"); checks++};
  const rejects = async(fn) => {let failed=false;try{await fn()}catch{failed=true} assert(failed)};
  const root="projects/speed-test/databases/(default)/documents", readTime="2026-12-12T12:00:00Z";
  const fields={share:{integerValue:"0"},contracts:{mapValue:{fields:{signed:{timestampValue:"2026-01-02T03:04:05.123456Z"},reference:{referenceValue:root+"/pros/example"},proof:{bytesValue:"AAEC/w=="},point:{geoPointValue:{latitude:0,longitude:1}},zero:{doubleValue:0},big:{integerValue:"9223372036854775807"},empty:{nullValue:null},arr:{arrayValue:{values:[{stringValue:""},{booleanValue:false}]}}}}}};
  const doc = (id, f=fields) => ({name:root+"/fleets/"+id,fields:f,createTime:readTime,updateTime:readTime});
  const args={root,scope:["fleets","fleetaccounts"],readTime};
  const snap=await captureSnapshot({...args,readPage:async req=>{
    assert(req.readTime===readTime);
    if(req.collection==="fleetaccounts")return {};
    return req.pageToken?{documents:[doc("a")]}:{documents:[doc("b")],nextPageToken:"next"};
  }});
  assert(snap.collections.fleets.length===2 && snap.collections.fleets[0].name.endsWith("/a"));
  assert(canonical(snap.collections.fleets[0].fields)===canonical(fields));
  const clone=JSON.parse(canonical(snap));
  clone.collections.fleets.reverse();
  clone.collections.fleets[0].updateTime="different";
  assert(verifyRestoredContent(snap,clone));
  clone.collections.fleets[0].fields.share={doubleValue:0};
  assert(!verifyRestoredContent(snap,clone));
  clone.collections.fleets.pop();
  assert(!verifyRestoredContent(snap,clone));
  await rejects(()=>captureSnapshot({...args,readPage:async req=>req.pageToken?null:{nextPageToken:"next"}}));
  await rejects(()=>captureSnapshot({...args,readPage:async()=>({nextPageToken:"loop"})}));
  await rejects(()=>captureSnapshot({...args,scope:["fleets"],readPage:async req=>req.pageToken?{documents:[doc("a")]}:{documents:[doc("a")],nextPageToken:"next"}}));
  await rejects(()=>captureSnapshot({...args,scope:["fleetaccounts"],readPage:async()=>({documents:[doc("a")]})}));
  await rejects(()=>captureSnapshot({...args,scope:["fleets"],readPage:async()=>({documents:[doc("a",{x:{doubleValue:-0}})]})}));
  await rejects(()=>captureSnapshot({...args,scope:["fleets"],readPage:async()=>({error:{code:403}})}));
  await rejects(()=>Promise.resolve(contentForVerification({...snap,scope:["fleets"]})));
  return checks;
}
export {demoFleetMigrationStep, planFleetHierarchyResume, planFleetHierarchyWrites, verifyFleetHierarchySplit, captureHierarchyDocuments, inventoryHierarchy, makePinnedQueryReader, captureSnapshot, verifyRestoredContent, expectedFleetSplit, verifyFleetSplit, planFleetWrites, selfTest};
