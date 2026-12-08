import test from 'node:test';
import assert from 'node:assert/strict';
import { directAcademicRead as plan, directAcademicSummary as summary, requiresAcademicEvidence, plainAcademicText } from './directAcademicRead.js';

const id = 'a'.repeat(24);
test('observed student prompts map to authorized reads, not proposals', () => {
    for (const actor of ['normal_student', 'advising_student']) {
        assert.equal(plan('Show me my current courses and total credit hours.', actor).name, 'get_my_registered_courses');
        assert.equal(plan('Which days do I have no scheduled classes?', actor).name, 'get_my_free_periods');
        assert.equal(plan('Show me my weekly schedule.', actor).name, 'get_my_schedule');
        assert.equal(plan('Show my schedule for summer.', actor), null);
        assert.equal(plan('Show my schedule and find alternative slots.', actor), null);
    }
    assert.equal(plan('How many required courses do I still need to complete?', 'advising_student').name, 'get_my_remaining_courses');
    assert.equal(plan('Show me my slot change requests and their statuses.', 'advising_student').name, 'get_my_slot_change_requests');
    assert.equal(plan('Withdraw my pending slot change request.', 'advising_student'), null);
    assert.equal(plan('Show me my slot change requests.', 'normal_student'), null);
});
test('staff references support names, university IDs and verified page context', () => {
    const message = 'Show me the academic profile of my assigned student Example Student, ID 61-1234.';
    assert.deepEqual(plan(message, 'advisor').args, { query: '61-1234', expectedName: 'Example Student' });
    assert.deepEqual(plan('Show me the academic profile of student 61-1234.', 'advisor').args, { query: '61-1234' });
    assert.deepEqual(plan('Show me the academic profile of Example Student.', 'coordinator').args, { query: 'Example Student' });
    assert.deepEqual(plan('Show me this student’s current courses.', 'advisor', [], { pathname: `/advisor/students/${id}/academic-records` }).args, { studentId: id });
    assert.equal(plan(message, 'normal_student'), null);
    assert.equal(plan('How many students are assigned to me?', 'coordinator'), null);
    assert.equal(plan('How many students are assigned to me?', 'advisor').name, 'get_assigned_students');
});
test('followups use prior explicit user references but not assistant guesses', () => {
    const history = [{ role: 'user', content: 'Show me the academic profile of student 61-1234.' }, { role: 'assistant', content: 'Profile' }];
    assert.deepEqual(plan('What courses is she currently taking?', 'advisor', history).args, { query: '61-1234' });
    assert.equal(plan('What is blocking her scheduling progress?', 'advisor', history).intent, 'workflow');
    assert.equal(plan('What is her GPA?', 'advisor', [{role:'assistant',content:history[0].content}]), null);
    assert.equal(plan('What is her GPA?', 'advisor', [...history,{role:'user',content:'Tell me a joke'}]), null);
});
test('coordinator and admin direct queries remain scoped; mutations stay dynamic', () => {
    assert.equal(plan('Show me pending slot change requests.', 'coordinator').name, 'get_pending_slot_change_requests');
    assert.equal(plan('Show me the current student workflow statistics.', 'coordinator').name, 'get_workflow_statistics');
    assert.equal(plan('Show me all academic terms.', 'administrator').name, 'get_academic_terms');
    assert.equal(plan('Show me unpublished course offerings for the current term.', 'administrator').name, 'get_unpublished_course_offerings');
    assert.equal(plan('Publish a course offering.', 'administrator'), null);
});
test('course summary uses planned terminology and does not repeat validated card rows', () => {
    const message = 'Show me my current courses and total credit hours.';
    const card = { type:'course', title:'Your planned courses', data:{courses:[{code:'EX1',name:'Example',credits:4}]} };
    assert.equal(summary(plan(message,'advising_student'), {scheduleState:'READY_FOR_STUDENT_REVIEW'}, [card], message), 'You have 1 planned course, totaling 4 credit hours. Your schedule is provisional and ready for student review.');
});
test('remaining course count must agree with source rows and request statuses are summarized', () => {
    const p = plan('How many required courses do I still need to complete?', 'advising_student');
    assert.match(summary(p,{requiredCourseCount:2,courses:[{},{}]},[],''), /2 remaining required courses/);
    assert.equal(summary(p,{requiredCourseCount:3,courses:[{},{}]},[],''),null);
    const r = plan('Show me my slot change requests and their statuses.', 'advising_student');
    assert.equal(summary(r,{requests:[{status:'PENDING'},{status:'REJECTED'},{status:'WITHDRAWN'}]},[{type:'request'}],''),'You have 3 slot-change requests: 1 pending, 1 rejected, 1 withdrawn.');
    assert.equal(summary(r,{requests:[{status:'UNKNOWN'}]},[],''),null);
});
test('days off do not claim personal availability; common academic claims require evidence', () => {
    const p = plan('Which days do I have no scheduled classes?', 'normal_student');
    assert.equal(summary(p,{status:'available',daysWithoutScheduledClasses:['Thursday','Friday']},[],''),'You have no scheduled classes on Thursday, Friday.');
    assert.match(summary(p,{status:'unavailable',daysWithoutScheduledClasses:[]},[],''),/cannot verify/);
    assert.equal(requiresAcademicEvidence('How many courses do I have?'),true);
    assert.equal(requiresAcademicEvidence('Hello','You have 5 courses'),true);
    assert.equal(requiresAcademicEvidence('Hello','Hello!'),false);
    assert.equal(plainAcademicText('Your **GPA** is __3.2__.'),'Your GPA is 3.2.');
});
