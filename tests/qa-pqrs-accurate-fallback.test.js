import test from 'node:test';
import assert from 'node:assert/strict';
import {pqrsOriginalFallback} from '../src/js/ui-pqrs-unified.js';
test('legacy-only PQRS never directs users to an absent internal form',()=>{
 for(const failed of [false,true]){
  const text=pqrsOriginalFallback({failed});
  assert.doesNotMatch(text,/formulario interno/);
  assert.match(text,/otra pestaña/);
 }
});
test('dual PQRS mode names the working fallback only when mounted',()=>{
 assert.match(pqrsOriginalFallback({hasInternalForm:true,failed:true}),/No se pudo cargar.*formulario interno/);
 assert.match(pqrsOriginalFallback({hasInternalForm:true}),/No se ha verificado.*formulario interno/);
});
