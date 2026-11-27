import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deskRequestTime, uniquePendingRequests } from './deskPresentation.js';
test('Cairo date labels across midnight',()=>{
 const now=new Date('2026-11-26T23:00:00Z');
 assert.match(deskRequestTime('2026-11-26T19:17:00Z',now),/^Yesterday,/);
 assert.match(deskRequestTime('2026-11-26T22:17:00Z',now),/^Today,/);
 assert.equal(deskRequestTime(null,now),'Date unavailable');
});
test('deduplicate records, not students or request types',()=>{
 const a={id:'a',requestType:'extra_hours',isPending:true};
 const b={...a,id:'b'};
 assert.equal(uniquePendingRequests([{id:'1',requests:[a,b,a,{...a,isPending:false},{...a,requestType:'exit_exam'}]}]).length,3);
});
