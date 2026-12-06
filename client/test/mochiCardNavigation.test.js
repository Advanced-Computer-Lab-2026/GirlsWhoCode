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
