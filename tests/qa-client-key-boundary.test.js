import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {QA_REF,QA_URL,assertQaBuildAuth,qaPublishableKey} from '../src/js/services/qa-auth-policy.js';
import {containsPrivilegedSupabaseKey as detects,assertQaBrowserEnvironment,inspectQaBrowserArtifacts,assertQaBrowserArtifacts} from '../qa/security/qa-public-build-scan.mjs';
const publicFixture='sb_publishable_SYNTHETIC_FIXTURE_A';
const secretFixture='sb_secret_'+'EXPLICITLY_SYNTHETIC_FIXTURE';
const segment=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const legacy=role=>segment({typ:'JWT',alg:'HS256'})+'.'+segment({iss:'supabase',role,ref:'fixture'})+'.'+Buffer.from('not a signature, test only').toString('base64url');
const env={VITE_SUPABASE_URL:QA_URL,VITE_REQUIRE_MFA:'true',VITE_PORTO_QA_ENABLED:'true',VITE_PORTO_STAGING_REF:QA_REF,VITE_SUPABASE_ANON_KEY:publicFixture};
const clean=fn=>assert.throws(fn,e=>e.message.startsWith('QA_AUTH_CONFIG_BLOCKED')&&
 ![secretFixture,legacy('service_role')].some(v=>e.message.includes(v)));
test('QA build accepts its public key family only, without logging rejected strings',()=>{
 assert.doesNotThrow(()=>assertQaBuildAuth(env));
 assert.equal(qaPublishableKey(publicFixture),true);
 for(const bad of [secretFixture,legacy('service_role'),legacy('anon'),'sb_publishable_','api-key',' '+publicFixture,'',null]){
  assert.equal(qaPublishableKey(bad),false);
  clean(()=>assertQaBuildAuth({...env,VITE_SUPABASE_ANON_KEY:bad}));
 }
});
test('renamed browser variables cannot contain privileged Supabase keys, including legacy keys',()=>{
 for(const value of [secretFixture,legacy('service_role'),legacy('supabase_admin')]){
  assert.equal(detects(value),true);
  clean(()=>assertQaBrowserEnvironment({...env,VITE_DIAGNOSTIC_VALUE:'value='+value}));
 }
 assert.equal(detects(legacy('anon')),false);
 assert.equal(detects(publicFixture),false);
 assert.doesNotThrow(()=>assertQaBrowserEnvironment({...env,SUPABASE_SERVICE_ROLE_KEY:secretFixture}));
});
test('built QA rejects source maps, inline source maps and privileged bytes without logging values',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'adphor-build-scan-'));
 try {
  await writeFile(join(dir,'index.html'),'<!doctype html>');
  await writeFile(join(dir,'portal.js'),'const key='+JSON.stringify(publicFixture)+';');
  assert.deepEqual(await assertQaBrowserArtifacts(dir),{textFiles:2,sourceMaps:0,embeddedSourceMaps:0,privilegedFiles:0});
  await writeFile(join(dir,'portal.js'),'const key='+JSON.stringify(legacy('service_role'))+';\n//# sourceMappingURL=data:text/plain;base64,eA==');
  await writeFile(join(dir,'portal.js.map'),'{}');
  assert.deepEqual(await inspectQaBrowserArtifacts(dir),{textFiles:3,sourceMaps:1,embeddedSourceMaps:1,privilegedFiles:1});
  await assert.rejects(assertQaBrowserArtifacts(dir),e=>e.message.startsWith('QA_ARTIFACT_BLOCKED')&&!e.message.includes(legacy('service_role')));
 } finally {await rm(dir,{recursive:true,force:true});}
});
