import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import express from 'express';

import { SlotChangeRequest } from '../src/models/SlotChangeRequest.js';
import { Student } from '../src/models/Student.js';
import { User } from '../src/models/User.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { Schedule } from '../src/models/Schedule.js';

import router from '../src/routes/slotChangeRequests.js';

import {
  getStaffSlotChangeRequest,
} from '../src/services/staffSlotChangeRequestService.js';

import {
  staffSlotChangeRequestDetailsSchema,
} from '../src/validation/staffSlotChangeRequestSchemas.js';

const staffId = '111111111111111111111111';
const studentId = '222222222222222222222222';
const requestId = '333333333333333333333333';
const slotId = '444444444444444444444444';
const otherId = '555555555555555555555555';

const request = {
  _id: requestId,
  studentId,
  scheduleId: otherId,
  courseOfferingId: otherId,
  currentSlotId: slotId,
  replacementSlotId: null,
  componentType: 'LECTURE',
  preferenceNote: 'Prefer a later lecture.',
  status: 'REJECTED',
  responseNote: 'No suitable replacement.',
  respondedByUserId: staffId,
  submittedAt: new Date('2026-10-04T10:00:00Z'),
  respondedAt: new Date('2026-10-05T10:00:00Z'),
};

const student = {
  _id: studentId,
  userId: studentId,
  studentNumber: '64-20005',
  studentType: 'ADVISING',
  assignedAdvisorId: staffId,
};

const offering = {
  academicTermId: otherId,
  courseId: {
    courseCode: 'CSEN501',
    name: 'Data Base I',
  },
  slots: [{
    _id: slotId,
    type: 'LECTURE',
    groupNumber: 1,
    day: 2,
    startTime: '10:00',
    endTime: '12:00',
    room: 'C1',
  }],
};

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
  profile = student,
  selectedOffering = offering,
) {
  t.mock.method(
    SlotChangeRequest,
    'findById',
    () => query(request),
  );

  t.mock.method(Student, 'findOne', (scope) => {
    const matches = profile &&
      String(scope._id) === String(profile._id) &&
      scope.studentType === profile.studentType &&
      (
        !scope.assignedAdvisorId ||
        scope.assignedAdvisorId === profile.assignedAdvisorId
      );

    return query(matches ? profile : null);
  });

  const users = t.mock.method(User, 'findById', (id) =>
    query({
      fullName: String(id) === studentId ? 'Tarek' : 'Advisor One',
      passwordHash: 'must-not-be-returned',
    }),
  );

  const offerings = t.mock.method(
    CourseOffering,
    'findById',
    () => query(selectedOffering),
  );

  return { users, offerings };
}

test('Req 46: details schema validates IDs and rejects extra input', () => {
  const parse = (params, query = {}, body = {}) =>
    staffSlotChangeRequestDetailsSchema.safeParse({
      params,
      query,
      body,
    });

  assert.equal(parse({ requestId }).success, true);
  assert.equal(parse({ requestId: 'bad-id' }).success, false);
  assert.equal(parse({ requestId: [requestId] }).success, false);

  assert.equal(
    parse({ requestId }, { actor: 'coordinator' }).success,
    false,
  );

  assert.equal(
    parse({ requestId }, {}, { status: 'APPROVED' }).success,
    false,
  );
});

test('Req 46: coordinator receives request, slot and response details', async (t) => {
  mockModels(t);

  const result = await getStaffSlotChangeRequest({
    actor: 'coordinator',
    staffUserId: staffId,
    requestId,
  });

  assert.equal(result.id, requestId);
  assert.equal(result.studentName, 'Tarek');
  assert.equal(result.studentNumber, '64-20005');
  assert.equal(result.courseCode, 'CSEN501');
  assert.equal(result.currentSlot.room, 'C1');
  assert.equal(result.currentSlot.available, true);
  assert.equal(result.preferenceNote, request.preferenceNote);
  assert.equal(result.responseNote, request.responseNote);
  assert.equal(result.responderName, 'Advisor One');
  assert.equal(result.status, 'REJECTED');
  assert.equal(result.replacementSlot, null);

  assert.equal(
    JSON.stringify(result).includes('must-not-be-returned'),
    false,
  );
});

test('Req 46: assigned advisor can read a request with a removed original slot', async (t) => {
  mockModels(t, student, { ...offering, slots: [] });

  const result = await getStaffSlotChangeRequest({
    actor: 'advisor',
    staffUserId: staffId,
    requestId,
  });

  assert.equal(result.currentSlot.id, slotId);
  assert.equal(result.currentSlot.available, false);
  assert.equal(result.currentSlot.startTime, null);
});

test('Req 46: other-advisor and normal-student requests are inaccessible', async (t) => {
  const mocks = mockModels(t, {
    ...student,
    assignedAdvisorId: otherId,
  });

  await assert.rejects(
    getStaffSlotChangeRequest({
      actor: 'advisor',
      staffUserId: staffId,
      requestId,
    }),
    { status: 404, code: 'REQUEST_NOT_FOUND' },
  );

  assert.equal(mocks.users.mock.callCount(), 0);
  assert.equal(mocks.offerings.mock.callCount(), 0);

  t.mock.method(Student, 'findOne', (scope) => {
    assert.equal(scope.studentType, 'ADVISING');
    return query(null);
  });

  await assert.rejects(
    getStaffSlotChangeRequest({
      actor: 'coordinator',
      staffUserId: staffId,
      requestId,
    }),
    { status: 404, code: 'REQUEST_NOT_FOUND' },
  );
});

test('Req 46: missing requests return 404 before loading a student', async (t) => {
  t.mock.method(
    SlotChangeRequest,
    'findById',
    () => query(null),
  );

  const students = t.mock.method(Student, 'findOne', () => {
    throw new Error('Unexpected student lookup');
  });

  await assert.rejects(
    getStaffSlotChangeRequest({
      actor: 'coordinator',
      staffUserId: staffId,
      requestId,
    }),
    { status: 404, code: 'REQUEST_NOT_FOUND' },
  );

  assert.equal(students.mock.callCount(), 0);
});

test('Req 46: forbidden actors cannot query request details', async (t) => {
  const requests = t.mock.method(
    SlotChangeRequest,
    'findById',
    () => {
      throw new Error('Unexpected request lookup');
    },
  );

  for (const actor of [
    'administrator',
    'normal_student',
    'advising_student',
    undefined,
  ]) {
    await assert.rejects(
      getStaffSlotChangeRequest({
        actor,
        staffUserId: staffId,
        requestId,
      }),
      { status: 403, code: 'FORBIDDEN' },
    );
  }

  assert.equal(requests.mock.callCount(), 0);
});

test('Req 46: invalid IDs are rejected before querying the database', async (t) => {
  const requests = t.mock.method(
    SlotChangeRequest,
    'findById',
    () => {
      throw new Error('Unexpected request lookup');
    },
  );

  await assert.rejects(
    getStaffSlotChangeRequest({
      actor: 'coordinator',
      staffUserId: staffId,
      requestId: 'invalid',
    }),
    { status: 400, code: 'VALIDATION_ERROR' },
  );

  assert.equal(requests.mock.callCount(), 0);
});

test('Req 46: HTTP access is enforced and student /mine still works', async (t) => {
  let sessionId = staffId;

  let account = {
    _id: staffId,
    role: 'COORDINATOR',
    accountStatus: 'ACTIVE',
    advisorMembership: { isActive: true },
    fullName: 'Staff',
  };

  t.mock.method(User, 'findById', (id) =>
    query(String(id) === staffId ? account : { fullName: 'Tarek' }),
  );

  t.mock.method(Student, 'findOne', (scope) =>
    query(
      scope.assignedAdvisorId &&
      scope.assignedAdvisorId !== student.assignedAdvisorId
        ? null
        : student,
    ),
  );

  t.mock.method(SlotChangeRequest, 'findById', () => query(request));
  t.mock.method(CourseOffering, 'findById', () => query(offering));
  t.mock.method(Schedule, 'findOne', () => query(null));

  const app = express();

  app.use(express.json());

  // Test-only session fixture.
  app.use((req, _res, next) => {
    req.session = sessionId ? { userId: sessionId } : {};
    next();
  });

  app.use('/api/slot-change-requests', router);

  app.use((error, _req, res, _next) => {
    res.status(error.status ?? 500).json({
      error: {
        code: error.code ?? 'INTERNAL_SERVER_ERROR',
        message: error.message,
      },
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
    '/api/slot-change-requests';

  const get = (path = `/staff/${requestId}`) =>
    fetch(`${base}${path}`);

  let response = await get();

  assert.equal(response.status, 200);
  assert.equal((await response.json()).data.id, requestId);

  account = { ...account, role: 'ADVISOR' };
  assert.equal((await get()).status, 200);

  assert.equal((await get('/staff/invalid')).status, 400);

  assert.equal(
    (await get(`/staff/${requestId}?actor=coordinator`)).status,
    400,
  );

  account = { ...account, role: 'ADMINISTRATOR' };
  assert.equal((await get()).status, 403);

  account = { ...account, role: 'STUDENT' };
  assert.equal((await get()).status, 403);

  assert.equal(
    (await get(`/mine?termId=${otherId}`)).status,
    200,
  );

  account = { ...account, accountStatus: 'INACTIVE' };
  assert.equal((await get()).status, 401);

  sessionId = null;
  assert.equal((await get()).status, 401);
});