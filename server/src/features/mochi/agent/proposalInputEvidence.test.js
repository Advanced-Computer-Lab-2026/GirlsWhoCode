import test from 'node:test';
import assert from 'node:assert/strict';
import {termProposalInputsSupplied,publicationSelectionSupplied} from './proposalInputEvidence.js';
test('term proposal requires all dates to be supplied by the user',()=>{
 const args={academicYear:'2028/2029',season:'SPRING',registrationStartDate:'2029-01-01',registrationEndDate:'2029-01-31',termStartDate:'2029-02-01',termEndDate:'2029-07-31',teachingStartDate:'2029-02-02',teachingEndDate:'2029-06-30',advisingDeadline:'2029-07-15',wholeScheduleSwapDeadline:'2029-07-20'};
 assert.equal(termProposalInputsSupplied(args,'Spring 2028/2029 February 1, 2029 to July 31, 2029'),false);
 assert.equal(termProposalInputsSupplied(args,Object.values(args).join(' ')),true);
 assert.equal(termProposalInputsSupplied({...args,advisingDeadline:'2029-07-16'},Object.values(args).join(' ')),false);
});
test('publication requires both verified offering and explicit target',()=>{
 const offerings=new Map([['verified',{courseCode:'CSEL914',courseName:'Information Retrieval'}]]);
 const args={offeringId:'verified',isPublished:true};
 assert.equal(publicationSelectionSupplied(args,offerings,'Publish an unpublished offering'),false);
 assert.equal(publicationSelectionSupplied(args,offerings,'Publish Information Retrieval'),true);
 assert.equal(publicationSelectionSupplied({...args,offeringId:'unknown'},offerings,'Publish CSEL914'),false);
});
