import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import express from 'express';

import { SlotChangeRequest } from '../src/models/SlotChangeRequest.js';
import { Student } from '../src/models/Student.js';
import { User } from '../src/models/User.js';
import { Schedule } from '../src/models/Schedule.js';
import { CourseOffering } from '../src/models/CourseOffering.js';

import {
  buildStaffSlotChangeComparison,
} from '../src/services/staffSlotChangeComparisonPolicy.js';

import {
  getStaffSlotChangeComparison,
} from '../src/services/staffSlotChangeRequestService.js';

import router from '../src/routes/slotChangeRequests.js';

const ids = Object.fromEntries(
  ['request', 'staff', 'student', 'schedule', 'term', 'course', 'other']
    .map((name, index) => [name, String(index + 1).repeat(24)]),
);

const slotId = (number) => `9${String(number).padStart(23, '0')}`;

function slot(number, overrides = {}) {
  return {
    _id: slotId(number),
    type: 'LECTURE',
    groupNumber: number,
    day: 1,
    startTime: '10:00',
    endTime: '11:00',
    room: `R${number}`,
    maximumCapacity: 30,
    assignedStudentCount: 20,
    ...overrides,
  };
}

function fixture() {
  const source = {
    _id: ids.course,
    academicTermId: ids.term,
    isPublished: true,
    courseId: {
      courseCode: 'CSEN501',
      name: 'Databases',
    },
    slots: [
      slot(1),
      slot(2),
      slot(3, {
        startTime: '11:00',
        endTime: '12:00',
      }),
      slot(4, {
        day: 3,
        assignedStudentCount: 30,
      }),
      slot(5, {
        startTime: '12:30',
        endTime: '13:30',
      }),
      slot(6, {
        day: 2,
        startTime: '09:30',
        endTime: '10:30',
      }),
      slot(10, {
        type: 'TUTORIAL',
        groupNumber: 1,
        day: 2,
        startTime: '09:00',
        endTime: '10:00',
      }),
    ],
  };

  const other = {
    _id: ids.other,
    academicTermId: ids.term,
    courseId: {
      courseCode: 'CSEN502',
      name: 'Other course',
    },
    slots: [
      slot(20, {
        startTime: '12:00',
        endTime: '13:00',
      }),
    ],
  };

  return {
    request: {
      id: ids.request,
      studentId: ids.student,
      scheduleId: ids.schedule,
      courseOfferingId: ids.course,
      componentType: 'LECTURE',
      currentSlot: { id: slotId(1) },
      status: 'PENDING',
    },

    schedule: {
      _id: ids.schedule,
      studentId: ids.student,
      academicTermId: ids.term,
      scheduleType: 'ADVISING',
      state: 'READY_FOR_STUDENT_REVIEW',
      courseAssignments: [
        {
          courseOfferingId: ids.course,
          assignedSlotIds: [slotId(1), slotId(10)],
        },
        {
          courseOfferingId: ids.other,
          assignedSlotIds: [slotId(20)],
        },
      ],
    },

    offerings: [source, other],
  };
}

const alternative = (result, group) =>
  result.alternatives.find((item) => item.groupNumber === group);

test('Req 47: compares the requested component and reports current seats', () => {
  const result = buildStaffSlotChangeComparison(fixture());

  assert.equal(result.currentGroup.groupNumber, 1);
  assert.equal(result.currentGroup.remainingCapacity, 10);
  assert.equal(result.alternatives.length, 5);

  assert.ok(result.alternatives.every(
    (item) => item.type === 'LECTURE' && item.groupNumber !== 1,
  ));
});

test('Req 47: outgoing meetings do not clash and touching boundaries are allowed', () => {
  const result = buildStaffSlotChangeComparison(fixture());

  assert.equal(alternative(result, 2).isAvailable, true);
  assert.equal(alternative(result, 3).hasClash, false);
});

test('Req 47: identifies clashes with another course', () => {
  const group = alternative(
    buildStaffSlotChangeComparison(fixture()),
    5,
  );

  assert.equal(group.hasClash, true);
  assert.equal(group.isAvailable, false);
  assert.equal(group.clashes[0].courseCode, 'CSEN502');
  assert.equal(group.clashes[0].conflictingSlotId, slotId(20));
});

test('Req 47: retains other components of the same course during clash checks', () => {
  const group = alternative(
    buildStaffSlotChangeComparison(fixture()),
    6,
  );

  assert.equal(group.hasClash, true);
  assert.equal(group.clashes[0].componentType, 'TUTORIAL');
});

test('Req 47: full alternatives remain visible with zero seats', () => {
  const group = alternative(
    buildStaffSlotChangeComparison(fixture()),
    4,
  );

  assert.equal(group.remainingCapacity, 0);
  assert.equal(group.isFull, true);
  assert.equal(group.isAvailable, false);
});

test('Req 47: group capacity uses its tightest meeting', () => {
  const input = fixture();

  input.offerings[0].slots.push(
    slot(7, {
      day: 4,
      assignedStudentCount: 25,
    }),
    slot(8, {
      groupNumber: 7,
      day: 5,
      assignedStudentCount: 29,
    }),
  );

  const group = alternative(
    buildStaffSlotChangeComparison(input),
    7,
  );

  assert.deepEqual(group.slotIds, [slotId(7), slotId(8)]);
  assert.equal(group.remainingCapacity, 1);

  input.offerings[0].slots.find(
    (item) => item._id === slotId(8),
  ).assignedStudentCount = 30;

  assert.equal(
    alternative(buildStaffSlotChangeComparison(input), 7).isAvailable,
    false,
  );
});

test('Req 47: overlapping meetings inside an alternative group are flagged', () => {
  const input = fixture();

  input.offerings[0].slots.push(
    slot(7, { day: 4 }),
    slot(8, { groupNumber: 7, day: 4 }),
  );

  assert.equal(
    alternative(buildStaffSlotChangeComparison(input), 7).hasClash,
    true,
  );
});

test('Req 47: unpublished offerings have no available replacement groups', () => {
  const input = fixture();
  input.offerings[0].isPublished = false;

  assert.ok(
    buildStaffSlotChangeComparison(input)
      .alternatives.every((item) => !item.isAvailable),
  );
});

test('Req 47: invalid references, groups, times and capacity fail safely', () => {
  const cases = [
    [
      (input) => input.offerings.pop(),
      'INVALID_SCHEDULE_REFERENCE',
    ],
    [
      (input) =>
        input.schedule.courseAssignments[0]
          .assignedSlotIds.push(slotId(99)),
      'INVALID_SCHEDULE_REFERENCE',
    ],
    [
      (input) =>
        input.offerings[0].slots.push(
          slot(9, { groupNumber: 1, day: 4 }),
        ),
      'INCOMPLETE_CURRENT_GROUP',
    ],
    [
      (input) => {
        input.offerings[0].slots[1].startTime = '25:00';
      },
      'INVALID_SLOT_DATA',
    ],
    [
      (input) => {
        input.offerings[0].slots[1].assignedStudentCount = 31;
      },
      'INCONSISTENT_CAPACITY',
    ],
  ];

  for (const [change, code] of cases) {
    const input = fixture();
    change(input);

    assert.throws(
      () => buildStaffSlotChangeComparison(input),
      { status: 409, code },
    );
  }
});

test('Req 47: uses the actual current group without mutating inputs', () => {
  const input = fixture();

  input.schedule.courseAssignments[0].assignedSlotIds[0] = slotId(2);
  input.request.status = 'APPROVED';

  const before = structuredClone(input);
  const result = buildStaffSlotChangeComparison(input);

  assert.equal(result.currentGroup.groupNumber, 2);
  assert.equal(result.requestSlotStillAssigned, false);
  assert.deepEqual(input, before);
});

function query(value) {
  return {
    select() {
      return this;
    },
    populate() {
      return this;
    },
    async lean() {
      return value;
    },
  };
}

function mockModels(
  t,
  input = fixture(),
  assignedAdvisorId = ids.staff,
) {
  const profile = {
    _id: ids.student,
    studentType: 'ADVISING',
    studentNumber: '64-20005',
    userId: ids.student,
    assignedAdvisorId,
  };

  t.mock.method(SlotChangeRequest, 'findById', () =>
    query({
      ...input.request,
      _id: ids.request,
      currentSlotId: slotId(1),
    }),
  );

  t.mock.method(Student, 'findOne', (scope) =>
    query(
      scope.assignedAdvisorId &&
      scope.assignedAdvisorId !== assignedAdvisorId
        ? null
        : profile,
    ),
  );

  t.mock.method(
    User,
    'findById',
    () => query({ fullName: 'Test user' }),
  );

  t.mock.method(
    CourseOffering,
    'findById',
    () => query(input.offerings[0]),
  );

  const schedules = t.mock.method(Schedule, 'findOne', (scope) => {
    assert.deepEqual(scope, {
      _id: ids.schedule,
      studentId: ids.student,
      scheduleType: 'ADVISING',
    });

    return query(input.schedule);
  });

  const offerings = t.mock.method(
    CourseOffering,
    'find',
    (scope) => {
      assert.equal(String(scope.academicTermId), ids.term);

      assert.deepEqual(
        new Set(scope._id.$in),
        new Set([ids.course, ids.other]),
      );

      return query(input.offerings);
    },
  );

  return { schedules, offerings };
}

const serviceInput = {
  actor: 'coordinator',
  staffUserId: ids.staff,
  requestId: ids.request,
};

test('Req 47: service reads same-term schedule data without writes', async (t) => {
  mockModels(t);

  for (const Model of [Schedule, CourseOffering, SlotChangeRequest]) {
    t.mock.method(Model, 'updateOne', () => {
      throw new Error('Comparison must not write');
    });
  }

  const result = await getStaffSlotChangeComparison(serviceInput);

  assert.equal(result.currentGroup.groupNumber, 1);
  assert.equal(result.requestId, ids.request);
});

test('Req 47: another advisor cannot read the student timetable', async (t) => {
  const mocks = mockModels(t, fixture(), ids.other);

  await assert.rejects(
    getStaffSlotChangeComparison({
      ...serviceInput,
      actor: 'advisor',
    }),
    { status: 404, code: 'REQUEST_NOT_FOUND' },
  );

  assert.equal(mocks.schedules.mock.callCount(), 0);
  assert.equal(mocks.offerings.mock.callCount(), 0);
});

test('Req 47: administrators and students cannot invoke comparison', async (t) => {
  const requests = t.mock.method(
    SlotChangeRequest,
    'findById',
    () => {
      throw new Error('Unexpected lookup');
    },
  );

  for (const actor of [
    'administrator',
    'normal_student',
    'advising_student',
  ]) {
    await assert.rejects(
      getStaffSlotChangeComparison({ ...serviceInput, actor }),
      { status: 403, code: 'FORBIDDEN' },
    );
  }

  assert.equal(requests.mock.callCount(), 0);
});

test('Req 47: missing or wrong-term schedules are rejected', async (t) => {
  mockModels(t);

  t.mock.method(Schedule, 'findOne', () => query(null));

  await assert.rejects(
    getStaffSlotChangeComparison(serviceInput),
    { status: 409, code: 'INVALID_SCHEDULE_REFERENCE' },
  );

  t.mock.method(Schedule, 'findOne', () =>
    query({
      ...fixture().schedule,
      academicTermId: ids.other,
    }),
  );

  await assert.rejects(
    getStaffSlotChangeComparison(serviceInput),
    { status: 409, code: 'INVALID_SCHEDULE_REFERENCE' },
  );
});

test('Req 47: HTTP route checks session, role and malformed IDs', async (t) => {
  mockModels(t);

  let signedIn = true;

  let account = {
    _id: ids.staff,
    role: 'COORDINATOR',
    accountStatus: 'ACTIVE',
    advisorMembership: { isActive: true },
  };

  t.mock.method(User, 'findById', () => query(account));

  const app = express();

  app.use((req, _res, next) => {
    req.session = signedIn ? { userId: ids.staff } : {};
    next();
  });

  app.use('/api/slot-change-requests', router);

  app.use((error, _req, res, _next) => {
    res.status(error.status ?? 500).json({
      error: { code: error.code },
    });
  });

  const server = app.listen(0, '127.0.0.1');

  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else resolve();
    });

    server.closeAllConnections();
  }));

  await once(server, 'listening');

  const base =
    `http://127.0.0.1:${server.address().port}` +
    '/api/slot-change-requests/staff';

  const get = (value = ids.request, suffix = '') =>
    fetch(`${base}/${value}/comparison${suffix}`);

  const response = await get();

  assert.equal(response.status, 200);
  assert.equal(
    (await response.json()).data.currentGroup.groupNumber,
    1,
  );

  account = { ...account, role: 'ADVISOR' };
  assert.equal((await get()).status, 200);

  assert.equal((await get('bad-id')).status, 400);

  assert.equal(
    (await get(ids.request, '?actor=coordinator')).status,
    400,
  );

  account = { ...account, role: 'ADMINISTRATOR' };
  assert.equal((await get()).status, 403);

  account = { ...account, role: 'STUDENT' };
  assert.equal((await get()).status, 403);

  account = { ...account, accountStatus: 'INACTIVE' };
  assert.equal((await get()).status, 401);

  signedIn = false;
  assert.equal((await get()).status, 401);
});