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
function checkDoc(doc, root, collection) {
  if (!doc || typeof doc !== "object" || typeof doc.name !== "string") throw new Error("invalid document");
  const prefix = root + "/" + collection + "/";
  if (!doc.name.startsWith(prefix) || !doc.name.slice(prefix.length) || doc.name.slice(prefix.length).includes("/")) throw new Error("unexpected document path");
  if (doc.fields !== undefined && (!doc.fields || typeof doc.fields !== "object" || Array.isArray(doc.fields))) throw new Error("invalid fields");
  return JSON.parse(canonical(doc));
}
async function captureSnapshot({root, scope, readTime, readPage}) {
  checkRoot(root);
  const collections = checkScope(scope);
  if (typeof readTime !== "string" || !readTime || typeof readPage !== "function") throw new Error("pinned read time and adapter required");
  const result = {};
  for (const collection of collections) {
    const pages = new Set(), names = new Set(), docs = [];
    let pageToken = "";
    do {
      if (pages.has(pageToken)) throw new Error("repeated page token");
      pages.add(pageToken);
      const page = await readPage({root, collection, pageToken, readTime});
      if (!page || typeof page !== "object" || Array.isArray(page) || page.error || (page.documents !== undefined && !Array.isArray(page.documents)) || (page.nextPageToken !== undefined && typeof page.nextPageToken !== "string")) throw new Error("collection read failed");
      for (const doc of page.documents || []) {
        const copy = checkDoc(doc, root, collection);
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
async function selfTest() {
  // The existing CI entry point must also fail if any authenticated-envelope fixture fails.
  // Return the original count of typed-snapshot assertions for the current CI caller.
  if (cryptoSelfTest() !== 16) throw new Error('envelope fixture checks failed');
  let checks=0;
  const assert = (ok) => {if(!ok) throw new Error("fixture assertion failed"); checks++};
  const rejects = async(fn) => {let failed=false;try{await fn()}catch{failed=true} assert(failed)};
  const root="projects/speed-test/databases/(default)/documents", readTime="2026-12-12T12:00:00Z";
  const fields={share:{integerValue:"0"},contracts:{mapValue:{fields:{signed:{timestampValue:"2026-01-02T03:04:05.123456Z"},reference:{referenceValue:root+"/pros/example"},proof:{bytesValue:"AAEC/w=="},point:{geoPointValue:{latitude:0,longitude:1}},zero:{doubleValue:0},big:{integerValue:"9223372036854775807"},empty:{nullValue:null},arr:{arrayValue:{values:[{stringValue:""},{booleanValue:false}]}}}}}};
  const doc = (id, f=fields) => ({name:root+"/fleets/"+id,fields:f,updateTime:readTime});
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
export {captureSnapshot, verifyRestoredContent, selfTest};
