import { Notification } from '../src/models/Notification.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import express from 'express';

import { Student } from '../src/models/Student.js';
import { Schedule } from '../src/models/Schedule.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { SlotChangeRequest } from '../src/models/SlotChangeRequest.js';
import { User } from '../src/models/User.js';

import {
  staffSlotChangeDecisionSchema,
} from '../src/validation/staffSlotChangeRequestSchemas.js';

import {
  decideStaffSlotChangeRequest,
} from '../src/services/staffSlotChangeDecisionService.js';

import router from '../src/routes/slotChangeRequests.js';

const key = (number) => String(number).repeat(24);

const staffId = key(1);
const studentId = key(2);
const requestId = key(3);
const scheduleId = key(4);
const offeringId = key(5);
const termId = key(6);
const oldSlotId = key(7);
const targetSlotId = key(8);
const otherSlotId = key(9);

const version = '2026-10-04T10:00:00.000Z';

const approval = {
  decision: 'APPROVED',
  replacementSlotId: targetSlotId,
  expectedUpdatedAt: version,
  expectedScheduleUpdatedAt: version,
};

const rejection = {
  decision: 'REJECTED',
  expectedUpdatedAt: version,
};

const input = (body = approval, overrides = {}) => ({
  actor: 'coordinator',
  staffUserId: staffId,
  requestId,
  input: body,
  ...overrides,
});

const meeting = (
  _id,
  groupNumber,
  day,
  count,
  capacity = 20,
) => ({
  _id,
  type: 'LECTURE',
  groupNumber,
  day,
  startTime: '08:00',
  endTime: '10:00',
  room: `Room-${groupNumber}-${day}`,
  instructorIds: [],
  assignedStudentCount: count,
  maximumCapacity: capacity,
});

function fixture() {
  return {
    students: [{
      _id: studentId,
      studentType: 'ADVISING',
      userId: 'student-user',
      assignedAdvisorId: staffId,
      updatedAt: new Date(version),
    }],

    requests: [{
      _id: requestId,
      studentId,
      scheduleId,
      courseOfferingId: offeringId,
      componentType: 'LECTURE',
      currentSlotId: oldSlotId,
      status: 'PENDING',
      updatedAt: new Date(version),
    }],

    schedules: [{
      _id: scheduleId,
      studentId,
      academicTermId: termId,
      scheduleType: 'ADVISING',
      state: 'READY_FOR_STUDENT_REVIEW',
      version: 4,
      updatedAt: new Date(version),
      courseAssignments: [{
        courseOfferingId: offeringId,
        assignedSlotIds: [oldSlotId],
        selectionType: 'MANDATORY',
      }],
    }],

    offerings: [{
      _id: offeringId,
      academicTermId: termId,
      isPublished: true,
      updatedAt: new Date(version),
      slots: [
        meeting(oldSlotId, 1, 1, 1),
        meeting(targetSlotId, 2, 2, 0, 1),
        meeting(otherSlotId, 3, 3, 1),
      ],
    }],
  };
}

const same = (left, right) =>
  JSON.stringify(left) === JSON.stringify(right);

function matches(record, filter) {
  return record && Object.entries(filter).every(
    ([field, value]) =>
      value &&
      typeof value === 'object' &&
      '$exists' in value
        ? (record[field] !== undefined) === value.$exists
        : same(record[field], value),
  );
}

// Tests query conditions and rollback using an in-memory transaction fixture.
// Real MongoDB concurrency is a separate integration check.
function harness(t, initial = fixture()) {
  let state = structuredClone(initial);

  const session = {};
  t.mock.method(Notification, 'findOneAndUpdate', async (_filter, update, options) => { assert.equal(options.session, session); return update.$setOnInsert; });
  const writes = [];
  const failures = {};
  let tail = Promise.resolve();

  t.mock.method(Schedule.db, 'transaction', (work) => {
    const result = tail.then(async () => {
      const before = structuredClone(state);

      try {
        return await work(session);
      } catch (error) {
        state = before;
        throw error;
      }
    });

    tail = result.catch(() => {});
    return result;
  });

  function query(value) {
    return {
      select() { return this; },
      session(actual) {
        assert.equal(actual, session);
        return this;
      },
      async lean() {
        return structuredClone(value);
      },
    };
  }

  t.mock.method(SlotChangeRequest, 'findById', (value) =>
    query(state.requests.find((record) => record._id === value)),
  );

  t.mock.method(Student, 'findOne', (filter) =>
    query(state.students.find((record) => matches(record, filter))),
  );

  t.mock.method(Schedule, 'findOne', (filter) =>
    query(state.schedules.find((record) => matches(record, filter))),
  );

  t.mock.method(CourseOffering, 'find', (filter) =>
    query(state.offerings.filter((record) => matches(record, filter))),
  );

  t.mock.method(SlotChangeRequest, 'countDocuments', (filter) => ({
    session(actual) {
      assert.equal(actual, session);

      return Promise.resolve(
        state.requests.filter((record) => matches(record, filter)).length,
      );
    },
  }));

  const collections = [
    [Student, 'students'],
    [Schedule, 'schedules'],
    [CourseOffering, 'offerings'],
    [SlotChangeRequest, 'requests'],
  ];

  for (const [Model, collection] of collections) {
    t.mock.method(
      Model,
      'updateOne',
      async (filter, change, options) => {
        assert.equal(options.session, session);
        writes.push(collection);

        if (failures[collection]) {
          return { matchedCount: 0, modifiedCount: 0 };
        }

        const record = state[collection].find(
          (item) => matches(item, filter),
        );

        if (!record) {
          return { matchedCount: 0, modifiedCount: 0 };
        }

        Object.assign(
          record,
          structuredClone(change.$set ?? {}),
        );

        for (const [path, delta] of Object.entries(change.$inc ?? {})) {
          const marker = path.match(/\$\[(\w+)\]/)[1];
          const slotKey = `${marker}._id`;

          const value = options.arrayFilters.find(
            (item) => slotKey in item,
          )[slotKey];

          record.slots.find(
            (slot) => slot._id === value,
          ).assignedStudentCount += delta;
        }

        return { matchedCount: 1, modifiedCount: 1 };
      },
    );
  }

  return {
    get state() {
      return state;
    },
    writes,
    failures,
  };
}

const parse = (body, params = { requestId }) =>
  staffSlotChangeDecisionSchema.safeParse({
    params,
    query: {},
    body,
  });

test('Req 48: validates exact slot, versions and optional note', () => {
  assert.equal(parse(approval).success, true);
  assert.equal(parse(rejection).success, true);

  assert.equal(
    parse({ ...rejection, responseNote: '   ' })
      .data.body.responseNote,
    '',
  );

  const invalidBodies = [
    { ...approval, replacementSlotId: undefined },
    { ...approval, expectedScheduleUpdatedAt: undefined },
    { ...approval, replacementSlotId: 'bad' },
    { ...rejection, replacementSlotId: targetSlotId },
    { ...rejection, responseNote: 'x'.repeat(2001) },
    { ...rejection, expectedUpdatedAt: 'not-a-date' },
    { ...rejection, actor: 'coordinator' },
    { ...rejection, decision: 'PENDING' },
  ];

  for (const body of invalidBodies) {
    assert.equal(parse(body).success, false, JSON.stringify(body));
  }
});

test('Req 48: approval updates seats and response while keeping schedule ready', async (t) => {
  const h = harness(t);

  const result = await decideStaffSlotChangeRequest(
    input({ ...approval, responseNote: ' Approved. ' }),
  );

  assert.equal(result.status, 'APPROVED');
  assert.equal(h.state.requests[0].responseNote, 'Approved.');
  assert.equal(h.state.requests[0].respondedByUserId, staffId);

  assert.equal(
    h.state.offerings[0].slots[0].assignedStudentCount,
    0,
  );

  assert.equal(
    h.state.offerings[0].slots[1].assignedStudentCount,
    1,
  );

  assert.deepEqual(
    h.state.schedules[0].courseAssignments[0].assignedSlotIds,
    [targetSlotId],
  );

  assert.equal(
    h.state.schedules[0].state,
    'READY_FOR_STUDENT_REVIEW',
  );

  assert.equal(h.state.schedules[0].version, 4);
  assert.equal(result.remainingPendingRequests, 0);
});

test('Req 48: rejection preserves assignments and seats and allows an empty note', async (t) => {
  const h = harness(t);
  const before = structuredClone(h.state);

  await decideStaffSlotChangeRequest(
    input({ ...rejection, responseNote: ' ' }),
  );

  assert.deepEqual(h.state.offerings, before.offerings);

  assert.deepEqual(
    h.state.schedules[0].courseAssignments,
    before.schedules[0].courseAssignments,
  );

  assert.equal(h.state.requests[0].responseNote, null);
  assert.equal(h.state.requests[0].replacementSlotId, null);
  assert.equal(h.writes.includes('offerings'), false);
});

test('Req 48: every group meeting changes and exact selected slot is recorded', async (t) => {
  const data = fixture();
  const extraOld = 'aaaaaaaaaaaaaaaaaaaaaaaa';
  const extraNew = 'bbbbbbbbbbbbbbbbbbbbbbbb';

  data.offerings[0].slots.push(
    meeting(extraOld, 1, 4, 1),
    meeting(extraNew, 2, 5, 0, 1),
  );

  data.schedules[0].courseAssignments[0]
    .assignedSlotIds.push(extraOld);

  const h = harness(t, data);

  await decideStaffSlotChangeRequest(
    input({ ...approval, replacementSlotId: extraNew }),
  );

  assert.equal(h.state.requests[0].replacementSlotId, extraNew);

  assert.deepEqual(
    new Set(h.state.schedules[0].courseAssignments[0].assignedSlotIds),
    new Set([targetSlotId, extraNew]),
  );

  for (const value of [oldSlotId, extraOld]) {
    assert.equal(
      h.state.offerings[0].slots.find(
        (slot) => slot._id === value,
      ).assignedStudentCount,
      0,
    );
  }

  for (const value of [targetSlotId, extraNew]) {
    assert.equal(
      h.state.offerings[0].slots.find(
        (slot) => slot._id === value,
      ).assignedStudentCount,
      1,
    );
  }
});

test('Req 48: replaying an approved request cannot take another seat', async (t) => {
  const h = harness(t);

  await decideStaffSlotChangeRequest(input());
  const before = structuredClone(h.state);

  await assert.rejects(
    decideStaffSlotChangeRequest(input()),
    { code: 'REQUEST_NOT_PENDING' },
  );

  assert.deepEqual(h.state, before);
});

for (const status of ['APPROVED', 'REJECTED', 'WITHDRAWN']) {
  test(`Req 48: ${status} requests cannot receive another decision`, async (t) => {
    const data = fixture();
    data.requests[0].status = status;

    const h = harness(t, data);

    await assert.rejects(
      decideStaffSlotChangeRequest(input(rejection)),
      { code: 'REQUEST_NOT_PENDING' },
    );

    assert.equal(h.writes.length, 0);
  });
}

test('Req 48: stale request and schedule versions are rejected', async (t) => {
  const h = harness(t);

  await assert.rejects(
    decideStaffSlotChangeRequest(input({
      ...approval,
      expectedUpdatedAt: '2026-10-03T00:00:00Z',
    })),
    { code: 'REQUEST_CHANGED' },
  );

  await assert.rejects(
    decideStaffSlotChangeRequest(input({
      ...approval,
      expectedScheduleUpdatedAt: '2026-10-03T00:00:00Z',
    })),
    { code: 'SCHEDULE_CHANGED' },
  );

  assert.equal(h.writes.length, 0);
});

test('Req 48: other advisors, administrators and students cannot decide', async (t) => {
  const h = harness(t);

  await assert.rejects(
    decideStaffSlotChangeRequest(input(approval, {
      actor: 'advisor',
      staffUserId: termId,
    })),
    { status: 404 },
  );

  for (const actor of [
    'administrator',
    'normal_student',
    'advising_student',
  ]) {
    await assert.rejects(
      decideStaffSlotChangeRequest(input(approval, { actor })),
      { status: 403 },
    );
  }

  assert.equal(h.writes.length, 0);
});

test('Req 48: full seats, unpublished offerings and stale original slots are rejected', async (t) => {
  const h = harness(t);

  h.state.offerings[0].slots[1].assignedStudentCount = 1;

  await assert.rejects(
    decideStaffSlotChangeRequest(input()),
    { code: 'SLOT_FULL' },
  );

  h.state.offerings[0].slots[1].assignedStudentCount = 0;
  h.state.offerings[0].isPublished = false;

  await assert.rejects(
    decideStaffSlotChangeRequest(input()),
    { code: 'OFFERING_UNPUBLISHED' },
  );

  h.state.offerings[0].isPublished = true;
  h.state.schedules[0].courseAssignments[0]
    .assignedSlotIds = [otherSlotId];

  await assert.rejects(
    decideStaffSlotChangeRequest(input()),
    { code: 'CURRENT_SLOT_CHANGED' },
  );
});

test('Req 48: current-group and unknown replacement IDs are rejected', async (t) => {
  harness(t);

  for (const replacementSlotId of [
    oldSlotId,
    'cccccccccccccccccccccccc',
  ]) {
    await assert.rejects(
      decideStaffSlotChangeRequest(input({
        ...approval,
        replacementSlotId,
      })),
      { code: 'INVALID_REPLACEMENT_SLOT' },
    );
  }
});

test('Req 48: retained components block a clashing replacement', async (t) => {
  const data = fixture();
  const tutorialId = 'dddddddddddddddddddddddd';

  data.offerings[0].slots.push({
    ...meeting(tutorialId, 1, 2, 1),
    type: 'TUTORIAL',
    room: 'Tutorial-room',
  });

  data.schedules[0].courseAssignments[0]
    .assignedSlotIds.push(tutorialId);

  const h = harness(t, data);
  const before = structuredClone(h.state);

  await assert.rejects(
    decideStaffSlotChangeRequest(input()),
    { code: 'TIMETABLE_CONFLICT' },
  );

  assert.deepEqual(h.state, before);
});

test('Req 48: original reservation cannot be decremented below zero', async (t) => {
  const data = fixture();
  data.offerings[0].slots[0].assignedStudentCount = 0;

  harness(t, data);

  await assert.rejects(
    decideStaffSlotChangeRequest(input()),
    { code: 'INCONSISTENT_CAPACITY' },
  );
});

const failedWrites = [
  ['students', 'STUDENT_CHANGED'],
  ['offerings', 'CAPACITY_CHANGED'],
  ['schedules', 'SCHEDULE_CHANGED'],
  ['requests', 'REQUEST_CHANGED'],
];

for (const [collection, code] of failedWrites) {
  test(`Req 48: failed ${collection} write rolls back earlier changes`, async (t) => {
    const h = harness(t);
    h.failures[collection] = true;

    const before = structuredClone(h.state);

    await assert.rejects(
      decideStaffSlotChangeRequest(input()),
      { code },
    );

    assert.deepEqual(h.state, before);
  });
}

test('Req 48: other pending requests remain and schedule stays ready', async (t) => {
  const data = fixture();

  data.requests.push({
    ...data.requests[0],
    _id: 'eeeeeeeeeeeeeeeeeeeeeeee',
  });

  const h = harness(t, data);

  const result = await decideStaffSlotChangeRequest(
    input(rejection),
  );

  assert.equal(result.remainingPendingRequests, 1);
  assert.equal(
    h.state.schedules[0].state,
    'READY_FOR_STUDENT_REVIEW',
  );
  assert.equal(h.state.requests[1].status, 'PENDING');
});

test('Req 48: currently assigned advisor can decide', async (t) => {
  harness(t);

  const result = await decideStaffSlotChangeRequest(
    input(rejection, { actor: 'advisor' }),
  );

  assert.equal(result.status, 'REJECTED');
});

test('Req 48: draft and processed schedules cannot receive decisions', async (t) => {
  const h = harness(t);

  for (const state of ['DRAFT', 'PROCESSED']) {
    h.state.schedules[0].state = state;

    await assert.rejects(
      decideStaffSlotChangeRequest(input(rejection)),
      { code: 'SCHEDULE_NOT_REVIEWABLE' },
    );
  }

  assert.equal(h.writes.length, 0);
});

test('Req 48: serialized competing-decision fixture permits one final seat', async (t) => {
  const data = fixture();

  const secondStudent = 'abababababababababababab';
  const secondRequest = 'cdcdcdcdcdcdcdcdcdcdcdcd';
  const secondSchedule = 'efefefefefefefefefefefef';

  data.students.push({
    ...data.students[0],
    _id: secondStudent,
  });

  data.requests.push({
    ...data.requests[0],
    _id: secondRequest,
    studentId: secondStudent,
    scheduleId: secondSchedule,
    currentSlotId: otherSlotId,
  });

  data.schedules.push({
    ...data.schedules[0],
    _id: secondSchedule,
    studentId: secondStudent,
    courseAssignments: [{
      courseOfferingId: offeringId,
      assignedSlotIds: [otherSlotId],
      selectionType: 'MANDATORY',
    }],
  });

  const h = harness(t, data);

  const outcomes = await Promise.allSettled([
    decideStaffSlotChangeRequest(input()),
    decideStaffSlotChangeRequest(
      input(approval, { requestId: secondRequest }),
    ),
  ]);

  assert.equal(
    outcomes.filter((item) => item.status === 'fulfilled').length,
    1,
  );

  assert.equal(
    outcomes.find((item) => item.status === 'rejected').reason.code,
    'SLOT_FULL',
  );

  assert.equal(
    h.state.offerings[0].slots[1].assignedStudentCount,
    1,
  );

  assert.equal(
    h.state.requests.filter(
      (item) => item.status === 'APPROVED',
    ).length,
    1,
  );
});

test('Req 48: HTTP decisions require active staff, origin and CSRF token', async (t) => {
  const h = harness(t);

  let signedIn = true;

  let account = {
    _id: staffId,
    role: 'COORDINATOR',
    accountStatus: 'ACTIVE',
    advisorMembership: { isActive: true },
  };

  t.mock.method(User, 'findById', () => ({
    select() {
      return this;
    },
    async lean() {
      return account;
    },
  }));

  const app = express();
  app.use(express.json());

  app.use((req, _res, next) => {
    req.session = signedIn
      ? { userId: staffId, csrfToken: 'test-token' }
      : {};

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

  const base = `http://127.0.0.1:${server.address().port}`;

  const previousOrigins = process.env.CLIENT_ORIGINS;
  process.env.CLIENT_ORIGINS = base;

  t.after(() => {
    if (previousOrigins === undefined) {
      delete process.env.CLIENT_ORIGINS;
    } else {
      process.env.CLIENT_ORIGINS = previousOrigins;
    }
  });

  const post = (headers = {}, body = rejection) =>
    fetch(
      `${base}/api/slot-change-requests/staff/${requestId}/decision`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...headers,
        },
        body: JSON.stringify(body),
      },
    );

  const safe = {
    Origin: base,
    'X-CSRF-Token': 'test-token',
  };

  assert.equal((await post()).status, 403);
  assert.equal((await post({ Origin: base })).status, 403);

  assert.equal(
    (await post({
      ...safe,
      Origin: 'https://untrusted.invalid',
    })).status,
    403,
  );

  assert.equal(
    (await post(safe, {
      ...rejection,
      replacementSlotId: targetSlotId,
    })).status,
    400,
  );

  account = { ...account, role: 'ADMINISTRATOR' };
  assert.equal((await post(safe)).status, 403);

  account = {
    ...account,
    role: 'COORDINATOR',
    accountStatus: 'INACTIVE',
  };

  assert.equal((await post(safe)).status, 401);

  account = { ...account, accountStatus: 'ACTIVE' };
  signedIn = false;

  assert.equal((await post(safe)).status, 401);
  assert.equal(h.writes.length, 0);

  signedIn = true;

  const result = await post(safe);

  assert.equal(result.status, 200);
  assert.equal((await result.json()).data.status, 'REJECTED');
});