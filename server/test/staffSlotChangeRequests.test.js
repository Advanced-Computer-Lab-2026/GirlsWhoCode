import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import express from 'express';

import { User } from '../src/models/User.js';
import { Student } from '../src/models/Student.js';
import { SlotChangeRequest } from '../src/models/SlotChangeRequest.js';

import slotChangeRequestsRouter from '../src/routes/slotChangeRequests.js';

import {
  listStaffSlotChangeRequests,
} from '../src/services/staffSlotChangeRequestService.js';

import {
  staffSlotChangeRequestListSchema,
} from '../src/validation/staffSlotChangeRequestSchemas.js';

const staffId = '111111111111111111111111';

function parseQuery(query) {
  return staffSlotChangeRequestListSchema.safeParse({
    params: {},
    query,
    body: {},
  });
}

test('Req 43: pagination defaults to page 1 and 20 rows', () => {
  const result = parseQuery({});

  assert.equal(result.success, true);
  assert.deepEqual(result.data.query, {
    page: 1,
    pageSize: 20,
  });
});

test('Req 43: valid pagination strings become numbers', () => {
  const result = parseQuery({
    page: '2',
    pageSize: '10',
  });

  assert.equal(result.success, true);
  assert.deepEqual(result.data.query, {
    page: 2,
    pageSize: 10,
  });
});

test('Req 43: invalid or unsupported query parameters are rejected', () => {
  const invalidQueries = [
    { page: '0' },
    { page: '-1' },
    { page: '1.5' },
    { page: '' },
    { page: 'abc' },
    { page: ['1', '2'] },
    { pageSize: '0' },
    { pageSize: '101' },
    { pageSize: '2.5' },
    { page: '9007199254740992' },
    { page: '9007199254740991', pageSize: '100' },
    { actor: 'coordinator' },
    { staffUserId: staffId },
    { status: 'NOT_A_STATUS' },
  ];

  for (const query of invalidQueries) {
    assert.equal(
      parseQuery(query).success,
      false,
      `Expected rejection for ${JSON.stringify(query)}`,
    );
  }
});

test('Req 43: advisor scope is applied before pagination and counting', async (t) => {
  const rows = [
    {
      id: 'request-1',
      studentNumber: '64-12345',
      status: 'PENDING',
    },
  ];

  const aggregate = t.mock.method(
    SlotChangeRequest,
    'aggregate',
    async (pipeline) => {
      const matchIndex = pipeline.findIndex(
        (stage) => stage.$match,
      );

      const facetIndex = pipeline.findIndex(
        (stage) => stage.$facet,
      );

      assert.ok(matchIndex >= 0);
      assert.ok(facetIndex > matchIndex);

      const scope = pipeline[matchIndex].$match;

      assert.equal(scope['student.studentType'], 'ADVISING');

      assert.equal(
        String(scope['student.assignedAdvisorId']),
        staffId,
      );

      const facet = pipeline[facetIndex].$facet;

      assert.deepEqual(
        facet.data.find((stage) => stage.$sort),
        {
          $sort: {
            submittedAt: -1,
            _id: -1,
          },
        },
      );

      assert.deepEqual(
        facet.data.find((stage) => '$skip' in stage),
        { $skip: 10 },
      );

      assert.deepEqual(
        facet.data.find((stage) => '$limit' in stage),
        { $limit: 10 },
      );

      assert.deepEqual(facet.count, [
        { $count: 'total' },
      ]);

      return [{
        data: rows,
        count: [{ total: 21 }],
      }];
    },
  );

  const result = await listStaffSlotChangeRequests({
    actor: 'advisor',
    staffUserId: staffId,
    page: 2,
    pageSize: 10,
  });

  assert.equal(aggregate.mock.callCount(), 1);

  assert.deepEqual(result, {
    data: rows,
    meta: {
      page: 2,
      pageSize: 10,
      total: 21,
      totalPages: 3,
    },
  });
});

test('Req 43: coordinator scope includes all advising students', async (t) => {
  t.mock.method(
    SlotChangeRequest,
    'aggregate',
    async (pipeline) => {
      const scope = pipeline.find(
        (stage) => stage.$match,
      ).$match;

      assert.deepEqual(scope, {
        'student.studentType': 'ADVISING',
      });

      return [{
        data: [],
        count: [],
      }];
    },
  );

  const result = await listStaffSlotChangeRequests({
    actor: 'coordinator',
    staffUserId: staffId,
  });

  assert.deepEqual(result, {
    data: [],
    meta: {
      page: 1,
      pageSize: 20,
      total: 0,
      totalPages: 0,
    },
  });
});

test('Req 43: forbidden actors cannot invoke the list service', async (t) => {
  const aggregate = t.mock.method(
    SlotChangeRequest,
    'aggregate',
    async () => {
      throw new Error('The database must not be queried.');
    },
  );

  for (const actor of [
    'administrator',
    'normal_student',
    'advising_student',
    undefined,
  ]) {
    await assert.rejects(
      listStaffSlotChangeRequests({
        actor,
        staffUserId: staffId,
      }),
      {
        status: 403,
        code: 'FORBIDDEN',
      },
    );
  }

  assert.equal(aggregate.mock.callCount(), 0);
});

test('Req 43: HTTP route enforces session, role and validation', async (t) => {
  let sessionUserId = staffId;

  let account = {
    _id: staffId,
    fullName: 'Test Advisor',
    gucEmail: 'advisor@guc.edu.eg',
    role: 'ADVISOR',
    accountStatus: 'ACTIVE',
    advisorMembership: {
      isActive: true,
    },
  };

  function query(value) {
    return {
      select() {
        return this;
      },

      async lean() {
        return value;
      },
    };
  }

  t.mock.method(User, 'findById', () => query(account));

  t.mock.method(Student, 'findOne', () => query({
    _id: '222222222222222222222222',
    studentType: 'ADVISING',
    studentNumber: '64-12345',
  }));

  const aggregate = t.mock.method(
    SlotChangeRequest,
    'aggregate',
    async () => [{
      data: [],
      count: [],
    }],
  );

  const app = express();

  app.use(express.json());

  // Test-only session fixture. Production uses the existing session store.
  app.use((req, _res, next) => {
    req.session = sessionUserId
      ? { userId: sessionUserId }
      : {};

    next();
  });

  // Mount the real parent router to test staff-route registration.
  app.use('/api/slot-change-requests', slotChangeRequestsRouter);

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

  const baseUrl =
    `http://127.0.0.1:${server.address().port}` +
    '/api/slot-change-requests';

  async function get(path = '') {
    const response = await fetch(`${baseUrl}${path}`);

    return {
      status: response.status,
      body: await response.json(),
    };
  }

  // An active advisor reaches the staff endpoint.
  let result = await get();

  assert.equal(result.status, 200);
  assert.deepEqual(result.body.data, []);
  assert.equal(result.body.meta.total, 0);

  // Coordinators can also access it.
  account = {
    ...account,
    role: 'COORDINATOR',
    advisorMembership: undefined,
  };

  result = await get();
  assert.equal(result.status, 200);

  const allowedCalls = aggregate.mock.callCount();

  // Invalid pagination is rejected before querying requests.
  result = await get('?pageSize=101');
  assert.equal(result.status, 400);

  // Clients cannot spoof their actor through query parameters.
  result = await get('?actor=coordinator');
  assert.equal(result.status, 400);

  // An administrator has no automatic bypass.
  account = {
    ...account,
    role: 'ADMINISTRATOR',
  };

  result = await get();
  assert.equal(result.status, 403);

  // Advising students cannot access the staff list.
  account = {
    ...account,
    role: 'STUDENT',
  };

  result = await get();
  assert.equal(result.status, 403);

  // Advisors removed from advising cannot access the list.
  account = {
    ...account,
    role: 'ADVISOR',
    advisorMembership: {
      isActive: false,
    },
  };

  result = await get();
  assert.equal(result.status, 403);

  // Inactive accounts cannot access it.
  account = {
    ...account,
    accountStatus: 'INACTIVE',
    advisorMembership: {
      isActive: true,
    },
  };

  result = await get();
  assert.equal(result.status, 401);

  // A missing session cannot access it.
  sessionUserId = null;

  result = await get();
  assert.equal(result.status, 401);

  assert.equal(
    aggregate.mock.callCount(),
    allowedCalls,
    'Rejected requests must not query the staff request list.',
  );
});