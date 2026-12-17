// Offline envelope only. No Firebase, filesystem, network or key persistence.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
const VERSION = 1;
const ALGORITHM = 'aes-256-gcm';
const MAX_BYTES = 64 * 1024 * 1024;
function keyCheck(key) {
  if (!Buffer.isBuffer(key) || key.length !== 32) throw new Error('32-byte key required');
}
function aad(context) {
  // The trusted caller supplies the expected snapshot ID (unique per backup), not the envelope.
  if (typeof context !== 'string' || !/^[A-Za-z0-9._:/()-]{1,512}$/.test(context)) throw new Error('invalid snapshot context');
  return Buffer.from(JSON.stringify(['speed-fleet-snapshot', VERSION, ALGORITHM, context]), 'utf8');
}
function decode(value, max, exact) {
  if (typeof value !== 'string' || value.length > Math.ceil(max / 3) * 4) throw new Error('invalid encoded field');
  const b = Buffer.from(value, 'base64');
  if (b.toString('base64') !== value || b.length > max || (exact !== undefined && b.length !== exact)) throw new Error('invalid encoded field');
  return b;
}
function sealSnapshot(plain, key, context) {
  keyCheck(key);
  if (!Buffer.isBuffer(plain) || plain.length === 0 || plain.length > MAX_BYTES) throw new Error('invalid snapshot size');
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, key, iv, {authTagLength:16});
  cipher.setAAD(aad(context));
  const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
  return {version:VERSION, algorithm:ALGORITHM, iv:iv.toString('base64'), ciphertext:ciphertext.toString('base64'), tag:cipher.getAuthTag().toString('base64')};
}
function openSnapshot(envelope, key, context) {
  keyCheck(key);
  if (!envelope || typeof envelope !== 'object' || Object.keys(envelope).sort().join(',') !== 'algorithm,ciphertext,iv,tag,version' || envelope.version !== VERSION || envelope.algorithm !== ALGORITHM) throw new Error('unsupported envelope');
  const iv = decode(envelope.iv,12,12), tag = decode(envelope.tag,16,16), ciphertext = decode(envelope.ciphertext,MAX_BYTES);
  if (!ciphertext.length) throw new Error('empty ciphertext');
  const decipher = createDecipheriv(ALGORITHM,key,iv,{authTagLength:16});
  decipher.setAAD(aad(context));
  decipher.setAuthTag(tag);
  // Never release any plaintext until final() authenticates the complete message.
  const partial = decipher.update(ciphertext);
  try { return Buffer.concat([partial, decipher.final()]); }
  finally { partial.fill(0); }
}
function cryptoSelfTest() {
  let checks=0;
  const assert=ok=>{if(!ok) throw new Error('envelope fixture assertion failed'); checks++;};
  const rejects=fn=>{let failed=false;try{fn()}catch{failed=true}assert(failed);};
  const key=randomBytes(32), wrongKey=randomBytes(32), context='speed-test/backup-001';
  const fixture=Buffer.from(JSON.stringify({version:1, example:{integerValue:'9223372036854775807'}, name:'اختبار'}));
  try {
    const env=sealSnapshot(fixture,key,context);
    assert(openSnapshot(JSON.parse(JSON.stringify(env)),key,context).equals(fixture));
    const env2=sealSnapshot(fixture,key,context);
    assert(env.iv!==env2.iv && env.ciphertext!==env2.ciphertext);
    rejects(()=>openSnapshot(env,wrongKey,context));
    rejects(()=>openSnapshot(env,key,'speed-test/backup-002'));
    for (const field of ['iv','tag','ciphertext']) {
      const changed=Buffer.from(env[field],'base64');changed[0]^=1;
      rejects(()=>openSnapshot({...env,[field]:changed.toString('base64')},key,context));
    }
    rejects(()=>openSnapshot({...env,version:2},key,context));
    rejects(()=>openSnapshot({...env,algorithm:'aes-128-gcm'},key,context));
    rejects(()=>openSnapshot({...env,tag:env.tag+'='},key,context));
    rejects(()=>openSnapshot({...env,tag:Buffer.alloc(15).toString('base64')},key,context));
    rejects(()=>openSnapshot({...env,ciphertext:''},key,context));
    rejects(()=>openSnapshot({...env,extra:true},key,context));
    rejects(()=>sealSnapshot(fixture,Buffer.alloc(31),context));
    rejects(()=>sealSnapshot(Buffer.alloc(0),key,context));
    rejects(()=>sealSnapshot(fixture,key,''));
    return checks;
  } finally { key.fill(0); wrongKey.fill(0); fixture.fill(0); }
}
export {sealSnapshot,openSnapshot,cryptoSelfTest};
