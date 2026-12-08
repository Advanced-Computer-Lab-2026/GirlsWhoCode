import assert from 'node:assert/strict';
import test from 'node:test';
import { academicCards } from './academicCards.js';
const id = 'a'.repeat(24);
const schedule = { type: 'schedule', title: 'Weekly schedule', data: { sessions: [{ day: 'Monday', start: '08:00', end: '09:00', course: 'CS101', location: 'H1' }] }, navigation: { target: 'MY_SCHEDULE', params: { termId: id } } };
const protectedRead = { kind: 'protected', references: [{ resource: 'mochi-student-schedule', recordId: id, permission: `own:advising_student:${'b'.repeat(64)}` }] };
test('strict cards reject invalid payloads, targets, mismatched roles and unrelated provenance', () => {
    assert.deepEqual(academicCards([schedule], protectedRead, 'advising_student'), [schedule]);
    for (const actor of ['normal_student', 'advisor', 'coordinator', 'administrator']) assert.deepEqual(academicCards([schedule], protectedRead, actor), []);
    assert.deepEqual(academicCards([schedule], { kind: 'public' }), []);
    const invalid = [
        { ...schedule, navigation: { target: 'https://example.invalid', params: { termId: id } } },
        { ...schedule, navigation: { target: 'MY_COURSES', params: { termId: id } } },
        { ...schedule, navigation: { target: 'MY_SCHEDULE', params: { termId: id, studentId: id } } },
        { ...schedule, data: { ...schedule.data, private: 'hidden' } },
        { ...schedule, data: { sessions: Array(61).fill(schedule.data.sessions[0]) } },
        { ...schedule, data: { sessions: [{ ...schedule.data.sessions[0], end: '07:00' }] } },
    ];
    assert.deepEqual(academicCards(invalid, protectedRead, 'advising_student'), []);
});
test('request cards need exact term-specific advising provenance; statistics need operations provenance', () => {
    const request = { type: 'request', title: 'Requests', data: { requests: [] }, navigation: { target: 'MY_SLOT_CHANGE_REQUESTS', params: { termId: id } } };
    const stats = { type: 'statistics', title: 'Statistics', data: { metrics: [{ label: 'Published offerings', value: 0 }] } };
    const refs = resource => ({ kind: 'protected', references: [{ resource, recordId: id, permission: 'snapshot' }] });
    assert.deepEqual(academicCards([request], refs(`mochi-advising:requests:${id}`), 'advising_student'), [request]);
    assert.deepEqual(academicCards([request], refs(`mochi-advising:requests:${'c'.repeat(24)}`), 'advising_student'), []);
    assert.deepEqual(academicCards([stats], refs('mochi-operations:admin:all:1:20'), 'administrator'), [stats]);
    assert.deepEqual(academicCards([stats], refs('mochi-operations:admin:all:1:20'), 'coordinator'), []);
});

test('staff navigation requires matching protected record provenance', () => {
    const sid = 'a'.repeat(24), other = 'b'.repeat(24);
    const card = {type:'statistics',title:'Student academic records',data:{metrics:[]},navigation:{target:'STUDENT_ACADEMIC_RECORDS',params:{studentId:sid}}};
    const provenance = {kind:'protected',references:[{resource:'mochi-staff-student:profile:all',recordId:sid,permission:'hash'}]};
    assert.deepEqual(academicCards([card],provenance,'advisor'),[card]);
    assert.deepEqual(academicCards([card],provenance,'normal_student'),[]);
    assert.deepEqual(academicCards([{...card,navigation:{...card.navigation,params:{studentId:other}}}],provenance,'advisor'),[]);
});


test('coordinator slot list requires matching protected scope', () => {
    const card = { type: 'statistics', title: 'Pending requests', data: { metrics: [], students: { total: 1, rows: [{ fullName: 'Test Student', studentNumber: '123', blockingStep: null }] } }, navigation: { target: 'COORDINATOR_SLOT_CHANGE_REQUESTS', params: {} } };
    const refs = resource => ({ kind: 'protected', references: [{ resource, recordId: id, permission: 'snapshot' }] });
    assert.deepEqual(academicCards([card], refs('mochi-operations:pending_slots:all:1:20'), 'coordinator'), [card]);
    assert.deepEqual(academicCards([card], refs('mochi-operations:pending:all:1:20'), 'coordinator'), []);
    assert.deepEqual(academicCards([card], refs('mochi-operations:pending_slots:all:1:20'), 'advisor'), []);
});
