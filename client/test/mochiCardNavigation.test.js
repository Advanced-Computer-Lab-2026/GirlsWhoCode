import assert from 'node:assert/strict';
import test from 'node:test';
import { readPreviewCards } from '../src/features/mochi/cards/cardData.js';
import { previewNavigationState } from '../src/features/mochi/cards/cardNavigation.js';

const schedule = { title: 'Example', type: 'schedule', data: { sessions: [] } };

test('known role and target combinations are inactive and never resolve to a URL', () => {
    const cases = [
        ['MY_SCHEDULE', 'schedule', 'NORMAL_STUDENT'],
        ['MY_SCHEDULE', 'schedule', 'ADVISING_STUDENT'],
        ['MY_COURSES', 'course', 'NORMAL_STUDENT'],
        ['MY_SLOT_CHANGE_REQUESTS', 'request', 'ADVISING_STUDENT'],
        ['COORDINATOR_PENDING_WORK', 'request', 'COORDINATOR'],
        ['ADMIN_COURSE_OFFERINGS', 'course', 'ADMINISTRATOR'],
    ];
    for (const [target, type, role] of cases) {
        assert.equal(previewNavigationState({ target, params: {} }, type, role), 'inactive');
    }
    const [card] = readPreviewCards([{ ...schedule, navigation: { target: 'MY_SCHEDULE' } }], 'NORMAL_STUDENT');
    assert.equal(card.navigationState, 'inactive');
    assert.equal(Object.hasOwn(card, 'navigation'), false);
});

test('rejects forged destinations, cross-role access, type mismatches, and any deep-link parameters', () => {
    for (const descriptor of [
        { target: 'https://example.invalid' },
        { target: '//example.invalid' },
        { target: 'javascript:alert(1)' },
        { target: '/student/schedule' },
        { target: '__proto__' },
        { target: 'STUDENT_ACADEMIC_RECORDS', params: { studentId: '507f1f77bcf86cd799439011' } },
        { target: 'MY_SCHEDULE', params: { termId: '507f1f77bcf86cd799439011' } },
        { target: 'MY_SCHEDULE', params: { path: '../notifications' } },
        { target: 'MY_SCHEDULE', params: { path: '%2F%2Fevil.invalid' } },
        { target: 'MY_SCHEDULE', params: [] },
        { target: 'MY_COURSES' },
    ]) {
        assert.deepEqual(readPreviewCards([{ ...schedule, navigation: descriptor }], 'NORMAL_STUDENT'), []);
    }
    assert.equal(previewNavigationState({ target: 'MY_SLOT_CHANGE_REQUESTS' }, 'request', 'NORMAL_STUDENT'), 'rejected');
    assert.equal(previewNavigationState({ target: 'COORDINATOR_PENDING_WORK' }, 'request', 'ADVISOR'), 'rejected');
    assert.equal(previewNavigationState({ target: 'ADMIN_COURSE_OFFERINGS' }, 'course', 'COORDINATOR'), 'rejected');
    assert.equal(previewNavigationState({ target: 'MY_SCHEDULE' }, 'schedule', undefined), 'rejected');
});

test('live destinations allow only exact role, type and validated term ID', async () => {
    const { readLiveCards } = await import('../src/features/mochi/cards/cardData.js');
    const termId = 'a'.repeat(24);
    const live = { ...schedule, navigation: { target: 'MY_SCHEDULE', params: { termId } }, data: { sessions: Array(14).fill({ day: 'Monday', start: '08:00', end: '09:00', course: 'CS101', location: 'H1' }) } };
    for (const role of ['NORMAL_STUDENT', 'ADVISING_STUDENT']) {
        const [card] = readLiveCards([live], role);
        assert.equal(card.path, `/student/schedule?termId=${termId}`);
        assert.equal(card.data.sessions.length, 14);
    }
    assert.deepEqual(readLiveCards([live], 'ADVISOR'), []);
    for (const navigation of [{ target: 'https://example.invalid', params: { termId } }, { target: 'MY_COURSES', params: { termId } }, { target: 'MY_SCHEDULE', params: { termId: '../admin' } }, { target: 'MY_SCHEDULE', params: { termId, studentId: termId } }]) {
        assert.deepEqual(readLiveCards([{ ...live, navigation }], 'ADVISING_STUDENT'), []);
    }
    const request = { type: 'request', title: 'Requests', data: { requests: [{ label: 'CS101', submitted: '2026-12-07', status: 'Withdrawn' }] }, navigation: { target: 'MY_SLOT_CHANGE_REQUESTS', params: { termId } } };
    assert.equal(readLiveCards([request], 'ADVISING_STUDENT')[0].path, `/student/schedule?termId=${termId}`);
    assert.deepEqual(readLiveCards([request], 'NORMAL_STUDENT'), []);
    const course = { type: 'course', title: 'Courses', data: { courses: [] }, navigation: { target: 'MY_COURSES', params: { termId } } };
    assert.equal(readLiveCards([course], 'NORMAL_STUDENT')[0].path, `/student/registered-courses?termId=${termId}`);
});

test('staff live links reject cross-role and injected parameters', async () => {
    const { productionNavigationPath: path } = await import('../src/features/mochi/cards/cardNavigation.js');
    const studentId = 'a'.repeat(24), termId = 'b'.repeat(24);
    const nav = { target:'STUDENT_ACADEMIC_RECORDS', params:{studentId} };
    assert.equal(path(nav,'statistics','ADVISOR'), `/advisor/students/${studentId}/academic-records`);
    assert.equal(path(nav,'statistics','NORMAL_STUDENT'), null);
    assert.equal(path({...nav,params:{studentId,url:'https://example.com'}},'statistics','ADVISOR'),null);
    assert.equal(path({target:'ADMIN_ACADEMIC_TERMS',params:{}},'statistics','ADMINISTRATOR'),'/admin/academic-terms');
    assert.equal(path({target:'ADMIN_COURSE_OFFERINGS',params:{termId}},'statistics','ADMINISTRATOR'),`/admin/course-offerings/view?termId=${termId}`);
    assert.equal(path({target:'COORDINATOR_PENDING_WORK',params:{}},'statistics','COORDINATOR'),null);
});


test('slot-change statistics navigate only for coordinators to the dedicated page', async () => {
    const { productionNavigationPath: path } = await import('../src/features/mochi/cards/cardNavigation.js');
    const nav = { target: 'COORDINATOR_SLOT_CHANGE_REQUESTS', params: {} };
    assert.equal(path(nav, 'statistics', 'COORDINATOR'), '/coordinator/slot-change-requests');
    assert.equal(path(nav, 'statistics', 'ADVISOR'), null);
});


test('live student list cards reject other roles and mismatched navigation', async () => {
    const { readLiveCards } = await import('../src/features/mochi/cards/cardData.js');
    const card = { type: 'statistics', title: 'Pending requests', data: { metrics: [], students: { total: 1, rows: [{ fullName: 'Test Student', studentNumber: '123', blockingStep: 'ADVISOR_REVIEW_REQUIRED' }] } }, navigation: { target: 'COORDINATOR_SLOT_CHANGE_REQUESTS', params: {} } };
    assert.equal(readLiveCards([card], 'COORDINATOR')[0].path, '/coordinator/slot-change-requests');
    assert.deepEqual(readLiveCards([card], 'ADVISOR'), []);
    assert.deepEqual(readLiveCards([{ ...card, navigation: { target: 'ADMIN_ACADEMIC_TERMS', params: {} } }], 'ADMINISTRATOR'), []);
});
