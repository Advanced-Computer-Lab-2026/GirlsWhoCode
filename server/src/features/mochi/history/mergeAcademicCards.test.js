import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeAcademicCards} from './mergeAcademicCards.js';
const card=(metrics,title='Academic operations — Winter')=>({type:'statistics',title,data:{metrics}});
test('merges compatible metrics but preserves distinct scopes and contradictions',()=>{
 const first=card([{label:'Pending requests',value:49}]);
 const second=card([{label:'Pending requests',value:49},{label:'Students',value:47}]);
 const other=card([{label:'Pending requests',value:5}],'Academic operations — Spring');
 const conflict=card([{label:'Pending requests',value:50}]);
 const result=mergeAcademicCards([first,second,second,other,conflict]);
 assert.equal(result.length,3);
 assert.deepEqual(result[0].data.metrics,second.data.metrics);
 assert.equal(first.data.metrics.length,1);
});
