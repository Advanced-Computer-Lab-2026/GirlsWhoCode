import test from 'node:test';
import assert from 'node:assert/strict';
import { selectRequestHistory, requestHistoryOptions } from '../src/features/extra-hours/studentRequestHistory.js';
const items = [
 {requestId:'1', courses:[{code:'CSEN501',name:'Data Base I'}], term:'2026/2027 WINTER', requestStatus:'SUBMITTED', coordinatorDecision:'APPROVED', settlementStatus:'PAID', approvedAmount:800, submittedAt:'2026-11-01'},
 {requestId:'2', courses:[{code:'CSEN605',name:'Digital System Design'}], term:'2026/2027 SPRING', requestStatus:'SUBMITTED', coordinatorDecision:'PENDING', settlementStatus:'NOT_APPLICABLE', approvedAmount:null, submittedAt:'2026-11-02'},
 {requestId:'3', courses:[{code:'CSEN701',name:'Embedded Systems'}], term:'2026/2027 WINTER', requestStatus:'SUBMITTED', coordinatorDecision:'APPROVED', settlementStatus:'PAID', approvedAmount:1600, submittedAt:'2026-11-03'},
];
const ids = rows => rows.map(r=>r.requestId);
test('search matches course code, name and request ID across all supplied rows',()=>{assert.deepEqual(ids(selectRequestHistory(items,'embedded',{},'date-desc')),['3']);assert.deepEqual(ids(selectRequestHistory(items,'CSEN501',{},'date-desc')),['1']);assert.deepEqual(ids(selectRequestHistory(items,'2',{},'date-desc')).includes('2'),true);});
test('combined filters and sorting precede pagination',()=>{assert.deepEqual(ids(selectRequestHistory(items,'',{term:'2026/2027 WINTER',settlementStatus:'PAID'},'amount-desc')),['3','1']);});
test('missing amounts sort last in both directions',()=>{assert.deepEqual(ids(selectRequestHistory(items,'',{},'amount-asc')),['1','3','2']);assert.deepEqual(ids(selectRequestHistory(items,'',{},'amount-desc')),['3','1','2']);});
test('filter options include all supplied terms and statuses',()=>{assert.equal(requestHistoryOptions(items).term.length,2);assert.equal(requestHistoryOptions(items).coordinatorDecision.length,2);});
test('no match and default order',()=>{assert.deepEqual(selectRequestHistory(items,'not found',{},'date-desc'),[]);assert.deepEqual(ids(selectRequestHistory(items,'',{},'date-desc')),['3','2','1']);assert.deepEqual(ids(items),['1','2','3']);});
