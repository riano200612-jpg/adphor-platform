import test from 'node:test';
import assert from 'node:assert/strict';
import {runQaDiagnosticAgents,QA_DIAGNOSTIC_HOST} from '../src/js/services/qa-diagnostic-agents.js';
import {createQaMaintenanceReader} from '../src/js/services/qa-maintenance-repository.js';
import {createPortoRepository} from '../src/js/services/porto.js';
const projectId='qa-a',time='2026-12-04T20:06:52.000Z';
const options={url:'https://qfctnnnnltghepwujpdm.supabase.co',hostname:QA_DIAGNOSTIC_HOST,flag:'true',getUser:()=>({id:'fixture'})};
const baseline={hostname:QA_DIAGNOSTIC_HOST,mode:'cloud',role:'coordinator',userId:'fixture',projectId,authorizedProjects:[projectId],availablePages:['pqrs','maintenance-agenda'],includeIntegratedSources:true};
test('the agent shares only tenant-matched aggregates and never claims Drive sync',async()=>{
 const calls=[];
 const repo={agentReadiness:async()=>({registry_ready:true}),
  porto:{countOpenForQa:async id=>{calls.push(['pqrs',id]);return {projectId:id,openCount:2,private:'hidden'}}},
  maintenanceAgenda:{readCutoff:async id=>{calls.push(['maintenance',id]);return {projectId:id,capturedAt:time,private:'hidden'}}}};
 const r=await runQaDiagnosticAgents({...baseline,repo});
 assert.deepEqual(calls,[['pqrs','qa-a'],['maintenance','qa-a']]);
 assert.match(r.steps.find(x=>x.id==='pqrs').detail,/: 2\./);
 assert.match(r.steps.find(x=>x.id==='cronograma').detail,/no sincroniza Drive/);
 assert.doesNotMatch(JSON.stringify(r),/hidden/);
});
test('a failed MFA check starts no source reads',async()=>{
 const calls=[];
 const repo={agentReadiness:async()=>({registry_ready:false}),
  porto:{countOpenForQa:async()=>calls.push('pqrs')},maintenanceAgenda:{readCutoff:async()=>calls.push('maintenance')}};
 const r=await runQaDiagnosticAgents({...baseline,repo});
 assert.deepEqual(calls,[]);
 assert.deepEqual(r.steps.map(x=>x.id),['acceso']);
});
test('foreign payloads do not yield counts or timestamps',async()=>{
 const repo={agentReadiness:async()=>({registry_ready:true}),
  porto:{countOpenForQa:async()=>({projectId:'qa-b',openCount:444})},
  maintenanceAgenda:{readCutoff:async()=>({projectId:'qa-b',capturedAt:time})}};
 const r=await runQaDiagnosticAgents({...baseline,repo});
 assert.deepEqual(r.steps.filter(x=>['pqrs','cronograma'].includes(x.id)).map(x=>x.status),['blocked','blocked']);
 assert.doesNotMatch(JSON.stringify(r),/444|2026-12-04/);
});
test('stale view stops after the first suspended source and may not report its data',async()=>{
 let active=true,other=0;
 const repo={agentReadiness:async()=>({registry_ready:true}),
  porto:{countOpenForQa:async()=>{active=false;return {projectId,openCount:575};}},
  maintenanceAgenda:{readCutoff:async()=>{other++;return {projectId,capturedAt:time};}}};
 const r=await runQaDiagnosticAgents({...baseline,repo},{isCurrent:()=>active});
 assert.equal(other,0);
 assert.equal(r.steps.some(x=>x.id==='pqrs'),false);
});
test('the Cronograma adapter requests only the date and rejects changes of identity',async()=>{
 let uid='fixture';
 const client={from(table){assert.equal(table,'qa_maintenance_snapshot');return{
  select(cols){assert.equal(cols,'project_id,captured_at');return{
   eq(k,v){assert.deepEqual([k,v],['project_id',projectId]);return{maybeSingle:async()=>({data:{project_id:projectId,captured_at:time}})}}
  }}
 }}};
 const repo=createQaMaintenanceReader(client,{...options,getUser:()=>({id:uid})});
 assert.deepEqual(await repo.readCutoff(projectId),{projectId,capturedAt:time});
 const pending=repo.readCutoff(projectId);
 uid='other';
 await assert.rejects(pending,/sin verificar/);
});
test('PQRS adapter scopes metadata-only count to the member, with no documents returned',async()=>{
 let reads=0;
 const client={auth:{getUser:async()=>({data:{user:{id:'fixture'}}})},from(table){
  if(table==='memberships')return {select(){return this;},eq(){return this;},limit(){return {data:[{project_id:projectId}]};}};
  assert.equal(table,'pilot_pqrs');
  return {select(k,size){assert.equal(k,'id');assert.deepEqual(size,{head:true,count:'exact'});return this;},
   eq(k,v){assert.deepEqual([k,v],['project_id',projectId]);return this;},
   in(k,values){assert.deepEqual([k,values],['status',['open','assigned','in_progress']]);reads++;return {count:2,data:null};}
  };
 }};
 const repo=createPortoRepository(client,{url:options.url,enabled:'true',stagingRef:'qfctnnnnltghepwujpdm'});
 assert.deepEqual(await repo.countOpenForQa(projectId),{projectId,openCount:2});
 assert.equal(reads,1);
});
