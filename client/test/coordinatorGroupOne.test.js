import test from 'node:test';
import { orderWorkloadGroups, canDrillIntoGroup, nextWorkflowAction } from '../src/features/student-management/pendingWorkPresentation.js';
import assert from 'node:assert/strict';
import { pendingRequestPath, safePendingWorkReturn, withPendingWorkReturn, directoryDefaults, directoryParams, readDirectoryCriteria, requestDestination, safeDirectoryReturn, studentProfilePath } from '../src/features/student-management/coordinatorNavigation.js';

test('directory URL round-trips all eight filters, search, sorting and pagination', () => {
  const criteria = { search: 'Nour + 64-12345@student.guc.edu.eg', sort: 'name-desc', studentType: 'ADVISING', advisorId: 'a'.repeat(24), major: 'DMET', currentSemester: '7', academicStanding: 'PROBATION', workflowStatus: 'draft', blockingStep: 'advisor_draft', accountStatus: 'active', page: 3, pageSize: 50 };
  assert.deepEqual(readDirectoryCriteria(directoryParams(criteria)), criteria);
  assert.equal(directoryParams(directoryDefaults).toString(), '');
});

test('directory navigation normalizes invalid numeric and sort inputs without leaking legacy keys to API criteria', () => {
  const parsed = readDirectoryCriteria(new URLSearchParams('page=-1&pageSize=999&sort=invalid&studentId=legacy&search=' + 'x'.repeat(210)));
  assert.equal(parsed.page, 1); assert.equal(parsed.pageSize, 100); assert.equal(parsed.sort, 'student-number');
  assert.equal(parsed.search.length, 200); assert.equal('studentId' in parsed, false);
  assert.equal(readDirectoryCriteria(new URLSearchParams('page=9007199254740993')).page, 1);
});

test('profile links are stable for either student type and retain nested directory or dashboard criteria', () => {
  for (const origin of ['/coordinator/students?search=Ali&major=CS&page=2', '/coordinator/pending-work?view=summary&requestType=extra_hours']) {
    const link = new URL(studentProfilePath('id/with?reserved', origin), 'https://portal.invalid');
    assert.equal(link.pathname, '/coordinator/students/id%2Fwith%3Freserved');
    assert.equal(link.searchParams.get('returnTo'), origin);
  }
});

test('return navigation rejects external, protocol-relative and unrelated destinations', () => {
  for (const value of ['https://evil.example/coordinator/students', '//evil.example/coordinator/students', 'javascript:alert(1)', '/admin/students', '/coordinator/students/123/schedule']) assert.equal(safeDirectoryReturn(value), '/coordinator/students');
});

test('dashboard request destinations use existing Coordinator routes and distinguish list destinations', () => {
  const student = 'student';
  const expected = { extra_hours: '/coordinator/extra-hours/request', slot_change: '/coordinator/slot-change-requests', mandatory_course_removal: '/coordinator/mandatory-course-removals', exit_exam: '/coordinator/exit-exams', group_swap: '/coordinator/students/student/schedule' };
  for (const [requestType, to] of Object.entries(expected)) assert.equal(requestDestination({ requestType, id: 'request' }, student).to, to);
  assert.equal(requestDestination({ requestType: 'unknown', id: 'request' }, student), null);
});

test('workload groups are ordered by outstanding requests without changing source data', () => {
  const groups = [{ key: 'NORMAL', studentCount: 20, pendingRequestCount: 1 }, { key: 'ADVISING', studentCount: 10, pendingRequestCount: 9 }, { key: 'EMPTY', studentCount: 50, pendingRequestCount: 0 }];
  assert.deepEqual(orderWorkloadGroups(groups).map(item => item.key), ['ADVISING', 'NORMAL', 'EMPTY']);
  assert.equal(groups[0].key, 'NORMAL');
});

test('summary drill-down only enables groups supported by the existing filters', () => {
  assert.equal(canDrillIntoGroup('advisorId', 'unassigned'), false);
  assert.equal(canDrillIntoGroup('advisorId', 'a'.repeat(24)), true);
  assert.equal(canDrillIntoGroup('studentType', 'NORMAL'), true);
  assert.equal(canDrillIntoGroup('requestType', 'extra_hours'), true);
  assert.equal(canDrillIntoGroup('requestType', 'invented_category'), false);
});

test('closed records never produce a request-review action', () => {
  const result = nextWorkflowAction({ id: 'student', pendingRequestCount: 0, requests: [{ id: 'closed', requestType: 'extra_hours', isPending: false }] });
  assert.equal(result.kind, 'profile');
  assert.equal(result.label, 'View workflow');
  assert.equal(result.count, 0);
});

test('one pending request opens its workflow; multiple requests open the review list', () => {
  const request = { id: 'request', requestType: 'extra_hours', isPending: true };
  const single = nextWorkflowAction({ id: 'student', pendingRequestCount: 1, requests: [request] });
  assert.equal(single.kind, 'destination');
  assert.equal(single.to, '/coordinator/extra-hours/request');
  const multiple = nextWorkflowAction({ id: 'student', pendingRequestCount: 2, requests: [request, { ...request, id: 'other' }] });
  assert.equal(multiple.kind, 'requests');
  assert.equal(multiple.count, 2);
});

test('missing request records retain a safe workflow action and the server count', () => {
  const result = nextWorkflowAction({ id: 'student', pendingRequestCount: 3, requests: [] });
  assert.equal(result.kind, 'profile');
  assert.equal(result.count, 3);
  assert.equal(result.label, 'Review workflow');
});

test('request navigation retains the complete Pending Work URL for every supported request destination', () => {
  const origin = '/coordinator/pending-work?view=workflows&advisorId=' + 'a'.repeat(24) + '&studentType=ADVISING&requestType=any&page=3&directoryReturnTo=%2Fcoordinator%2Fstudents%3Fmajor%3DCS';
  for (const requestType of ['mandatory_course_removal', 'exit_exam', 'slot_change', 'extra_hours']) {
    const result = new URL(pendingRequestPath({ requestType, id: 'request' }, 'student', origin), 'https://portal.invalid');
    assert.equal(result.searchParams.get('pendingWorkReturnTo'), origin);
  }
  assert.equal(new URL(pendingRequestPath({ requestType: 'group_swap', id: 'request' }, 'student', origin), 'https://portal.invalid').searchParams.get('returnTo'), origin);
});

test('Pending Work context retains destination query parameters and rejects malformed or external origins', () => {
  const result = new URL(withPendingWorkReturn('/coordinator/exit-exams?status=PENDING#requests', '/coordinator/pending-work?view=summary&page=2'), 'https://portal.invalid');
  assert.equal(result.searchParams.get('status'), 'PENDING'); assert.equal(result.hash, '#requests');
  assert.equal(result.searchParams.get('pendingWorkReturnTo'), '/coordinator/pending-work?view=summary&page=2');
  for (const origin of [null, '', 'https://evil.example/coordinator/pending-work', 'https://portal.invalid/coordinator/pending-work', '//evil.example/coordinator/pending-work', 'javascript:alert(1)', '/coordinator/students', '/coordinator/pending-work-other', '/coordinator/pending-work/../pending-work', '/coordinator/pending-work?bad=%ZZ', '/coordinator/pending-work\\evil', '/coordinator/pending-work\n']) {
    assert.equal(safePendingWorkReturn(origin), null, String(origin));
    assert.equal(withPendingWorkReturn('/coordinator/exit-exams', origin), '/coordinator/exit-exams');
  }
});
