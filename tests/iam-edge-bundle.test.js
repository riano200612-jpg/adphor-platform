import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createIamEdgeAdapter} from '../supabase/functions/adphor-iam/iam-edge-adapter.js';
test('QA Edge source bundle exactly matches the tested isolated authorization gate',()=>{
 for(const name of ['iam-edge-adapter.js','iam-api-gate.js']){
  const tested=readFileSync(new URL('../src/qa-gates/'+name,import.meta.url),'utf8');
  const bundled=readFileSync(new URL('../supabase/functions/adphor-iam/'+name,import.meta.url),'utf8');
  assert.equal(bundled,tested,name+' diverged from tested gate');
 }
 const entry=readFileSync(new URL('../supabase/functions/adphor-iam/index.ts',import.meta.url),'utf8');
 assert.ok(entry.includes("createIamEdgeAdapter"));
 assert.ok(!entry.includes("hardcoded-password"));
});

test('IAM entrypoint logs only recognized GET paths and the platform execution UUID',async()=>{
 const entry=readFileSync(new URL('../supabase/functions/adphor-iam/index.ts',import.meta.url),'utf8');
 const script=entry.replace(/^import .*;\r?\n/gm,'');
 const executionId='11111111-1111-4111-8111-111111111111';
 const qaOrigin='https://qa-integral-claude-reviewed.adphor-platform.pages.dev';
 const messages=[];
 function loadEntrypoint(id){
  let serve;
  runInNewContext(script,{
   URL,
   createClient:()=>assert.fail('Unexpected client creation'),
   createIamEdgeAdapter,
   console:{info:(message)=>messages.push(JSON.parse(message))},
   Deno:{
    env:{get:(key)=>({SB_EXECUTION_ID:id,SUPABASE_SERVICE_ROLE_KEY:'fixture-private-key'})[key]},
    serve:(handler)=>{serve=handler;}
   }
  });
  return serve;
 }
 const serve=loadEntrypoint(executionId);
 const headers={Origin:qaOrigin,Authorization:'Bearer fixture-token'};
 for(const [url,method,status] of [
  ['http://functions:9000/adphor-iam','GET',401],
  ['https://qfctnnnnltghepwujpdm.supabase.co/functions/v1/adphor-iam?value=fixture-query','GET',404],
  ['http://functions:9000/adphor-iam/fixture-person','GET',404],
  ['http://functions:9000/adphor-iam','POST',401]
 ]){
  const response=await serve(new Request(url,{method,headers}));
  assert.equal(response.status,status);
 }
 const invalidIdResponse=await loadEntrypoint('fixture-secret')(
  new Request('http://functions:9000/adphor-iam',{headers})
 );
 assert.equal(invalidIdResponse.status,401);
 assert.deepEqual(messages,[
  {pathname:'/adphor-iam',execution_id:executionId},
  {pathname:'/functions/v1/adphor-iam',execution_id:executionId},
  {pathname:null,execution_id:executionId}
 ]);
});
