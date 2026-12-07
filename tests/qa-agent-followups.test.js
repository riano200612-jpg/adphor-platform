import test from 'node:test';
import assert from 'node:assert/strict';
import {planQaAgentFollowups} from '../src/js/services/qa-agent-followups.js';
const step=(id,status)=>({id,status,detail:'Dato ficticio no exportable',checkedAt:'2026-12-07T02:56:00Z'});
const opts={role:'admin',corporateAdmin:true,availablePages:['tickets','corporate-staff','access-audit']};
test('cada hallazgo genera una sola acción, sin arrastrar datos del diagnóstico',()=>{
 const r=planQaAgentFollowups([step('acceso','ok'),step('operaciones','attention'),step('operaciones','blocked'),step('equipo','attention'),step('motor','blocked'),step('__proto__','attention')],opts);
 assert.deepEqual(r.map(x=>[x.id,x.status,x.role,x.page]),[
  ['operaciones','blocked','Coordinación','tickets'],
  ['equipo','attention','Administración corporativa','corporate-staff'],
  ['motor','blocked','Soporte técnico',undefined]
 ]);
 assert.doesNotMatch(JSON.stringify(r),/no exportable|checkedAt/);
});
test('sin MFA confirmado no ofrece rutas, incluso con opciones disponibles',()=>{
 for(const access of [[step('acceso','blocked')],[],[step('acceso','ok'),step('acceso','ok')]]){
  const r=planQaAgentFollowups([...access,step('operaciones','attention')],opts);
  assert.equal(r.some(x=>x.page),false);
 }
});
test('el rol y la navegación actual limitan la acción sin ocultar el estado',()=>{
 const steps=[step('acceso','ok'),step('equipo','attention'),step('modulos','attention'),step('operaciones','attention')];
 assert.deepEqual(planQaAgentFollowups(steps,{...opts,role:'viewer'}),[]);
 assert.deepEqual(planQaAgentFollowups(steps,{...opts,role:'coordinator'}).map(x=>x.page),[undefined,undefined,'tickets']);
 assert.deepEqual(planQaAgentFollowups(steps,{...opts,availablePages:['corporate-staff']}).map(x=>x.page),['corporate-staff',undefined,undefined]);
});
