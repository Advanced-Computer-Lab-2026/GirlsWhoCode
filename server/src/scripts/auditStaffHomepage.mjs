// Read-only audit of the five request sources actually used by the homepage.
import mongoose from 'mongoose';
import { readPendingWork } from '../services/pending-work/readPendingWork.js';
import { readPendingWorkGroups } from '../services/pending-work/readPendingWorkGroups.js';
import { GraduationPlan } from '../models/graduationPlan.js';
const uri=process.env.MONGO_URI;
if (!uri || new URL(uri).pathname !== '/final_eval') throw new Error('Refusing to audit anything except final_eval.');
try {
 await mongoose.connect(uri,{autoIndex:false,autoCreate:false,serverSelectionTimeoutMS:10000});
 if(mongoose.connection.name !== 'final_eval') throw new Error('Unexpected database.');
 const first=await readPendingWork({requestType:'any',page:1,pageSize:100});
 const students=[...first.data];
 for(let page=2;page<=first.meta.totalPages;page++) students.push(...(await readPendingWork({requestType:'any',page,pageSize:100})).data);
 const groups=await readPendingWorkGroups({requestType:'any'});
 const counts=new Map(), seen=new Set(), duplicates=[];
 for(const student of students) for(const request of student.requests??[]) {
  if(!request.isPending) continue;
  const key=`${request.requestType}:${request.id}`;
  if(seen.has(key)){duplicates.push(key);continue;}
  seen.add(key);counts.set(request.requestType,(counts.get(request.requestType)??0)+1);
 }
 const reconciliation=[...new Set([...counts.keys(),...groups.byRequestType.map(g=>g.key)])].map(type=>({type,uniqueRecords:counts.get(type)??0,serverCount:groups.byRequestType.find(g=>g.key===type)?.pendingRequestCount??0}));
 const submittedPlans=await GraduationPlan.countDocuments({status:'SUBMITTED',coordinatorDecision:'PENDING'});
 console.log(JSON.stringify({database:mongoose.connection.name,students:students.length,uniqueRequests:seen.size,duplicateRecords:duplicates.length,reconciliation,submittedPlansOutsideOverview:submittedPlans,financialReversalCoverage:'Not audited; not a supported pending-work request type.'},null,2));
 if(duplicates.length||reconciliation.some(r=>r.uniqueRecords!==r.serverCount)) process.exitCode=1;
} finally {await mongoose.disconnect();}
