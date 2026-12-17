// Tests des règles Firestore (portefeuille, verrouillage des infos) : lancés sur GitHub Actions avec l'émulateur
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { createRequire } from 'node:module';
import { selfTest as snapshotSelfTest, captureSnapshot, captureHierarchyDocuments, inventoryHierarchy, makePinnedQueryReader, verifyRestoredContent, planFleetWrites, verifyFleetSplit, demoFleetMigrationStep, planFleetHierarchyResume, verifyFleetHierarchySplit } from '../scripts/fleet_snapshot_core.mjs';
import { sealSnapshot, openSnapshot } from '../scripts/fleet_snapshot_crypto.mjs';
import { applyFleetProjectionGroupInTransaction, projectionSelfTest, reconcileFleetOrderInTransaction, applyFleetProjectionPatchInTransaction, verifyFleetOrderProjection, verifyFleetOrderInventory } from '../scripts/fleet_order_projection.mjs';
const env = await initializeTestEnvironment({ projectId: 'speed-test', firestore: { rules: readFileSync('../firestore.rules', 'utf8').replace(/function ownerUid\(\) \{ return '[^']*'; \}/, "function ownerUid() { return 'boss'; }"), host: '127.0.0.1', port: 8080 } });
let pass = 0, fail = 0;
function t2(name, c, x) { c ? pass++ : fail++; console.log(c ? '✓' : '✗', name, c ? '' : JSON.stringify(x)); }
async function t(name, p, ok) { try { await (ok ? assertSucceeds(p) : assertFails(p)); pass++; console.log('✓', name); } catch (e) { fail++; console.log('✗', name, '\n   ', e.message.split('\n')[0]); } }
// Offline typed snapshot fixture checks; no production access.
try { t2('fleet snapshot: all 15 offline fixture assertions pass', (await snapshotSelfTest()) === 15); }
catch { t2('fleet snapshot: offline fixture checks failed', false); }

// Pure order projection contract (no production access; not yet wired to live writers).
try { t2('fleet order projection: 24 offline fixture assertions pass', projectionSelfTest() === 24); }
catch { t2('fleet order projection: fixture assertions failed', false); }


// Projection transaction integration: emulator-only fixtures, no application writer.
// The destination collection intentionally has no client access rule yet. The
// verified attribution is supplied separately and never inferred from pros.
{
  const id='fleet-projection-tx-fixture', places=new Set(['soueida-centre','shahba']);
  const source={fleet:'fixture-original',pid:'fixture-driver',status:1,service:'taxi',
    from:'soueida-centre',to:'shahba',createdAt:10,km:2.5,total:90,fee:12};
  await env.withSecurityRulesDisabled(async c=>{
    const db=c.firestore(), src=db.doc('orders/'+id), dst=db.doc('fleetorderops/'+id);
    const reconcile=(expectedFleet, interrupt=false)=>db.runTransaction(async tx=>{
      const action=await reconcileFleetOrderInTransaction(tx,{sourceRef:src,projectionRef:dst,id,expectedFleet,knownPlaces:places});
      if(interrupt) throw new Error('simulated interruption before commit');
      return action;
    });
    const rejects=async fn=>{try{await fn();return false}catch{return true}};
    try{
      await src.set(source);
      const scoped=(overrides)=>db.runTransaction(tx=>reconcileFleetOrderInTransaction(tx,{sourceRef:src,projectionRef:dst,id,expectedFleet:source.fleet,knownPlaces:places,...overrides}));
      t2('fleet projection adapter: refuses source as destination',await rejects(()=>scoped({projectionRef:src})));
      t2('fleet projection adapter: refuses different document id',await rejects(()=>scoped({projectionRef:db.doc('fleetorderops/other-fixture')})));
      t2('fleet projection adapter: refuses omitted attribution',await rejects(()=>scoped({expectedFleet:undefined})));
      t2('fleet projection adapter: scope failures leave source unchanged and no destination',isDeepStrictEqual((await src.get()).data(),source)&&!(await dst.get()).exists&&!(await db.doc('fleetorderops/other-fixture').get()).exists);
      t2('fleet projection transaction: interruption leaves no destination and source intact',
        await rejects(()=>reconcile(source.fleet,true)) && !(await dst.get()).exists && isDeepStrictEqual((await src.get()).data(),source));
      t2('fleet projection transaction: unverified attribution cannot create projection',
        await rejects(()=>reconcile('fixture-other')) && !(await dst.get()).exists);
      // A caller-side catalog mutation during a read must not allow free text
      // into a projection. The original source is not repaired or overwritten.
      const unknown='fixture-untrusted-locality', latePlaces=new Set(places);
      const untrusted={...source,from:unknown};
      await src.set(untrusted);
      const lateReconcile=()=>db.runTransaction(tx=>reconcileFleetOrderInTransaction({
        get:async ref=>{const snap=await tx.get(ref);if(ref===src)latePlaces.add(unknown);return snap;},
        set:(...args)=>tx.set(...args)
      },{sourceRef:src,projectionRef:dst,id,expectedFleet:source.fleet,knownPlaces:latePlaces}));
      t2('fleet projection transaction: late catalog addition cannot admit a free-text origin',
        await rejects(lateReconcile)&&latePlaces.has(unknown)&&!(await dst.get()).exists&&
        isDeepStrictEqual((await src.get()).data(),untrusted));
      await src.set(source);
      const outcomes=await Promise.all([reconcile(source.fleet),reconcile(source.fleet)]);
      const active=(await dst.get()).data();
      t2('fleet projection transaction: concurrent retries create one exact projection',
        outcomes.includes('create')&&outcomes.includes('noop')&&verifyFleetOrderProjection(id,source,active,places));
      t2('fleet projection transaction: source and financial values untouched',
        isDeepStrictEqual((await src.get()).data(),source)&&!Object.hasOwn(active,'total')&&!Object.hasOwn(active,'fee'));
      // A financial-only update must not cause a projection write or leak any
      // new amounts, even when both documents are read in a transaction.
      await src.update({total:120,fee:15,tip:5,paid:'wallet'});
      const financialOnly=(await src.get()).data();
      t2('fleet projection transaction: financial-only changes are a noop',
        await reconcile(source.fleet)==='noop');
      t2('fleet projection transaction: financial-only changes preserve exact projection and source',
        isDeepStrictEqual((await dst.get()).data(),active)&&
        isDeepStrictEqual((await src.get()).data(),financialOnly)&&
        verifyFleetOrderProjection(id,financialOnly,active,places));
      const finished={...financialOnly,status:3,doneAt:20};
      await src.set(finished);
      t2('fleet projection transaction: completion replaces rather than merges route fields',
        await reconcile(source.fleet)==='replace'&&verifyFleetOrderProjection(id,finished,(await dst.get()).data(),places));
      t2('fleet projection transaction: repeat is idempotent',await reconcile(source.fleet)==='noop');
      const stable=(await dst.get()).data();
      // Exercise the inventory gate against actual emulator query results.
      // These collections are isolated at this point in the test suite. This
      // is NOT a pinned production inventory or a proof of historical ownership.
      const inventory = async () => {
        const [sources, projections] = await Promise.all([
          db.collection('orders').where('fleet','==',source.fleet).get(),
          db.collection('fleetorderops').where('fleet','==',source.fleet).get()
        ]);
        return [sources.docs.map(d=>[d.id,d.data()]),projections.docs.map(d=>[d.id,d.data()])];
      };
      const gate = async () => {
        const [sources, projections] = await inventory();
        return verifyFleetOrderInventory(sources,projections,[[id,source.fleet]],places);
      };
      t2('fleet inventory emulator: exact query result passes gate',
        isDeepStrictEqual(await gate(),{orders:1,projected:1,unattributed:0}));
      await dst.delete();
      t2('fleet inventory emulator: omitted projection fails gate',await rejects(gate));
      await dst.set({...stable,total:123});
      t2('fleet inventory emulator: leaked amount fails gate',await rejects(gate));
      await dst.set(stable);
      const orphan=db.doc('fleetorderops/'+id+'-orphan');
      try {
        await orphan.set({...stable,id:id+'-orphan'});
        t2('fleet inventory emulator: orphan query result fails gate',await rejects(gate));
      } finally {await orphan.delete();}
      await dst.set({...stable,status:1});
      t2('fleet inventory emulator: stale status fails gate',await rejects(gate));
      await dst.set(stable);
      t2('fleet inventory emulator: recheck passes without changing source',
        isDeepStrictEqual(await gate(),{orders:1,projected:1,unattributed:0}) &&
        isDeepStrictEqual((await src.get()).data(),finished));
      // Until an atomic live writer and read rules are approved, even Fleet
      // owners and their employees must not consume this prototype collection.
      await db.doc('fleets/'+source.fleet).set({status:'approved'});
      for(const perm of ['accounts','drivers','map','vehicles']) {
        await db.doc('fstaff/fixture-projection-'+perm).set({fleet:source.fleet,perms:[perm]});
      }
      try {
        for(const actor of [source.fleet,...['accounts','drivers','map','vehicles'].map(p=>'fixture-projection-'+p)]) {
          const user=env.authenticatedContext(actor).firestore();
          await t('fleet projection staging: deny direct access '+actor,user.doc('fleetorderops/'+id).get(),false);
          await t('fleet projection staging: deny scoped query '+actor,user.collection('fleetorderops').where('fleet','==',source.fleet).get(),false);
        }
      } finally {
        for(const perm of ['accounts','drivers','map','vehicles']) await db.doc('fstaff/fixture-projection-'+perm).delete();
        await db.doc('fleets/'+source.fleet).delete();
      }
      await src.update({fleet:'fixture-other'});
      t2('fleet projection transaction: historical mismatch rejected even with new attribution',
        await rejects(()=>reconcile('fixture-other'))&&isDeepStrictEqual((await dst.get()).data(),stable));
      await src.delete();
      t2('fleet projection transaction: orphan rejected without deleting projection',
        await rejects(()=>reconcile(null))&&isDeepStrictEqual((await dst.get()).data(),stable));
      // Candidate collection is private by default until explicit rules and
      // migration have been designed; this is not a test of final Fleet access.
      const client=env.authenticatedContext('fixture-unrelated').firestore();
      await t('fleet projection transaction: no client read of prototype collection',client.doc('fleetorderops/'+id).get(),false);
      await t('fleet projection transaction: no client write of prototype collection',client.doc('fleetorderops/'+id).set(stable),false);
    }catch{t2('fleet projection transaction: emulator integration failed',false);}
    finally{await dst.delete();await src.delete();}
  });
}

// Atomic lifecycle candidate: privileged, synthetic emulator only. The actual
// application writers and rules are deliberately unchanged pending cutover design.
{
  const id='fleet-atomic-lifecycle-fixture', fleet='fixture-atomic-fleet';
  const places=new Set(['soueida-centre','shahba']);
  const initial={status:0,service:'taxi',createdAt:10,from:'soueida-centre',to:'shahba',
    total:91,fee:13,tip:5,paid:'cash'};
  await env.withSecurityRulesDisabled(async c=>{
    const db=c.firestore(),src=db.doc('orders/'+id),dst=db.doc('fleetorderops/'+id);
    const apply=(patch,before,after,interrupt=false,overrides={})=>db.runTransaction(async tx=>{
      const action=await applyFleetProjectionPatchInTransaction(tx,{
        sourceRef:src,projectionRef:dst,id,expectedFleetBefore:before,expectedFleetAfter:after,knownPlaces:places,patch,...overrides});
      if(interrupt)throw new Error('fixture interruption before commit');
      return action;
    });
    const rejects=async fn=>{try{await fn();return false}catch{return true}};
    const source=async()=>(await src.get()).data();
    const projection=async()=>(await dst.get()).data();
    const assignment={status:1,pid:'fixture-atomic-driver',fleet};
    try {
      await src.set(initial);
      t2('fleet atomic lifecycle: refuses invalid projection scope',
        await rejects(()=>apply(assignment,null,fleet,false,{projectionRef:src})));
      t2('fleet atomic lifecycle: unverified attribution rejected',
        await rejects(()=>apply(assignment,null,'other-fleet')));
      t2('fleet atomic lifecycle: interrupted initial assignment is atomic',
        await rejects(()=>apply(assignment,null,fleet,true))&&isDeepStrictEqual(await source(),initial)&&!(await dst.get()).exists);
      t2('fleet atomic lifecycle: assignment commits source and projection together',
        await apply(assignment,null,fleet)==='create'&&verifyFleetOrderProjection(id,await source(),await projection(),places));
      const active=await source(),activeProjection=await projection();
      t2('fleet atomic lifecycle: assignment preserves all financial source fields',
        isDeepStrictEqual(active,{...initial,...assignment})&&
        ['total','fee','tip','paid'].every(k=>!Object.hasOwn(activeProjection,k)));
      t2('fleet atomic lifecycle: financial patch rejected without writes',
        await rejects(()=>apply({total:99},fleet,fleet))&&isDeepStrictEqual(await source(),active)&&isDeepStrictEqual(await projection(),activeProjection));
      t2('fleet atomic lifecycle: transfer and driver change rejected without writes',
        await rejects(()=>apply({fleet:'other-fleet'},fleet,'other-fleet'))&&
        await rejects(()=>apply({pid:'other-driver'},fleet,fleet))&&
        isDeepStrictEqual(await source(),active)&&isDeepStrictEqual(await projection(),activeProjection));
      await dst.set({...activeProjection,status:2});
      t2('fleet atomic lifecycle: stale projection fails closed',
        await rejects(()=>apply({status:2},fleet,fleet))&&isDeepStrictEqual(await source(),active));
      await dst.set(activeProjection);
      t2('fleet atomic lifecycle: interrupted progression changes neither document',
        await rejects(()=>apply({status:2},fleet,fleet,true))&&isDeepStrictEqual(await source(),active)&&isDeepStrictEqual(await projection(),activeProjection));
      t2('fleet atomic lifecycle: accessor patch rejected without writes',
        await rejects(()=>apply({get status(){return 2;}},fleet,fleet))&&
        isDeepStrictEqual(await source(),active)&&isDeepStrictEqual(await projection(),activeProjection));
      const unknown='fixture-untrusted-locality', latePlaces=new Set(places);
      const lateApply=()=>db.runTransaction(tx=>applyFleetProjectionPatchInTransaction({
        get:async ref=>{const snap=await tx.get(ref);if(ref===src)latePlaces.add(unknown);return snap;},
        update:(...args)=>tx.update(...args),set:(...args)=>tx.set(...args)
      },{sourceRef:src,projectionRef:dst,id,expectedFleetBefore:fleet,expectedFleetAfter:fleet,knownPlaces:latePlaces,patch:{to:unknown}}));
      t2('fleet atomic lifecycle: late catalog addition cannot admit a free-text destination',
        await rejects(lateApply)&&latePlaces.has(unknown)&&isDeepStrictEqual(await source(),active)&&
        isDeepStrictEqual(await projection(),activeProjection));
      const mutablePatch={status:2};
      const mutableAction=await db.runTransaction(tx=>applyFleetProjectionPatchInTransaction({
        get:async ref=>{const snap=await tx.get(ref);if(ref===src){mutablePatch.status=3;mutablePatch.total=999;}return snap;},
        update:(...args)=>tx.update(...args),set:(...args)=>tx.set(...args)
      },{sourceRef:src,projectionRef:dst,id,expectedFleetBefore:fleet,expectedFleetAfter:fleet,knownPlaces:places,patch:mutablePatch}));
      t2('fleet atomic lifecycle: progression uses the validated scalar snapshot after an asynchronous read',
        mutableAction==='replace'&&mutablePatch.total===999&&
        isDeepStrictEqual(await source(),{...active,status:2})&&
        verifyFleetOrderProjection(id,await source(),await projection(),places));
      t2('fleet atomic lifecycle: mutated financial field never reaches the projection',
        !Object.hasOwn(await projection(),'total')&&(await source()).total===initial.total);
      t2('fleet atomic lifecycle: completion clears route from projection only',
        await apply({status:3,doneAt:20},fleet,fleet)==='replace'&&
        verifyFleetOrderProjection(id,await source(),await projection(),places)&&
        !Object.hasOwn(await projection(),'from')&&(await source()).from===initial.from&&
        ['total','fee','tip','paid'].every(k=>Object.is((active)[k],initial[k])));
      const finished=await source(),finalProjection=await projection();
      t2('fleet atomic lifecycle: completion leaves financial source fields intact',
        ['total','fee','tip','paid'].every(k=>Object.is(finished[k],initial[k])));
      let replayWrites=0;
      const replayAction=await db.runTransaction(tx=>applyFleetProjectionPatchInTransaction({
        get:ref=>tx.get(ref),update:(...args)=>{replayWrites++;return tx.update(...args);},
        set:(...args)=>{replayWrites++;return tx.set(...args);}
      },{sourceRef:src,projectionRef:dst,id,expectedFleetBefore:fleet,expectedFleetAfter:fleet,knownPlaces:places,patch:{status:3,doneAt:20}}));
      t2('fleet atomic lifecycle: repeated completion is idempotent',
        replayAction==='noop'&&isDeepStrictEqual(await source(),finished)&&isDeepStrictEqual(await projection(),finalProjection));
      t2('fleet atomic lifecycle: repeated completion schedules zero writes',replayWrites===0);
      t2('fleet atomic lifecycle: terminal reopening rejected',
        await rejects(()=>apply({status:1},fleet,fleet))&&isDeepStrictEqual(await source(),finished)&&isDeepStrictEqual(await projection(),finalProjection));
    }catch{t2('fleet atomic lifecycle: emulator integration failed',false);}
    finally{await dst.delete();await src.delete();}
  });
}

// Group orchestration candidate: synthetic emulator, not the live dispatch writer.
{
  const ids=['fleet-group-fixture-a','fleet-group-fixture-b'];
  const fleet='fixture-group-fleet', places=new Set(['soueida-centre','shahba']);
  const initial={status:0,service:'food',createdAt:10,from:'soueida-centre',to:'shahba',total:91,fee:13,tip:5,paid:'cash'};
  const assignment={status:1,pid:'fixture-group-driver',fleet};
  await env.withSecurityRulesDisabled(async c=>{
    const db=c.firestore();
    const entries=ids.map(id=>({id,sourceRef:db.doc('orders/'+id),projectionRef:db.doc('fleetorderops/'+id),
      expectedFleetBefore:null,expectedFleetAfter:fleet,patch:assignment}));
    const snapshot=async()=>Promise.all(entries.map(async e=>[(await e.sourceRef.get()).data(),(await e.projectionRef.get()).data()]));
    const rejects=async fn=>{try{await fn();return false}catch{return true}};
    let writes=0, reads=0;
    const run=(group=entries,interrupt=false)=>db.runTransaction(async tx=>{
      const result=await applyFleetProjectionGroupInTransaction({
        get:ref=>{reads++;return tx.get(ref)},
        update:(...args)=>{writes++;return tx.update(...args)},
        set:(...args)=>{writes++;return tx.set(...args)}
      },group,places);
      if(interrupt)throw new Error('fixture interruption');
      return result;
    });
    try {
      for(const e of entries)await e.sourceRef.set(initial);
      const start=await snapshot();
      t2('fleet group: duplicate order rejected before reads or writes',
        await rejects(()=>run([entries[0],entries[0]]))&&reads===0&&writes===0);
      t2('fleet group: financial patch on later member schedules no real writes',
        await rejects(()=>run([entries[0],{...entries[1],patch:{...assignment,total:999}}]))&&
        writes===0&&isDeepStrictEqual(await snapshot(),start));
      await entries[1].projectionRef.set({id:ids[1],fleet,status:1});
      const stale=await snapshot();
      t2('fleet group: stale later projection schedules no real writes',
        await rejects(()=>run())&&writes===0&&isDeepStrictEqual(await snapshot(),stale));
      await entries[1].projectionRef.delete();
      t2('fleet group: interrupted transaction commits neither member',
        await rejects(()=>run(entries,true))&&isDeepStrictEqual(await snapshot(),start));
      const result=await run(), after=await snapshot();
      t2('fleet group: both members commit with exact operational projections',
        isDeepStrictEqual(result,['create','create'])&&after.every(([src,dst],i)=>
          isDeepStrictEqual(src,{...initial,...assignment})&&verifyFleetOrderProjection(ids[i],src,dst,places)));
      t2('fleet group: both financial sources unchanged, no finance in projections',
        after.every(([src,dst])=>['total','fee','tip','paid'].every(k=>Object.is(src[k],initial[k])&&!Object.hasOwn(dst,k))));
      writes=0;
      const replay=await run(entries.map(e=>({...e,expectedFleetBefore:fleet})));
      t2('fleet group: replay of already applied patches schedules no writes',
        isDeepStrictEqual(replay,['noop','noop'])&&writes===0&&isDeepStrictEqual(await snapshot(),after));
    }catch{t2('fleet group: emulator integration failed',false);}
    finally{for(const e of entries){await e.projectionRef.delete();await e.sourceRef.delete();}}
  });
}

// Restoration integration fixture. All requests are hard-coded to the same local
// emulator project as initializeTestEnvironment above. No production adapter,
// credentials, persistent files or network destination other than loopback.
{
  const root = 'projects/speed-test/databases/(default)/documents';
  const base = 'http://127.0.0.1:8080/v1/' + root;
  const relative = 'fleetaccounts/snapshot-restore-fixture';
  const name = root + '/' + relative;
  const fixture = {
    share: {integerValue: '0'},
    hmax: {nullValue: null},
    shares: {mapValue: {fields: {example: {doubleValue: 1.25}}}},
    exp: {arrayValue: {values: [{stringValue: 'اختبار'}, {integerValue: '9223372036854775807'}]}},
    contracts: {mapValue: {fields: {
      signed: {timestampValue: '2026-01-02T03:04:05.123456Z'},
      evidence: {bytesValue: 'AAEC/w=='},
      point: {geoPointValue: {latitude: 1, longitude: 2}},
      ref: {referenceValue: root + '/pros/fixture-only'}
    }}}
  };
  const key = randomBytes(32);
  let plain, decrypted, created = false;
  const rest = async (suffix, body, method = 'POST') => {
    const response = await fetch(base + suffix, {
      method, headers: {Authorization: 'Bearer owner', 'Content-Type': 'application/json'},
      ...(body === undefined ? {} : {body: JSON.stringify(body)})
    });
    if (!response.ok) throw new Error('emulator HTTP ' + response.status);
    return response.json();
  };
  const read = async () => {
    const result = await rest(':batchGet', {documents: [name]});
    const entry = Array.isArray(result) && result.find(x => x.found && x.found.name === name);
    if (!entry || !entry.readTime) throw new Error('fixture document absent');
    return entry;
  };
  const snap = entry => captureSnapshot({root, scope: ['fleetaccounts'], readTime: entry.readTime,
    // This is a one-document fixture adapter, not a collection-wide backup.
    readPage: async () => ({documents: [entry.found]})
  });
  const putNew = fields => rest(':commit', {writes: [{update: {name, fields}, currentDocument: {exists: false}}]});
  try {
    await putNew(fixture);
    created = true;
    const before = await snap(await read());
    plain = Buffer.from(JSON.stringify(before));
    const envelope = sealSnapshot(plain, key, 'speed-test/emulator-restore-fixture');
    decrypted = openSnapshot(envelope, key, 'speed-test/emulator-restore-fixture');
    const recovered = JSON.parse(decrypted.toString('utf8'));
    let conflict = false;
    try { await putNew(recovered.collections.fleetaccounts[0].fields); } catch { conflict = true; }
    t2('fleet snapshot: restore refuses an existing destination', conflict && verifyRestoredContent(before, await snap(await read())));
    await rest('/' + relative, undefined, 'DELETE');
    await putNew(recovered.collections.fleetaccounts[0].fields);
    const after = await snap(await read());
    t2('fleet snapshot: emulator authenticated restore preserves exact typed fields', verifyRestoredContent(before, after));
    await env.withSecurityRulesDisabled(async c => {
      const absent = await c.firestore().doc('fleets/snapshot-restore-fixture').get();
      t2('fleet snapshot: restoration never writes a public fleet document', !absent.exists);
    });
  } catch {
    t2('fleet snapshot: emulator restoration integration failed', false);
  } finally {
    key.fill(0); plain?.fill(0); decrypted?.fill(0);
    if (created) await env.withSecurityRulesDisabled(c => c.firestore().doc(relative).delete());
  }
}
// Exercise the reusable demo migration step against the real loopback emulator.
// The isolated demo project and explicit fixture paths are NOT a production
// inventory. No deployment, marker, credentials or production endpoint.
{
  const root='projects/demo-speed-fleet-step/databases/(default)/documents';
  const base='http://127.0.0.1:8080/v1/'+root;
  const paths=['fleets/a','fleets/b','fleetaccounts/a','fleetaccounts/b','orders/o','fleets/a/history/x','fleetPrivacy/state'];
  const names=paths.map(p=>root+'/'+p);
  const scope=['fleets','fleetaccounts','orders','fleetPrivacy'];
  const rest=async(suffix,body)=>{
    const response=await fetch(base+suffix,{method:'POST',
      headers:{Authorization:'Bearer owner','Content-Type':'application/json'},body:JSON.stringify(body)});
    if(!response.ok)throw Error('demo step emulator HTTP '+response.status);
    return response.json();
  };
  const write=writes=>rest(':commit',{writes});
  const create=(p,fields)=>({update:{name:root+'/'+p,fields},currentDocument:{exists:false}});
  const norm=t=>{
    const m=typeof t==='string'&&/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?Z$/.exec(t);
    if(!m)throw Error('invalid fixture timestamp');
    return m[1]+'.'+(m[2]||'').padEnd(9,'0');
  };
  const capture=async()=>{
    const first=await rest(':batchGet',{documents:[root+'/orders/o']});
    if(!Array.isArray(first)||first.length!==1||first[0].found?.name!==root+'/orders/o')throw Error('missing fixture pin');
    const readTime=first[0].readTime,pin=norm(readTime);
    const rows=await rest(':batchGet',{documents:names,readTime});
    if(!Array.isArray(rows)||rows.length!==names.length||
      new Set(rows.map(r=>r.found?.name||r.missing)).size!==names.length||
      rows.some(r=>!names.includes(r.found?.name||r.missing)||norm(r.readTime)!==pin||
        Boolean(r.found)===Boolean(r.missing)))throw Error('invalid fixture capture');
    return {version:1,root,scope,readTime,documents:rows.filter(r=>r.found).map(r=>r.found),missingParents:[]};
  };
  const share={integerValue:'0'}, exp={arrayValue:{values:[{integerValue:'9223372036854775807'}]}};
  const rejects=async fn=>{try{await fn();return false}catch{return true}};
  let commits=0,reads=0,stage='seed';
  try{
    const seed=()=>write([create('fleets/a',{share,status:{stringValue:'approved'}}),
      create('fleets/b',{exp}),create('fleetaccounts/b',{exp}),
      create('orders/o',{total:{integerValue:'99'}}),create('fleets/a/history/x',{note:{stringValue:'fixture'}})]);
    await seed();
    stage='backup';let original=await capture();
    const run=(current,over={})=>demoFleetMigrationStep({original,current,
      commitAtomic:async q=>{if(q.root!==root||q.writes.length!==2)throw Error('invalid demo write');commits++;return write(q.writes);},
      captureCurrent:async()=>{reads++;return capture();},...over});
    stage='ambiguous receipt';
    const ambiguous=await rejects(()=>run(original,{commitAtomic:async q=>{commits++;await write(q.writes);throw Error('simulated lost response');}}));
    const mid=await capture();
    t2('fleet demo step REST: committed lost response requires reconciliation, no retry',ambiguous&&commits===1&&reads===0&&
      planFleetHierarchyResume(original,mid).completed===1);
    stage='resume';const outcome=await run(mid);
    const final=await capture();
    t2('fleet demo step REST: fresh resume completes exactly one pending pair',
      isDeepStrictEqual(outcome,{completed:2,total:2,pending:0})&&verifyFleetHierarchySplit(original,final));
    t2('fleet demo step REST: exact typed descendant and order values retained',final.documents.some(d=>d.name===root+'/fleets/a/history/x'&&d.fields.note.stringValue==='fixture')&&
      final.documents.some(d=>d.name===root+'/orders/o'&&d.fields.total.integerValue==='99'));
    const prevCommits=commits,prevReads=reads;
    t2('fleet demo step REST: completed rerun performs no writes or reads',
      (await run(final)).pending===0&&commits===prevCommits&&reads===prevReads);
    t2('fleet demo step REST: no financial fields remain in operational fleet documents',
      final.documents.filter(d=>d.name===root+'/fleets/a'||d.name===root+'/fleets/b').every(d=>
        !['exp','share','shares','hmax','contracts'].some(k=>Object.hasOwn(d.fields||{},k))));
    // Exercise writer-freeze violations in a separate disposable fixture.
    // A fresh read cannot authorize continuing from an obsolete backup.
    stage='seed stale case';
    await write(names.map(name=>({delete:name})));
    await seed();
    original=await capture();
    await run(original);
    const stale=await capture();
    stage='stale source';
    // Force a real change and restore the typed value to test version equality.
    await write([{update:{name:root+'/fleets/b',fields:{exp:{nullValue:null}}},updateMask:{fieldPaths:['exp']}}]);
    await write([{update:{name:root+'/fleets/b',fields:{exp}},updateMask:{fieldPaths:['exp']}}]);
    const fresh=await capture();
    const oldReads=reads,oldCommits=commits;
    const staleRejected=await rejects(()=>run(stale));
    const afterStale=await capture();
    const docs=s=>[...s.documents].sort((a,b)=>a.name.localeCompare(b.name));
    t2('fleet demo step REST: stale source version rejects entire pair',
      staleRejected&&reads===oldReads&&commits===oldCommits+1&&
      planFleetHierarchyResume(original,afterStale).completed===1&&
      isDeepStrictEqual(docs(fresh),docs(afterStale)));
    stage='fresh snapshot after writer violation';
    const beforeFreshCommits=commits;
    const freshRejected=await rejects(()=>run(fresh));
    t2('fleet demo step REST: fresh snapshot cannot bypass original backup version',
      freshRejected&&commits===beforeFreshCommits&&reads===oldReads&&
      isDeepStrictEqual(docs(fresh),docs(await capture())));
  }catch{t2('fleet demo step REST: isolated emulator integration failed',false,{stage});}
  finally{await write(names.map(name=>({delete:name})));}
}

// Exercise the exact REST write plans against Firestore, not only SDK transactions.
{
  const root = 'projects/speed-test/databases/(default)/documents';
  const base = 'http://127.0.0.1:8080/v1/' + root;
  const ids = ['plan-new-fixture', 'plan-existing-fixture', 'plan-stale-fixture', 'plan-conflict-fixture'];
  const name = (collection, id) => root + '/' + collection + '/' + id;
  const restoreIds = ['restore-batch-a-fixture', 'restore-batch-b-fixture'];
  const names = [...ids,...restoreIds].flatMap(id => ['fleets','fleetaccounts'].map(col => name(col,id)));
  const rest = async (suffix, body) => {
    const response = await fetch(base + suffix, {method:'POST',
      headers:{Authorization:'Bearer owner','Content-Type':'application/json'}, body:JSON.stringify(body)});
    if (!response.ok) throw new Error('emulator HTTP ' + response.status);
    return response.json();
  };
  const write = writes => rest(':commit',{writes});
  const newDoc = (col,id,fields) => ({update:{name:name(col,id),fields},currentDocument:{exists:false}});
  const snap = async subset => {
    const expectedNames = [...subset.flatMap(id => ['fleets','fleetaccounts'].map(col=>name(col,id))),name('fleetPrivacy','state')];
    const rows = await rest(':batchGet',{documents:expectedNames});
    if (!Array.isArray(rows) || rows.length !== expectedNames.length ||
        new Set(rows.map(r=>r.found?.name || r.missing)).size !== expectedNames.length ||
        rows.some(r=>!expectedNames.includes(r.found?.name || r.missing) || !r.readTime))
      throw new Error('incomplete fixture read');
    return captureSnapshot({root,scope:['fleets','fleetaccounts','fleetPrivacy'],readTime:rows[0].readTime,
      readPage:async ({collection})=>({documents:rows.filter(r=>r.found?.name.startsWith(root+'/'+collection+'/')).map(r=>r.found)})});
  };
  const share = {integerValue:'0'}, exp = {arrayValue:{values:[{integerValue:'9223372036854775807'}]}};
  const source = {status:{stringValue:'approved'},share,exp};
  try {
    await write(ids.map(id=>newDoc('fleets',id,source)).concat(newDoc('fleetaccounts',ids[1],{share,exp})));
    const before = await snap(ids.slice(0,2));
    const plans = planFleetWrites(before);
    for (const plan of plans) await write(plan.writes);
    const after = await snap(ids.slice(0,2));
    t2('fleet REST plan: new and existing identical account migrate without loss', plans.length===2 && verifyFleetSplit(before,after));
    t2('fleet REST plan: migrated documents need no further writes', planFleetWrites(after).length===0);

    const stale = await snap([ids[2]]);
    const stalePlan = planFleetWrites(stale)[0];
    await write([{update:{name:name('fleets',ids[2]),fields:{status:{stringValue:'suspended'}}},updateMask:{fieldPaths:['status']}}]);
    const changed = await snap([ids[2]]);
    let rejected = false;
    try { await write(stalePlan.writes); } catch { rejected = true; }
    t2('fleet REST plan: stale source version rejects entire commit', rejected && verifyRestoredContent(changed,await snap([ids[2]])));
    for (const plan of planFleetWrites(changed)) await write(plan.writes);
    t2('fleet REST plan: fresh retry preserves concurrent operational change', verifyFleetSplit(changed,await snap([ids[2]])));

    const conflict = await snap([ids[3]]);
    const conflictPlan = planFleetWrites(conflict)[0];
    await write([newDoc('fleetaccounts',ids[3],{share:{integerValue:'9'}})]);
    const occupied = await snap([ids[3]]);
    rejected = false;
    try { await write(conflictPlan.writes); } catch { rejected = true; }
    t2('fleet REST plan: competing destination rejects entire commit', rejected && verifyRestoredContent(occupied,await snap([ids[3]])));
    let refusal = false;
    try { planFleetWrites(occupied); } catch { refusal = true; }
    t2('fleet REST plan: conflicting destination cannot be silently retried', refusal);
    // Multi-document restoration of an already separated fleet snapshot.
    // The test intentionally introduces an occupied destination and proves the
    // whole create-only batch fails, including writes preceding the collision.
    const operational = {status:{stringValue:'approved'}, vehicles:{arrayValue:{values:[]}}};
    await write(restoreIds.flatMap(id=>[
      newDoc('fleets',id,operational),
      newDoc('fleetaccounts',id,{share,exp})
    ]));
    const saved = await snap(restoreIds);
    const restoreKey = randomBytes(32);
    let restorePlain, restoreDecoded;
    try {
      restorePlain = Buffer.from(JSON.stringify(saved));
      const encrypted = sealSnapshot(restorePlain,restoreKey,'speed-test/restore-batch-fixture');
      restoreDecoded = openSnapshot(encrypted,restoreKey,'speed-test/restore-batch-fixture');
      const recovered = JSON.parse(restoreDecoded.toString('utf8'));
      const restoreWrites = recovered.scope.flatMap(col=>recovered.collections[col].map(d=>({
        update:{name:d.name,fields:d.fields || {}}, currentDocument:{exists:false}
      })));
      const restoreNames = restoreIds.flatMap(id=>['fleets','fleetaccounts'].map(col=>name(col,id)));
      await write(restoreNames.map(n=>({delete:n})));
      await write([newDoc('fleetaccounts',restoreIds[1],{share:{integerValue:'19'}})]);
      const occupiedRestore = await snap(restoreIds);
      let restoreRejected = false;
      try { await write(restoreWrites); } catch { restoreRejected = true; }
      t2('fleet restore batch: occupied destination rejects all writes without overwrite',
        restoreRejected && verifyRestoredContent(occupiedRestore,await snap(restoreIds)));
      await write([{delete:name('fleetaccounts',restoreIds[1])}]);
      await write(restoreWrites);
      const restored = await snap(restoreIds);
      t2('fleet restore batch: encrypted multi-collection snapshot restored exactly',
        restoreWrites.length===4 && verifyRestoredContent(saved,restored));
      t2('fleet restore batch: operational documents remain free of private fields',
        restored.collections.fleets.every(d=>!['exp','share','shares','hmax','contracts'].some(k=>Object.hasOwn(d.fields || {},k))));
      restoreRejected=false;
      try { await write(restoreWrites); } catch { restoreRejected=true; }
      t2('fleet restore batch: retry refuses overwrite and preserves restored values',
        restoreRejected && verifyRestoredContent(restored,await snap(restoreIds)));
    } finally {
      restoreKey.fill(0); restorePlain?.fill(0); restoreDecoded?.fill(0);
    }
  } catch {
    t2('fleet REST plan: emulator integration failed',false);
  } finally {
    await env.withSecurityRulesDisabled(async ctx => {
      const db = ctx.firestore(), batch = db.batch();
      for (const n of names) batch.delete(db.doc(n.slice(root.length+1)));
      await batch.commit();
    });
  }
}
// Real collection pagination / pinned-time proof. Unlike the preceding batchGet
// fixtures, this exercises a paginated query and tests whether it really honors
// readTime even when a new document is inserted between pages. Loopback only.
{
  const root='projects/speed-test/databases/(default)/documents';
  const base='http://127.0.0.1:8080/v1/'+root;
  const ids=['page-a-fixture','page-b-fixture','page-c-fixture'];
  const names=ids.map(id=>root+'/fleetaccounts/'+id);
  const fleetNames=ids.map(id=>root+'/fleets/'+id);
  let stage='initialization', httpStatus=0, pages=0;
  const rest=async(suffix,body)=>{
    httpStatus=0;
    const res=await fetch(base+suffix,{method:body===undefined?'GET':'POST',
      headers:{Authorization:'Bearer owner','Content-Type':'application/json'},
      redirect:'error',...(body===undefined?{}:{body:JSON.stringify(body)})});
    httpStatus=res.status;
    if(!res.ok)throw new Error('emulator list HTTP '+res.status);
    return res.json();
  };
  const write=async names=>rest(':commit',{writes:names.map(name=>({
    update:{name,fields:{share:{integerValue:'0'}}},currentDocument:{exists:false}
  }))});
  try {
    stage='seed fixtures';
    await write([...names.slice(0,2),...fleetNames.slice(0,2)]);
    stage='read server pin';
    const rows=await rest(':batchGet',{documents:[names[0]]});
    const readTime=rows[0]?.readTime;
    if(!readTime || rows[0]?.found?.name!==names[0])throw new Error('missing pin');
    let inserted=false;
    // Exercise the same reusable reader intended for the eventual administrative
    // adapter, rather than duplicating its query and cursor implementation here.
    // The injected transport is loopback-only, with fake fixture data.
    const scope=['fleetaccounts','fleets'];
    const requests=[];
    const readPage=makePinnedQueryReader({root,scope,readTime,pageSize:1,
      runQuery:async body=>{
        if(body.readTime!==readTime)throw new Error('lost fixture pin');
        stage=body.structuredQuery.startAt?'read subsequent pinned query':'read first pinned query';
        const rows=await rest(':runQuery',body);
        requests.push(body);
        pages++;
        if(!inserted){
          stage='change concurrent fixtures';inserted=true;
          await write([names[2],fleetNames[2]]);
          await rest(':commit',{writes:[
            {update:{name:names[1],fields:{share:{integerValue:'17'}}},updateMask:{fieldPaths:['share']}},
            {delete:fleetNames[1]}
          ]});
        }
        stage='validate returned page';
        return rows;
      }
    });
    const pinned=await captureSnapshot({root,scope:['fleetaccounts','fleets'],readTime,readPage});
    t2('fleet snapshot query: reusable reader pins every request across both collections',
      requests.length===pages && requests.every(r=>r.readTime===readTime && r.structuredQuery.limit===1 &&
        r.structuredQuery.orderBy[0].field.fieldPath==='__name__' &&
        (!r.structuredQuery.startAt || r.structuredQuery.startAt.before===false)) &&
      scope.every(c=>requests.some(r=>r.structuredQuery.from[0].collectionId===c)));
    const actual=pinned.collections.fleetaccounts.map(d=>d.name);
    const fleetActual=pinned.collections.fleets.map(d=>d.name);
    t2('fleet snapshot query: real multi-page capture',pages>=2 && actual.includes(names[0]) && actual.includes(names[1]));
    t2('fleet snapshot query: pinned read excludes concurrent insertion',!actual.includes(names[2]));
    t2('fleet snapshot query: pinned later page retains original typed value',pinned.collections.fleetaccounts.find(d=>d.name===names[1])?.fields?.share?.integerValue==='0');
    t2('fleet snapshot query: same pin spans collections and retains deleted document',fleetActual.includes(fleetNames[0]) && fleetActual.includes(fleetNames[1]) && !fleetActual.includes(fleetNames[2]));
    stage='read current view';
    const later=await rest('/fleetaccounts?pageSize=100');
    t2('fleet snapshot query: concurrent insertion exists in current view',later.documents?.some(d=>d.name===names[2])===true);
    t2('fleet snapshot query: concurrent update exists in current view',later.documents?.find(d=>d.name===names[1])?.fields?.share?.integerValue==='17');
    const fleetLater=await rest('/fleets?pageSize=100');
    t2('fleet snapshot query: concurrent deletion and insertion exist in current view',fleetLater.documents?.some(d=>d.name===fleetNames[2])===true && !fleetLater.documents?.some(d=>d.name===fleetNames[1]));
  } catch {
    // Only fixed fixture stages, status and page count; no response body or document data.
    t2('fleet snapshot query: pinned pagination integration failed',false,{stage,httpStatus,pages});
  } finally {
    await env.withSecurityRulesDisabled(async ctx=>{
      const db=ctx.firestore(), batch=db.batch();
      for(const id of ids){batch.delete(db.doc('fleetaccounts/'+id));batch.delete(db.doc('fleets/'+id));}
      await batch.commit();
    });
  }
}
// Recursive hierarchy REST integration, local emulator only. A deleted
// parent must not hide an existing subcollection. Keep the fixture in its own
// top-level collection and compare the pinned inventory with the current view.
{
  const root='projects/speed-test/databases/(default)/documents';
  const base='http://127.0.0.1:8080/v1/';
  const collection='fleet-hierarchy-fixture';
  const parent=root+'/'+collection+'/present';
  const missing=root+'/'+collection+'/missing';
  const child=missing+'/history/old';
  const later=missing+'/history/new';
  const deep=child+'/details/leaf';
  const names=[parent,child,deep,later];
  let stage='seed',status=0,requests=0,diagnostic='none',trace=[],grpcClient;
  // Only fixed classifications, never REST error text, document paths or page tokens.
  const classify=message=>{
    const m=String(message||'');
    return [
      ['page-token',/page.?token|pagination|cursor/i],
      ['read-time',/read.?time|timestamp|snapshot|consistency/i],
      ['show-missing',/show.?missing|missing documents/i],
      ['ordering',/order.?by|ordering/i],
      ['unsupported',/not supported|unimplemented|unsupported/i],
      ['parent',/parent|collection/i]
    ].filter(([,pattern])=>pattern.test(m)).map(([label])=>label).join(',')||'unclassified';
  };
  const record=(operation,q)=>{
    trace.push({operation,root:q.parent===root,continuation:!!q.pageToken});
    if(trace.length>12)trace.shift();
  };
  const rest=async(path,body)=>{
    status=0;
    const r=await fetch(base+path,{method:body===undefined?'GET':'POST',
      headers:{Authorization:'Bearer owner','Content-Type':'application/json'},
      redirect:'error',...(body===undefined?{}:{body:JSON.stringify(body)})});
    status=r.status;
    if(!r.ok){
      const error=await r.json().catch(()=>null);
      diagnostic=classify(error?.error?.message);
      throw Error('emulator hierarchy HTTP '+status);
    }
    return r.json();
  };
  const write=writes=>rest(root+':commit',{writes});
  const create=name=>({update:{name,fields:{fixture:{integerValue:'42'}}},currentDocument:{exists:false}});
  const pin=async()=>{
    const r=await rest(root+':batchGet',{documents:[parent]});
    if(!r[0]?.readTime||r[0]?.found?.name!==parent)throw Error('missing fixture pin');
    return r[0].readTime;
  };
  // The emulator's REST GET timestamp transcoding rejected the same pin
  // accepted by batchGet/runQuery. Use a typed gRPC Timestamp for ListDocuments
  // only; never retry the inventory at the current time or omit showMissing.
  // Wire field numbers follow google/firestore/v1/firestore.proto and document.proto.
  // This metadata-only test transport uses dependencies already used by the
  // installed Firebase Node SDK; no production endpoint or credentials.
  const makeGrpcList=()=>{
    const require=createRequire(import.meta.url);
    const sdkRequire=createRequire(require.resolve('@firebase/firestore'));
    const grpc=sdkRequire('@grpc/grpc-js');
    const loaderRequire=createRequire(sdkRequire.resolve('@grpc/proto-loader'));
    const protobuf=loaderRequire('protobufjs');
    const schema=protobuf.parse(`
      syntax = "proto3";
      message Timestamp { int64 seconds = 1; int32 nanos = 2; }
      message ListRequest {
        string parent = 1; string collection_id = 2; int32 page_size = 3;
        string page_token = 4; Timestamp read_time = 10; bool show_missing = 12;
      }
      message Document {
        string name = 1; map<string, bytes> fields = 2;
        Timestamp create_time = 3; Timestamp update_time = 4;
      }
      message ListResponse { repeated Document documents = 1; string next_page_token = 2; }
    `).root;
    const request=schema.lookupType('ListRequest'),response=schema.lookupType('ListResponse');
    const timestamp=iso=>{
      const match=/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?Z$/.exec(iso);
      if(!match)throw Error('invalid hierarchy pin');
      const seconds=Date.parse(match[1]+'Z')/1000;
      if(!Number.isSafeInteger(seconds)||seconds<=0)throw Error('invalid hierarchy pin seconds');
      return {seconds:String(seconds),nanos:Number((match[2]||'').padEnd(9,'0'))};
    };
    const iso=t=>{
      const seconds=Number(t.seconds||0),nanos=t.nanos||0;
      if(!Number.isSafeInteger(seconds)||!Number.isInteger(nanos)||nanos<0||nanos>=1e9)throw Error('invalid hierarchy metadata time');
      return new Date(seconds*1000).toISOString().replace('.000Z','.'+String(nanos).padStart(9,'0')+'Z');
    };
    grpcClient=new grpc.Client('127.0.0.1:8080',grpc.credentials.createInsecure());
    const metadata=new grpc.Metadata();
    metadata.set('authorization','Bearer owner');
    return q=>new Promise((resolve,reject)=>{
      const body={parent:q.parent,collectionId:q.collectionId,pageSize:1,
        ...(q.pageToken?{pageToken:q.pageToken}:{}),readTime:timestamp(q.readTime),showMissing:q.showMissing};
      grpcClient.makeUnaryRequest('/google.firestore.v1.Firestore/ListDocuments',
        v=>Buffer.from(request.encode(request.fromObject(v)).finish()),
        b=>response.toObject(response.decode(b),{longs:String}),body,metadata,
        {deadline:Date.now()+10000},(error,result)=>{
          if(error){status=error.code;diagnostic=classify(error.details);reject(Error('emulator hierarchy gRPC '+status));return;}
          try{
            const documents=(result.documents||[]).map(d=>({
              name:d.name,
              ...(d.createTime?{createTime:iso(d.createTime)}:{}),
              ...(d.updateTime?{updateTime:iso(d.updateTime)}:{}),
              ...(Object.keys(d.fields||{}).length?{fields:{}}:{})
            }));
            resolve({documents,...(result.nextPageToken?{nextPageToken:result.nextPageToken}:{})});
          }catch(e){reject(e);}
        });
    });
  };
  try{
    stage='initialise loopback grpc';const grpcList=makeGrpcList();
    await write([create(parent),create(child),create(deep)]);
    stage='pin';const readTime=await pin();
    let changed=false,allPinned=true,confirmedTombstones=0,partialTombstones=0;
    const inventory=async(readTime,mutate)=>inventoryHierarchy({root,scope:[collection],readTime,
      listCollectionIds:async q=>{
        stage='listCollectionIds';requests++;record(stage,q);allPinned=allPinned&&q.readTime===readTime;
        const result=await rest(q.parent+':listCollectionIds',{readTime:q.readTime,pageSize:1,...(q.pageToken?{pageToken:q.pageToken}:{})});
        Object.assign(trace[trace.length-1],{count:result.collectionIds?.length??0,next:!!result.nextPageToken,
          repeatedToken:!!q.pageToken&&result.nextPageToken===q.pageToken});
        return result;
      },
      listDocuments:async q=>{
        stage='listDocuments grpc';requests++;record(stage,q);allPinned=allPinned&&q.readTime===readTime&&q.showMissing===true;
        status=0;
        const result=await grpcList(q);
        const page=result.documents||[];
        Object.assign(trace[trace.length-1],{
          count:page.length,next:!!result.nextPageToken,
          repeatedToken:!!q.pageToken&&result.nextPageToken===q.pageToken,
          missingMetadata:page.filter(d=>!('createTime' in d)&&!('updateTime' in d)&&!('fields' in d)).length,
          partialMetadata:page.filter(d=>('createTime' in d||'updateTime' in d||'fields' in d)&&!(d.createTime&&d.updateTime)).length
        });
        // Some emulator ListDocuments(showMissing) tombstones include a
        // partial timestamp. Never infer absence from incomplete metadata:
        // independently confirm the exact document is missing at the SAME pin.
        // This normalization is restricted to this loopback fixture transport.
        const pinKey=value=>{
          const m=typeof value==='string'&&/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?Z$/.exec(value);
          return m?m[1]+'.'+(m[2]||'').padEnd(9,'0')+'Z':null;
        };
        for(let i=0;i<page.length;i++){
          const d=page[i];
          const partial=('createTime' in d||'updateTime' in d||'fields' in d)&&!(d.createTime&&d.updateTime);
          if(!partial)continue;
          partialTombstones++;
          // Only the known fixture paths may be requested; fail closed on
          // malformed, unexpected or contradictory responses.
          if(!names.includes(d.name)&&d.name!==missing)throw Error('invalid fixture tombstone confirmation');
          stage='confirm partial hierarchy metadata';requests++;
          const checked=await rest(root+':batchGet',{documents:[d.name],readTime:q.readTime});
          if(!Array.isArray(checked)||checked.length!==1||checked[0].missing!==d.name||
            Object.hasOwn(checked[0],'found')||!pinKey(checked[0].readTime)||
            pinKey(checked[0].readTime)!==pinKey(q.readTime))throw Error('invalid fixture tombstone confirmation');
          page[i]={name:d.name};confirmedTombstones++;
        }
        if(mutate&&!changed){
          stage='concurrent fixture mutation';changed=true;
          await write([create(later),{delete:child}]);
        }
        return result;
      }
    });
    const before=await inventory(readTime,true);
    t2('fleet hierarchy: pinned recursive inventory retains all original documents',
      isDeepStrictEqual(before.documents,[parent,child,deep].sort())&&allPinned&&changed);
    t2('fleet hierarchy: missing parent is reported and descendants are enumerated',
      isDeepStrictEqual(before.missingParents,[missing])&&
      before.collections.includes(missing+'/history')&&before.collections.includes(child+'/details'));
    t2('fleet hierarchy: concurrent insert excluded, no document field values returned',
      !before.documents.includes(later)&&!JSON.stringify(before).includes('integerValue'));
    // Independently read typed top-level and descendant documents at the old
    // pin, after the concurrent delete/insert. Loopback fixtures only.
    const normalizedPin=value=>{
      const m=typeof value==='string'&&/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?Z$/.exec(value);
      return m?m[1]+'.'+(m[2]||'').padEnd(9,'0')+'Z':null;
    };
    const captureAt=async(inv)=>{
      const scope=[collection], at=inv.readTime, key=normalizedPin(at);
      if(!key)throw Error('invalid capture fixture pin');
      const readPage=makePinnedQueryReader({root,scope,readTime:at,pageSize:1,
        runQuery:async body=>{
          stage='hierarchy capture query';
          if(body.readTime!==at)throw Error('invalid capture fixture pin');
          const rows=await rest(root+':runQuery',body);
          if(!Array.isArray(rows)||rows.some(r=>normalizedPin(r.readTime)!==key))throw Error('invalid capture fixture pin');
          return rows;
        }});
      const snapshot=await captureSnapshot({root,scope,readTime:at,readPage});
      return captureHierarchyDocuments({snapshot,inventory:inv,readDocument:async q=>{
        stage='hierarchy capture descendant';
        if(q.readTime!==at||!names.includes(q.name))throw Error('invalid capture fixture pin');
        const rows=await rest(root+':batchGet',{documents:[q.name],readTime:at});
        if(!Array.isArray(rows)||rows.length!==1||normalizedPin(rows[0].readTime)!==key||
          rows[0].found?.name!==q.name||Object.hasOwn(rows[0],'missing'))throw Error('invalid capture fixture response');
        return rows[0].found;
      }});
    };
    const capturedBefore=await captureAt(before);
    t2('fleet hierarchy capture: all original typed documents retained at old pin',
      isDeepStrictEqual(capturedBefore.documents.map(d=>d.name),[parent,child,deep].sort())&&
      capturedBefore.documents.every(d=>d.fields?.fixture?.integerValue==='42'));
    t2('fleet hierarchy capture: deleted parent not materialized, missing paths preserved',
      isDeepStrictEqual(capturedBefore.missingParents,[missing])&&!capturedBefore.documents.some(d=>d.name===missing));
    stage='current pin';const current=await inventory(await pin(),false);
    t2('fleet hierarchy: current view confirms concurrent changes and newly missing parent',
      isDeepStrictEqual(current.documents,[parent,later,deep].sort())&&
      isDeepStrictEqual(current.missingParents,[missing,child].sort()));
    const capturedNow=await captureAt(current);
    t2('fleet hierarchy capture: newer pin reflects insert and delete without losing descendants',
      isDeepStrictEqual(capturedNow.documents.map(d=>d.name),[parent,later,deep].sort())&&
      capturedNow.documents.every(d=>d.fields?.fixture?.integerValue==='42'));
    t2('fleet hierarchy capture: newer missing parents are not converted into documents',
      isDeepStrictEqual(capturedNow.missingParents,[missing,child].sort())&&
      !capturedNow.documents.some(d=>d.name===missing||d.name===child));
    t2('fleet hierarchy: all pages use the requested pin and showMissing',allPinned&&requests>4);
    t2('fleet hierarchy: partial tombstones independently confirmed or absent from transport',confirmedTombstones===partialTombstones&&current.missingParents.includes(child));
    // Exercise authenticated recursive restoration exclusively in this isolated
    // loopback collection. No real data, no administrative production adapter.
    // Restore existing documents only; absent ancestors must remain absent.
    stage='hierarchy encrypted fixture restore';
    const restoreKey=randomBytes(32);
    let plain,opened;
    try{
      plain=Buffer.from(JSON.stringify(capturedBefore));
      const context='speed-test/recursive-hierarchy-restore-fixture';
      opened=openSnapshot(sealSnapshot(plain,restoreKey,context),restoreKey,context);
      const saved=JSON.parse(opened.toString('utf8'));
      const expectedNames=[parent,child,deep].sort();
      if(saved.root!==root||!isDeepStrictEqual(saved.scope,[collection])||
        !isDeepStrictEqual(saved.documents.map(d=>d.name).sort(),expectedNames)||
        !isDeepStrictEqual(saved.missingParents,[missing]))throw Error('invalid recursive restore fixture');
      const writes=saved.documents.map(d=>({update:{name:d.name,fields:d.fields||{}},currentDocument:{exists:false}}));
      const comparable=snap=>({scope:snap.scope,missingParents:[...snap.missingParents].sort(),
        documents:snap.documents.map(d=>({name:d.name,fields:d.fields||{}})).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)});
      // A partially occupied destination must reject the whole atomic batch.
      // In particular, the deleted child must NOT be recreated on conflict.
      let conflict=false;
      try{await write(writes);}catch{conflict=true;}
      const afterConflict=await captureAt(await inventory(await pin(),false));
      t2('fleet hierarchy restore: occupied destination rejects entire batch',
        conflict&&isDeepStrictEqual(comparable(capturedNow),comparable(afterConflict)));
      // Only remove fixed synthetic fixture documents, never a collection or
      // any real Fleet data. The missing parent is not a write target.
      await write([parent,later,deep].map(name=>({delete:name})));
      await write(writes);
      const restored=await captureAt(await inventory(await pin(),false));
      t2('fleet hierarchy restore: authenticated restore retains all typed descendants',
        isDeepStrictEqual(comparable(saved),comparable(restored)));
      t2('fleet hierarchy restore: deleted ancestor remains missing after restore',
        restored.missingParents.includes(missing)&&!restored.documents.some(d=>d.name===missing));
      let retryRejected=false;
      try{await write(writes);}catch{retryRejected=true;}
      const afterRetry=await captureAt(await inventory(await pin(),false));
      t2('fleet hierarchy restore: repeat refuses overwrite without changing content',
        retryRejected&&isDeepStrictEqual(comparable(restored),comparable(afterRetry)));
    }finally{
      restoreKey.fill(0);plain?.fill(0);opened?.fill(0);
    }

  }catch(error){
    // Record only known local invariant labels, never arbitrary exception text.
    const known=new Set(['invalid hierarchy inventory configuration','hierarchy inventory budget or pagination failure',
      'invalid hierarchy response','invalid or duplicate collection id','hierarchy depth exceeded',
      'invalid or duplicate hierarchy document','incomplete hierarchy document metadata',
      'missing parent without descendants','invalid hierarchy pin','invalid hierarchy pin seconds',
      'invalid hierarchy metadata time','missing fixture pin','invalid fixture tombstone confirmation']);
    const invariant=known.has(error?.message)?error.message:'unclassified';
    t2('fleet hierarchy: recursive emulator integration failed',false,{stage,status,requests,diagnostic,invariant,trace});
  }finally{
    grpcClient?.close();
    await env.withSecurityRulesDisabled(async ctx=>{
      const db=ctx.firestore(),batch=db.batch();
      for(const name of names)batch.delete(db.doc(name.slice(root.length+1)));
      await batch.commit();
    });
  }
}
await env.withSecurityRulesDisabled(async c => {
  const d = c.firestore();
  await d.doc('admins/boss').set({ role: 'owner', active: true });
  await d.doc('config/tarifs').set({ comm: 10, rcomm: 10 });
  await d.doc('vouchers/h1').set({ code: 'SPD-X', amt: 2000, used: false, at: 1 });
  await d.doc('vouchers/h3').set({ code: 'SPD-W', amt: 2000, used: false, at: 1 });
  await d.doc('vouchers/h2').set({ code: 'SPD-Y', amt: 500, used: true, usedBy: 'old', at: 1 });
  await d.doc('orders/o1').set({ cid: 'cli', pid: 'drv', status: 1, total: 12.5, service: 'taxi' });
  await d.doc('orders/ms1').set({ cid: 'cli', pid: 'drv', status: 2, total: 5, km: 8, service: 'taxi', stops: [{ v: 'a', lat: 1, lon: 1 }], si: 0 });
  await d.doc('orders/ms3').set({ cid: 'cli', pid: 'drv', status: 1, total: 5, km: 8, service: 'taxi' });
  await d.doc('orders/ms2').set({ cid: 'cli', pid: 'drv', status: 2, total: 5, km: 8, service: 'taxi', paid: 'wallet' });
  await d.doc('config/tarifs').set({ tb: 1, tk: 0.35, wm: 0.05, wf: 3 }, { merge: true });
  await d.doc('orders/o2').set({ cid: 'cli', pid: 'drv', rid: 'res', status: 1, total: 15, sub: 12, fee: 3, service: 'food' });
  await d.doc('private/cli').set({ role: 'client', client: { fn: 'C' } });
  await d.doc('private/drv').set({ role: 'pro', pro: { fn: 'Karim', ln: 'A', ph: '0944', em: 'k@m' } });
  await d.doc('pros/drv').set({ name: 'Karim A', status: 'approved', online: false });
  await d.doc('restos/res').set({ name: 'Chez A', phone: '0933', owner: 'Sami A', status: 'approved', open: false });
});
const as = u => env.authenticatedContext(u).firestore();
let LO = Date.now() - 5 * 3600e3; const lo = () => (LO += 30000);
// commande client : écrite avec l'heure dans le compte (anti-abus), comme le fait l'appli
const mko = (db, uid, id, data) => { const T = lo(), b = db.batch(); b.set(db.doc('orders/' + id), { ...data, createdAt: T }); b.set(db.doc('private/' + uid), { lastOrd: T }, { merge: true }); return b.commit(); };
const cli = as('cli'), drv = as('drv'), res = as('res'), boss = as('boss'), thief = as('thief');

// --- recharge avec une carte ---
await t('client cannot list vouchers', cli.collection('vouchers').get(), false);
await t('client can read a card by its code hash', cli.doc('vouchers/h1').get(), true);
await t('client cannot add money without a card', cli.doc('wallets/cli').set({ bal: 999999, op: 'redeem', ref: 'nope', at: 1 }), false);
await t('client cannot create a card', cli.doc('vouchers/hx').set({ amt: 100000, used: false }), false);
{ const b = cli.batch(); b.set(cli.doc('vouchers/h1'), { used: true, usedBy: 'cli', usedAt: 2 }, { merge: true }); b.set(cli.doc('wallets/cli'), { bal: 3000, op: 'redeem', ref: 'h1', at: 2 }, { merge: true });
  await t('redeem with inflated amount refused', b.commit(), false); }
{ const b = cli.batch(); b.set(cli.doc('vouchers/h1'), { used: true, usedBy: 'cli', usedAt: 2 }, { merge: true }); b.set(cli.doc('wallets/cli'), { bal: 2000, op: 'redeem', ref: 'h1', at: 2 }, { merge: true });
  await t('redeem valid card (+$20)', b.commit(), true); }
{ const b = thief.batch(); b.set(thief.doc('vouchers/h1'), { used: true, usedBy: 'thief', usedAt: 3 }, { merge: true }); b.set(thief.doc('wallets/thief'), { bal: 2000, op: 'redeem', ref: 'h1', at: 3 }, { merge: true });
  await t('same card twice refused', b.commit(), false); }
{ const b = thief.batch(); b.set(thief.doc('vouchers/h2'), { used: true, usedBy: 'thief', usedAt: 3 }, { merge: true }); b.set(thief.doc('wallets/thief'), { bal: 500, op: 'redeem', ref: 'h2', at: 3 }, { merge: true });
  await t('already used card refused', b.commit(), false); }

// --- paiement d'une commande ---
await t('paid flag without payment refused', cli.doc('orders/o1').update({ paid: 'wallet' }), false);
await t('client cannot lower price after acceptance', cli.doc('orders/o1').update({ total: 1 }), false);
const pay = (db, oid, amt, sh, fee, bal) => { const b = db.batch(); b.set(db.doc('tx/' + oid), { cid: 'cli', oid, amt, sh, to: Object.keys(sh), fee, c: 10, cl: {}, at: 4 });
  b.set(db.doc('wallets/cli'), { bal, op: 'pay', ref: oid, at: 4 }, { merge: true }); b.set(db.doc('orders/' + oid), { paid: 'wallet' }, { merge: true }); return b.commit(); };
await t('pay less than the price refused', pay(cli, 'o1', 500, { drv: 450 }, 50, 1500), false);
await t('pay skipping commission refused', pay(cli, 'o1', 1250, { drv: 1250 }, 0, 750), false);
await t('pay without debiting the balance refused', pay(cli, 'o1', 1250, { drv: 1125 }, 125, 2000), false);
await t('pay $12.50 taxi (driver 11.25, fee 1.25)', pay(cli, 'o1', 1250, { drv: 1125 }, 125, 750), true);
await t('pay food with balance too low refused (no negative)', pay(cli, 'o2', 1500, { res: 1200, drv: 270 }, 30, -750), false);

const claim = (db, u, oid, add, base) => { const b = db.batch(); b.set(db.doc('tx/' + oid), { cl: { [u]: true } }, { merge: true }); b.set(db.doc('wallets/' + u), { bal: base + add, op: 'claim', ref: oid, at: 5 }, { merge: true }); return b.commit(); };
{ const b = cli.batch(); b.set(cli.doc('vouchers/h3'), { used: true, usedBy: 'cli', usedAt: 4 }, { merge: true }); b.set(cli.doc('wallets/cli'), { bal: 2750, op: 'redeem', ref: 'h3', at: 4 }, { merge: true });
  await t('second card adds to existing balance', b.commit(), true); }
await t('food: restaurant underpaid refused', pay(cli, 'o2', 1500, { res: 100, drv: 1265 }, 135, 1250), false);
await t('food: restaurant commission skipped refused', pay(cli, 'o2', 1500, { res: 1200, drv: 270 }, 30, 1250), false);
await t('food $15 paid (resto 10.80, driver 2.70, fee 1.50)', pay(cli, 'o2', 1500, { res: 1080, drv: 270 }, 150, 1250), true);
await env.withSecurityRulesDisabled(c => c.firestore().doc('orders/o2').update({ status: 3 }));
await t('restaurant claims its $10.80', claim(res, 'res', 'o2', 1080, 0), true);
// --- part du chauffeur ---
await t('driver cannot claim before the order is done', claim(drv, 'drv', 'o1', 1125, 0), false);
await env.withSecurityRulesDisabled(c => c.firestore().doc('orders/o1').update({ status: 3 }));
await t('driver cannot claim more than his share', claim(drv, 'drv', 'o1', 5000, 0), false);
await t('stranger cannot claim', claim(thief, 'thief', 'o1', 1125, 0), false);
await t('driver claims his share after delivery', claim(drv, 'drv', 'o1', 1125, 0), true);
await t('driver cannot claim twice', claim(drv, 'drv', 'o1', 1125, 1125), false);

// --- retrait ---
const wd = (db, u, id, amt, bal) => { const b = db.batch(); b.set(db.doc('wd/' + id), { uid: u, amt, to: '09', status: 'pending', at: 6 }); b.set(db.doc('wallets/' + u), { bal, op: 'wd', ref: id, at: 6 }, { merge: true }); return b.commit(); };
await t('withdraw more than balance refused', wd(drv, 'drv', 'w1', 5000, -3875), false);
await t('withdraw $10 ok', wd(drv, 'drv', 'w2', 1000, 125), true);
await t('driver cannot mark his withdrawal paid', drv.doc('wd/w2').update({ status: 'done' }), false);
await t('admin marks withdrawal paid', boss.doc('wd/w2').update({ status: 'done' }), true);
await t('admin creates a card', boss.doc('vouchers/h9').set({ code: 'SPD-Z', amt: 5000, used: false, at: 7 }), true);
await t('other user cannot read my balance', thief.doc('wallets/cli').get(), false);

// --- achat de solde ---
await t('client declares a Sham Cash payment', cli.doc('buyreq/b1').set({ uid: 'cli', amt: 2000, ref: 'SC123', status: 'pending', at: 9 }), true);
await t('client cannot approve his own purchase', cli.doc('buyreq/b1').update({ status: 'done' }), false);
await t('client cannot create an approved purchase', cli.doc('buyreq/b2').set({ uid: 'cli', amt: 2000, ref: 'X', status: 'done', at: 9 }), false);
await t('other user cannot read the purchase', thief.doc('buyreq/b1').get(), false);
{ const b = boss.batch(); b.set(boss.doc('buyreq/b1'), { status: 'done' }, { merge: true }); b.set(boss.doc('wallets/cli'), { bal: 3250, op: 'adm', ref: 'b1', at: 9 }, { merge: true });
  await t('admin approves and credits', b.commit(), true); }
// --- relevés hebdomadaires ---
await t('driver cannot write a statement', drv.doc('stmts/w_drv').set({ uid: 'drv', net: 9999 }), false);
await t('admin freezes a statement', boss.doc('stmts/w_drv').set({ uid: 'drv', role: 'pro', net: 10 }), true);
await t('driver reads his statement', drv.doc('stmts/w_drv').get(), true);
await t('other user cannot read it', thief.doc('stmts/w_drv').get(), false);
// --- Speed Fleet ---
const fl = as('fl');
await env.withSecurityRulesDisabled(c => c.firestore().doc('private/fl').set({ role: 'fleet', fleet: { fn: 'F' } }));
const registerFleetPair = (db, id, operational, account = {}) => { const b = db.batch(); b.set(db.doc('fleets/'+id), operational); b.set(db.doc('fleetaccounts/'+id), account); return b.commit(); };
const newFleetFixture = { name: 'Taxi Abou', status: 'pending', vehicles: [] };
await t('fleet registration: lone public create denied', fl.doc('fleets/fl').set(newFleetFixture), false);
await t('fleet registration: lone private create denied', fl.doc('fleetaccounts/fl').set({}), false);
await t('fleet registration: nonempty initial account denied', registerFleetPair(fl,'fl',newFleetFixture,{share:12}), false);
await t('fleet owner registers (pending)', registerFleetPair(fl,'fl',newFleetFixture), true);
await t('fleet registration: owner can read explicit empty account', fl.doc('fleetaccounts/fl').get(), true);
await env.withSecurityRulesDisabled(async c => { const d = await c.firestore().doc('fleetaccounts/fl').get(); t2('fleet registration: private account exists and is empty', d.exists && Object.keys(d.data()).length===0); });
await t('fleet owner cannot approve himself', fl.doc('fleets/fl').update({ status: 'approved' }), false);
await t('pending fleet cannot create invite code', fl.doc('fleetcodes/ABC123').set({ fleet: 'fl', name: 'Taxi Abou' }), false);
await t('admin approves fleet', boss.doc('fleets/fl').update({ status: 'approved' }), true);
await t('approved fleet creates invite code', fl.doc('fleetcodes/ABC123').set({ fleet: 'fl', name: 'Taxi Abou' }), true);
await t('driver cannot join a fleet with a wrong code', drv.doc('pros/drv').update({ fleet: 'fl', fleetCode: 'ZZZ999' }), false);
await t('driver joins with the code', drv.doc('pros/drv').update({ fleet: 'fl', fleetName: 'Taxi Abou', fleetCode: 'ABC123' }), true);
await t('fleet assigns a vehicle', fl.doc('pros/drv').update({ fleetVeh: 'v1' }), true);
await t('fleet cannot rename driver', fl.doc('pros/drv').update({ name: 'X' }), false);
await env.withSecurityRulesDisabled(async c => { const db = c.firestore(); await db.doc('orders/o5').set({ cid: 'cli', pid: 'drv', status: 2, total: 5, service: 'taxi', fleet: 'fl' }); await db.doc('orders/old-unassigned').set({ cid: 'cli', pid: 'drv', status: 3, total: 5, service: 'taxi' }); await db.doc('orders/old-assigned').set({ cid: 'cli', pid: 'drv', status: 3, total: 5, service: 'taxi', fleet: 'previous' }); });
await t('driver cannot retroactively attach completed unassigned trip', drv.doc('orders/old-unassigned').update({ fleet: 'fl' }), false);
await t('driver cannot move completed trip from previous fleet', drv.doc('orders/old-assigned').update({ fleet: 'fl' }), false);
await t('admin cannot move completed trip to a different fleet', boss.doc('orders/old-assigned').update({ fleet: 'fl' }), false);
await t('admin cannot reopen completed trip to bypass historical attribution', boss.doc('orders/old-assigned').update({ status: 1 }), false);
await t('admin can still annotate a completed trip without changing history', boss.doc('orders/old-assigned').update({ hist: [{ a: 'fixture' }] }), true);
{
  const cancelled='fleet-history-cancelled', active='fleet-transfer-active', legacy='fleet-legacy-accept';
  await env.withSecurityRulesDisabled(async c => {
    const db=c.firestore(), base={cid:'cli',pid:'drv',total:5,service:'taxi',fleet:'previous'};
    await db.doc('orders/'+cancelled).set({...base,status:-1});
    await db.doc('orders/'+active).set({...base,status:1});
    await db.doc('orders/'+legacy).set({cid:'cli',status:0,total:5,service:'taxi',disp:{pid:'drv',until:Date.now()+60000}});
  });
  await t('admin cannot move cancelled historical trip',boss.doc('orders/'+cancelled).update({fleet:'fl'}),false);
  await t('admin cannot reopen cancelled trip to bypass history',boss.doc('orders/'+cancelled).update({status:1}),false);
  await t('driver cannot transfer active trip by rewriting fleet alone',drv.doc('orders/'+active).update({fleet:'fl'}),false);
  await t('client cannot transfer active trip by rewriting fleet alone',cli.doc('orders/'+active).update({fleet:'fl'}),false);
  await t('admin active transfer remains available pending audited workflow',boss.doc('orders/'+active).update({fleet:'fl'}),true);
  await t('older driver client can accept without new fleet field',drv.doc('orders/'+legacy).update({status:1,pid:'drv',pname:'Legacy'}),true);
  await t('older client cannot attach fleet after acceptance',drv.doc('orders/'+legacy).update({fleet:'fl'}),false);
  await env.withSecurityRulesDisabled(async c => {const db=c.firestore();for(const id of [cancelled,active,legacy])await db.doc('orders/'+id).delete();});
}
await t('new fleet cannot read prior fleet trip', fl.doc('orders/old-assigned').get(), false);
await t('driver cannot tag with another fleet', drv.doc('orders/o5').update({ fleet: 'other' }), false);
await t('fleet reads its drivers trips', fl.doc('orders/o5').get(), true);
await t('fleet cannot read other trips', fl.doc('orders/o1').get(), false);
await t('stranger cannot read fleet', thief.doc('fleets/fl').get(), false);
await t('fleet removes driver', fl.doc('pros/drv').update({ fleet: '', fleetName: '', fleetCode: '', fleetVeh: '' }), true);
// --- infos verrouillées ---
await t('driver cannot change his name (pros)', drv.doc('pros/drv').update({ name: 'Faux' }), false);
await t('driver can still go online', drv.doc('pros/drv').update({ online: true }), true);
await t('driver cannot change his phone (private)', drv.doc('private/drv').update({ 'pro.ph': '0999' }), false);
await t('driver saves his sign-in account (login)', drv.doc('private/drv').set({ login: 'k@m' }, { merge: true }), true);
await t('driver account cannot add a client profile', drv.doc('private/drv').update({ client: { fn: 'K', ph: '0944' } }), false);
await t('driver account cannot order', drv.doc('orders/x1').set({ cid: 'drv', status: 0, service: 'taxi', total: 5 }), false);
await t('client orders', mko(cli, 'cli', 'x2', { cid: 'cli', status: 0, service: 'taxi', total: 5 }), true);
await t('admin account cannot register on a platform', boss.doc('private/boss').set({ role: 'client', client: { fn: 'A' } }), false);
await t('new account: only its own role profile', thief.doc('private/thief').set({ role: 'client', client: { fn: 'T' }, pro: { fn: 'T' } }), false);
// --- Speed Fleet : inscription exactement comme l'appli (sans données préparées) ---
{ const f2 = as('fl2'), f3 = as('fl3'), D = { fn: 'Mounes', ln: 'Wahbi', co: 'Wissam Delivery', ph: '0998159914', nv: 9 };
  await t('fleet signup writes role', f2.doc('private/fl2').set({ role: 'fleet' }, { merge: true }), true);
  await t('fleet form saves private', f2.doc('private/fl2').set({ role: 'fleet', fleet: D }, { merge: true }), true);
  await t('fleet form creates fleet', registerFleetPair(f2,'fl2',{ name: D.co, owner: 'Mounes Wahbi', phone: D.ph, nv: D.nv, status: 'pending', vehicles: [], at: 5 }), true);
  await t('fleet form saves private (no role yet)', f3.doc('private/fl3').set({ role: 'fleet', fleet: D }, { merge: true }), true);
  await t('fleet form creates fleet (no role yet)', registerFleetPair(f3,'fl3',{ name: D.co, owner: 'Mounes Wahbi', phone: D.ph, nv: D.nv, status: 'pending', vehicles: [], at: 5 }), true);
  await env.withSecurityRulesDisabled(c => c.firestore().doc('fleetaccounts/fl3').delete());
  await t('fleet registration: missing private account cannot be recreated alone', f3.doc('fleetaccounts/fl3').set({}), false);
  await t('fleet registration: missing private account cannot be recreated by replaying signup', registerFleetPair(f3,'fl3',newFleetFixture), false);
  await env.withSecurityRulesDisabled(c => c.firestore().doc('fleetaccounts/fl3').set({}));
  await t('fleet reads its own fleet doc', f2.doc('fleets/fl2').get(), true);
  await t('fleet watches its drivers', f2.collection('pros').where('fleet', '==', 'fl2').get(), true); }
// --- contrôle de sécurité : commandes, envoi, offres ---
await env.withSecurityRulesDisabled(async c => { const d = c.firestore();
  await d.doc('orders/s1').set({ cid: 'cli', status: 0, total: 5, service: 'taxi' });
  await d.doc('pros/newp').set({ name: 'New', status: 'pending' });
  await d.doc('offers/of1').set({ oid: 's1', cid: 'cli', pid: 'drv', price: 6 }); });
const np = as('newp');
await t('client cannot mark his order completed', cli.doc('orders/s1').update({ status: 3 }), false);
await t('client cannot assign a driver without an offer', cli.doc('orders/s1').update({ status: 1, pid: 'thief', total: 1 }), false);
await t('client cannot accept an offer at another price', cli.doc('orders/s1').update({ status: 1, pid: 'drv', total: 1, offer: 'of1' }), false);
await t('client accepts a real offer', cli.doc('orders/s1').update({ status: 1, pid: 'drv', pname: 'Karim', total: 6, offer: 'of1' }), true);
await env.withSecurityRulesDisabled(c => c.firestore().doc('orders/s2').set({ cid: 'cli', status: 0, total: 5, service: 'taxi' }));
await t('unapproved driver cannot read open orders', np.doc('orders/s2').get(), false);
await t('approved driver reads open orders', drv.doc('orders/s2').get(), true);
await t('unapproved driver cannot self-dispatch', np.doc('orders/s2').update({ disp: { pid: 'newp', until: 9 } }), false);
await t('unapproved driver cannot make offers', np.doc('offers/of2').set({ oid: 's2', cid: 'cli', pid: 'newp', price: 3 }), false);
await t('approved driver makes an offer', drv.doc('offers/of3').set({ oid: 's2', cid: 'cli', pid: 'drv', price: 3 }), true);
await t('client cannot create an already-assigned order', mko(cli, 'cli', 's3', { cid: 'cli', status: 0, total: 5, pid: 'drv', service: 'taxi' }), false);
await t('client cannot skip restaurant acceptance', mko(cli, 'cli', 's4', { cid: 'cli', status: 0, total: 5, rid: 'res', rstatus: 'ready', service: 'food' }), false);
await t('client creates a normal order', mko(cli, 'cli', 's5', { cid: 'cli', status: 0, total: 5, service: 'taxi', createdAt: 1 }), true);
await t('unapproved driver cannot open a chat on an open order', np.doc('chats/s2_newp').set({ oid: 's2', cid: 'cli', pid: 'newp', at: 1 }), false);
await t('approved driver opens a chat on an open order', drv.doc('chats/s2_drv').set({ oid: 's2', cid: 'cli', pid: 'drv', at: 1 }), true);
await env.withSecurityRulesDisabled(c => c.firestore().doc('orders/s6').set({ cid: 'cli', pid: 'drv', status: 1, total: 5, service: 'taxi' }));
await t('client cannot cancel once a driver took the order', cli.doc('orders/s6').update({ status: -1 }), false);
await t('client cancels a waiting order', cli.doc('orders/s5').update({ status: -1 }), true);
await t('anyone signed in can signal rush hour', cli.doc('rush/now').set({ at: Date.now(), vil: 'shahba' }), true);
await t('rush signal must be recent', cli.doc('rush/now').set({ at: 1, vil: 'x' }), false);
await t('rush signal at most every 10 minutes', drv.doc('rush/now').set({ at: Date.now(), vil: 'qanawat' }), false);
// --- prix minimum, envoi des courses, étapes de mission (contrôle de sécurité) ---
await t('client cannot send a taxi price below the tariff', mko(cli, 'cli', 'p1', { cid: 'cli', status: 0, total: 0.2, service: 'taxi', km: 3 }), false);
await t('client cannot underpay a long taxi ride', mko(cli, 'cli', 'p2', { cid: 'cli', status: 0, total: 1, service: 'taxi', km: 20 }), false);
await t('client sends a correct taxi price', mko(cli, 'cli', 'p3', { cid: 'cli', status: 0, total: 2.1, service: 'taxi', km: 3 }), true);
await t('taxi with a 10 % tip accepted', mko(cli, 'cli', 'pt1', { cid: 'cli', status: 0, total: 2.31, tip: 0.21, service: 'taxi', km: 3 }), true);
await t('tip cannot hide an underpaid fare', mko(cli, 'cli', 'pt2', { cid: 'cli', status: 0, total: 2.1, tip: 0.4, service: 'taxi', km: 3 }), false);
await t('negative tip refused', mko(cli, 'cli', 'pt3', { cid: 'cli', status: 0, total: 2.1, tip: -1, service: 'taxi', km: 3 }), false);
await t('client cannot cut the delivery fee', mko(cli, 'cli', 'p4', { cid: 'cli', status: 0, service: 'food', rid: 'res', rstatus: 'new', sub: 4, fee: 0.05, total: 4.05, km: 2 }), false);
await t('food total must equal dishes + delivery', mko(cli, 'cli', 'p5', { cid: 'cli', status: 0, service: 'food', rid: 'res', rstatus: 'new', sub: 4, fee: 0.8, total: 1, km: 2 }), false);
await t('client sends a correct food order', mko(cli, 'cli', 'p6', { cid: 'cli', status: 0, service: 'food', rid: 'res', rstatus: 'new', sub: 4, fee: 0.8, total: 4.8, km: 2 }), true);
await env.withSecurityRulesDisabled(async c => { const d = c.firestore();
  await d.doc('pros/drv2').set({ name: 'D2', status: 'approved' });
  await d.doc('orders/q1').set({ cid: 'cli', status: 0, total: 5, service: 'taxi', disp: { pid: 'drv', until: Date.now() + 60000 } });
  await d.doc('orders/q2').set({ cid: 'cli', status: 0, total: 5, service: 'food', rid: 'res', rstatus: 'new', sub: 4, fee: 1 });
  await d.doc('orders/q3').set({ cid: 'cli', pid: 'drv', status: 1, total: 5, service: 'taxi' });
  await d.doc('orders/q4').set({ cid: 'cli', pid: 'drv', status: 1, total: 5, service: 'food', rid: 'res', rstatus: 'ready', sub: 4, fee: 1 }); });
const d2 = as('drv2');
await t('driver cannot steal an offer made to another driver', d2.doc('orders/q1').update({ disp: { pid: 'drv2', until: Date.now() + 60000 } }), false);
await t('stranger cannot cancel the dispatch of an order', d2.doc('orders/q1').update({ disp: null, tried: [] }), false);
await t('offered driver can decline', drv.doc('orders/q1').update({ disp: null, tried: ['drv'] }), true);
await t('driver takes a free order for himself', d2.doc('orders/q1').update({ disp: { pid: 'drv2', until: Date.now() + 60000 }, tried: ['drv'] }), true);
await t('driver cannot lock an order for hours', drv.doc('orders/s2').update({ disp: { pid: 'drv', until: Date.now() + 3600000 } }), false);
await t('driver cannot fake an admin offer', drv.doc('orders/s2').update({ disp: { pid: 'drv', until: Date.now() + 60000, adm: 1 } }), false);
await t('no dispatch before the restaurant accepts', drv.doc('orders/q2').update({ disp: { pid: 'drv', until: Date.now() + 60000 } }), false);
await t('driver cannot jump straight to delivered', drv.doc('orders/q3').update({ status: 3, doneAt: 1 }), false);
await t('driver advances one step', drv.doc('orders/q3').update({ status: 2 }), true);
await t('no pickup before the restaurant hands over', drv.doc('orders/q4').update({ status: 2 }), false);
// --- code de livraison ---
await env.withSecurityRulesDisabled(c => c.firestore().doc('orders/k1').set({ cid: 'cli', pid: 'drv', status: 2, total: 5, service: 'food', rid: 'sampleR', sub: 4, fee: 1 }));
await t('client stores the delivery code', cli.doc('dcodes/k1').set({ cid: 'cli', c: '4821' }), true);
await t('driver cannot read the delivery code', drv.doc('dcodes/k1').get(), false);
await t('client cannot change the code later', cli.doc('dcodes/k1').set({ cid: 'cli', c: '0000' }), false);
await t('driver cannot deliver without the code', drv.doc('orders/k1').update({ status: 3, doneAt: 1 }), false);
await t('driver cannot deliver with a wrong code', drv.doc('orders/k1').update({ status: 3, doneAt: 1, dc: '1111' }), false);
await t('driver delivers with the client code', drv.doc('orders/k1').update({ status: 3, doneAt: 1, dc: '4821' }), true);
await t('taxi trip ends without a code', drv.doc('orders/q3').update({ status: 3, doneAt: 1 }), true);
// --- QR de retrait au restaurant ---
await t('driver cannot mark picked without the QR', drv.doc('orders/q4').update({ rstatus: 'picked' }), false);
await t('restaurant stores the pick-up QR code', res.doc('hcodes/q4').set({ rid: 'res', c: '482915' }), true);
await t('driver cannot read the pick-up QR code', drv.doc('hcodes/q4').get(), false);
await t('other restaurant cannot create the QR', d2.doc('hcodes/q2').set({ rid: 'drv2', c: '111111' }), false);
await t('restaurant cannot change the QR later', res.doc('hcodes/q4').set({ rid: 'res', c: '000000' }), false);
await t('driver cannot use a wrong QR', drv.doc('orders/q4').update({ rstatus: 'picked', hc: '111111' }), false);
await t('driver scans the QR: picked', drv.doc('orders/q4').update({ rstatus: 'picked', hc: '482915' }), true);
await t('then pickup is allowed', drv.doc('orders/q4').update({ status: 2 }), true);
// --- appel de l'admin à un chauffeur hors ligne ---
await t('driver cannot write a call', drv.doc('calls/drv').set({ at: 1 }), false);
await t('boss sends a call to an offline driver', boss.doc('calls/drv').set({ at: 5 }), true);
await t('anyone can read one call (no personal data)', env.unauthenticatedContext().firestore().doc('calls/drv').get(), true);
await t('nobody can list calls', thief.collection('calls').get(), false);
// --- le restaurant demande un livreur (commande téléphone / WhatsApp) ---
const so = { service: 'food', src: 'store', cid: 'res', rid: 'res', rname: 'Chez A', from: 'a', to: 'b', km: 4, sub: 5, fee: 1.1, total: 6.1, status: 0, rstatus: 'accepted', items: [] };
await t('approved restaurant requests a courier', res.doc('orders/st1').set(so), true);
await t('restaurant cannot underprice the delivery', res.doc('orders/st2').set({ ...so, fee: 0.1, total: 5.1 }), false);
await t('restaurant cannot request for another restaurant', res.doc('orders/st3').set({ ...so, rid: 'other' }), false);
await t('driver cannot create a store delivery', drv.doc('orders/st4').set({ ...so, cid: 'drv', rid: 'drv' }), false);
await t('restaurant stores the customer phone', res.doc('contacts/st1').set({ cid: 'res', cphone: '0999', rid: 'res' }), true);
// --- SOS ---
await t('client sends an SOS', cli.doc('sos/s1').set({ uid: 'cli', role: 'client', oid: '', no: '', lat: 1, lon: 2, at: 1, done: false }), true);
await t('nobody sends an SOS for someone else', cli.doc('sos/s2').set({ uid: 'drv', role: 'client', oid: '', no: '', lat: 1, lon: 2, at: 1, done: false }), false);
await t('driver cannot read another SOS', drv.doc('sos/s1').get(), false);
await t('boss marks the SOS handled', boss.doc('sos/s1').update({ done: true, by: 'boss' }), true);
await t('client cannot close his SOS himself', cli.doc('sos/s1').update({ done: false }), false);
// --- compte supprimé ---
await t('only the owner marks an account deleted', drv.doc('deleted/cli').set({ at: 1 }), false);
const gone = as('gone');
await t('owner marks an account deleted', boss.doc('deleted/gone').set({ at: 1, by: 'boss' }), true);
await t('deleted account cannot register again', gone.doc('private/gone').set({ role: 'client', client: { fn: 'x' } }), false);
await t('deleted person reads the deletion notice', gone.doc('deleted/gone').get(), true);
// --- le chauffeur note le client ---
await t('driver cannot rate before the end', drv.doc('orders/st1').update({ crate: 4 }), false);
// --- partage du trajet ---
await t('stranger cannot share someone else trip', thief.doc('shares/sh1').set({ cid: 'thief', oid: 'q4', pid: 'drv', pname: '', veh: 0, to: null, exp: Date.now() + 3600e3 }), false);
await t('nobody lists the shared trips', thief.collection('shares').get(), false);
// --- réclamations ---
await t('client opens a complaint', cli.doc('tickets/k1').set({ uid: 'cli', role: 'client', name: 'C', cat: 'order', oid: '', st: 'open', at: 1, upd: 1, msgs: [{ by: 'u', txt: 'help', at: 1 }] }), true);
await t('client cannot write as the team', cli.doc('tickets/k1').update({ msgs: [{ by: 'u', txt: 'help', at: 1 }, { by: 'a', txt: 'fake', at: 2 }], upd: 2, st: 'open' }), false);
await t('client adds a message', cli.doc('tickets/k1').update({ msgs: [{ by: 'u', txt: 'help', at: 1 }, { by: 'u', txt: 'more', at: 2 }], upd: 2, st: 'open' }), true);
await t('client cannot rewrite history', cli.doc('tickets/k1').update({ msgs: [{ by: 'u', txt: 'changed', at: 1 }, { by: 'u', txt: 'more', at: 2 }, { by: 'u', txt: 'x', at: 3 }], upd: 3, st: 'open' }), false);
await t('another user cannot read the complaint', drv.doc('tickets/k1').get(), false);
await t('team answers', boss.doc('tickets/k1').update({ msgs: [{ by: 'u', txt: 'help', at: 1 }, { by: 'u', txt: 'more', at: 2 }, { by: 'a', txt: 'ok', at: 3 }], st: 'answered', upd: 3 }), true);
// --- codes promo ---
await t('team creates a promo code', boss.doc('coupons/WELCOME').set({ on: true, pct: 50, max: 1, min: 0, svc: 'all', until: Date.now() + 864e5, at: 1 }), true);
await t('client cannot create a promo code', cli.doc('coupons/FREE').set({ on: true, pct: 100, max: 99, until: Date.now() + 864e5 }), false);
const co = { cid: 'cli', cname: 'C', service: 'taxi', status: 0, km: 2, total: 0.7, cpn: 'WELCOME', cdisc: 1, tried: [] };
await t('coupon order without the usage record refused', mko(cli, 'cli', 'cp0', co), false);
{ const T = lo(), bt = cli.batch(); bt.set(cli.doc('orders/cp1'), { ...co, createdAt: T }); bt.set(cli.doc('private/cli'), { lastOrd: T }, { merge: true }); bt.set(cli.doc('cpnuse/WELCOME_cli'), { uid: 'cli', c: 'WELCOME', oid: 'cp1', at: 1 }); await t('client orders with a promo code', bt.commit(), true); }
{ const T = lo(), bt = cli.batch(); bt.set(cli.doc('orders/cp2'), { ...co, createdAt: T }); bt.set(cli.doc('private/cli'), { lastOrd: T }, { merge: true }); bt.set(cli.doc('cpnuse/WELCOME_cli'), { uid: 'cli', c: 'WELCOME', oid: 'cp2', at: 2 }, { merge: true }); await t('promo code used only once', bt.commit(), false); }
{ const T = lo(), bt = cli.batch(); bt.set(cli.doc('orders/cp3'), { ...co, cdisc: 5, total: -3.3, createdAt: T }); bt.set(cli.doc('private/cli'), { lastOrd: T }, { merge: true }); bt.set(cli.doc('cpnuse/WELCOME_x'), { uid: 'cli', c: 'WELCOME', oid: 'cp3', at: 2 }); await t('discount above the coupon maximum refused', bt.commit(), false); }
// --- journal d'audit ---
await t('admin writes an audit entry', boss.doc('adminlog/l1').set({ by: 'boss', em: '', act: 'put', c: 'orders', id: 'q1', v: '{}', at: 1 }), true);
await t('admin cannot forge another author', boss.doc('adminlog/l2').set({ by: 'drv', em: '', act: 'put', c: 'orders', id: 'q1', v: '{}', at: 1 }), false);
await t('nobody edits the audit log', boss.doc('adminlog/l1').update({ v: 'x' }), false);
await t('nobody deletes the audit log', boss.doc('adminlog/l1').delete(), false);
await t('driver cannot write the audit log', drv.doc('adminlog/l3').set({ by: 'drv', em: '', act: 'put', c: 'x', id: 'y', v: '', at: 1 }), false);
await t('driver cannot read the audit log', drv.doc('adminlog/l1').get(), false);
// --- demande habituelle par heure ---
await t('order adds 1 to its hour (first)', cli.doc('demand/h13').set({ n: 1 }), true);
await t('order adds 1 to its hour', cli.doc('demand/h13').set({ n: 2 }), true);
await t('new hour starts at 1', drv.doc('demand/h7').set({ n: 1 }), true);
await t('cannot jump the counter', cli.doc('demand/h13').set({ n: 50 }), false);
// numéros de commande : 100 compteurs répartis, chacun n'avance que d'un cran
await t('order number shard: first use starts at 0', cli.doc('counters/o42').set({ n: 0 }), true);
await t('order number shard: +1', cli.doc('counters/o42').update({ n: 1 }), true);
await t('order number shard: cannot jump', cli.doc('counters/o42').update({ n: 7 }), false);
await t('order number shard: only o00 … o99', cli.doc('counters/x1').set({ n: 0 }), false);
await t('order number shard: no extra field', cli.doc('counters/o43').set({ n: 0, x: 1 }), false);
await t('order number shard: an anonymous visitor cannot read', env.unauthenticatedContext().firestore().doc('counters/o42').get(), false);
await t('no other fields', cli.doc('demand/h13').set({ n: 3, x: 1 }), false);
await t('no other docs', cli.doc('demand/z').set({ n: 1 }), false);
await t('anyone can read demand', drv.doc('demand/h13').get(), true);
await env.withSecurityRulesDisabled(c => c.firestore().doc('orders/s7').set({ cid: 'cli', pid: 'drv', status: 3, total: 5, service: 'taxi', fleet: 'fl' }));
await t('client reviews a completed order', cli.doc('reviews/s7').set({ oid: 's7', cid: 'cli', pid: 'drv', pname: 'K', fleet: 'fl', stars: 4, txt: 'ok', at: 1 }), true);
await t('driver cannot read comments about him', drv.doc('reviews/s7').get(), false);
await t('fleet owner reads comments on his driver', fl.doc('reviews/s7').get(), true);
await t('admin reads comments', boss.doc('reviews/s7').get(), true);
await t('user cannot delete own private file', drv.doc('private/drv').delete(), false);
await t('approved driver cannot replace ID photo', drv.doc('ids/drv/photos/id').set({ img: 'data:image/png;base64,AA' }), false);
await t('new client account ok', thief.doc('private/thief').set({ role: 'client', client: { fn: 'T' } }), true);
await t('restaurant cannot rename itself', res.doc('restos/res').update({ name: 'Autre' }), false);
await t('restaurant cannot set its own commission', res.doc('restos/res').update({ comm: 1 }), false);
await t('restaurant can still edit other fields', res.doc('restos/res').update({ desc: 'ok' }), true);
await t('admin can set a restaurant commission', boss.doc('restos/res').update({ comm: 12 }), true);
await t('admin changes driver phone', boss.doc('private/drv').update({ 'pro.ph': '0999' }), true);
await t('driver sends a change request', drv.doc('chreq/drv').set({ uid: 'drv', role: 'pro', msg: 'nouveau numéro', name: 'Karim A', phone: '0944', at: 8, done: false }), true);

// --- taxi à plusieurs arrêts, attente, changement de destination ---
await t('driver cannot finish before the stops are done', drv.doc('orders/ms1').update({ status: 3, doneAt: 9 }), false);
await t('driver starts waiting at a stop', drv.doc('orders/ms1').update({ wa: Date.now() }), true);
await t('driver cannot skip two stops at once', drv.doc('orders/ms1').update({ si: 2 }), false);
await t('driver leaves the stop and logs the wait', drv.doc('orders/ms1').update({ si: 1, wa: null, wl: [{ i: 0, m: 8 }], wmin: 5 }), true);
await t('waiting fee above the admin rate refused', drv.doc('orders/ms1').update({ status: 3, doneAt: 9, wfee: 1, total: 6 }), false);
await t('waiting fee cannot be added without raising the total correctly', drv.doc('orders/ms1').update({ status: 3, doneAt: 9, wfee: 0.25, total: 9 }), false);
await t('driver finishes with the waiting fee', drv.doc('orders/ms1').update({ status: 3, doneAt: 9, wfee: 0.25, total: 5.25 }), true);
await t('no waiting fee on a ride paid by wallet', drv.doc('orders/ms2').update({ status: 3, doneAt: 9, wfee: 0.1, total: 5.1, wmin: 2 }), false);
await t('client cannot change destination to a price below the tariff', cli.doc('orders/ms3').update({ to: 'b', km: 40, total: 3, dchg: 1, dchgAt: 1 }), false);
await t('client changes destination accepting the new price', cli.doc('orders/ms3').update({ to: 'b', km: 10, total: 4.5, dchg: 1, dchgAt: 1 }), true);
await t('driver cannot change the destination', drv.doc('orders/ms3').update({ to: 'c', dchg: 2 }), false);

// --- branches et employés de restaurant ---
{ const stfu = as('stf');
  await t('restaurant keeps up to 5 branches', res.doc('restos/res').update({ branches: [1, 2, 3, 4, 5].map(i => ({ id: 'b' + i, at: 'shahba', ph: '', on: true })) }), true);
  await t('restaurant cannot add a 6th branch', res.doc('restos/res').update({ branches: [1, 2, 3, 4, 5, 6].map(i => ({ id: 'b' + i, at: 'shahba' })) }), false);
  await t('restaurant creates a staff invitation', res.doc('sinv/CODE1234').set({ rid: 'res', name: 'Ali', perms: ['orders'], used: false, at: 1, until: Date.now() + 86400000 }), true);
  await t('nobody else can invite staff for the restaurant', thief.doc('sinv/CODE9999').set({ rid: 'res', name: 'X', perms: ['orders', 'menu'], used: false, at: 1, until: Date.now() + 86400000 }), false);
  await t('staff cannot join with more rights than invited', (() => { const b = stfu.batch(); b.set(stfu.doc('private/stf'), { role: 'staff', staff: { rid: 'res' } }, { merge: true }); b.set(stfu.doc('staff/stf'), { rid: 'res', perms: ['orders', 'menu'], name: 'Ali', code: 'CODE1234', at: 1 }); b.set(stfu.doc('sinv/CODE1234'), { used: true, usedBy: 'stf', usedAt: 1 }, { merge: true }); return b.commit(); })(), false);
  await t('staff joins with the invitation code', (() => { const b = stfu.batch(); b.set(stfu.doc('private/stf'), { role: 'staff', staff: { rid: 'res' } }, { merge: true }); b.set(stfu.doc('staff/stf'), { rid: 'res', perms: ['orders'], name: 'Ali', code: 'CODE1234', at: 1 }); b.set(stfu.doc('sinv/CODE1234'), { used: true, usedBy: 'stf', usedAt: 1 }, { merge: true }); return b.commit(); })(), true);
  await t('a used code cannot be used again', (() => { const b = thief.batch(); b.set(thief.doc('staff/thief'), { rid: 'res', perms: ['orders'], name: 'T', code: 'CODE1234', at: 1 }); b.set(thief.doc('sinv/CODE1234'), { used: true, usedBy: 'thief', usedAt: 2 }, { merge: true }); return b.commit(); })(), false);
  await t('staff with "orders" reads the restaurant orders', stfu.collection('orders').where('rid', '==', 'res').get(), true);
  await t('staff with "orders" marks an order ready', stfu.doc('orders/o2').update({ rstatus: 'ready' }), true);
  await t('staff without "menu" cannot edit the restaurant', stfu.doc('restos/res').update({ desc: 'x' }), false);
  await t('staff cannot raise its own rights', stfu.doc('staff/stf').update({ perms: ['orders', 'menu', 'stats'] }), false);
  await t('owner gives the "menu" right', res.doc('staff/stf').update({ perms: ['orders', 'menu'] }), true);
  await t('staff with "menu" edits the menu', stfu.doc('restos/res').update({ desc: 'y' }), true);
  await t('staff cannot change the restaurant commission', stfu.doc('restos/res').update({ comm: 0 }), false);
  await t('owner removes the staff member', res.doc('staff/stf').delete(), true);
  await t('removed staff can no longer read orders', stfu.doc('orders/o2').get(), false);
}

// --- positions précises des chauffeurs (pos) et partage de course ---
await t('driver writes his precise position', drv.doc('pos/drv').set({ lat: 32.7, lon: 36.5, hd: 0, at: 1, on: true, veh: 0, fleet: '', vis: ['cli'] }), true);
await t('driver cannot write someone else position', drv.doc('pos/other').set({ lat: 1, lon: 1, at: 1 }), false);
await t('driver cannot add unknown fields to his position', drv.doc('pos/drv').set({ lat: 1, lon: 1, at: 1, note: 'x' }), false);
await t('client of the current ride reads the driver position', cli.doc('pos/drv').get(), true);
await t('another user cannot read the driver position', thief.doc('pos/drv').get(), false);
await t('another user cannot list driver positions', thief.collection('pos').get(), false);
await t('admin team reads driver positions', boss.collection('pos').get(), true);

// --- anti-abus : commandes en rafale ---
await t('order without the time stamp in the account refused', cli.doc('orders/rl0').set({ cid: 'cli', status: 0, service: 'taxi', total: 5, km: 1, createdAt: lo() }), false);
{ const T = lo(), b = cli.batch(); b.set(cli.doc('orders/rl1'), { cid: 'cli', status: 0, service: 'taxi', total: 5, km: 1, createdAt: T }); b.set(cli.doc('private/cli'), { lastOrd: T }, { merge: true }); await t('order with the time stamp accepted', b.commit(), true);
  const b2 = cli.batch(); b2.set(cli.doc('orders/rl2'), { cid: 'cli', status: 0, service: 'taxi', total: 5, km: 1, createdAt: T + 5000 }); b2.set(cli.doc('private/cli'), { lastOrd: T + 5000 }, { merge: true }); await t('second order 5 s later refused', b2.commit(), false); }
{ const b = cli.batch(); b.set(cli.doc('private/cli'), { lastOrd: Date.now() + 10 * 60e3 }, { merge: true }); await t('time stamp in the future refused', b.commit(), false); }

// --- rôles de l'équipe : auditeur en lecture seule, finance, espèces ---
await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('admins/aud').set({ role: 'staff', active: true, perms: { audit: true } }); await f.doc('admins/fin').set({ role: 'staff', active: true, perms: { finance: true } }); await f.doc('admins/mkt').set({ role: 'staff', active: true, perms: { marketing: true } }); });
{ const aud = as('aud'), fin = as('fin'), mkt = as('mkt');
  await t('auditor reads orders', aud.collection('orders').get(), true);
  await t('auditor reads wallets', aud.doc('wallets/cli').get(), true);
  await t('auditor cannot change an order', aud.doc('orders/o1').update({ status: -1 }), false);
  await t('auditor cannot change a wallet', aud.doc('wallets/cli').set({ bal: 999999, op: 'adm', ref: 'x', at: 1 }), false);
  await t('finance records a cash settlement', fin.doc('cashset/c1').set({ who: 'drv', kind: 'd', amt: 12.5, exp: 12.5, ref: 'r', by: 'fin', at: 1 }), true);
  await t('cash settlements cannot be edited', fin.doc('cashset/c1').update({ amt: 1 }), false);
  await t('cash settlements cannot be deleted', fin.doc('cashset/c1').delete(), false);
  await t('driver sees his own settlements', drv.doc('cashset/c1').get(), true);
  await t('driver cannot record a settlement', drv.doc('cashset/c2').set({ who: 'drv', kind: 'd', amt: 99, by: 'drv', at: 1 }), false);
  await t('finance sets the cash limit', fin.doc('config/cash').set({ cashMax: 50 }), true);
  await t('finance cannot change the tariffs', fin.doc('config/tarifs').set({ tb: 0.1 }, { merge: true }), false);
  await t('marketing creates a coupon', mkt.doc('coupons/MKT10').set({ on: true, pct: 10, max: 1, until: 9e12 }), true);
  await t('marketing cannot read wallets', mkt.doc('wallets/cli').get(), false);
  // remboursements, contre-écritures, soldes : seulement par des opérations prouvées
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('orders/pw1').set({ cid: 'cli', pid: 'drv', status: 3, total: 5, service: 'taxi', paid: 'wallet' }); await f.doc('wallets/cli').set({ bal: 1000, op: 'x', ref: 'x', at: 1 }); });
  const refund = (amtc, bal) => { const b = fin.batch(); b.set(fin.doc('ledger/rf_pw1'), { kind: 'refund', oid: 'pw1', uid: 'cli', amt: amtc / 100, amtc, by: 'fin', at: 1 }); b.set(fin.doc('wallets/cli'), { bal, op: 'refund', ref: 'rf_pw1', at: 1 }); return b.commit(); };
  await t('finance cannot set a balance freely', fin.doc('wallets/cli').set({ bal: 999999, op: 'adm', ref: 'nothing', at: 1 }), false);
  await t('refund above the order price refused', refund(900, 1900), false);
  await t('refund with a wrong balance refused', refund(300, 2000), false);
  await t('finance refunds a wallet-paid order', refund(300, 1300), true);
  await t('second refund of the same order refused', refund(100, 1400), false);
  await t('ledger entry cannot be edited', fin.doc('ledger/rf_pw1').update({ amtc: 9 }), false);
  await t('ledger entry cannot be deleted', fin.doc('ledger/rf_pw1').delete(), false);
  const rev = (amtc, bal) => { const b = fin.batch(); b.set(fin.doc('ledger/rv_rf_pw1'), { kind: 'rev', orig: 'rf_pw1', uid: 'cli', amtc, amt: amtc / 100, why: 'erreur de saisie', by: 'fin', at: 2 }); b.set(fin.doc('wallets/cli'), { bal, op: 'rev', ref: 'rv_rf_pw1', at: 2 }); return b.commit(); };
  await t('reversal must be the exact opposite', rev(-100, 1200), false);
  await t('finance reverses the refund', rev(-300, 1000), true);
  await t('a reversal cannot be done twice', rev(-300, 700), false);
  await t('cash settlement reversal ok', fin.doc('cashset/rv_c1').set({ orig: 'c1', who: 'drv', kind: 'd', amt: -12.5, why: 'double saisie', by: 'fin', at: 3 }), true);
  await t('cash settlement reversal twice refused', fin.doc('cashset/rv_c1').set({ orig: 'c1', who: 'drv', kind: 'd', amt: -12.5, why: 'encore', by: 'fin', at: 4 }), false);
  await t('negative settlement without original refused', fin.doc('cashset/c9').set({ who: 'drv', kind: 'd', amt: -50, by: 'fin', at: 5 }), false);
  await t('payment trace cannot be deleted by finance', fin.doc('tx/whatever').delete(), false);
  await t('staff cannot give himself more rights', fin.doc('admins/fin').set({ role: 'owner', perms: { finance: true, orders: true } }, { merge: true }), false);
  await t('staff cannot create a new admin', fin.doc('admins/newbie').set({ role: 'owner', active: true }), false);
}

// --- opérations simultanées ---
{ await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('pros/drv2').set({ name: 'D2', status: 'approved', online: true }); await f.doc('private/drv2').set({ role: 'pro', pro: { fn: 'D2' } });
    await f.doc('orders/cc1').set({ cid: 'cli', status: 0, total: 5, service: 'taxi', disp: { pid: 'drv', until: Date.now() + 60000 } });
    await f.doc('orders/pw2').set({ cid: 'cli', pid: 'drv', status: 3, total: 5, service: 'taxi', paid: 'wallet' }); await f.doc('orders/pw3').set({ cid: 'cli', pid: 'drv', status: 3, total: 5, service: 'taxi', paid: 'wallet' });
    await f.doc('wallets/cli').set({ bal: 5000, op: 'x', ref: 'x', at: 1 }); });
  const fin = as('fin'), drv2 = as('drv2'), take = db => db.doc('orders/cc1').update({ status: 1, pid: db === drv ? 'drv' : 'drv2', pname: 'x' });
  const r = await Promise.allSettled([take(drv), take(drv2)]);
  await t('two drivers accept the same order: only the offered driver wins', Promise.resolve(r.filter(x => x.status === 'fulfilled').length === 1 && r[0].status === 'fulfilled' ? 1 : Promise.reject(new Error('both or none'))), true);
  await t('a second driver cannot take an already taken order', drv2.doc('orders/cc1').update({ status: 1, pid: 'drv2', pname: 'y' }), false);
  // deux remboursements calculés sur le même solde de départ : le second est refusé (solde périmé)
  const rf = (oid, amtc) => { const b = fin.batch(); b.set(fin.doc('ledger/rf_' + oid), { kind: 'refund', oid, uid: 'cli', amt: amtc / 100, amtc, by: 'fin', at: 1 }); b.set(fin.doc('wallets/cli'), { bal: 5000 + amtc, op: 'refund', ref: 'rf_' + oid, at: 1 }); return b.commit(); };
  const rr = await Promise.allSettled([rf('pw2', 100), rf('pw3', 200)]);
  await t('simultaneous balance changes: only one is applied', Promise.resolve(rr.filter(x => x.status === 'fulfilled').length === 1 ? 1 : Promise.reject(new Error(rr.map(x => x.status).join(',')))), true);
  // double saisie d'un versement : même identifiant séquentiel → refusée
  await t('cash settlement recorded once', fin.doc('cashset/cs_drv_7').set({ who: 'drv', kind: 'd', amt: 10, by: 'fin', at: 1 }), true);
  await t('double entry of the same settlement refused', fin.doc('cashset/cs_drv_7').set({ who: 'drv', kind: 'd', amt: 10, by: 'fin', at: 2 }), false);
}

// --- employés de flotte ---
{ await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('fleets/fo').set({ name: 'F', status: 'approved', vehicles: [] }); await f.doc('private/fo').set({ role: 'fleet', fleet: { co: 'F' } });
    await f.doc('pros/fd').set({ name: 'FD', status: 'approved', fleet: 'fo' }); await f.doc('pos/fd').set({ lat: 1, lon: 1, at: 1, on: true, fleet: 'fo' }); await f.doc('private/fs').set({ role: 'fleet' }); });
  const fo = as('fo'), fs = as('fs'), fx = as('fx');
  await t('fleet owner creates an employee invitation', fo.doc('fsinv/FLT12345').set({ fleet: 'fo', name: 'Sami', perms: ['drivers'], used: false, at: 1, until: Date.now() + 86400000 }), true);
  await t('another account cannot invite for the fleet', fx.doc('fsinv/FLT99999').set({ fleet: 'fo', name: 'X', perms: ['accounts'], used: false, at: 1, until: Date.now() + 86400000 }), false);
  const join = (db, u, perms) => { const b = db.batch(); b.set(db.doc('private/' + u), { role: 'fstaff', fstaff: { fleet: 'fo' } }, { merge: true }); b.set(db.doc('fstaff/' + u), { fleet: 'fo', perms, name: 'Sami', code: 'FLT12345', at: 1 }); b.set(db.doc('fsinv/FLT12345'), { used: true, usedBy: u, usedAt: 1 }, { merge: true }); return b.commit(); };
  await t('fleet employee cannot join with more rights than invited', join(fs, 'fs', ['drivers', 'accounts']), false);
  await t('fleet employee joins with the code', join(fs, 'fs', ['drivers']), true);
  await t('a used fleet code cannot be reused', join(fx, 'fx', ['drivers']), false);
  // A legacy invitation may already contain usedBy while still unused.
  // Such a document must never authorize a standalone staff creation or replay.
  {
    const uid = 'fixture-fleet-legacy-invite', code = 'FLTLEG01', legacy = as(uid);
    const dirty = { fleet:'fo', name:'Fixture', perms:['accounts'], used:false, usedBy:uid, at:1, until:Date.now()+86400000 };
    const staff = { fleet:'fo', perms:['accounts'], name:'Fixture', code, at:1 };
    await t('fleet invitation cannot prefill the consuming identity', fo.doc('fsinv/FLTLEG02').set(dirty), false);
    await t('fleet invitation cannot prefill consumption date', fo.doc('fsinv/FLTLEG03').set({fleet:'fo',name:'Fixture',perms:['accounts'],used:false,usedAt:1,at:1,until:Date.now()+86400000}), false);
    await env.withSecurityRulesDisabled(async c => {
      const db=c.firestore();
      await db.doc('fsinv/'+code).set(dirty);
      await db.doc('private/'+uid).set({role:'fleet'});
    });
    try {
      await t('legacy fleet invitation must be consumed atomically', legacy.doc('fstaff/'+uid).set(staff), false);
      const b=legacy.batch();
      b.set(legacy.doc('private/'+uid),{role:'fstaff',fstaff:{fleet:'fo'}},{merge:true});
      b.set(legacy.doc('fstaff/'+uid),staff);
      b.set(legacy.doc('fsinv/'+code),{used:true,usedBy:uid,usedAt:1},{merge:true});
      await t('legacy fleet invitation remains usable in proper atomic join',b.commit(),true);
      await t('owner revokes legacy invite employee',fo.doc('fstaff/'+uid).delete(),true);
      await t('revoked employee cannot recreate membership from consumed legacy invitation',legacy.doc('fstaff/'+uid).set(staff),false);
    } finally {
      await env.withSecurityRulesDisabled(async c=>{
        const db=c.firestore();
        await db.doc('fstaff/'+uid).delete();
        await db.doc('private/'+uid).delete();
        await db.doc('fsinv/'+code).delete();
      });
    }
  }
  await t('fleet employee cannot raise his own rights', fs.doc('fstaff/fs').update({ perms: ['drivers', 'accounts', 'map'] }), false);
  await t('fleet employee reads the fleet', fs.doc('fleets/fo').get(), true);
  await t('fleet employee (drivers) assigns a vehicle', fs.doc('pros/fd').update({ fleetVeh: 'v1' }), true);
  await t('fleet employee cannot remove a driver from the fleet', fs.doc('pros/fd').update({ fleet: '' }), false);
  await t('fleet employee without « map » cannot read positions', fs.doc('pos/fd').get(), false);
  await t('fleet employee without « accounts » cannot change shares', fs.doc('fleets/fo').update({ share: 50 }), false);
  await t('fleet employee cannot rename or approve the fleet', fs.doc('fleets/fo').update({ status: 'approved', name: 'Y' }), false);
  await t('owner gives the « map » right', fo.doc('fstaff/fs').update({ perms: ['drivers', 'map'] }), true);
  await t('fleet employee with « map » reads positions', fs.doc('pos/fd').get(), true);
  await t('activity log entry by the employee', fs.doc('fleetlog/000000000000001_abcd').set({ fleet: 'fo', by: 'fs', bn: 'Sami', a: 'veh-set', d: 'FD → v1', at: Date.now() }), true);
  await t('activity log cannot be forged for another person', fs.doc('fleetlog/000000000000002_abcd').set({ fleet: 'fo', by: 'fo', a: 'x', d: '', at: Date.now() }), false);
  await t('activity log cannot be changed', fo.doc('fleetlog/000000000000001_abcd').update({ d: 'rien' }), false);
  await t('activity log cannot be deleted', fo.doc('fleetlog/000000000000001_abcd').delete(), false);
  await t('owner reads the activity log', fo.collection('fleetlog').where('fleet', '==', 'fo').get(), true);
  await t('employee cannot read the activity log', fs.collection('fleetlog').where('fleet', '==', 'fo').get(), false);
  await t('outsider cannot write in the fleet log', fx.doc('fleetlog/000000000000003_abcd').set({ fleet: 'fo', by: 'fx', a: 'x', d: '', at: Date.now() }), false);
  await env.withSecurityRulesDisabled(async c => { const db = c.firestore(); await db.doc('orders/fo-deleted-test').set({ cid:'cli', pid:'fd', fleet:'fo', status:3, total:5, service:'taxi' }); await db.doc('fleets/fo').delete(); });
  await t('deleted fleet staff cannot read old orders', fs.doc('orders/fo-deleted-test').get(), false);
  await t('deleted fleet staff cannot read driver position', fs.doc('pos/fd').get(), false);
  await t('deleted fleet staff cannot assign vehicle', fs.doc('pros/fd').update({ fleetVeh:'v2' }), false);
  await t('deleted fleet staff cannot create log', fs.doc('fleetlog/fo-deleted-test').set({fleet:'fo', by:'fs', bn:'Sami', a:'veh-set', d:'test', at:Date.now()}), false);
  await env.withSecurityRulesDisabled(c => c.firestore().doc('fleets/fo').set({name:'F', status:'approved', vehicles:[]}));
}

// --- retrait définitif d'une flotte : marqueur atomique et historique conservé ---
{
  const uid = 'retired-fleet', staff = as('retired-staff'), owner = as(uid);
  const oldOrder = { cid:'cli', pid:'retired-driver', fleet:uid, status:3, total:5, service:'taxi' };
  const oldFinance = { share: 25, exp: [{ amt: 42 }] };
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    await db.doc('fleets/'+uid).set({name:'Test', status:'approved', vehicles:[]});
    await db.doc('private/'+uid).set({role:'fleet'});
    await db.doc('fstaff/retired-staff').set({fleet:uid, perms:['drivers','map','accounts','vehicles']});
    await db.doc('fleetaccounts/'+uid).set(oldFinance);
    await db.doc('orders/retired-order').set(oldOrder);
  });
  const retire = db => { const b = db.batch(); b.set(db.doc('deleted/'+uid), {at:1, by:'boss', fleetRetired:true}, {merge:true}); b.delete(db.doc('fleets/'+uid)); return b.commit(); };
  await t('fleet retirement: staff has legitimate accounting access before deletion', staff.doc('fleetaccounts/'+uid).get(), true);
  await t('fleet retirement: owner cannot delete directly', owner.doc('fleets/'+uid).delete(), false);
  await t('fleet retirement: admin cannot delete without permanent marker', boss.doc('fleets/'+uid).delete(), false);
  await t('fleet retirement: employee cannot retire fleet', retire(staff), false);
  await t('fleet retirement: Speed owner atomically retires fleet', retire(boss), true);
  await t('fleet retirement: owner cannot erase marker', boss.doc('deleted/'+uid).delete(), false);
  await t('fleet retirement: owner cannot clear marker by overwrite', boss.doc('deleted/'+uid).set({at:2, by:'boss'}), false);
  await t('fleet retirement: old staff cannot read accounting', staff.doc('fleetaccounts/'+uid).get(), false);
  await t('fleet retirement: old staff cannot read historical order', staff.doc('orders/retired-order').get(), false);
  await t('fleet retirement: same UID cannot recreate fleet', owner.doc('fleets/'+uid).set({name:'Test again',status:'pending'}), false);
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    t2('fleet retirement: originals preserved exactly', isDeepStrictEqual((await db.doc('fleetaccounts/'+uid).get()).data(), oldFinance) && isDeepStrictEqual((await db.doc('orders/retired-order').get()).data(), oldOrder));
    await db.doc('fleets/'+uid).set({name:'Synthetic accidental restore',status:'approved'});
  });
  await t('fleet retirement: accidental privileged restore cannot revive old staff', staff.doc('fleets/'+uid).get(), false);
  await t('fleet retirement: accidental privileged restore cannot revive old accounting access', staff.doc('fleetaccounts/'+uid).get(), false);
  await t('fleet retirement: accidental privileged restore cannot revive old order access', staff.doc('orders/retired-order').get(), false);
  await env.withSecurityRulesDisabled(c => c.firestore().doc('fleets/'+uid).delete());
}
// --- projection opérationnelle Fleet : accès conditionnel sur émulateur seulement ---
{
  const fid='ops-fixture', other='ops-other', oid='ops-order', oid2='ops-other-order';
  const owner=as(fid), acc=as('ops-acc'), dr=as('ops-dr'), map=as('ops-map'),
    veh=as('ops-veh'), out=as('ops-out'), boss=as('boss');
  const op={id:oid,fleet:fid,pid:'ops-driver',status:1,service:'taxi',from:'soueida-centre',createdAt:10};
  const get=(db,id=oid)=>db.doc('fleetorderops/'+id).get();
  const query=(db,fleet=fid)=>db.collection('fleetorderops').where('fleet','==',fleet).get();
  const setMarker=(path,value)=>env.withSecurityRulesDisabled(c=>c.firestore().doc('fleetPrivacy/'+path).set(value));
  await env.withSecurityRulesDisabled(async c=>{
    const db=c.firestore();
    await db.doc('fleetPrivacy/state').delete();
    await db.doc('fleetPrivacy/orderops').delete();
    await db.doc('fleets/'+fid).set({status:'approved'});
    await db.doc('fleets/'+other).set({status:'approved'});
    for(const [u,f,p] of [['ops-acc',fid,'accounts'],['ops-dr',fid,'drivers'],['ops-map',fid,'map'],['ops-veh',fid,'vehicles'],['ops-out',other,'accounts']])
      await db.doc('fstaff/'+u).set({fleet:f,perms:[p]});
    await db.doc('orders/'+oid).set({fleet:fid,pid:'ops-driver',cid:'ops-customer',rid:'ops-restaurant',status:1,service:'taxi',from:'soueida-centre',createdAt:10,total:99,fee:8});
    await db.doc('fleetorderops/'+oid).set(op);
    await db.doc('fleetorderops/'+oid2).set({...op,id:oid2,fleet:other});
  });
  const rawOrder=db=>db.doc('orders/'+oid).get();
  const rawQuery=db=>db.collection('orders').where('fleet','==',fid).get();
  // The financial source never becomes readable by an operational role, even
  // before projection activation or after rollback of the operational marker.
  for(const [label,db,allowed] of [['owner',owner,true],['accounts',acc,true],['drivers',dr,false],['map',map,false],['vehicles',veh,false],['other fleet',out,false]]){
    await t('fleet financial order before gates: '+label+' direct',rawOrder(db),allowed);
    await t('fleet financial order before gates: '+label+' query',rawQuery(db),allowed);
  }
  for(const [label,uid] of [['driver','ops-driver'],['customer','ops-customer'],['restaurant','ops-restaurant']])
    await t('fleet financial order: independent participant access '+label,rawOrder(as(uid)),true);
  await t('fleet order ops: absent gates deny direct read',get(dr),false);
  await t('fleet order ops: absent gates deny filtered query',query(dr),false);
  await setMarker('state',{complete:true});
  await t('fleet order ops: accounting migration alone never enables projections',get(dr),false);
  await t('fleet order ops: even owner cannot set projection gate',owner.doc('fleetPrivacy/orderops').set({complete:true,schema:1}),false);
  await t('fleet order ops: even Speed owner cannot set projection gate',boss.doc('fleetPrivacy/orderops').set({complete:true,schema:1}),false);
  await setMarker('orderops',{complete:true,schema:2});
  await t('fleet order ops: unknown schema stays closed',get(dr),false);
  await setMarker('orderops',{complete:true,schema:1});
  for(const [label,db] of [['owner',owner],['accounts',acc],['drivers',dr],['map',map],['vehicles',veh]]){
    await t('fleet order ops: '+label+' direct read',get(db),true);
    await t('fleet order ops: '+label+' filtered query',query(db),true);
  }
  await t('fleet financial order: activation does not expose source',rawOrder(dr),false);
  await t('fleet financial order: accounts query still available after activation',rawQuery(acc),true);
  await t('fleet order ops: other fleet denied direct read',get(out),false);
  await t('fleet order ops: other fleet denied query',query(out),false);
  await t('fleet order ops: member cannot read second fleet',get(dr,oid2),false);
  await t('fleet order ops: unfiltered collection denied',dr.collection('fleetorderops').get(),false);
  await t('fleet order ops: owner cannot create projection',owner.doc('fleetorderops/new-fixture').set(op),false);
  await t('fleet order ops: accounts cannot add finances',acc.doc('fleetorderops/'+oid).update({total:99}),false);
  await t('fleet order ops: drivers cannot change assignment',dr.doc('fleetorderops/'+oid).update({fleet:other}),false);
  await t('fleet order ops: Speed owner client cannot write projection',boss.doc('fleetorderops/'+oid).update({status:2}),false);
  await t('fleet order ops: owner cannot delete projection',owner.doc('fleetorderops/'+oid).delete(),false);
  const projected=(await get(dr)).data();
  t2('fleet order ops: projection returns only staged operational fields',isDeepStrictEqual(projected,op)&&!('total' in projected)&&!('fee' in projected));
  await t('fleet order ops: accounts downgrade to drivers',owner.doc('fstaff/ops-acc').update({perms:['drivers']}),true);
  await t('fleet order ops: legitimate operational read survives downgrade',query(acc),true);
  await t('fleet financial order: downgrade denies direct source read',rawOrder(acc),false);
  await t('fleet financial order: downgrade denies source query',rawQuery(acc),false);
  await t('fleet order ops: owner revokes membership',owner.doc('fstaff/ops-acc').delete(),true);
  await t('fleet order ops: revoked employee denied direct read',get(acc),false);
  await t('fleet order ops: revoked employee denied query',query(acc),false);
  await t('fleet financial order: revoked employee denied source read',rawOrder(acc),false);
  await setMarker('orderops',{complete:false,schema:1});
  await t('fleet order ops: closing gate denies existing members',get(dr),false);
  await t('fleet order ops: closing gate denies filtered query',query(dr),false);
  await t('fleet financial order: closing gate never reopens source',rawOrder(dr),false);
  await t('fleet financial order: closing gate never reopens source query',rawQuery(dr),false);
  await t('fleet financial order: owner remains authorized after closing gate',rawQuery(owner),true);
  await env.withSecurityRulesDisabled(async c=>{
    const db=c.firestore();
    t2('fleet order ops: financial source never changed',(await db.doc('orders/'+oid).get()).data().total===99&&(await db.doc('orders/'+oid).get()).data().fee===8);
    await db.doc('fleetPrivacy/orderops').delete();
    await db.doc('fleetPrivacy/state').delete();
    for(const p of ['fleetorderops/'+oid,'fleetorderops/'+oid2,'orders/'+oid,'fleets/'+fid,'fleets/'+other,'fstaff/ops-dr','fstaff/ops-map','fstaff/ops-veh','fstaff/ops-out'])
      await db.doc(p).delete();
  });
}
// --- confidentialité du document financier Fleet : données entièrement fictives ---
{
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    await db.doc('fleets/fp-owner').set({ name: 'F Privacy', status: 'approved', vehicles: [], exp: [{ amt: 42 }], share: 0, shares: {}, hmax: 8, contracts: { d: { t: 'sal', v: 900 } } });
    await db.doc('fleets/fp-other').set({ name: 'Other', status: 'approved', vehicles: [] });
    for (const [u, fleet, perms] of [['fp-dr', 'fp-owner', ['drivers']], ['fp-map', 'fp-owner', ['map']], ['fp-veh', 'fp-owner', ['vehicles']], ['fp-acc', 'fp-owner', ['accounts']], ['fp-out', 'fp-other', ['accounts']]]) {
      await db.doc('fstaff/' + u).set({ fleet, perms });
    }
    await db.doc('admins/fp-admin-dr').set({ role: 'staff', active: true, perms: { drivers: true } });
    await db.doc('admins/fp-auditor').set({ role: 'staff', active: true, perms: { audit: true } });
    await db.doc('admins/fp-fin-only').set({ role: 'staff', active: true, perms: { finance: true } });
  });
  const owner = as('fp-owner'), acc = as('fp-acc'), dr = as('fp-dr'), map = as('fp-map'), veh = as('fp-veh'), out = as('fp-out'), adm = as('fp-admin-dr');
  const publicDoc = d => d.doc('fleets/fp-owner'), privateDoc = d => d.doc('fleetaccounts/fp-owner');
  for (const d of [dr, map, veh, out, adm]) await t('fleet privacy: legacy financial document denied', publicDoc(d).get(), false);
  await t('fleet privacy: owner can read legacy', publicDoc(owner).get(), true);
  await t('fleet privacy: accounts can read legacy', publicDoc(acc).get(), true);
  await t('fleet privacy: old client cannot change legacy share', publicDoc(owner).update({ share: 20 }), false);
  await t('fleet privacy: cannot create split finance while legacy remains', privateDoc(acc).set({ share: 20 }), false);
  await t('fleet privacy: drivers admin cannot list before migration', adm.collection('fleets').get(), false);
  await t('fleet privacy: no client can mark migration complete', owner.doc('fleetPrivacy/state').set({ complete: true }), false);
  // Prototype de migration : uniquement dans l'émulateur explicitement initialisé en début de fichier.
  // Aucun export, aucune connexion à la production, aucun changement de soldes.
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore(), keys = ['exp', 'share', 'shares', 'hmax', 'contracts'];
    const split = (id, interrupt = false) => db.runTransaction(async tx => {
      const pub = db.doc('fleets/' + id), priv = db.doc('fleetaccounts/' + id);
      const a = await tx.get(pub), b = await tx.get(priv);
      if (!a.exists) { if (b.exists) throw new Error('orphan private document'); return 'missing'; }
      const original = a.data(), privatePart = {}, operational = { ...original };
      for (const k of keys) if (Object.prototype.hasOwnProperty.call(original, k)) {
        privatePart[k] = original[k]; delete operational[k];
      }
      if (!Object.keys(privatePart).length) return 'clean';
      if (b.exists && !isDeepStrictEqual(b.data(), privatePart)) throw new Error('conflicting private document');
      // Both versions were read in the transaction; concurrent edits cause retry, never a partial move.
      tx.set(priv, privatePart); tx.set(pub, operational);
      if (interrupt) throw new Error('simulated interruption');
      return 'moved';
    });
    const before = (await publicDoc(db).get()).data();
    const expected = Object.fromEntries(keys.map(k => [k, before[k]]));
    t2('fleet migration: atomic move', await split('fp-owner') === 'moved');
    const after = (await publicDoc(db).get()).data(), financial = (await privateDoc(db).get()).data();
    t2('fleet migration: exact financial values preserved', isDeepStrictEqual(financial, expected));
    t2('fleet migration: no finance in public; other fields identical', !keys.some(k => k in after) && isDeepStrictEqual({ ...after, ...financial }, before));
    t2('fleet migration: idempotent second run', await split('fp-owner') === 'clean');
    t2('fleet migration: no private data for clean empty fleet', await split('fp-other') === 'clean' && !(await db.doc('fleetaccounts/fp-other').get()).exists);
    t2('fleet migration: missing fleet safely skipped', await split('fp-absent') === 'missing');
    // Une destination orpheline n'est jamais effacée ni déclarée migrée.
    await db.doc('fleetaccounts/fp-orphan').set({ share: 0, contracts: {} });
    let orphanRejected = false;
    try { await split('fp-orphan'); } catch (e) { orphanRejected = e.message === 'orphan private document'; }
    t2('fleet migration: orphan destination requires operator reconciliation', orphanRejected && !(await db.doc('fleets/fp-orphan').get()).exists && isDeepStrictEqual((await db.doc('fleetaccounts/fp-orphan').get()).data(), { share: 0, contracts: {} }));
    // Interruption après les deux écritures préparées mais avant commit : aucun déplacement partiel.
    const interrupted = { status: 'approved', share: 0, hmax: null, exp: [{ amt: 0, note: '' }], contracts: {} };
    await db.doc('fleets/fp-interrupt').set(interrupted);
    let interruptionRejected = false;
    try { await split('fp-interrupt', true); } catch (e) { interruptionRejected = e.message === 'simulated interruption'; }
    t2('fleet migration: interrupted transaction leaves source intact and no destination', interruptionRejected && isDeepStrictEqual((await db.doc('fleets/fp-interrupt').get()).data(), interrupted) && !(await db.doc('fleetaccounts/fp-interrupt').get()).exists);
    t2('fleet migration: safe retry after interruption', await split('fp-interrupt') === 'moved' && isDeepStrictEqual((await db.doc('fleets/fp-interrupt').get()).data(), { status: 'approved' }) && isDeepStrictEqual((await db.doc('fleetaccounts/fp-interrupt').get()).data(), { share: 0, hmax: null, exp: interrupted.exp, contracts: {} }));
    const collision = { status: 'approved', share: 0, exp: [{ amt: 0, note: null }], contracts: { d: { v: 0, t: 'com' } } };
    await db.doc('fleets/fp-collision').set(collision);
    await db.doc('fleetaccounts/fp-collision').set({ share: 88 });
    let refused = false;
    try { await split('fp-collision'); } catch (e) { refused = e.message === 'conflicting private document'; }
    t2('fleet migration: conflicting destination stops without changes', refused && isDeepStrictEqual((await db.doc('fleets/fp-collision').get()).data(), collision) && isDeepStrictEqual((await db.doc('fleetaccounts/fp-collision').get()).data(), { share: 88 }));
    await db.doc('fleetaccounts/fp-collision').set({ share: 0, exp: collision.exp, contracts: collision.contracts });
    t2('fleet migration: identical pre-existing destination is safe', await split('fp-collision') === 'moved' && isDeepStrictEqual((await db.doc('fleetaccounts/fp-collision').get()).data(), { share: 0, exp: collision.exp, contracts: collision.contracts }));
    const concurrent = { status: 'approved', shares: { a: 12, b: 0 }, hmax: 0, exp: [] };
    await db.doc('fleets/fp-race').set(concurrent);
    const outcomes = await Promise.all([split('fp-race'), split('fp-race')]);
    t2('fleet migration: concurrent runs do not duplicate or lose values', outcomes.includes('moved') && outcomes.includes('clean') && isDeepStrictEqual((await db.doc('fleetaccounts/fp-race').get()).data(), { shares: concurrent.shares, hmax: 0, exp: [] }) && isDeepStrictEqual((await db.doc('fleets/fp-race').get()).data(), { status: 'approved' }));
  });
  for (const d of [dr, map, veh, adm]) await t('fleet privacy: clean operational document allowed', publicDoc(d).get(), true);
  for (const d of [dr, map, veh, out, adm]) {
    await t('fleet privacy: private read denied', privateDoc(d).get(), false);
    await t('fleet privacy: private write denied', privateDoc(d).update({ share: 77 }), false);
  }
  await t('fleet privacy: other fleet public read denied', publicDoc(out).get(), false);
  await t('fleet privacy: owner reads split finance', privateDoc(owner).get(), true);
  await t('fleet privacy: accounts reads split finance', privateDoc(acc).get(), true);
  await t('fleet privacy: accounts updates split finance', privateDoc(acc).update({ share: 12 }), true);
  await t('fleet privacy: owner updates split finance', privateDoc(owner).update({ hmax: 9 }), true);
  await t('fleet privacy: cannot put arbitrary fields in finance', privateDoc(acc).update({ name: 'X' }), false);
  await t('fleet privacy: owner cannot reintroduce finance in public', publicDoc(owner).update({ exp: [] }), false);
  await t('fleet privacy: accounts cannot reintroduce finance in public', publicDoc(acc).update({ contracts: {} }), false);
  await t('fleet privacy: vehicles permission still works', publicDoc(veh).update({ vehicles: [{ id: 'v' }] }), true);
  await t('fleet privacy: owner changes employee permission', owner.doc('fstaff/fp-acc').update({ perms: ['drivers'] }), true);
  await t('fleet privacy: revoked accounts read denied', privateDoc(acc).get(), false);
  await t('fleet privacy: revoked accounts write denied', privateDoc(acc).update({ share: 1 }), false);
  await t('fleet privacy: revoked accounts operational read remains', publicDoc(acc).get(), true);
  await t('fleet privacy: owner removes employee', owner.doc('fstaff/fp-acc').delete(), true);
  await t('fleet privacy: removed employee operational read denied', publicDoc(acc).get(), false);
  await env.withSecurityRulesDisabled(async c => { await c.firestore().doc('fleetPrivacy/state').set({ complete: true }); });
  await t('fleet privacy: drivers admin list after verified migration', adm.collection('fleets').get(), true);
  await t('fleet privacy: drivers admin still cannot list finance', adm.collection('fleetaccounts').get(), false);
  // Collection queries must be tested separately from direct document reads.
  const auditor = as('fp-auditor'), finOnly = as('fp-fin-only');
  for (const [label, client] of [['driver', dr], ['map', map], ['vehicles', veh], ['other fleet', out], ['removed employee', acc], ['finance-only admin', finOnly]]) {
    await t('fleet privacy: ' + label + ' cannot query private collection', client.collection('fleetaccounts').get(), false);
    await t('fleet privacy: ' + label + ' cannot query a private document by id', client.collection('fleetaccounts').where('__name__', '==', 'fp-owner').get(), false);
  }
  await t('fleet privacy: finance-only admin cannot directly read private fleet', privateDoc(finOnly).get(), false);
  await t('fleet privacy: read-only audit can read a private fleet for backup', privateDoc(auditor).get(), true);
  await t('fleet privacy: read-only audit can list private fleets for backup', auditor.collection('fleetaccounts').get(), true);
  await t('fleet privacy: audit cannot alter private fleet balances or shares', privateDoc(auditor).update({ share: 11 }), false);
  await t('fleet privacy: even owner cannot delete private accounting history', privateDoc(owner).delete(), false);
  await t('fleet privacy: even audit cannot delete private accounting history', privateDoc(auditor).delete(), false);

  // Journaux : anciens événements non classés privés ; le propriétaire conserve tout l'historique.
  const event = (by, a, scope) => ({ fleet: 'fp-owner', by, bn: 'Test', a, d: 'synthetic', at: Date.now(), ...(scope ? { scope } : {}) });
  const ld = (db, id) => db.doc('fleetlog/' + id);
  await t('fleet log: operational staff can add an operational event', ld(dr, 'fp-ops').set(event('fp-dr', 'veh-set', 'ops')), true);
  await t('fleet log: driver manager can record a Taxi / Repas authorization change', ld(dr, 'fp-svc').set(event('fp-dr', 'svc', 'ops')), true);
  await t('fleet log: owner can record a Taxi / Repas authorization change', ld(owner, 'fp-svc-owner').set(event('fp-owner', 'svc', 'ops')), true);
  await t('fleet log: map-only staff cannot record a Taxi / Repas authorization change', ld(map, 'fp-svc-map').set(event('fp-map', 'svc', 'ops')), false);
  await t('fleet log: service authorization event cannot be classified as finance', ld(dr, 'fp-svc-wrong').set(event('fp-dr', 'svc', 'finance')), false);
  await t('fleet log: operational staff cannot add financial event', ld(dr, 'fp-forged').set(event('fp-dr', 'share', 'finance')), false);
  await t('fleet log: owner cannot misclassify a financial event', ld(owner, 'fp-forged').set(event('fp-owner', 'contract', 'ops')), false);
  await t('fleet log: owner can add a financial event', ld(owner, 'fp-fin').set(event('fp-owner', 'contract', 'finance')), true);
  await t('fleet log: old client can add a private unclassified event', ld(owner, 'fp-old').set(event('fp-owner', 'share')), true);
  await t('fleet log: drivers admin cannot read raw operational event', ld(adm, 'fp-ops').get(), false);
  await t('fleet log: drivers admin cannot read financial event', ld(adm, 'fp-fin').get(), false);
  await t('fleet log: drivers admin cannot read unclassified historical event', ld(adm, 'fp-old').get(), false);
  await t('fleet log: drivers admin cannot query raw operational scope', adm.collection('fleetlog').where('scope','==','ops').get(), false);
  await t('fleet log: drivers admin unrestricted query denied', adm.collection('fleetlog').get(), false);
  await t('fleet log: owner retains full history', owner.collection('fleetlog').where('fleet','==','fp-owner').get(), true);
  await t('fleet log: other fleet cannot read financial event', ld(out, 'fp-fin').get(), false);
  await t('fleet log: other fleet cannot read operational event', ld(out, 'fp-ops').get(), false);
  await t('fleet log: immutable classification', ld(owner, 'fp-fin').update({ scope: 'ops' }), false);
  // An operational label cannot make free text safe to disclose.
  await t('fleet log: preserve raw historical-style operational text', ld(owner, 'fp-raw-text').set({...event('fp-owner','veh-add','ops'), d:'synthetic amount 123', bn:'synthetic private label'}), true);
  await t('fleet log: drivers admin cannot get raw operational free text', ld(adm, 'fp-raw-text').get(), false);
  await t('fleet log: drivers admin cannot query raw text by fleet and scope', adm.collection('fleetlog').where('fleet','==','fp-owner').where('scope','==','ops').get(), false);
  await t('fleet log: owner retains raw operational text', ld(owner, 'fp-raw-text').get(), true);
  await t('fleet log: authorized auditor retains backup read', ld(auditor, 'fp-raw-text').get(), true);
  await t('fleet log: authorized auditor retains backup list', auditor.collection('fleetlog').get(), true);
  await t('fleet log: finance-only admin cannot read raw operational text', ld(finOnly, 'fp-raw-text').get(), false);
  await t('fleet log: map staff cannot read raw operational text', ld(map, 'fp-raw-text').get(), false);
  // Log creation must follow the actual operation's current permission.
  await t('fleet log: vehicles staff records vehicle addition', ld(veh, 'fp-veh-add').set(event('fp-veh', 'veh-add', 'ops')), true);
  await t('fleet log: vehicles staff records vehicle removal in old client', ld(veh, 'fp-veh-del-old').set(event('fp-veh', 'veh-del')), true);
  await t('fleet log: drivers staff cannot claim vehicle addition', ld(dr, 'fp-dr-veh-add').set(event('fp-dr', 'veh-add', 'ops')), false);
  await t('fleet log: vehicles staff cannot claim driver assignment', ld(veh, 'fp-veh-assignment').set(event('fp-veh', 'veh-set', 'ops')), false);
  await t('fleet log: map-only cannot claim assignment in old client', ld(map, 'fp-map-assignment').set(event('fp-map', 'veh-set')), false);
  await t('fleet log: drivers staff cannot claim driver removal', ld(dr, 'fp-dr-removal').set(event('fp-dr', 'drv-rm', 'ops')), false);
  await t('fleet log: drivers staff cannot claim staff permission changes', ld(dr, 'fp-dr-staff-perm').set(event('fp-dr', 'staff-perm', 'ops')), false);
  await t('fleet log: owner retains driver removal events', ld(owner, 'fp-owner-removal').set(event('fp-owner', 'drv-rm', 'ops')), true);
  await t('fleet log: owner retains invitation events', ld(owner, 'fp-owner-inv').set(event('fp-owner', 'inv')), true);
  await t('fleet log: removed accounts employee cannot create financial event', ld(acc, 'fp-removed-fin').set(event('fp-acc', 'share', 'finance')), false);
  await t('fleet log: another fleet employee cannot create operational event', ld(out, 'fp-other-ops').set(event('fp-out', 'veh-set', 'ops')), false);
  await t('fleet log: owner revokes driver permission for fixture', owner.doc('fstaff/fp-dr').update({perms:['map']}), true);
  await t('fleet log: revoked driver permission blocks later assignment event', ld(dr, 'fp-revoked-assignment').set(event('fp-dr', 'veh-set', 'ops')), false);
  await t('fleet log: restore fixture permission', owner.doc('fstaff/fp-dr').update({perms:['drivers']}), true);
}

// --- villes, tarifs par ville, maintenance ---
{ await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('admins/setx').set({ role: 'staff', active: true, perms: { settings: true } }); });
  const setx = as('setx');
  await t('settings team configures cities', setx.doc('config/cities').set({ shahba: { tb: 3, tk: 1 }, qanawat: { on: false } }), true);
  await t('settings team cannot set maintenance (owner only)', setx.doc('config/maint').set({ all: true }), false);
  await t('owner sets maintenance', boss.doc('config/maint').set({ all: false, go: false, msg: 'x' }), true);
  await t('city tariff is enforced on new orders (too cheap refused)', mko(cli, 'cli', 'ct1', { cid: 'cli', status: 0, service: 'taxi', total: 3, km: 2, from: 'shahba', to: 'x' }), false);
  await t('order at the city tariff accepted', mko(cli, 'cli', 'ct2', { cid: 'cli', status: 0, service: 'taxi', total: 5, km: 2, from: 'shahba', to: 'x' }), true);
  await t('no new order from a disabled city', mko(cli, 'cli', 'ct3', { cid: 'cli', status: 0, service: 'taxi', total: 9, km: 2, from: 'qanawat', to: 'x' }), false);
  await t('other cities keep the general tariff', mko(cli, 'cli', 'ct4', { cid: 'cli', status: 0, service: 'taxi', total: 2, km: 2, from: 'soueida-centre', to: 'x' }), true);
  await env.withSecurityRulesDisabled(async c => { await c.firestore().doc('config/cities').delete(); });
}

// --- Speed Pro : devis avec date de rendez-vous ---
{ await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('orders/sp1').set({ cid: 'cli', status: 0, service: 'plumb', total: 10, from: 'shahba', to: 'shahba' });
    await f.doc('offers/qf1').set({ oid: 'sp1', cid: 'cli', pid: 'drv', pname: 'P', price: 12, when: 1900000000000, pro: true }); });
  await t('client cannot invent another appointment date', cli.doc('orders/sp1').update({ status: 1, pid: 'drv', pname: 'P', total: 12, offer: 'qf1', appt: 1900000009999 }), false);
  await t('client accepts the quote with its date', cli.doc('orders/sp1').update({ status: 1, pid: 'drv', pname: 'P', total: 12, offer: 'qf1', appt: 1900000000000 }), true);
  await t('chosen professional moves the appointment', drv.doc('orders/sp1').update({ appt: 1900000500000, apptBy: 'p' }), true);
  await t('professional cannot change the price with the date', drv.doc('orders/sp1').update({ appt: 1900000600000, apptBy: 'p', total: 99 }), false);
  await t('another account cannot move the appointment', thief.doc('orders/sp1').update({ appt: 1900000700000, apptBy: 'p' }), false);
  await t('professional documents stay private', thief.doc('ids/drv/photos/cert').get(), false);
}

// --- Attribution Fleet au choix du devis : fixtures isolées, aucun historique réel ---
{
  const owner = as('quote-fleet'), stranger = as('quote-other'), provider = as('quote-pro');
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    await db.doc('fleets/quote-fleet').set({status:'approved'});
    await db.doc('fleets/quote-other').set({status:'approved'});
    await db.doc('pros/quote-pro').set({status:'approved', fleet:'quote-fleet'});
    for (const id of ['quote-new','quote-old','quote-plain']) {
      const pid = id === 'quote-plain' ? 'quote-independent' : 'quote-pro';
      await db.doc('orders/'+id).set({cid:'cli', status:0, service:'plumb', total:10});
      await db.doc('offers/'+id).set({oid:id, cid:'cli', pid, price:12});
    }
    await db.doc('pros/quote-independent').set({status:'approved'});
  });
  const choose = (id, fields={}, pid='quote-pro') => cli.doc('orders/'+id).update({status:1,pid,pname:'P',total:12,offer:id,...fields});
  await t('quote: client cannot invent another fleet', choose('quote-new',{fleet:'quote-other'}), false);
  await t('quote: explicit empty fleet cannot hide the actual fleet', choose('quote-new',{fleet:''}), false);
  await t('quote: verified fleet written at assignment', choose('quote-new',{fleet:'quote-fleet'}), true);
  await t('quote: owning fleet sees attributed mission', owner.doc('orders/quote-new').get(), true);
  await t('quote: unrelated fleet cannot see attributed mission', stranger.doc('orders/quote-new').get(), false);
  await t('quote: client cannot retag later', cli.doc('orders/quote-new').update({fleet:'quote-other'}), false);
  await t('quote: provider cannot retag later', provider.doc('orders/quote-new').update({fleet:'quote-other'}), false);
  await t('quote: older client can accept without fleet field', choose('quote-old'), true);
  await t('quote: independent provider accepted with empty fleet', choose('quote-plain',{fleet:''},'quote-independent'), true);
}

// --- bannières marketing ---
{ await env.withSecurityRulesDisabled(async c => { await c.firestore().doc('admins/mk2').set({ role: 'staff', active: true, perms: { marketing: true } }); });
  const mk2 = as('mk2');
  await t('marketing publishes a Speed Go banner', mk2.doc('banners/b1').set({ title: 'Promo', txt: 'x', on: true, at: 1 }), true);
  await t('anyone reads banners', env.unauthenticatedContext().firestore().doc('banners/b1').get(), true);
  await t('a client cannot publish a banner', cli.doc('banners/b2').set({ title: 'Pub', on: true }), false);
  await t('banner title length is limited', mk2.doc('banners/b3').set({ title: 'x'.repeat(80), on: true }), false);
}

// --- le restaurant envoie sa commande au livreur ---
{ await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('orders/rd1').set({ cid: 'cli', rid: 'res', status: 0, service: 'food', rstatus: 'ready', total: 5, tried: [] });
    await f.doc('orders/rd2').set({ cid: 'cli', rid: 'res', status: 0, service: 'food', rstatus: 'new', total: 5, tried: [] }); });
  await t('restaurant offers its ready order to the nearest driver', res.doc('orders/rd1').update({ disp: { pid: 'drv', until: Date.now() + 60000 }, tried: [] }), true);
  await t('restaurant cannot re-offer while the offer is still running', res.doc('orders/rd1').update({ disp: { pid: 'drv2', until: Date.now() + 60000 }, tried: ['drv'] }), false);
  await t('restaurant cannot dispatch an order it has not accepted', res.doc('orders/rd2').update({ disp: { pid: 'drv', until: Date.now() + 60000 }, tried: [] }), false);
  await t('restaurant cannot assign the driver itself', res.doc('orders/rd1').update({ status: 1, pid: 'drv' }), false);
  await t('another restaurant cannot dispatch the order', thief.doc('orders/rd1').update({ disp: null, tried: [] }), false);
  await t('rules version marker readable', cli.doc('rulesv/v27-2026-12-14').get(), true);
  await t('old rules version marker refused', cli.doc('rulesv/2026-12-13').get(), false);
}

// --- erreurs réelles des téléphones → Centre technique ---
{ await env.withSecurityRulesDisabled(async c => { const f = c.firestore();
    await f.doc('admins/bot').set({ role: 'staff', active: true, perms: { tech: true, audit: true } });
    await f.doc('admins/aud').set({ role: 'staff', active: true, perms: { audit: true } }); });
  const bot = as('bot'), aud = as('aud'), now = Date.now();
  const e = { app: 'driver', v: 'abc12345', m: 'TypeError: x is null', src: 'app.js:10', dev: 'Android 12 Huawei', os: 'android', role: 'pro', sig: 'a1b2c3', at: now };
  await t('a phone reports an error', drv.doc('errlog/e1').set(e), true);
  await t('error reports cannot carry extra personal fields', drv.doc('errlog/e2').set({ ...e, phone: '0999' }), false);
  await t('error message length is limited', drv.doc('errlog/e3').set({ ...e, m: 'x'.repeat(400) }), false);
  await t('error time must be now', drv.doc('errlog/e4').set({ ...e, at: now - 3600000 }), false);
  await t('signed-out visitors cannot report', env.unauthenticatedContext().firestore().doc('errlog/e5').set(e), false);
  await t('a user cannot read error reports', drv.doc('errlog/e1').get(), false);
  await t('a user cannot change an error report', drv.doc('errlog/e1').update({ m: 'y' }), false);
  await t('the robot (tech) reads error reports', bot.doc('errlog/e1').get(), true);
  await t('the robot writes the analysed bug', bot.doc('bugs/a1b2c3').set({ m: 'TypeError', n: 3, sev: 'high', st: 'open' }), true);
  await t('audit reads bugs', aud.doc('bugs/a1b2c3').get(), true);
  await t('audit cannot approve a fix', aud.doc('bugs/a1b2c3').update({ approve: true }), false);
  await t('a client cannot read or approve bugs', cli.doc('bugs/a1b2c3').update({ approve: true }), false);
  await t('the robot cannot approve a fix itself', bot.doc('bugs/a1b2c3').update({ approve: true }), false);
  await t('the robot cannot create an approved bug', bot.doc('bugs/z9').set({ m: 'x', approve: true }), false);
  await t('the owner approves a sensitive fix', boss.doc('bugs/a1b2c3').update({ approve: true }), true);
  await t('the robot updates status but keeps the approval', bot.doc('bugs/a1b2c3').update({ st: 'fixed', approve: true }), true);
  // ce que vise l'autorisation (pull request, commit) : le propriétaire seul — sinon le robot pourrait « déplacer » une ancienne autorisation
  await t('the owner binds the approval to a PR and a commit', boss.doc('bugs/a1b2c3').update({ appPr: 41, appSha: 'abc', appAt: now, appBy: 'boss' }), true);
  await t('the robot cannot retarget the approval to another PR', bot.doc('bugs/a1b2c3').update({ appPr: 42 }), false);
  await t('the robot cannot retarget the approval to another commit', bot.doc('bugs/a1b2c3').update({ appSha: 'def' }), false);
  await t('the robot cannot refresh the approval date', bot.doc('bugs/a1b2c3').update({ appAt: now + 1 }), false);
  await t('the robot cannot remove the approval target', bot.doc('bugs/a1b2c3').update({ appSha: null }), false);
  await t('the robot still writes its own fields (pull request, commit to approve)', bot.doc('bugs/a1b2c3').update({ prn: 42, prsha: 'def', reapprove: true }), true);
  await t('the robot cannot create a bug with an approval target', bot.doc('bugs/z8').set({ m: 'x', appPr: 1, appSha: 'abc' }), false);
  // interdiction de modifier automatiquement les données financières : le robot (surveillance, sauvegarde) lit mais n'écrit jamais l'argent
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('wallets/cli').set({ bal: 10 }); await f.doc('orders/fin1').set({ cid: 'cli', status: 3, total: 9, service: 'taxi' }); });
  await t('the robot writes the monitoring status', bot.doc('bugs/_monitor').set({ at: now, ok: true, msg: 'ok' }), true);
  await t('the robot reads balances for the backup', bot.doc('wallets/cli').get(), true);
  await t('the robot cannot change a balance', bot.doc('wallets/cli').set({ bal: 999 }), false);
  await t('the robot cannot write the ledger', bot.doc('ledger/x1').set({ kind: 'refund', uid: 'cli', amt: 5, at: now }), false);
  await t('the robot cannot record cash', bot.doc('cashset/x1').set({ by: 'bot', who: 'drv', kind: 'd', amt: 5 }), false);
  await t('the robot cannot validate a withdrawal', bot.doc('wd/w2').update({ status: 'done' }), false);
  await t('the robot cannot change an order price', bot.doc('orders/fin1').update({ total: 1 }), false);
  await t('the robot cannot create vouchers', bot.doc('vouchers/v9').set({ amt: 50, used: false }), false);
}

// --- Trésorerie et dépenses (apports du propriétaire, dépenses, remboursements) ---
{ await env.withSecurityRulesDisabled(async c => { const f = c.firestore();
    await f.doc('admins/trfin').set({ role: 'staff', active: true, perms: { finance: true } });
    await f.doc('admins/traud').set({ role: 'staff', active: true, perms: { audit: true } });
    await f.doc('admins/trbot').set({ role: 'staff', active: true, perms: { tech: true, audit: true } });
    await f.doc('admins/trbot2').set({ role: 'staff', active: true, perms: { tech: true, finance: true } });
    await f.doc('wallets/drv').set({ bal: 1234 }); });
  const fin2 = as('trfin'), aud2 = as('traud'), bot2 = as('trbot'), botF = as('trbot2'), n = Date.now();
  const op = (by, x) => ({ kind: 'exp', date: '2026-12-09', amt: 100, cur: 'EUR', rate: 1.1, usd: 110, cat: 'mkt', desc: 'Affiches', pay: 'cash', proof: false, by, byName: 'X', at: n, ...x });
  await t('owner records a capital contribution', boss.doc('treso/c1').set(op('boss', { kind: 'cap', cat: 'capital', amt: 1000, usd: 1100 })), true);
  await t('owner records a repayable advance', boss.doc('treso/a1').set(op('boss', { kind: 'adv', cat: 'advance', amt: 500, cur: 'USD', rate: 1, usd: 500 })), true);
  await t('owner records an advance repayment', boss.doc('treso/r1').set(op('boss', { kind: 'rep', cat: 'repay', amt: 200, cur: 'USD', rate: 1, usd: 200 })), true);
  await t('owner records an expense', boss.doc('treso/e1').set(op('boss')), true);
  await t('finance staff records an expense', fin2.doc('treso/e2').set(op('trfin', { cur: 'SYP', amt: 1500000, rate: 13000, usd: 115.38 })), true);
  await t('finance staff cannot record a contribution', fin2.doc('treso/c2').set(op('trfin', { kind: 'cap', cat: 'capital' })), false);
  await t('finance staff cannot record a repayment', fin2.doc('treso/r2').set(op('trfin', { kind: 'rep', cat: 'repay' })), false);
  await t('an operation cannot be signed by someone else', fin2.doc('treso/e3').set(op('boss')), false);
  await t('unknown currency refused', boss.doc('treso/e4').set(op('boss', { cur: 'GBP' })), false);
  await t('negative or zero amount refused', boss.doc('treso/e5').set(op('boss', { amt: 0 })), false);
  await t('backdated entry time refused', boss.doc('treso/e6').set(op('boss', { at: n - 3600000 })), false);
  await t('unknown type refused (no revenue entry)', boss.doc('treso/e7').set(op('boss', { kind: 'rev' })), false);
  await t('extra field refused', boss.doc('treso/e8').set(op('boss', { wallet: 'drv' })), false);
  await t('nobody can modify an operation', boss.doc('treso/e1').update({ amt: 1 }), false);
  await t('nobody can delete an operation', boss.doc('treso/e1').delete(), false);
  await t('an operation cannot be overwritten', boss.doc('treso/e1').set(op('boss', { amt: 5 })), false);
  await t('finance staff reverses an expense with a reason', fin2.doc('treso/void_e2').set(op('trfin', { kind: 'void', ref: 'e2', why: 'Doublon', cur: 'SYP', amt: 1500000, rate: 13000, usd: 115.38 })), true);
  await t('a reversal happens only once', fin2.doc('treso/void_e2').set(op('trfin', { kind: 'void', ref: 'e2', why: 'Encore', cur: 'SYP', amt: 1500000, rate: 13000, usd: 115.38 })), false);
  await t('a reversal needs a reason', boss.doc('treso/void_e1').set(op('boss', { kind: 'void', ref: 'e1', why: '' })), false);
  await t('a reversal must copy the amounts', boss.doc('treso/void_e1').set(op('boss', { kind: 'void', ref: 'e1', why: 'Erreur', amt: 50, usd: 55 })), false);
  await t('finance staff cannot reverse a contribution', fin2.doc('treso/void_c1').set(op('trfin', { kind: 'void', ref: 'c1', why: 'Erreur', amt: 1000, usd: 1100 })), false);
  await t('owner reverses a contribution', boss.doc('treso/void_c1').set(op('boss', { kind: 'void', ref: 'c1', why: 'Erreur de saisie', amt: 1000, usd: 1100 })), true);
  await t('a reversal cannot target a reversal', boss.doc('treso/void_void_c1').set(op('boss', { kind: 'void', ref: 'void_c1', why: 'Erreur', amt: 1000, usd: 1100 })), false);
  await t('audit reads the treasury', aud2.doc('treso/c1').get(), true);
  await t('audit cannot write the treasury', aud2.doc('treso/e9').set(op('traud')), false);
  await t('the Robot reads the treasury for the backup', bot2.doc('treso/c1').get(), true);
  await t('the Robot cannot write the treasury', bot2.doc('treso/e10').set(op('trbot')), false);
  await t('the Robot cannot write even with the finance right', botF.doc('treso/e11').set(op('trbot2')), false);
  await t('the Robot cannot add a receipt', botF.doc('tresoproof/e11').set({ d: 'data:x', n: 'a.jpg', ty: 'img', by: 'trbot2', at: n }), false);
  await t('a driver cannot read the treasury', drv.doc('treso/c1').get(), false);
  await t('a restaurant cannot write the treasury', res.doc('treso/e12').set(op('res')), false);
  await t('a client cannot read receipts', cli.doc('tresoproof/e1').get(), false);
  await t('owner adds a receipt', boss.doc('tresoproof/e1').set({ d: 'data:image/jpeg;base64,AAAA', n: 'ticket.jpg', ty: 'img', by: 'boss', at: n }), true);
  await t('a receipt cannot be replaced', boss.doc('tresoproof/e1').set({ d: 'data:image/jpeg;base64,BBBB', n: 'autre.jpg', ty: 'img', by: 'boss', at: n }), false);
  await t('a receipt cannot be deleted', boss.doc('tresoproof/e1').delete(), false);
  await t('receipt size is limited', boss.doc('tresoproof/e13').set({ d: 'x'.repeat(900001), n: 'gros.pdf', ty: 'pdf', by: 'boss', at: n }), false);
  await t('treasury entries never touch driver balances', boss.doc('wallets/drv').set({ bal: 99999 }), false);
}

// --- recharge par code envoyé par e-mail (service de recharge) ---
{ await env.withSecurityRulesDisabled(async c => { const f = c.firestore();
    await f.doc('admins/tfin').set({ role: 'staff', active: true, perms: { finance: true } });
    await f.doc('wallets/tcli').set({ bal: 0, op: 'adm', ref: 'x', at: 1 }); });
  const tc = env.authenticatedContext('tcli', { email: 'tcli@exemple.com' }).firestore(), tfin = as('tfin'), tthief = as('tthief');
  const T0 = Date.now() - 120000, br = x => ({ uid: 'tcli', amt: 1500, ref: 'SC-77', name: 'Lina', phone: '0999', status: 'pending', at: T0, ...x });
  await t('client asks for a top-up with his own e-mail', tc.doc('buyreq/tb1').set(br({ em: 'tcli@exemple.com' })), true);
  await t('client cannot send the code to another e-mail', tc.doc('buyreq/tb2').set(br({ em: 'pirate@exemple.com' })), false);
  await t('top-up request cannot carry extra fields', tc.doc('buyreq/tb3').set(br({ em: 'tcli@exemple.com', vh: 'x' })), false);
  await t('client warns the team once', tc.doc('topuplog/n_tb1').set({ op: 'notify', req: 'tb1', uid: 'tcli', amt: 1500, at: T0 }), true);
  await t('client cannot warn twice for the same request', tc.doc('topuplog/n_tb1').set({ op: 'notify', req: 'tb1', uid: 'tcli', amt: 1500, at: T0 + 1 }), false);
  await t('nobody can warn for someone else\'s request', tthief.doc('topuplog/n_tb1x').set({ op: 'notify', req: 'tb1', uid: 'tthief', amt: 1500, at: T0 }), false);
  const code = (vh, x = {}) => { const b = tfin.batch(); b.set(tfin.doc('buyreq/tb1'), { status: 'coded', vh, ce: 'chiffre', codedAt: T0, by: 'tfin', mail: 'sending', mailN: 1, mailAt: T0 }, { merge: true });
    b.set(tfin.doc('vouchers/' + vh), { amt: 1500, used: false, at: T0, by: 'tfin', uid: 'tcli', req: 'tb1', ...x }); b.set(tfin.doc('topuplog/L1'), { op: 'code', req: 'tb1', uid: 'tcli', amt: 1500, by: 'tfin', at: T0 }); return b.commit(); };
  await t('a code cannot be worth more than the payment', code('vhbad', { amt: 99999 }), false);
  await t('a code cannot be given to another client', code('vhbad2', { uid: 'tthief' }), false);
  await t('finance validates: one code, tied to the client, logged', code('vh1'), true);
  await t('the same request cannot get a second code', code('vh2'), false);
  { const b = tfin.batch(); b.set(tfin.doc('buyreq/tb1'), { status: 'done', doneAt: T0, by: 'tfin' }, { merge: true }); b.set(tfin.doc('wallets/tcli'), { bal: 1500, op: 'adm', ref: 'tb1', at: T0 }, { merge: true });
    await t('a coded request cannot also be credited directly (no double top-up)', b.commit(), false); }
  await t('a coded request cannot go back to pending', tfin.doc('buyreq/tb1').update({ status: 'pending' }), false);
  await t('finance records the e-mail result', tfin.doc('buyreq/tb1').update({ mail: 'failed', mailErr: 'SMTP 550' }), true);
  await t('resend refused before one minute', tfin.doc('buyreq/tb1').update({ mail: 'sending', mailN: 2, mailAt: T0 + 30000 }), false);
  await t('resend cannot skip the counter', tfin.doc('buyreq/tb1').update({ mail: 'sending', mailN: 5, mailAt: T0 + 61000 }), false);
  await t('resend of the same code after one minute', tfin.doc('buyreq/tb1').update({ mail: 'sending', mailN: 2, mailAt: T0 + 61000 }), true);
  await t('the client cannot change his request', tc.doc('buyreq/tb1').update({ mail: 'sent' }), false);
  await t('a top-up request cannot be deleted', boss.doc('buyreq/tb1').delete(), false);
  await t('history cannot be edited', tfin.doc('topuplog/L1').update({ amt: 1 }), false);
  await t('history cannot be deleted', boss.doc('topuplog/L1').delete(), false);
  await t('a client cannot read the history', tc.doc('topuplog/L1').get(), false);
  { const b = tthief.batch(); b.set(tthief.doc('vouchers/vh1'), { used: true, usedBy: 'tthief', usedAt: T0 }, { merge: true }); b.set(tthief.doc('wallets/tthief'), { bal: 1500, op: 'redeem', ref: 'vh1', at: T0 }, { merge: true });
    await t('someone else cannot use the client\'s code', b.commit(), false); }
  { const b = tc.batch(); b.set(tc.doc('vouchers/vh1'), { used: true, usedBy: 'tcli', usedAt: T0 }, { merge: true }); b.set(tc.doc('wallets/tcli'), { bal: 1500, op: 'redeem', ref: 'vh1', at: T0 }, { merge: true });
    await t('the client uses his code once (+$15)', b.commit(), true); }
  { const b = tc.batch(); b.set(tc.doc('vouchers/vh1'), { used: true, usedBy: 'tcli', usedAt: T0 + 1 }, { merge: true }); b.set(tc.doc('wallets/tcli'), { bal: 3000, op: 'redeem', ref: 'vh1', at: T0 + 1 }, { merge: true });
    await t('a code cannot be used twice', b.commit(), false); }
  await t('finance cannot re-open a used code', tfin.doc('vouchers/vh1').update({ used: false }), false);
}

// --- sécurité des comptes : codes et compteurs inaccessibles aux applis, état et historique en lecture seule pour l'équipe ---
{ await env.withSecurityRulesDisabled(async c => { const f = c.firestore();
    await f.doc('seccode/v_cli').set({ h: 'x', exp: 1, tries: 0 }); await f.doc('secip/v_1').set({ n: 1 });
    await f.doc('secacct/cli').set({ em: 'c@x.com', ev: false }); await f.doc('seclog/s1').set({ op: 'v_send', em: 'c@x.com', at: 1 });
    await f.doc('admins/sup').set({ role: 'staff', active: true, perms: { support: true } }); await f.doc('admins/fin2').set({ role: 'staff', active: true, perms: { finance: true } }); });
  const sup = as('sup'), fin2 = as('fin2');
  await t('a user cannot read a verification code (even its hash)', cli.doc('seccode/v_cli').get(), false);
  await t('a user cannot write a verification code', cli.doc('seccode/v_cli').set({ h: 'y', exp: 9e15, tries: 0 }), false);
  await t('a user cannot reset the anti-abuse counters', cli.doc('secip/v_1').set({ n: 0 }), false);
  await t('the owner cannot read codes either', boss.doc('seccode/v_cli').get(), false);
  await t('a user sees his own verification state', cli.doc('secacct/cli').get(), true);
  await t('a user cannot mark himself verified', cli.doc('secacct/cli').set({ em: 'c@x.com', ev: true }), false);
  await t('another user cannot see the verification state', drv.doc('secacct/cli').get(), false);
  await t('support team sees verification states', sup.collection('secacct').get(), true);
  await t('support team sees the security history', sup.collection('seclog').get(), true);
  await t('support team cannot change the history', sup.doc('seclog/s1').update({ op: 'x' }), false);
  await t('finance-only team cannot see the security history', fin2.collection('seclog').get(), false);
  await t('a user cannot read the security history', cli.collection('seclog').get(), false);
  await t('support team edits help contents (guide, FAQ)', sup.doc('config/help').set({ faq: [], tour: [] }), true);
  await t('support team cannot change prices', sup.doc('config/tarifs').set({ comm: 1 }, { merge: true }), false);
  await t('a client cannot edit help contents', cli.doc('config/help').set({ faq: [] }), false);
  await t('everyone reads help contents', cli.doc('config/help').get(), true);
  // Speed Support : disponibilité, commande accompagnée (confirmée par le client seulement), conversation ouverte par l'équipe
  await t('support agent sets own availability', sup.doc('agents/sup').set({ name: 'S', on: true, seen: Date.now() }), true);
  await t('a client cannot pose as an agent', cli.doc('agents/cli').set({ name: 'X', on: true, seen: 1 }), false);
  await t('agent cannot set another agent availability', sup.doc('agents/fin2').set({ name: 'S', on: true, seen: 1 }), false);
  const asd = { uid: 'cli', by: 'sup', byName: 'S', cname: 'C', svc: 'food', from: 'a', to: 'b', rid: 'res', rname: 'R', items: [{ mid: 'm1', n: 'X', q: 1 }], note: '', at: 1, st: 'sent' };
  await t('support prepares an order for a client', sup.doc('assist/as1').set(asd), true);
  await t('a client cannot create an assisted order', cli.doc('assist/as2').set({ ...asd, by: 'cli' }), false);
  await t('another client cannot read the proposal', drv.doc('assist/as1').get(), false);
  await t('the client reads the proposal', cli.doc('assist/as1').get(), true);
  await t('the client opens it', cli.doc('assist/as1').update({ st: 'opened', upd: 2 }), true);
  await t('accepted only with a real order', cli.doc('assist/as1').update({ st: 'accepted', oid: 'nope', upd: 3 }), false);
  await t('agent cannot mark it accepted for the client', sup.doc('assist/as1').update({ st: 'accepted', upd: 3 }), false);
  await t('the client declines it', cli.doc('assist/as1').update({ st: 'declined', upd: 4 }), true);
  await t('support opens a conversation with a client', sup.doc('tickets/k-sup1').set({ uid: 'cli', role: 'client', name: 'C', cat: 'order', oid: '', st: 'answered', at: 1, upd: 1, asg: 'sup', by: 'sup', msgs: [{ by: 'a', txt: 'Bonjour', at: 1 }] }), true);
  await t('support cannot open a conversation as the client', sup.doc('tickets/k-sup2').set({ uid: 'cli', role: 'client', name: 'C', cat: 'order', oid: '', st: 'open', at: 1, upd: 1, asg: 'sup', by: 'sup', msgs: [{ by: 'u', txt: 'x', at: 1 }] }), false);
  // heures réelles et temps de préparation
  await env.withSecurityRulesDisabled(async c => { await c.firestore().doc('orders/tm1').set({ cid: 'cli', rid: 'res', pid: 'drv', status: 1, service: 'food', rstatus: 'accepted', prep: 15, prepAt: 1, total: 5, ts: { s1: 1 } }); });
  await t('restaurant extends its preparation time after accepting', res.doc('orders/tm1').update({ prep: 25, ts: { s1: 1, pc: 2, pc0: 15 } }), true);
  await t('restaurant marks ready earlier (time recorded)', res.doc('orders/tm1').update({ rstatus: 'ready', ts: { s1: 1, pc: 2, pc0: 15, rdy: 3 } }), true);
  await t('driver records arrival at the restaurant', drv.doc('orders/tm1').update({ ts: { s1: 1, pc: 2, pc0: 15, rdy: 3, arr: 4 } }), true);
  await t('driver cannot rewrite other times', drv.doc('orders/tm1').update({ ts: { s1: 9, pc: 2, pc0: 15, rdy: 3, arr: 4 } }), false);
  await t('another driver cannot record times', d2.doc('orders/tm1').update({ ts: { s1: 1, pc: 2, pc0: 15, rdy: 3, arr: 4, arc: 5 } }), false);
  // notifications push : jetons de l'appareil
  await t('a user saves his device token', cli.doc('push/cli').set({ t: { web1: { tok: 'x', k: 'web', app: 'go', lang: 'ar', at: 1 } } }), true);
  await t('nobody else can read or replace it', drv.doc('push/cli').get(), false);
  await t('a user cannot save a token for someone else', drv.doc('push/cli').set({ t: {} }), false);
  await t('the push log is server-only', cli.doc('pushlog/o1_new').get(), false);
  // Live Chat Speed Support : chacun ses conversations ; l'équipe les traite ; notes internes invisibles pour le client
  const sc = { uid: 'cli', role: 'client', name: 'C', oid: 'o1', ono: '041', st: 'wait', at: 1, upd: 1, last: { txt: '', by: 'bot', at: 1 }, cU: 0, cA: 0, rU: 0, rA: 0, tU: 0, pri: 'h', app: 'go' };
  await t('a client opens a support conversation', cli.doc('sup/s1').set(sc), true);
  await t('a client cannot open a conversation for someone else', drv.doc('sup/s2').set({ ...sc, uid: 'cli' }), false);
  await t('a client writes a message', cli.doc('sup/s1/m/m1').set({ by: 'u', txt: 'Bonjour', at: 2 }), true);
  await t('a client cannot write as an agent', cli.doc('sup/s1/m/m2').set({ by: 'a', txt: 'x', at: 2 }), false);
  await t('another user cannot read the conversation', drv.doc('sup/s1').get(), false);
  await t('another user cannot read the messages', drv.collection('sup/s1/m').get(), false);
  await t('another user cannot write in it', drv.doc('sup/s1/m/m3').set({ by: 'u', txt: 'x', at: 3 }), false);
  await t('support agent reads the conversation and messages', sup.collection('sup/s1/m').get(), true);
  await t('support agent replies', sup.doc('sup/s1/m/m4').set({ by: 'a', txt: 'Bonjour, ici Speed', at: 4, aname: 'S', aid: 'sup' }), true);
  await t('support agent takes and updates the conversation', sup.doc('sup/s1').update({ asg: 'sup', aname: 'S', st: 'open', cA: 1, upd: 5 }), true);
  await t('the client marks read and types', cli.doc('sup/s1').update({ rU: 1, rUt: 6, tU: 6 }), true);
  await t('the client cannot assign the conversation', cli.doc('sup/s1').update({ asg: 'cli' }), false);
  await t('the client cannot change the agent counters', cli.doc('sup/s1').update({ cA: 9 }), false);
  await t('a client sends a photo (≤ 900 KB)', cli.doc('sup/s1/f/f1').set({ data: 'data:image/jpeg;base64,AAAA', mime: 'image/jpeg', name: 'p.jpg', size: 3, by: 'u', at: 7 }), true);
  await t('a too-large file is refused', cli.doc('sup/s1/f/f2').set({ data: 'x'.repeat(900001), mime: 'image/jpeg', name: 'p.jpg', size: 1, by: 'u', at: 7 }), false);
  await t('no new voice message to Speed Support (file)', cli.doc('sup/s1/f/f9').set({ data: 'data:audio/webm;base64,AAAA', mime: 'audio/webm', name: 'v.webm', size: 3, by: 'u', at: 7 }), false);
  await t('no new voice message to Speed Support (message)', cli.doc('sup/s1/m/mv').set({ by: 'u', txt: '', at: 8, att: { fid: 'f9', kind: 'voice' } }), false);
  await t('internal notes: agent writes', sup.doc('sup/s1/notes/n1').set({ by: 'sup', bn: 'S', txt: 'client fidèle', at: 8 }), true);
  await t('internal notes: the client cannot read them', cli.collection('sup/s1/notes').get(), false);
  await t('messages cannot be edited or deleted', cli.doc('sup/s1/m/m1').delete(), false);
  // Speed Support v2 : réglée / terminée / rouverte ; l'employé ouvre une conversation ; chaque type de compte a ses conversations
  await t('agent marks the conversation resolved', sup.doc('sup/s1').update({ st: 'res', upd: 9 }), true);
  await t('the client cannot mark it resolved himself', cli.doc('sup/s1').update({ st: 'open', upd: 10 }), false);
  await t('the client writes again: a resolved conversation reopens (wait)', cli.doc('sup/s1').update({ st: 'wait', upd: 10, last: { txt: 'encore', by: 'u', at: 10 }, cU: 2 }), true);
  await t('the client ends the conversation', cli.doc('sup/s1').update({ st: 'closed', upd: 11 }), true);
  await t('the client reopens it by writing', cli.doc('sup/s1').update({ st: 'wait', upd: 12 }), true);
  await t('another user cannot close it', drv.doc('sup/s1').update({ st: 'closed', upd: 13 }), false);
  const sv = { uid: 'cli', role: 'client', name: 'C', oid: '', ono: '', st: 'open', at: 1, upd: 1, last: { txt: 'Bonjour', by: 'a', at: 1 }, cU: 0, cA: 1, rU: 0, rA: 0, tU: 0, pri: 'n', app: 'go', asg: 'sup', aname: 'S', by: 'sup' };
  await t('support agent opens a conversation with a user', sup.doc('sup/sv1').set(sv), true);
  await t('support agent cannot open it assigned to someone else', sup.doc('sup/sv2').set({ ...sv, asg: 'other' }), false);
  await t('a user cannot open an "agent" conversation', cli.doc('sup/sv3').set({ ...sv, asg: 'cli' }), false);
  await t('a user cannot create a conversation already answered', cli.doc('sup/sv4').set({ ...sc, uid: 'cli', cA: 1 }), false);
  await t('a driver opens his own support conversation', drv.doc('sup/sd1').set({ ...sc, uid: 'drv', role: 'pro', app: 'driver' }), true);
  await t('the client cannot read the driver conversation', cli.doc('sup/sd1').get(), false);
  await t('a restaurant opens its own support conversation', res.doc('sup/sr1').set({ ...sc, uid: 'res', role: 'resto', app: 'store' }), true);
  await t('the driver cannot read the restaurant conversation', drv.doc('sup/sr1').get(), false);
  // confidentialité : jamais d'adresse e-mail d'agent dans les données lues par l'utilisateur
  await t('agent name with an e-mail is refused (conversation)', sup.doc('sup/s1').update({ aname: 'agent@speedsweida.com' }), false);
  await t('agent name with an e-mail is refused (message)', sup.doc('sup/s1/m/m9').set({ by: 'a', txt: 'x', at: 9, aname: 'a@b.c', aid: 'sup' }), false);
  await t('agent public name accepted', sup.doc('sup/s1').update({ aname: 'Hiba', asg: 'sup', asgBy: 'sup', asgAt: 9 }), true);
  await t('agent fixes an old e-mail name in a message', sup.doc('sup/s1/m/m4').update({ aname: 'Hiba' }), true);
  await t('agent cannot rewrite a message text', sup.doc('sup/s1/m/m4').update({ txt: 'autre' }), false);
  await t('the client cannot edit an agent name', cli.doc('sup/s1/m/m4').update({ aname: 'X' }), false);
  await t('support agent cannot open a conversation signed with an e-mail', sup.doc('sup/sv5').set({ ...sv, aname: 'x@y.z' }), false);
}

// ---------- Speed Connect : appels (écrits par le serveur), signalisation, messagerie par commande, numéros masqués ----------
{
  const W = f => env.withSecurityRulesDisabled(c => f(c.firestore()));
  await W(async d => {
    await d.doc('orders/cx1').set({ cid: 'cli', pid: 'drv', rid: 'res', status: 2, service: 'food', total: 5 });
    await d.doc('orders/cx2').set({ cid: 'cli', pid: 'drv', rid: 'res', status: 3, service: 'food', total: 5 });
    await d.doc('vcall/v1').set({ from: 'cli', to: 'drv', oid: 'cx1', st: 'live', at: 1, max: 120 });
    await d.doc('vcall/v2').set({ from: 'cli', to: 'drv', oid: 'cx1', st: 'ended', at: 1, max: 120 });
    await d.doc('vcallsec/v1').set({ uf: 'x', ut: 'y' });
    await d.doc('contacts/cx1').set({ cid: 'cli', cphone: '0999', pcode: '1234', rid: 'res' });
    await d.doc('contacts/cxold').set({ cid: 'cli', cphone: '0999', pphone: '0988', rid: 'res' });
    await d.doc('orders/cx3').set({ cid: 'cli', pid: 'drv', status: 1, service: 'taxi', total: 5 });
    await d.doc('contacts/cx3').set({ cid: 'cli', cphone: '0999' });
    await d.doc('staff/stfc').set({ rid: 'res', perms: ['orders'], name: 'Ali', at: 1 });
    await d.doc('staff/stfm').set({ rid: 'res', perms: ['menu'], name: 'Rami', at: 1 });
    await d.doc('chats/cx2_drv').set({ oid: 'cx2', cid: 'cli', pid: 'drv', at: 0, last: '', by: '' });
  });
  const ag = as('sup');
  await t('call: participants read it', drv.doc('vcall/v1').get(), true);
  await t('call: a stranger cannot read it', thief.doc('vcall/v1').get(), false);
  await W(d => d.doc('vcall/v3').set({ from: 'cli', to: 'res', tos: ['res', 'stf1'], oid: 'cx1', st: 'ring', at: 1, max: 120 }));
  await t('call: a restaurant employee who rings can read it', as('stf1').doc('vcall/v3').get(), true);
  await t('incoming calls query (tos array-contains)', as('stf1').collection('vcall').where('tos', 'array-contains', 'stf1').get(), true);
  await t('call: apps cannot create or change a call (server only)', cli.doc('vcall/v9').set({ from: 'cli', to: 'drv', st: 'live', at: 1, max: 999 }), false);
  await t('call: the duration limit cannot be changed by an app', cli.doc('vcall/v1').update({ max: 999 }), false);
  await t('TURN credentials never readable by apps', cli.doc('vcallsec/v1').get(), false);
  await t('signalling: participant sends an offer during the call', cli.doc('vcall/v1/sig/s1').set({ by: 'cli', t: 'offer', d: 'v=0', at: 2 }), true);
  await t('signalling: a stranger cannot inject or read', thief.doc('vcall/v1/sig/s2').set({ by: 'thief', t: 'cand', d: '{}', at: 2 }), false);
  await t('signalling: a stranger cannot read', thief.collection('vcall/v1/sig').get(), false);
  await t('signalling: nothing after the end of the call', cli.doc('vcall/v2/sig/s3').set({ by: 'cli', t: 'offer', d: 'v=0', at: 2 }), false);
  await t('statistics and quota: support team reads, apps cannot', ag.doc('connectusage/2026-12').get(), true);
  await t('statistics: a client cannot read them', cli.doc('vcallstats/2026-12-10').get(), false);
  // messagerie par commande
  await t('client ↔ restaurant conversation during the order', cli.doc('chats/cx1_res_c').set({ oid: 'cx1', cid: 'cli', pid: 'res', at: 0, last: '', by: '' }), true);
  await t('restaurant writes to the client (location, photo reference)', res.doc('chats/cx1_res_c/msgs/m1').set({ from: 'res', txt: '', at: 3, loc: { lat: 32.7, lon: 36.5 } }), true);
  await t('another restaurant cannot join', thief.doc('chats/cx1_thief_c').set({ oid: 'cx1', cid: 'cli', pid: 'thief', at: 0, last: '', by: '' }), false);
  await t('typing indicator', cli.doc('chats/cx1_res_c').update({ tc: 5 }), true);
  await t('photo in the conversation (≤ 900 KB)', cli.doc('chats/cx1_res_c/f/f1').set({ data: 'data:image/jpeg;base64,AA', mime: 'image/jpeg', by: 'cli', at: 4 }), true);
  await t('order finished → no new message', cli.doc('chats/cx2_drv/msgs/m2').set({ from: 'cli', txt: 'x', at: 5 }), false);
  await t('order finished → history still readable', cli.collection('chats/cx2_drv/msgs').get(), true);
  // numéros de téléphone : chauffeur ↔ client jamais ; le restaurant voit client et chauffeur ; l'équipe autorisée voit tout
  await t('the driver cannot read the client phone (food order)', drv.doc('contacts/cx1').get(), false);
  await t('the driver cannot read the client phone (taxi)', drv.doc('contacts/cx3').get(), false);
  await t('the driver cannot list client phones', drv.collection('contacts').where('cid', '==', 'cli').get(), false);
  await t('the driver cannot write his phone into the client contacts', drv.doc('contacts/cx1').update({ pphone: '0911' }), false);
  await t('the client cannot slip a driver phone into contacts', cli.doc('contacts/cx1').update({ pphone: '0911' }), false);
  await t('the client cannot move his contacts to another restaurant', cli.doc('contacts/cx1').update({ rid: 'thief' }), false);
  await t('the client reads his own contacts (pick-up code)', cli.doc('contacts/cx1').get(), true);
  await t('the client cannot read an old contacts doc holding the driver phone', cli.doc('contacts/cxold').get(), false);
  await t('the restaurant reads the client phone of an app order', res.doc('contacts/cx1').get(), true);
  await t('the restaurant lists the client phones of its orders', res.collection('contacts').where('rid', '==', 'res').get(), true);
  await t('a restaurant employee (orders) reads the client phone', as('stfc').doc('contacts/cx1').get(), true);
  await t('a restaurant employee without the orders right cannot read the client phone', as('stfm').doc('contacts/cx1').get(), false);
  await t('another restaurant cannot read the client phone', thief.doc('contacts/cx1').get(), false);
  await t('the restaurant reads the phone of an order it entered itself (phone order)', res.doc('contacts/st1').get(), true);
  await t('the support team reads the phones', ag.doc('contacts/cx1').get(), true);
  await t('the driver publishes his phone for the restaurant', drv.doc('dphone/cx1').set({ pid: 'drv', rid: 'res', ph: '0988', at: 1 }), true);
  await t('the driver cannot address his phone to another restaurant', drv.doc('dphone/cx1').set({ pid: 'drv', rid: 'thief', ph: '0988', at: 1 }), false);
  await t('a driver not assigned cannot publish a phone', thief.doc('dphone/cx1').set({ pid: 'thief', rid: 'res', ph: '0911', at: 1 }), false);
  await t('no driver phone for an order without restaurant (taxi)', drv.doc('dphone/cx3').set({ pid: 'drv', rid: '', ph: '0988', at: 1 }), false);
  await t('the restaurant reads the driver phone', res.doc('dphone/cx1').get(), true);
  await t('the restaurant lists the driver phones of its orders', res.collection('dphone').where('rid', '==', 'res').get(), true);
  await t('a restaurant employee (orders) reads the driver phone', as('stfc').doc('dphone/cx1').get(), true);
  await t('the client cannot read the driver phone', cli.doc('dphone/cx1').get(), false);
  await t('the client cannot list driver phones', cli.collection('dphone').where('rid', '==', 'res').get(), false);
  await t('another restaurant cannot read the driver phone', thief.doc('dphone/cx1').get(), false);
  await t('the support team reads the driver phone', ag.doc('dphone/cx1').get(), true);
  await t('the client cannot forge a driver phone', cli.doc('dphone/cx1').set({ pid: 'cli', rid: 'res', ph: '0911', at: 1 }), false);
  await t('restaurant business phone stays public (driver and client see it)', cli.doc('restos/res').get(), true);
  // plus de nouveaux messages vocaux (les photos, textes et positions restent)
  await t('voice file refused in the order chat', cli.doc('chats/cx1_res_c/f/f2').set({ data: 'data:audio/webm;base64,AA', mime: 'audio/webm', by: 'cli', at: 4 }), false);
  await t('voice message refused in the order chat', cli.doc('chats/cx1_res_c/msgs/m7').set({ from: 'cli', txt: '', at: 6, att: { fid: 'f2', kind: 'voice' } }), false);
  await t('photo message still allowed', cli.doc('chats/cx1_res_c/msgs/m8').set({ from: 'cli', txt: '', at: 6, att: { fid: 'f1', kind: 'img' } }), true);
  await t('only the settings team changes Speed Connect settings', cli.doc('config/connect').set({ on: true, max: 999 }), false);
  await W(d => d.doc('config/connect').delete());
}

// --- sécurité financière (audit décembre 2026) : chaque attaque trouvée doit être refusée ---
{ const W = f => env.withSecurityRulesDisabled(c => f(c.firestore()));
  await W(async d => { await d.doc('orders/fx1').set({ cid: 'cli', pid: 'drv', status: 1, total: 12.5, service: 'taxi', pname: 'Karim A' });
    await d.doc('orders/fx2').set({ cid: 'cli', status: 0, total: 12.5, km: 10, service: 'taxi', tried: [] });
    await d.doc('orders/fx3').set({ cid: 'cli', pid: 'drv', rid: 'res', status: 3, rstatus: 'picked', total: 15, sub: 12, fee: 3, service: 'food' });
    await d.doc('orders/fx4').set({ cid: 'cli', pid: 'drv', rid: 'res', status: 1, total: 15, sub: 12, fee: 3, service: 'food', rstatus: 'ready' });
    await d.doc('orders/fx5').set({ cid: 'cli', pid: 'drv', status: 1, total: 12.5, km: 10, service: 'taxi', from: 'soueida-centre', fromPos: { lat: 32.70, lon: 36.56 }, to: 'shahba' }); });
  const neg = { cid: 'cli', cname: 'C', service: 'taxi', status: 0, km: 2, total: 1.6, rid: 'sample1', sub: -10000, tried: [] };
  await t('ATTACK refused: order with a negative sub-total', mko(cli, 'cli', 'fxa', neg), false);
  await t('ATTACK refused: discount without a promo code', mko(cli, 'cli', 'fxb', { cid: 'cli', cname: 'C', service: 'taxi', status: 0, km: 2, total: 0, cdisc: 10, tried: [] }), false);
  await t('ATTACK refused: negative distance', mko(cli, 'cli', 'fxc', { cid: 'cli', cname: 'C', service: 'taxi', status: 0, km: -50, total: 0.1, tried: [] }), false);
  await t('ATTACK refused: client takes the driver slot of an accepted order', cli.doc('orders/fx1').update({ pid: 'cli' }), false);
  await t('ATTACK refused: client renames the driver of an accepted order', cli.doc('orders/fx1').update({ pname: 'X' }), false);
  await t('ATTACK refused: client lowers the price before acceptance', cli.doc('orders/fx2').update({ total: 0.01 }), false);
  await t('client may still raise his offer before acceptance', cli.doc('orders/fx2').update({ total: 14 }), true);
  await t('client may still cancel before acceptance', cli.doc('orders/fx2').update({ status: -1 }), true);
  await t('ATTACK refused: new destination with a fake distance (km 0)', cli.doc('orders/fx5').update({ to: 'shahba', toPos: { lat: 32.85, lon: 36.63 }, km: 0, total: 1.0, dchg: 1, dchgAt: 1 }), false);
  await W(d => d.doc('orders/fx6').set({ cid: 'cli', pid: 'drv', status: 1, total: 12.5, km: 10, service: 'taxi', from: 'soueida-centre', to: 'shahba' }));
  await t('ATTACK refused: village pickup, new destination dividing the price', cli.doc('orders/fx6').update({ to: 'x', toPos: { lat: 32.71, lon: 36.57 }, km: 0.1, total: 1.2, dchg: 1, dchgAt: 1 }), false);
  await t('new destination with the real distance accepted', cli.doc('orders/fx5').update({ to: 'shahba', toPos: { lat: 32.85, lon: 36.63 }, km: 19, total: 20, dchg: 1, dchgAt: 1 }), true);
  await t('ATTACK refused: restaurant cancels a delivered order', res.doc('orders/fx3').update({ status: -1 }), false);
  await t('restaurant may still cancel before pickup', res.doc('orders/fx4').update({ status: -1, rstatus: 'rejected' }), true);
  await W(d => d.doc('orders/fx4').update({ status: 1, rstatus: 'ready' }));
  await W(d => d.doc('wallets/cli').set({ bal: 5000 }, { merge: true }));
  const payX = (oid, amt, sh, fee, bal) => { const b = cli.batch(); b.set(cli.doc('tx/' + oid), { cid: 'cli', oid, amt, sh, to: Object.keys(sh), fee, c: 10, cl: {}, at: 4 }); b.set(cli.doc('wallets/cli'), { bal, op: 'pay', ref: oid, at: 4 }, { merge: true }); b.set(cli.doc('orders/' + oid), { paid: 'wallet' }, { merge: true }); return b.commit(); };
  await t('ATTACK refused: wallet payment that leaves out the restaurant', payX('fx4', 1500, { drv: 1350 }, 150, 3500), false);
  await t('ATTACK refused: driver raises his own cash-debt limit', drv.doc('pros/drv').update({ cashMax: 999999 }), false);
}

// --- numéros de commande séquentiels : un compteur par restaurant (r_<rid>), un pour les taxis ---
{ const F = { cid: 'cli', status: 0, service: 'food', rid: 'res', rstatus: 'new', sub: 4, fee: 0.8, total: 4.8, km: 2 };
  const X = { cid: 'cli', status: 0, service: 'taxi', total: 2.1, km: 3 };
  // commande + compteur dans le même lot (comme la transaction de l'appli)
  const sqo = (id, data, key, n, cnt = { n, oid: id }) => { const T = lo(), b = cli.batch(); b.set(cli.doc('orders/' + id), { ...data, createdAt: T }); b.set(cli.doc('private/cli'), { lastOrd: T }, { merge: true }); if (key) b.set(cli.doc('counters/' + key), cnt); return b.commit(); };
  await t('restaurant n° 1: first order of the restaurant', sqo('sq1', { ...F, rno: 1, no: '0001' }, 'r_res', 1), true);
  await t('restaurant n° 2: next order', sqo('sq2', { ...F, rno: 2, no: '0002' }, 'r_res', 2), true);
  await t('ATTACK refused: reuse of n° 2', sqo('sq3', { ...F, rno: 2, no: '0002' }, 'r_res', 2), false);
  await t('ATTACK refused: number skipped (4 after 2)', sqo('sq3b', { ...F, rno: 4, no: '0004' }, 'r_res', 4), false);
  await t('ATTACK refused: number without the counter', sqo('sq3c', { ...F, rno: 3, no: '0003' }), false);
  await t('ATTACK refused: counter moved without its order', (() => { const b = cli.batch(); b.set(cli.doc('counters/r_res'), { n: 3, oid: 'ghost' }); return b.commit(); })(), false);
  await t('ATTACK refused: counter of another restaurant', sqo('sq3d', { ...F, rno: 1, no: '0001' }, 'r_other', 1), false);
  await t('ATTACK refused: counter linked to another order', sqo('sq3e', { ...F, rno: 3, no: '0003' }, 'r_res', 3, { n: 3, oid: 'sq1' }), false);
  await t('restaurant n° 3 after the refusals (no gap, no reuse)', sqo('sq4', { ...F, rno: 3, no: '0003' }, 'r_res', 3), true);
  await t('taxi n° 1 (independent counter)', sqo('tq1', { ...X, tno: 1, no: '0001' }, 'taxi', 1), true);
  await t('taxi n° 2', sqo('tq2', { ...X, tno: 2, no: '0002' }, 'taxi', 2), true);
  await t('ATTACK refused: taxi number on a food order', sqo('tq3', { ...F, tno: 3, no: '0003' }, 'taxi', 3), false);
  await t('ATTACK refused: restaurant number on a taxi', sqo('tq4', { ...X, rno: 4, no: '0004' }, 'r_res', 4), false);
  await t('older app: order without sequential number still accepted', sqo('sq5', { ...F, no: '0417' }), true);
  // annulée : garde son numéro ; le compteur ne recule jamais
  await t('client cancels n° 3', cli.doc('orders/sq4').update({ status: -1 }), true);
  await t('ATTACK refused: counter moved back after a cancellation', (() => { const b = cli.batch(); b.set(cli.doc('counters/r_res'), { n: 2, oid: 'sq4' }); return b.commit(); })(), false);
  await t('next order gets n° 4 (n° 3 never reused)', sqo('sq6', { ...F, rno: 4, no: '0004' }, 'r_res', 4), true);
  await t('ATTACK refused: client changes the number of his order', cli.doc('orders/sq6').update({ rno: 1, no: '0001' }), false);
  // le restaurant (commande reçue par téléphone) utilise le même compteur
  { const b = res.batch(); b.set(res.doc('orders/sq7'), { cid: 'res', src: 'store', rid: 'res', status: 0, service: 'food', rstatus: 'accepted', sub: 4, fee: 0.8, total: 4.8, km: 2, rno: 5, no: '0005' }); b.set(res.doc('counters/r_res'), { n: 5, oid: 'sq7' });
    await env.withSecurityRulesDisabled(c => c.firestore().doc('restos/res').update({ status: 'approved' }));
    await t('restaurant phone order: n° 5 on the same counter', b.commit(), true); }
  { let c = null; await env.withSecurityRulesDisabled(async x => { c = (await x.firestore().doc('counters/r_res').get()).data(); }); t2('restaurant counter = 5', c && c.n === 5, c); }
}

// --- photos des plats hors de la fiche restaurant (mimg/{sha256}) ---
{ const img = 'data:image/webp;base64,' + 'UklGRkAAAABXRUJQVlA4'.repeat(50), h = createHash('sha256').update(img).digest('hex'), now = Date.now();
  const other = 'data:image/jpeg;base64,/9j/4AAQ', ho = createHash('sha256').update(other).digest('hex');
  await t('restaurant stores a dish photo under its content hash', res.doc('mimg/' + h).set({ d: img, rid: 'res', at: now }), true);
  await t('anyone reads a dish photo', env.unauthenticatedContext().firestore().doc('mimg/' + h).get(), true);
  await t('dish photos cannot be listed', cli.collection('mimg').get(), false);
  await t('a dish photo cannot be replaced', res.doc('mimg/' + h).set({ d: img, rid: 'res', at: now + 1 }), false);
  await t('the id must be the hash of the photo', res.doc('mimg/' + ho).set({ d: img, rid: 'res', at: now }), false);
  await t('a client cannot store photos', cli.doc('mimg/' + ho).set({ d: other, rid: 'cli', at: now }), false);
  await t('a restaurant cannot store a photo for another restaurant', thief.doc('mimg/' + ho).set({ d: other, rid: 'res', at: now }), false);
  await t('only images are accepted', res.doc('mimg/' + createHash('sha256').update('data:text/html;base64,PGI+').digest('hex')).set({ d: 'data:text/html;base64,PGI+', rid: 'res', at: now }), false);
  await t('no extra fields on a dish photo', res.doc('mimg/' + ho).set({ d: other, rid: 'res', at: now, x: 1 }), false);
  await t('a restaurant employee with « menu » stores a photo', as('stfm').doc('mimg/' + ho).set({ d: other, rid: 'res', at: now }), true);
}


// --- facturation hebdomadaire des restaurants : statuts, historique obligatoire, pas de double facture ni double règlement ---
{
  const fin = as('fin'), fin2 = as('fin2'), aud = as('aud'), WK = 1795986000000, ID = 'i_' + WK + '_res', FP = 'a'.repeat(64);
  const base = { rid: 'res', wk: WK, no: 'SPD-20261130-RES', rate: 10, rates: [10], n: 2, salesC: 3000, commC: 300, directC: 0, nDirect: 0, cashC: 1000, elecC: 2000, walC: 1800, cashCommC: 100, prevC: 0, prevDueC: 0, wdbackC: 0, adj: [], adjC: 0, netC: 1700, lines: [] };
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore();
    await f.doc('admins/fin2').set({ role: 'staff', active: true, perms: { finance: true } });
    await f.doc('wallets/res').set({ bal: 2500, op: 'x', ref: 'x', at: 1 });
    await f.doc('orders/cx1').set({ cid: 'cli', rid: 'res', pid: 'drv', status: -1, rstatus: 'accepted', service: 'food', total: 5, sub: 4 });
    await f.doc('orders/rf1').set({ cid: 'cli', rid: 'res', pid: 'drv', status: 3, rstatus: 'picked', service: 'food', total: 12, sub: 10, no: '771' });
    await f.doc('orders/rf2').set({ cid: 'cli', rid: 'res', pid: 'drv', status: 3, rstatus: 'picked', service: 'food', total: 9, sub: 7, no: '772' });
    await f.doc('orders/rf3').set({ cid: 'cli', rid: 'res', pid: 'drv', status: 3, rstatus: 'picked', service: 'food', total: 9, sub: 7, no: '773' });
    await f.doc('restos/res2').set({ name: 'Autre', status: 'approved' }); await f.doc('wallets/res2').set({ bal: 900, op: 'x', ref: 'x', at: 1 }); });
  const lg = (db, by, rev, from, to, act = to) => [db.doc('invlog/' + ID + '_' + rev), { inv: ID, rev, act, from, to, by, at: rev }];
  const step = (db, upd, rev, from, to, extra = [], act = to, by = db === fin ? 'fin' : db === fin2 ? 'fin2' : 'x') => { const b = db.batch(); b.set(db.doc('inv/' + ID), { ...upd, rev }, { merge: true }); const [r, d] = lg(db, by, rev, from, to, act); b.set(r, d); extra.forEach(([p, d2, o]) => b.set(db.doc(p), d2, o || {})); return b.commit(); };
  const create = (db, data, by = 'fin', id = ID, extra = []) => { const b = db.batch(); b.set(db.doc('inv/' + id), data); b.set(db.doc('invlog/' + id + '_1'), { inv: id, rev: 1, act: 'gen', from: '', to: 'pending', by, at: 1 }); extra.forEach(([p, d]) => b.set(db.doc(p), d)); return b.commit(); };
  await t('restaurant cannot create its own invoice', create(res, { ...base, status: 'pending', pub: false, rev: 1 }, 'res'), false);
  await t('finance: invoice id must be week + restaurant', create(fin, { ...base, status: 'pending', pub: false, rev: 1 }, 'fin', 'i_1_res'), false);
  await t('finance: wrong total refused', create(fin, { ...base, netC: 9999, status: 'pending', pub: false, rev: 1 }), false);
  await t('finance: cannot create an invoice already published', create(fin, { ...base, status: 'validated', pub: true, rev: 1 }), false);
  // solde antérieur : une seule fois, jamais plus que le solde réel, avec son repère
  await t('previous balance without its marker refused', create(fin, { ...base, prevC: 700, netC: 2400, status: 'pending', pub: false, rev: 1 }), false);
  await t('absurd previous balance refused', create(fin, { ...base, prevC: 200000000, netC: 200001700, status: 'pending', pub: false, rev: 1 }, 'fin', ID, [['invprev/res', { inv: ID, prevC: 200000000, at: 1 }]]), false);
  await t('negative previous balance refused', create(fin, { ...base, prevC: -100, netC: 1600, status: 'pending', pub: false, rev: 1 }), false);
  await t('finance creates the weekly invoice with its previous balance (once)', create(fin, { ...base, prevC: 700, netC: 2400, status: 'pending', pub: false, rev: 1 }, 'fin', ID, [['invprev/res', { inv: ID, prevC: 700, at: 1 }]]), true);
  await t('second invoice for the same week refused (no double invoicing)', create(fin, { ...base, status: 'pending', pub: false, rev: 1 }), false);
  { const ID2 = 'i_' + (WK + 7 * 864e5) + '_res'; const b = fin.batch(); b.set(fin.doc('inv/' + ID2), { ...base, wk: WK + 7 * 864e5, prevC: 700, netC: 2400, status: 'pending', pub: false, rev: 1 }); b.set(fin.doc('invlog/' + ID2 + '_1'), { inv: ID2, rev: 1, act: 'gen', from: '', to: 'pending', by: 'fin', at: 1 }); b.set(fin.doc('invprev/res'), { inv: ID2, prevC: 700, at: 2 });
    await t('previous balance can never be invoiced a second time', b.commit(), false); }
  await t('previous-balance marker cannot be removed', fin.doc('invprev/res').delete(), false);
  await t('previous balance frozen afterwards', step(fin, { prevC: 0, netC: 1700 }, 2, 'pending', 'pending', [], 'recalc'), false);
  await t('restaurant cannot read an invoice awaiting validation', res.doc('inv/' + ID).get(), false);
  await t('auditor reads invoices', aud.doc('inv/' + ID).get(), true);
  await t('change without history line refused', fin.doc('inv/' + ID).set({ adjC: -200, netC: 2200, rev: 2 }, { merge: true }), false);
  // remboursements : qui les prend en charge
  const rp = (db, oid, d) => db.doc('refresp/rp_' + oid).set({ oid, amtC: 500, why: 'plat oublié', inv: '', by: db === fin ? 'fin' : 'x', at: 1, ...d });
  await t('refund borne by the restaurant recorded', rp(fin, 'rf1', { bearer: 'resto', who: 'res' }), true);
  await t('refund borne by the driver recorded', rp(fin, 'rf2', { bearer: 'driver', who: 'drv' }), true);
  await t('refund borne by Speed recorded', rp(fin, 'rf3', { bearer: 'speed', who: '' }), true);
  await t('refund charged to someone not on the order refused', rp(fin, 'cx1', { bearer: 'resto', who: 'res2' }), false);
  await t('refund above the order price refused', fin.doc('refresp/rp_cx1').set({ oid: 'cx1', amtC: 9999, why: 'trop', inv: '', bearer: 'speed', who: '', by: 'fin', at: 1 }), false);
  await t('one refund record per order', rp(fin, 'rf1', { bearer: 'speed', who: '' }), false);
  await t('restaurant cannot record a refund', rp(res, 'cx1', { bearer: 'speed', who: '' }), false);
  await t('driver reads the refunds charged to him', drv.collection('refresp').where('who', '==', 'drv').get(), true);
  await t('refund applied to the pending invoice (same operation as the adjustment)', step(fin, { adj: [{ amtC: -500, why: 'Remboursement 771', rp: 'rp_rf1' }], adjC: -500, netC: 1900 }, 2, 'pending', 'pending', [['refresp/rp_rf1', { inv: ID, invAt: 2 }, { merge: true }]], 'adj'), true);
  await t('refund cannot be applied twice', step(fin, { adj: [{ amtC: -500 }, { amtC: -500 }], adjC: -1000, netC: 1400 }, 3, 'pending', 'pending', [['refresp/rp_rf1', { inv: 'i_1_res', invAt: 3 }, { merge: true }]], 'adj'), false);
  await t('refund cannot be applied without updating the invoice', fin.doc('refresp/rp_rf1').set({ inv: 'autre', invAt: 4 }, { merge: true }), false);
  await t('cannot pay before validation', step(fin, { status: 'paid', paidC: 1900, payAt: 1, payMode: 'cash', fp: FP }, 3, 'pending', 'paid'), false);
  // deux validations en même temps (deux employés) : une seule réussit
  { const r = await Promise.allSettled([step(fin, { status: 'validated', pub: true }, 3, 'pending', 'validated'), step(fin2, { status: 'validated', pub: true }, 3, 'pending', 'validated')]);
    t2('two simultaneous validations: exactly one succeeds', r.filter(x => x.status === 'fulfilled').length === 1, r.map(x => x.status)); }
  await t('restaurant reads its validated invoice', res.doc('inv/' + ID).get(), true);
  await t('restaurant lists its published invoices', res.collection('inv').where('rid', '==', 'res').where('pub', '==', true).get(), true);
  await t('other restaurant cannot read it', thief.doc('inv/' + ID).get(), false);
  await t('amounts frozen after validation', step(fin, { status: 'due', netC: 99999, walC: 99999 + 100 - 700 + 500 }, 4, 'validated', 'due'), false);
  await t('cannot unpublish', step(fin, { status: 'due', pub: false }, 4, 'validated', 'due'), false);
  await t('awaiting payment', step(fin, { status: 'due' }, 4, 'validated', 'due'), true);
  await t('history line cannot be rewritten', fin.doc('invlog/' + ID + '_4').set({ inv: ID, rev: 4, act: 'x', from: 'a', to: 'b', by: 'fin', at: 9 }), false);
  const PAY = { status: 'paid', paidC: 1900, payAt: 5, payMode: 'sham', payRef: 'SC-1', fp: FP }, share = 1800 + 700;
  const ok = (by = 'fin') => [['wallets/res', { bal: 2500 - share, op: 'inv', ref: ID, at: 5 }], ['cashset/inv_' + ID, { who: 'res', kind: 'r', amt: 1, by, at: 5 }]];
  await t('paid without taking the share (week + previous balance) from the balance refused', step(fin, PAY, 5, 'due', 'paid', [ok()[1]]), false);
  await t('balance taken only for the week (previous balance forgotten) refused', step(fin, PAY, 5, 'due', 'paid', [['wallets/res', { bal: 2500 - 1800, op: 'inv', ref: ID, at: 5 }], ok()[1]]), false);
  await t('balance would become negative: refused', step(fin, PAY, 5, 'due', 'paid', [['wallets/res', { bal: -1, op: 'inv', ref: ID, at: 5 }], ok()[1]]), false);
  await t('paid amount must equal the net', step(fin, { ...PAY, paidC: 1700 }, 5, 'due', 'paid', ok()), false);
  await t('paid without document fingerprint refused', step(fin, { ...PAY, fp: '' }, 5, 'due', 'paid', ok()), false);
  await t('auditor cannot record a payment', step(aud, PAY, 5, 'due', 'paid', ok('aud')), false);
  // deux règlements en même temps : un seul passe ; le solde n'est débité qu'une fois
  { const r = await Promise.allSettled([step(fin, PAY, 5, 'due', 'paid', ok()), step(fin2, PAY, 5, 'due', 'paid', ok('fin2'))]);
    t2('two simultaneous payments: exactly one succeeds', r.filter(x => x.status === 'fulfilled').length === 1, r.map(x => x.status)); }
  await env.withSecurityRulesDisabled(async c => { const w = (await c.firestore().doc('wallets/res').get()).data(); t2('balance debited once (25,00 − 18,00 − 7,00 = 0)', w.bal === 0 && w.op === 'inv', w); });
  // reprise après coupure : le même règlement renvoyé une 2e fois est refusé (rien n'est doublé)
  await t('payment sent again after a connection cut: refused', step(fin, PAY, 6, 'due', 'paid', ok()), false);
  await t('paid invoice cannot be modified', step(fin, { payRef: 'autre' }, 6, 'paid', 'paid'), false);
  await t('paid invoice cannot go back to dispute', step(fin, { status: 'dispute', dispute: 'x' }, 6, 'paid', 'dispute'), false);
  await t('no second payment on the balance with the same invoice', fin.doc('wallets/res').set({ bal: 0, op: 'inv', ref: ID, at: 7 }), false);
  await t('invoices cannot be deleted', fin.doc('inv/' + ID).delete(), false);
  // historique des commissions
  await t('commission change logged by the settings team', boss.doc('commlog/c1').set({ k: 'rcomm', from: 12, v: 20, at: 5, by: 'boss' }), true);
  await t('commission history cannot be rewritten', boss.doc('commlog/c1').set({ k: 'rcomm', from: 12, v: 5, at: 5, by: 'boss' }), false);
  await t('finance alone cannot log a commission change', fin.doc('commlog/c2').set({ k: 'rcomm', from: 12, v: 20, at: 5, by: 'fin' }), false);
  // coordonnées et logo de Speed
  await t('finance edits Speed official details', fin.doc('config/billing').set({ name: 'Speed', tid: 'SY-1' }, { merge: true }), true);
  await t('a restaurant cannot edit Speed details', res.doc('config/billing').set({ name: 'X' }, { merge: true }), false);
  await t('logo stored once under its fingerprint', fin.doc('brand/h1').set({ d: 'data:image/png;base64,AAAA', at: 1 }), true);
  await t('logo cannot be replaced (old invoices keep theirs)', fin.doc('brand/h1').set({ d: 'data:image/png;base64,BBBB', at: 2 }), false);
  await t('only images as logo', fin.doc('brand/h2').set({ d: 'data:text/html;base64,AAAA', at: 1 }), false);
  // comptes chauffeur et restaurant : soldes séparés ; retrait du chauffeur seulement
  const wdr = (db, u, id, amt, bal) => { const b = db.batch(); b.set(db.doc('wd/' + id), { uid: u, amt, to: '09', status: 'pending', at: 8 }); b.set(db.doc('wallets/' + u), { bal, op: 'wd', ref: id, at: 8 }, { merge: true }); return b.commit(); };
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('private/drv2').set({ role: 'pro', pro: { fn: 'Ali' } }); await f.doc('wallets/drv2').set({ bal: 1000, op: 'x', ref: 'x', at: 1 });
    await f.doc('private/res3').set({ role: 'resto', resto: { fn: 'Ali' } }); await f.doc('restos/res3').set({ name: 'Ali Food' }); await f.doc('wallets/res3').set({ bal: 4000, op: 'x', ref: 'x', at: 1 });
    await f.doc('private/hyb').set({ role: 'pro', pro: { fn: 'H' } }); await f.doc('restos/hyb').set({ name: 'Mélange' }); await f.doc('wallets/hyb').set({ bal: 500, op: 'x', ref: 'x', at: 1 }); });
  await t('driver account withdraws its earnings', wdr(as('drv2'), 'drv2', 'wd_d1', 300, 700), true);
  await t('restaurant account of the same person cannot withdraw', wdr(as('res3'), 'res3', 'wd_r1', 300, 3700), false);
  await t('driver cannot withdraw from the restaurant balance', wdr(as('drv2'), 'res3', 'wd_x1', 300, 3700), false);
  await t('driver cannot touch the restaurant balance', as('drv2').doc('wallets/res3').set({ bal: 0, op: 'wd', ref: 'wd_d1', at: 9 }), false);
  await t('an account that is also a restaurant cannot withdraw', wdr(as('hyb'), 'hyb', 'wd_h1', 100, 400), false);
  { const b = res.batch(); b.set(res.doc('wd/wr1'), { uid: 'res', amt: 100, to: '09', status: 'pending', at: 8 }); b.set(res.doc('wallets/res'), { bal: 0, op: 'wd', ref: 'wr1', at: 8 }, { merge: true }); await t('restaurant cannot request a withdrawal any more', b.commit(), false); }
  // anciennes demandes de retrait : traitées une seule fois, jamais effacées ; un retrait refusé de restaurant est imputé une seule fois
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('wd/old1').set({ uid: 'res2', amt: 300, to: '09', status: 'pending', at: 1 }); });
  { const b = fin.batch(); b.set(fin.doc('wd/old1'), { status: 'rejected', doneAt: 2, inv: '' }, { merge: true }); b.set(fin.doc('wallets/res2'), { bal: 1200, op: 'adm', ref: 'old1', at: 2 }, { merge: true });
    await t('old withdrawal refused once (money back on the balance)', b.commit(), true); }
  await t('a processed withdrawal cannot be processed again', fin.doc('wd/old1').set({ status: 'done', doneAt: 3 }, { merge: true }), false);
  await t('withdrawal amount cannot be changed', fin.doc('wd/old1').set({ amt: 1 }, { merge: true }), false);
  await t('withdrawal requests cannot be deleted', fin.doc('wd/old1').delete(), false);
  await t('refused withdrawal applied to an invoice', fin.doc('wd/old1').set({ inv: 'i_x_res2' }, { merge: true }), true);
  await t('refused withdrawal cannot be applied twice', fin.doc('wd/old1').set({ inv: 'i_y_res2' }, { merge: true }), false);
  // 1re facture avec commissions en espèces antérieures et retrait refusé repris : montants figés, règlement complet
  { const ID3 = 'i_' + WK + '_res2', b3 = { ...base, rid: 'res2', walC: 0, cashCommC: 0, prevC: 900, prevDueC: 200, wdbackC: 0, netC: 700 };
    const b = fin.batch(); b.set(fin.doc('inv/' + ID3), { ...b3, status: 'pending', pub: false, rev: 1 }); b.set(fin.doc('invlog/' + ID3 + '_1'), { inv: ID3, rev: 1, act: 'gen', from: '', to: 'pending', by: 'fin', at: 1 }); b.set(fin.doc('invprev/res2'), { inv: ID3, prevC: 900, prevDueC: 200, at: 1 });
    await t('first invoice with earlier cash commissions due', b.commit(), true);
    const b2 = fin.batch(); b2.set(fin.doc('inv/' + ID3), { prevDueC: 0, netC: 900, rev: 2 }, { merge: true }); b2.set(fin.doc('invlog/' + ID3 + '_2'), { inv: ID3, rev: 2, act: 'recalc', from: 'pending', to: 'pending', by: 'fin', at: 2 });
    await t('earlier commissions cannot be removed afterwards', b2.commit(), false);
    const bw = fin.batch(); bw.set(fin.doc('inv/' + ID3), { wdbackC: 300, netC: 1000, rev: 2 }, { merge: true }); bw.set(fin.doc('invlog/' + ID3 + '_2'), { inv: ID3, rev: 2, act: 'recalc', from: 'pending', to: 'pending', by: 'fin', at: 2 });
    await t('refused-withdrawal amount cannot be added after creation', bw.commit(), false); }
  // chaque restaurant ne voit que ses propres factures
  await t('a restaurant cannot list all invoices', res.collection('inv').get(), false);
  await t('a restaurant cannot list another restaurant’s invoices', res.collection('inv').where('rid', '==', 'res2').where('pub', '==', true).get(), false);
  await t('a restaurant cannot read invoice history', res.collection('invlog').get(), false);
  // commande annulée : le restaurant ne peut plus la marquer « remise au livreur »
  await t('cancelled order cannot be marked picked by the restaurant', res.doc('orders/cx1').update({ rstatus: 'picked' }), false);
}
// --- équipe Speed Admin : le rôle choisi est enregistré tel quel, historique obligatoire, aucun privilège non autorisé ---
{
  const PR = { region: ['orders', 'drivers', 'restos', 'clients'], finance: ['finance'], dispatch: ['orders'], sales: ['restos', 'drivers'], support: ['support', 'clients', 'orders'], marketing: ['marketing'], audit: ['audit'] };
  const ALL = ['orders', 'drivers', 'restos', 'clients', 'finance', 'settings', 'marketing', 'support', 'audit', 'tech'];
  const permsOf = k => Object.fromEntries(ALL.map(p => [p, PR[k].includes(p)]));
  let T0 = 1000;
  const tw = (db, by, uid, data, opt = {}) => { const at = ++T0, b = db.batch(); b.set(db.doc('admins/' + uid), { ...data, updAt: at }, { merge: true });
    if (!opt.nolog) b.set(db.doc('teamlog/' + uid + '_' + at), { uid, by, at, act: 'x' }); return b.commit(); };
  for (const k of Object.keys(PR)) await t(`owner creates a team member with the role « ${k} »`, tw(boss, 'boss', 'tm_' + k, { role: 'staff', name: k, perms: permsOf(k), preset: k, active: true }), true);
  await t('owner changes a member role (finance → support) and it is saved', tw(boss, 'boss', 'tm_finance', { role: 'staff', perms: permsOf('support'), preset: 'support' }), true);
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore(), d = (await f.doc('admins/tm_finance').get()).data(); t2('role stored exactly as chosen', d.preset === 'support' && d.perms.support && !d.perms.finance && d.role === 'staff', d);
    const L = await f.collection('teamlog').where('uid', '==', 'tm_finance').get(); t2('every role change kept in the history', L.size === 2, L.size); });
  await tw(boss, 'boss', 'tm_finance', { role: 'staff', perms: permsOf('finance'), preset: 'finance' });
  await t('role change without history line refused', tw(boss, 'boss', 'tm_sales', { role: 'staff', perms: permsOf('region'), preset: 'region' }, { nolog: true }), false);
  await t('history cannot be rewritten', boss.doc('teamlog/tm_region_1001').set({ uid: 'tm_region', by: 'boss', at: 1001, act: 'y' }), false);
  await t('history cannot be deleted', boss.doc('teamlog/tm_region_1001').delete(), false);
  await t('a member can never be made owner from the app', tw(boss, 'boss', 'tm_x', { role: 'owner', perms: {}, active: true }), false);
  await t('a member without role refused', tw(boss, 'boss', 'tm_y', { name: 'x', perms: { orders: true }, active: true }), false);
  await t('unknown right refused', tw(boss, 'boss', 'tm_z', { role: 'staff', perms: { orders: true, superadmin: true }, active: true }), false);
  await t('unknown role preset refused', tw(boss, 'boss', 'tm_z', { role: 'staff', perms: { orders: true }, preset: 'god', active: true }), false);
  await t('a team member cannot change his own role', tw(as('tm_dispatch'), 'tm_dispatch', 'tm_dispatch', { role: 'staff', perms: permsOf('region'), preset: 'region' }), false);
  await t('a team member cannot change another member', tw(as('tm_region'), 'tm_region', 'tm_audit', { role: 'staff', perms: permsOf('finance') }), false);
  await t('a team member cannot create an admin', tw(as('tm_support'), 'tm_support', 'tm_new', { role: 'staff', perms: permsOf('finance'), active: true }), false);
  await t('a team member cannot write the history', as('tm_audit').doc('teamlog/tm_audit_5').set({ uid: 'tm_audit', by: 'tm_audit', at: 5 }), false);
  // le propriétaire garde ses accès
  await t('owner cannot delete himself', boss.doc('admins/boss').delete(), false);
  await t('owner cannot demote himself', boss.doc('admins/boss').set({ role: 'staff' }, { merge: true }), false);
  await t('owner cannot deactivate himself', boss.doc('admins/boss').set({ active: false }, { merge: true }), false);
  await t('owner can update his public name', boss.doc('admins/boss').set({ pub: 'Équipe Speed' }, { merge: true }), true);
  await t('owner keeps full access (prices)', boss.doc('config/tarifs').set({ comm: 10 }, { merge: true }), true);
  await t('owner keeps full access (balances)', boss.doc('wallets/res').get(), true);
  // « owner » écrit sur une autre fiche que celle du propriétaire identifié par son UID : aucun droit
  await env.withSecurityRulesDisabled(async c => { await c.firestore().doc('admins/fakeowner').set({ role: 'owner', active: true }); });
  await t('fake owner (role owner, other UID): cannot read balances', as('fakeowner').doc('wallets/res').get(), false);
  await t('fake owner: cannot manage the team', tw(as('fakeowner'), 'fakeowner', 'tm_hack2', { role: 'staff', perms: permsOf('finance'), active: true }), false);
  await t('fake owner: cannot change prices', as('fakeowner').doc('config/tarifs').set({ comm: 1 }, { merge: true }), false);
  // comptes sans rôle ou au rôle inconnu : AUCUN droit (la faille « sans rôle = propriétaire » est fermée)
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('admins/norole').set({ name: 'ancien', active: true }); await f.doc('admins/badrole').set({ role: 'superadmin', active: true, perms: { finance: true } });
    await f.doc('admins/permsnorole').set({ active: true, perms: { finance: true, settings: true } }); });
  for (const [u, lbl] of [['norole', 'without role'], ['badrole', 'with an unknown role'], ['permsnorole', 'with rights but no role']]) {
    await t(`account ${lbl}: cannot read balances`, as(u).doc('wallets/res').get(), false);
    await t(`account ${lbl}: cannot change prices`, as(u).doc('config/tarifs').set({ comm: 1 }, { merge: true }), false);
    await t(`account ${lbl}: cannot manage the team`, tw(as(u), u, 'tm_hack', { role: 'staff', perms: permsOf('finance'), active: true }), false);
    await t(`account ${lbl}: cannot give itself the owner role`, as(u).doc('admins/' + u).set({ role: 'owner' }, { merge: true }), false);
  }
  await t('owner assigns a role to an account without role (unblocks it)', tw(boss, 'boss', 'norole', { role: 'staff', perms: permsOf('dispatch'), preset: 'dispatch' }), true);
  await t('…then it gets only that role’s rights', as('norole').collection('orders').limit(1).get(), true);
  await t('…and still no balances', as('norole').doc('wallets/res').get(), false);
  // chaque rôle n'a que ses propres droits
  const can = async (k, name, p, ok) => t(`role « ${k} » ${ok ? 'can' : 'cannot'} ${name}`, p, ok);
  await can('finance', 'read balances', as('tm_finance').doc('wallets/res').get(), true);
  await can('finance', 'edit prices', as('tm_finance').doc('config/tarifs').set({ comm: 99 }, { merge: true }), false);
  await can('dispatch', 'read balances', as('tm_dispatch').doc('wallets/res').get(), false);
  await can('dispatch', 'read orders', as('tm_dispatch').collection('orders').limit(1).get(), true);
  await can('region', 'read balances', as('tm_region').doc('wallets/res').get(), false);
  await can('sales', 'read balances', as('tm_sales').doc('wallets/res').get(), false);
  await can('support', 'record a refund responsibility', as('tm_support').doc('refresp/rp_cx9').set({ oid: 'cx9', amtC: 1, why: 'xxx', inv: '', bearer: 'speed', who: '', by: 'tm_support', at: 1 }), false);
  await can('marketing', 'edit prices', as('tm_marketing').doc('config/tarifs').set({ comm: 1 }, { merge: true }), false);
  await can('audit', 'read balances', as('tm_audit').doc('wallets/res').get(), true);
  await can('audit', 'change a balance', as('tm_audit').doc('wallets/res').set({ bal: 1, op: 'adm', ref: 'x', at: 1 }), false);
  // modification des droits personnalisés effectivement appliquée
  await tw(boss, 'boss', 'tm_marketing', { role: 'staff', perms: { ...permsOf('marketing'), settings: true }, preset: '' });
  await can('marketing + settings (custom)', 'edit prices', as('tm_marketing').doc('config/tarifs').set({ comm: 10 }, { merge: true }), true);
  await tw(boss, 'boss', 'tm_marketing', { role: 'staff', perms: permsOf('marketing'), preset: 'marketing' });
  await can('marketing (right removed again)', 'edit prices', as('tm_marketing').doc('config/tarifs').set({ comm: 10 }, { merge: true }), false);
  // membre désactivé : plus aucun droit
  await tw(boss, 'boss', 'tm_audit', { role: 'staff', active: false, perms: permsOf('audit'), preset: 'audit' });
  await can('audit (deactivated)', 'read balances', as('tm_audit').doc('wallets/res').get(), false);
}
// ---------- Taxi / Repas : 3 niveaux d'autorisation (Speed Admin → flotte → chauffeur → préférence) ----------
{
  const now = Date.now(), o = (id, svc) => ({ cid: 'cli', status: 0, total: 5, km: 1, service: svc, ...(svc === 'food' ? { rstatus: 'ready', sub: 4, fee: 1 } : {}), disp: { pid: id, until: now + 60000 } });
  await env.withSecurityRulesDisabled(async c => { const d = c.firestore();
    await d.doc('private/wfl').set({ role: 'fleet', fleet: { fn: 'W' } }); await d.doc('fleets/wfl').set({ name: 'WF', status: 'approved', vehicles: [] });
    for (const [id, x] of Object.entries({ wtx: { skills: ['taxi', 'food'], pref: ['taxi'] }, wfd: { skills: ['taxi', 'food'], pref: ['food'] }, wboth: { skills: ['taxi', 'food'], pref: ['taxi', 'food'] },
      woff: { skills: ['taxi', 'food'], pref: [] }, wold: { skills: ['taxi', 'food'] }, wsk: { skills: ['taxi'] }, wf1: { skills: ['taxi', 'food'], fleet: 'wfl' }, wf2: { skills: ['taxi', 'food'], fleet: 'wfl' } })) {
      await d.doc('private/' + id).set({ role: 'pro', pro: { fn: id } }); await d.doc('pros/' + id).set({ name: id, status: 'approved', ...x });
      for (const s of ['taxi', 'food']) await d.doc(`orders/w_${id}_${s}`).set(o(id, s));
      for (const s of ['taxi', 'food']) await d.doc(`orders/ws_${id}_${s}`).set({ ...o(id, s), disp: null });
    }
    await d.doc('fleetperm/wfl').set({ svc: ['taxi'] }); await d.doc('fdsvc/wf2').set({ fleet: 'wfl', svc: ['food'] });
  });
  const acc = (id, s) => as(id).doc(`orders/w_${id}_${s}`).update({ status: 1, pid: id, pname: id, pveh: 0 });
  const self = (id, s) => as(id).doc(`orders/ws_${id}_${s}`).update({ disp: { pid: id, until: Date.now() + 60000 }, tried: [] });
  await t('taxi-only driver accepts a taxi', acc('wtx', 'taxi'), true);
  await t('taxi-only driver cannot accept a meal', acc('wtx', 'food'), false);
  await t('meal-only driver accepts a meal', acc('wfd', 'food'), true);
  await t('meal-only driver cannot accept a taxi', acc('wfd', 'taxi'), false);
  await t('driver with both accepts a taxi', acc('wboth', 'taxi'), true);
  await t('driver with both accepts a meal', acc('wboth', 'food'), true);
  await t('both services off: no taxi', acc('woff', 'taxi'), false);
  await t('both services off: no meal', acc('woff', 'food'), false);
  await t('both services off: cannot take a free order', self('woff', 'taxi'), false);
  await t('taxi-only driver cannot take a free meal', self('wtx', 'food'), false);
  await t('taxi-only driver takes a free taxi', self('wtx', 'taxi'), true);
  await t('old account (no preference) keeps taxi', acc('wold', 'taxi'), true);
  await t('old account (no preference) keeps meals', acc('wold', 'food'), true);
  await t('not qualified for meals: refused', acc('wsk', 'food'), false);
  await t('fleet allowed taxi only by Speed: no meal', acc('wf1', 'food'), false);
  await t('fleet allowed taxi only by Speed: taxi ok', acc('wf1', 'taxi'), true);
  await t('fleet gave meals only but Speed did not: refused', acc('wf2', 'food'), false);
  await t('fleet gave meals only: no taxi either', acc('wf2', 'taxi'), false);
  // contournements
  await t('fleet owner cannot change its Speed authorisation', as('wfl').doc('fleetperm/wfl').set({ svc: ['taxi', 'food'] }), false);
  await t('driver cannot write his fleet authorisation', as('wf1').doc('fdsvc/wf1').set({ fleet: 'wfl', svc: ['taxi', 'food'] }), false);
  await t('driver cannot write Speed authorisation', as('wf1').doc('fleetperm/wfl').set({ svc: ['taxi', 'food'] }), false);
  await t('driver cannot add a meal qualification once approved', as('wsk').doc('pros/wsk').update({ skills: ['taxi', 'food'] }), false);
  await t('driver cannot leave the fleet to escape (code required)', as('wf1').doc('pros/wf1').update({ fleet: 'other' }), false);
  await t('driver sets his own preference', as('wboth').doc('pros/wboth').update({ pref: ['food'] }), true);
  await t('driver preference limited to taxi / meals', as('wboth').doc('pros/wboth').update({ pref: ['taxi', 'admin'] }), false);
  await t('driver publishes his working services in his position', as('wboth').doc('pos/wboth').set({ lat: 1, lon: 1, at: 1, on: true, svc: ['food'] }), true);
  await t('position: only taxi / meals as services', as('wboth').doc('pos/wboth').set({ lat: 1, lon: 1, at: 1, on: true, svc: ['x'] }), false);
  await t('fleet owner gives taxi to his driver', as('wfl').doc('fdsvc/wf1').set({ fleet: 'wfl', svc: ['taxi'], at: 1 }), true);
  await t('fleet owner cannot set a driver of another fleet', as('wfl').doc('fdsvc/wtx').set({ fleet: 'wfl', svc: ['taxi'] }), false);
  await t('Speed Admin sets the fleet authorisation', boss.doc('fleetperm/wfl').set({ svc: ['taxi', 'food'], at: 1, by: 'boss' }), true);
  await t('driver reads his fleet authorisation', as('wf1').doc('fleetperm/wfl').get(), true);
  await t('stranger cannot read a fleet authorisation', as('wtx').doc('fleetperm/wfl').get(), false);
  // révocation : la préférence repasse à « taxi » pendant qu'une offre repas est ouverte → l'acceptation est refusée
  await env.withSecurityRulesDisabled(async c => { await c.firestore().doc('orders/w_wboth_food2').set(o('wboth', 'food')); });
  await t('driver switches to taxi only', as('wboth').doc('pros/wboth').update({ pref: ['taxi'] }), true);
  await t('preference changed during an offer: meal refused at acceptance', as('wboth').doc('orders/w_wboth_food2').update({ status: 1, pid: 'wboth', pname: 'x', pveh: 0 }), false);
  // révocation par Speed : flotte remise en taxi seulement
  await env.withSecurityRulesDisabled(async c => { const d = c.firestore(); await d.doc('fleetperm/wfl').set({ svc: ['taxi'] }); await d.doc('orders/w_wf1_food2').set(o('wf1', 'food')); });
  await t('authorisation revoked: meal refused', as('wf1').doc('orders/w_wf1_food2').update({ status: 1, pid: 'wf1', pname: 'x', pveh: 0 }), false);
  // mission déjà acceptée : jamais interrompue (le chauffeur continue sa course après le changement)
  await t('accepted mission continues after revocation', as('wtx').doc('orders/w_wtx_taxi').update({ status: 2 }), true);
}

// --- fiche véhicule vérifiée (v28) : écrite seulement par Speed Admin, copiée telle quelle par le chauffeur de la course, lue seulement par le client de la course ---
{ await env.withSecurityRulesDisabled(async c => { const f = c.firestore();
    await f.doc('admins/vadm').set({ role: 'staff', active: true, perms: { drivers: true } }); await f.doc('admins/vfin').set({ role: 'staff', active: true, perms: { finance: true } });
    await f.doc('pros/vd1').set({ name: 'Kamal K', status: 'approved' }); await f.doc('private/vd1').set({ role: 'pro', pro: { fn: 'Kamal', ln: 'K', plate: 'PRIV-1', ph: '0933' } });
    await f.doc('pros/vd2').set({ name: 'Rami R', status: 'approved', fleet: 'vfl', fleetVeh: 'v1' }); await f.doc('pros/vd3').set({ name: 'Nour N', status: 'approved' });
    await f.doc('pros/vdp').set({ name: 'Pending P', status: 'pending' });
    for (const [id, o] of Object.entries({ vo1: { pid: 'vd1', status: 1 }, vo2: { pid: 'vd2', status: 1 }, vo3: { pid: 'vd1', status: 0 }, vo4: { pid: 'vd1', status: 1, service: 'food' }, vo5: { pid: 'vd3', status: 1 }, vo6: { pid: 'vd3', status: 2 }, vo7: { pid: 'vd1', status: 3 }, vo8: { pid: 'vdp', status: 1 } }))
      await f.doc('orders/' + id).set({ cid: 'vcl', service: 'taxi', total: 5, km: 3, ...o }); });
  const vadm = as('vadm'), vfin = as('vfin'), vd1 = as('vd1'), vd2 = as('vd2'), vd3 = as('vd3'), vcl = as('vcl'), vcl2 = as('vcl2'), vfl = as('vfl'), vdp = as('vdp');
  const C1 = { uid: 'vd1', name: 'Kamal K', plate: '12-34567', veh: 0, fv: '', model: 'Kia Rio', color: 'أبيض' }, V1 = { c: C1, by: 'vadm', byn: 'Équipe', at: 1 };
  const C2 = { uid: 'vd2', name: 'Rami R', plate: '45-67890', veh: 0, fv: 'v1', model: 'Hyundai Accent' };
  await t('ATTACK refused: driver creates his own verified card', vd1.doc('vcard/vd1').set({ c: C1, by: 'vd1', at: 1 }), false);
  await t('ATTACK refused: client creates a verified card', vcl.doc('vcard/vd1').set({ c: C1, by: 'vcl', at: 1 }), false);
  await t('ATTACK refused: staff without the drivers right', vfin.doc('vcard/vd1').set({ ...V1, by: 'vfin' }), false);
  await t('ATTACK refused: fleet owner writes the card of its driver', vfl.doc('vcard/vd2').set({ c: C2, by: 'vfl', at: 1 }), false);
  await t('ATTACK refused: card for another driver (uid mismatch)', vadm.doc('vcard/vd3').set(V1), false);
  await t('ATTACK refused: plate too long', vadm.doc('vcard/vd1').set({ ...V1, c: { ...C1, plate: 'X'.repeat(21) } }), false);
  await t('ATTACK refused: private data in the card (phone)', vadm.doc('vcard/vd1').set({ ...V1, c: { ...C1, ph: '0933' } }), false);
  await t('ATTACK refused: photo that is not an image', vadm.doc('vcard/vd1').set({ ...V1, c: { ...C1, av: 'https://evil.example/x.png' } }), false);
  await t('ATTACK refused: card signed by another admin', vadm.doc('vcard/vd1').set({ ...V1, by: 'boss' }), false);
  await t('Speed Admin (drivers right) validates the card', vadm.doc('vcard/vd1').set(V1), true);
  await t('owner validates a fleet driver card (vehicle v1)', boss.doc('vcard/vd2').set({ c: C2, by: 'boss', at: 2 }), true);
  await t('ATTACK refused: driver changes his validated plate', vd1.doc('vcard/vd1').update({ 'c.plate': '99-99999' }), false);
  await t('ATTACK refused: driver deletes his card', vd1.doc('vcard/vd1').delete(), false);
  await t('driver reads his own card', vd1.doc('vcard/vd1').get(), true);
  await t('ATTACK refused: another driver reads the card', vd3.doc('vcard/vd1').get(), false);
  await t('ATTACK refused: client reads the card directly', vcl.doc('vcard/vd1').get(), false);
  await t('ATTACK refused: fleet owner reads the card', vfl.doc('vcard/vd2').get(), false);
  await t('ATTACK refused: client lists the cards', vcl.collection('vcard').get(), false);
  // copie sur la course
  await t('driver of the ride copies his verified card', vd1.doc('ocard/vo1').set({ c: C1 }), true);
  await t('ATTACK refused: copy with a forged plate', vd1.doc('ocard/vo1').set({ c: { ...C1, plate: 'FAKE-1' } }), false);
  await t('ATTACK refused: copy with a forged model', vd1.doc('ocard/vo1').set({ c: { ...C1, model: 'Mercedes' } }), false);
  await t('ATTACK refused: extra field next to the card', vd1.doc('ocard/vo1').set({ c: C1, plate2: 'X' }), false);
  await t('ATTACK refused: card on a ride of another driver', vd1.doc('ocard/vo5').set({ c: C1 }), false);
  await t('ATTACK refused: card on a ride not yet accepted', vd1.doc('ocard/vo3').set({ c: C1 }), false);
  await t('ATTACK refused: card on a finished ride', vd1.doc('ocard/vo7').set({ c: C1 }), false);
  await t('ATTACK refused: card on a food order', vd1.doc('ocard/vo4').set({ c: C1 }), false);
  await t('ATTACK refused: driver without a verified card copies another card', vd3.doc('ocard/vo5').set({ c: C1 }), false);
  await t('ATTACK refused: driver without a card writes one himself', vd3.doc('ocard/vo6').set({ c: { ...C1, uid: 'vd3', name: 'Nour N' } }), false);
  await t('ATTACK refused: driver not approved', vdp.doc('ocard/vo8').set({ c: C1 }), false);
  await t('ATTACK refused: client writes the card of his ride', vcl.doc('ocard/vo1').set({ c: C1 }), false);
  await t('fleet driver copies his card (vehicle still v1)', vd2.doc('ocard/vo2').set({ c: C2 }), true);
  await t('fleet owner assigns another vehicle (v2)', vfl.doc('pros/vd2').update({ fleetVeh: 'v2' }), true);
  await t('ATTACK refused: old card (vehicle v1) after the change to v2', vd2.doc('ocard/vo2').set({ c: C2 }), false);
  // lecture
  await t('client of the ride reads the verified card', vcl.doc('ocard/vo1').get(), true);
  await t('ATTACK refused: another client reads it', vcl2.doc('ocard/vo1').get(), false);
  await t('driver reads the card of his ride', vd1.doc('ocard/vo1').get(), true);
  await t('ATTACK refused: another driver reads it', vd3.doc('ocard/vo1').get(), false);
  await t('ATTACK refused: fleet owner reads it', vfl.doc('ocard/vo2').get(), false);
  await t('ATTACK refused: restaurant reads it', res.doc('ocard/vo1').get(), false);
  await t('ATTACK refused: staff without orders/drivers right reads it', vfin.doc('ocard/vo1').get(), false);
  await t('Speed Admin (drivers right) reads it', vadm.doc('ocard/vo1').get(), true);
  await t('ATTACK refused: client lists all ride cards', vcl.collection('ocard').get(), false);
  await t('ATTACK refused: card of a ride not yet written (other client)', vcl2.doc('ocard/vo3').get(), false);
  await t('private file still closed to the client', vcl.doc('private/vd1').get(), false);
  await t('private file still closed to the fleet owner', vfl.doc('private/vd2').get(), false);
  await t('ATTACK refused: driver deletes the ride card', vd1.doc('ocard/vo1').delete(), false);
  await t('rules marker v28 readable', vcl.doc('rulesv/v28-2026-12-14').get(), true);
  await t('rules marker v27 still readable (order numbers)', vcl.doc('rulesv/v27-2026-12-14').get(), true);
  await t('rules marker v29 readable', vcl.doc('rulesv/v29-2026-12-15').get(), true);
  await t('rules marker v30 readable', vcl.doc('rulesv/v30-2026-12-16').get(), true);
  await t('unknown rules marker refused', vcl.doc('rulesv/v99').get(), false);
}
// ---------- contrats électroniques (v29) ----------
{ const W = f => env.withSecurityRulesDisabled(c => f(c.firestore())), Q = (db, c, u) => db.collection(c).where('uid', '==', u).get();
  await W(async d => {
    await d.doc('admins/kd').set({ role: 'staff', active: true, perms: { drivers: true } }); await d.doc('admins/kr').set({ role: 'staff', active: true, perms: { restos: true } });
    await d.doc('admins/kc').set({ role: 'staff', active: true, perms: { contracts: true } }); await d.doc('admins/ks').set({ role: 'staff', active: true, perms: { settings: true } });
    await d.doc('private/kres').set({ role: 'resto', resto: { fn: 'S' } }); await d.doc('private/kflt').set({ role: 'fleet', fleet: { fn: 'N' } }); await d.doc('private/kdrv').set({ role: 'pro', pro: { fn: 'K' } });
    for (const x of ['kres', 'kres2']) await d.doc('restos/' + x).set({ name: 'R', phone: '1', owner: 'S', status: 'pending', open: false }); await d.doc('restos/kold').set({ name: 'O', phone: '1', owner: 'S', status: 'approved', open: true, comm: 9 });
    await d.doc('fleets/kflt').set({ name: 'F', status: 'pending' }); for (const x of ['kdrv', 'kdrv2']) await d.doc('pros/' + x).set({ name: 'K', status: 'pending', skills: ['food'], veh: 1 });
    await d.doc('pros/kspro').set({ name: 'P', status: 'pending', kind: 'spro', skills: ['plumb'] }); await d.doc('pros/kfake').set({ name: 'P', status: 'pending', kind: 'spro', skills: ['taxi'] }); await d.doc('pros/kact').set({ name: 'A', status: 'approved', skills: ['food'] });
    await d.doc('contracts/kc1').set({ uid: 'kres', st: 'sent', body: 'x', comm: 12 }); await d.doc('contracts/kc2').set({ uid: 'kres', st: 'signed', body: 'x' }); await d.doc('ctrsig/kc2').set({ uid: 'kres', path: 'M1 1' });
    await d.doc('ctpl/resto').set({ v: 1 }); await d.doc('ctrlog/l1').set({ uid: 'kres', op: 'x' }); await d.doc('ctrcnt/n').set({ n: 1 }); });
  const K = Object.fromEntries(['kres', 'kflt', 'kdrv', 'kdrv2', 'kspro', 'kfake', 'kact', 'kold', 'kd', 'kr', 'kc', 'ks'].map(x => [x, as(x)])), pic = { img: 'data:image/jpeg;base64,AAAA', at: 1 };
  // interrupteur absent : comme avant
  await t('contracts off: team approves a driver directly, as before', K.kd.doc('pros/kdrv2').update({ status: 'approved' }), true);
  await t('contracts off: team approves a restaurant directly, as before', K.kr.doc('restos/kres2').update({ status: 'approved' }), true);
  await t('staff « settings » cannot switch contracts on or off', K.ks.doc('config/contracts').set({ on: true }), false);
  await t('partner cannot switch contracts on or off', K.kres.doc('config/contracts').set({ on: false }), false);
  await t('owner switches contracts on', boss.doc('config/contracts').set({ on: true }), true);
  await t('staff « settings » still edits the other settings', K.ks.doc('config/ktest').set({ a: 1 }), true);
  // allumé : personne n'active un nouveau compte depuis une appli
  for (const [n, db] of [['partner', K.kres], ['staff', K.kr], ['owner', boss]]) await t(`ATTACK refused: ${n} activates a pending restaurant without a signed contract`, db.doc('restos/kres').update({ status: 'approved' }), false);
  for (const [n, db] of [['driver', K.kdrv], ['staff', K.kd], ['owner', boss]]) await t(`ATTACK refused: ${n} activates a pending driver without a signed contract`, db.doc('pros/kdrv').update({ status: 'approved' }), false);
  for (const [n, db] of [['fleet', K.kflt], ['staff', K.kd]]) await t(`ATTACK refused: ${n} activates a pending fleet without a signed contract`, db.doc('fleets/kflt').update({ status: 'approved' }), false);
  await t('ATTACK refused: pending → suspended → approved shortcut', K.kd.doc('pros/kdrv').update({ status: 'suspended' }), false);
  await t('ATTACK refused: driver disguised as Speed Pro', K.kdrv.doc('pros/kdrv').update({ kind: 'spro' }), false);
  await t('ATTACK refused: « Speed Pro » with taxi approved without a contract', K.kd.doc('pros/kfake').update({ status: 'approved' }), false);
  await t('Speed Pro trades: approved as before', K.kd.doc('pros/kspro').update({ status: 'approved' }), true);
  await t('team can still refuse', K.kr.doc('restos/kres2').update({ status: 'rejected', open: false }), true);
  // comptes déjà actifs : rien ne change
  await t('active driver: suspended…', K.kd.doc('pros/kact').update({ status: 'suspended' }), true); await t('…then reactivated, as before', K.kd.doc('pros/kact').update({ status: 'approved' }), true);
  await t('active driver still saves his profile', K.kact.doc('pros/kact').update({ online: true, seen: 5 }), true);
  await t('active restaurant still saves its menu', K.kold.doc('restos/kold').update({ menu: [], open: false }), true);
  await t('team still edits an active restaurant (commission field unchanged by this feature)', K.kr.doc('restos/kold').update({ comm: 10 }), true);
  await t('pending driver still saves his profile', K.kdrv.doc('pros/kdrv').update({ seen: 5 }), true);
  // documents
  await t('restaurant sends a document', K.kres.doc('pdocs/kres/f/lic').set(pic), true); await t('fleet sends a document', K.kflt.doc('pdocs/kflt/f/vehs').set(pic), true);
  await t('unknown document kind refused', K.kres.doc('pdocs/kres/f/virus').set(pic), false); await t('not an image refused', K.kres.doc('pdocs/kres/f/id').set({ img: 'javascript:x', at: 1 }), false);
  await t('nobody sends a document for someone else', K.kflt.doc('pdocs/kres/f/id').set(pic), false); await t('another partner cannot read the documents', K.kflt.doc('pdocs/kres/f/lic').get(), false);
  await t('staff « restos » reads restaurant documents', K.kr.doc('pdocs/kres/f/lic').get(), true); await t('staff « restos » cannot read fleet documents', K.kr.doc('pdocs/kflt/f/vehs').get(), false); await t('staff « drivers » cannot read restaurant documents', K.kd.doc('pdocs/kres/f/lic').get(), false);
  await W(d => d.doc('onb/kres').set({ uid: 'kres', st: 'review' })); await W(d => d.doc('onb/kdrv').set({ uid: 'kdrv', st: 'docsok' }));
  await t('documents locked once submitted', K.kres.doc('pdocs/kres/f/lic').set(pic), false); await t('driver photos locked once approved', K.kdrv.doc('ids/kdrv/photos/id').set(pic), false);
  await W(d => d.doc('onb/kres').update({ st: 'more' })); await t('documents open again when completion is requested', K.kres.doc('pdocs/kres/f/lic').set(pic), true);
  // compte actif : seul le document demandé par l'équipe se rouvre ; contrat terminé : plus de réactivation directe
  await W(async d => { await d.doc('onb/kold').set({ uid: 'kold', st: 'active', rst: 'open', redo: ['lic'] }); await d.doc('private/kold').set({ role: 'resto', resto: { fn: 'O' } }); await d.doc('onb/kact').set({ uid: 'kact', st: 'active', rst: 'open', redo: ['reg'] }); });
  await t('active restaurant: requested document can be replaced', K.kold.doc('pdocs/kold/f/lic').set(pic), true); await t('active restaurant: no other document', K.kold.doc('pdocs/kold/f/id').set(pic), false);
  await t('active driver: requested document can be replaced', K.kact.doc('ids/kact/photos/reg').set(pic), true); await t('active driver: no other document', K.kact.doc('ids/kact/photos/lic').set(pic), false);
  await W(d => d.doc('onb/kold').update({ rst: 'review' })); await t('locked again once sent', K.kold.doc('pdocs/kold/f/lic').set(pic), false);
  await W(async d => { await d.doc('onb/kold').set({ uid: 'kold', st: 'ended', re: true }); await d.doc('restos/kold').update({ status: 'suspended' }); await d.doc('ctrend/e1').set({ uid: 'kold', why: 'x' }); });
  for (const [n, db] of [['partner', K.kold], ['staff', K.kr], ['owner', boss]]) await t(`ATTACK refused: ${n} reactivates after the contract ended`, db.doc('restos/kold').update({ status: 'approved' }), false);
  await t('partner reads the decision that ended his contract', K.kold.doc('ctrend/e1').get(), true); await t('another partner cannot', K.kres.doc('ctrend/e1').get(), false); await t('nobody rewrites or deletes it', boss.doc('ctrend/e1').delete(), false);
  // dossier, contrats, signatures : lecture limitée, aucune écriture (propriétaire compris)
  for (const c of ['onb/kres', 'contracts/kc1', 'contracts/kc2', 'ctrsig/kc2', 'ctpl/resto', 'ctrlog/l1', 'ctrcnt/n']) for (const [n, db] of [['partner', K.kres], ['owner', boss]]) {
    await t(`ATTACK refused: ${n} modifies ${c}`, db.doc(c).set({ st: 'signed', uid: 'kres' }, { merge: true }), false); await t(`ATTACK refused: ${n} deletes ${c}`, db.doc(c).delete(), false); }
  await t('ATTACK refused: partner invents a signature', K.kres.doc('ctrsig/kc1').set({ uid: 'kres' }), false); await t('ATTACK refused: partner invents a contract', K.kres.doc('contracts/new').set({ uid: 'kres', st: 'signed' }), false);
  await t('partner lists his own contracts', Q(K.kres, 'contracts', 'kres'), true); await t('partner reads his signature', K.kres.doc('ctrsig/kc2').get(), true); await t('partner reads his file', K.kres.doc('onb/kres').get(), true);
  await t('another partner cannot list them', Q(K.kflt, 'contracts', 'kres'), false); await t('another partner cannot read a signature', K.kflt.doc('ctrsig/kc2').get(), false); await t('another partner cannot read the file', K.kflt.doc('onb/kres').get(), false);
  await t('partner cannot list everything', K.kres.collection('contracts').get(), false); await t('partner cannot read templates or the journal', K.kres.doc('ctpl/resto').get(), false); await t('partner cannot read the journal', K.kres.doc('ctrlog/l1').get(), false);
  await t('staff « contracts » reads contracts', K.kc.collection('contracts').get(), true); await t('staff « drivers » cannot read contracts', K.kd.collection('contracts').get(), false);
  // seul le serveur (compte de service) active : le compte fonctionne ensuite normalement
  await W(d => d.doc('restos/kres').update({ status: 'approved' })); await t('activated by the server: the restaurant opens', K.kres.doc('restos/kres').update({ open: true }), true);
  await W(d => d.doc('config/contracts').delete()); }
// rules.html, surveillance et vérification lisent le marqueur de version le plus récent (« v == 'x' » ou « v in [...] »)
{ const R = readFileSync('../firestore.rules', 'utf8'), H = readFileSync('../rules.html', 'utf8'), M = readFileSync('../scripts/monitor.py', 'utf8');
  const L = (/match \/rulesv\/\{v\}\s*\{\s*allow get: if v (?:==|in) ([^;]+);/.exec(R) || [])[1] || '', last = ((L.match(/'[^']+'/g) || []).pop() || '').slice(1, -1);
  t2('rules marker found in firestore.rules', /^v\d+-\d{4}-\d{2}-\d{2}$/.test(last), last);
  t2('rules.html reads the newest marker (list or single)', H.includes("allow get: if v (?:==|in) ([^;]+);/.exec(x)") && H.includes('L[L.length - 1]'), 'rules.html');
  t2('monitor reads the newest marker', M.includes('allow get: if v (?:==|in) ([^;]+);') && M.includes('[-1]'), 'monitor.py');
  t2('admin checks the newest marker', readFileSync('../js/admin.js', 'utf8').includes(`st.get('rulesv', '${last}')`), last); }
console.log(`\n${pass} OK, ${fail} FAIL`);
await env.cleanup();
process.exit(fail ? 1 : 0);
