import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import session from 'express-session';
import { User } from '../src/models/User.js';
import { Instructor } from '../src/models/Instructor.js';
import { createAuthenticatedCourseOfferingsRouter } from '../src/routes/courseOfferingsRoutes.js';
import { instructorLookupSchema } from '../src/validators/courseOfferingViewSchema.js';
import { listOfferingInstructors } from '../src/services/courseOfferingsService.js';

test('instructor lookup limits fields, uses stable pagination and returns the standard envelope',async()=>{
  const operations=[];
  const query=Object.fromEntries(['select','sort','skip','limit'].map(method=>[method,value=>{operations.push([method,value]);return query;}]));
  query.lean=async()=>[{_id:'1'.repeat(24),fullName:'Test instructor',unexpectedPrivateField:'never returned'}];
  const result=await listOfferingInstructors({page:2,pageSize:20},{find:()=>query,countDocuments:async()=>25});
  assert.deepEqual(result.data,[{_id:'1'.repeat(24),fullName:'Test instructor'}]);
  assert.deepEqual(result.meta,{page:2,pageSize:20,total:25,totalPages:2});
  assert.deepEqual(operations,[['select','_id fullName'],['sort',{fullName:1,_id:1}],['skip',20],['limit',20]]);
});

test('instructor lookup rejects malformed, unsupported and excessive pagination',()=>{
  for(const query of [{page:'0'},{pageSize:'101'},{role:'ADMINISTRATOR'},{page:'1.5'}])
    assert.equal(instructorLookupSchema.safeParse({params:{},body:{},query}).success,false);
});

for(const [role,expected] of [[null,401],['COORDINATOR',403],['ADVISOR',403],['STUDENT',403],['ADMINISTRATOR',200]]) {
  test(`real shared middleware protects instructor lookup for ${role ?? 'anonymous'}`,async t=>{
    const id='1'.repeat(24);
    t.mock.method(User,'findById',()=>({select:()=>({lean:async()=>({_id:id,role,accountStatus:'ACTIVE'})})}));
    const query={select:()=>query,sort:()=>query,skip:()=>query,limit:()=>query,lean:async()=>[{_id:id,fullName:'Test instructor'}]};
    const find=t.mock.method(Instructor,'find',()=>query);
    t.mock.method(Instructor,'countDocuments',async()=>1);
    const store=new session.MemoryStore();
    const app=express();
    app.use(session({secret:'isolated-lookup-test-key',store,resave:false,saveUninitialized:false}));
    // Isolated session fixture only: production trusted User loading remains real.
    app.get('/test-session',(req,res)=>{if(role)req.session.userId=id;res.json({});});
    app.use('/api/course-offerings',createAuthenticatedCourseOfferingsRouter({service:{}}));
    const server=app.listen(0,'127.0.0.1');await once(server,'listening');
    t.after(()=>new Promise(resolve=>server.close(resolve)));
    const base=`http://127.0.0.1:${server.address().port}`;
    const issued=await fetch(`${base}/test-session`);
    const cookie=issued.headers.get('set-cookie')?.split(';')[0];
    const response=await fetch(`${base}/api/course-offerings/lookups/instructors`,{headers:cookie?{Cookie:cookie}:{}});
    assert.equal(response.status,expected);
    if(expected===200) {
      assert.deepEqual((await response.json()).data,[{_id:id,fullName:'Test instructor'}]);
      assert.equal((await fetch(`${base}/api/course-offerings/lookups/instructors?unexpected=true`,{headers:{Cookie:cookie}})).status,400);
    } else assert.equal(find.mock.callCount(),0);
  });
}
