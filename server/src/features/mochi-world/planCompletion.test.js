import test from 'node:test';
import assert from 'node:assert/strict';
import { markCompletedPlans } from './planCompletion.js';
test('only linked planned items become completed, without mutating stored items',()=>{const items=[{_id:'a',status:'PLANNED'},{_id:'b',status:'PLANNED'},{_id:'c',status:'DISMISSED'}];assert.deepEqual(markCompletedPlans(items,['a','c']).map(x=>x.status),['COMPLETED','PLANNED','DISMISSED']);assert.equal(items[0].status,'PLANNED');});
test('empty completion set leaves plans unchanged',()=>{const items=[{_id:'a',status:'PLANNED'}];assert.deepEqual(markCompletedPlans(items,[]),items);});
