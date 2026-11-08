import assert from 'node:assert/strict';
import test from 'node:test';

import { SlotChangeRequest } from '../src/models/SlotChangeRequest.js';
import { listStaffSlotChangeRequests } from '../src/services/staffSlotChangeRequestService.js';
import { staffSlotChangeRequestListSchema } from '../src/validation/staffSlotChangeRequestSchemas.js';

const staffId = '111111111111111111111111';
const otherAdvisorId = '222222222222222222222222';

const parse = (query) =>
  staffSlotChangeRequestListSchema.safeParse({
    params: {},
    query,
    body: {},
  });

test('Req 45: valid combined filters and search are accepted', () => {
  const result = parse({
    search: ' Tarek ',
    status: 'PENDING',
    advisorId: staffId,
    courseCode: ' csen 501 ',
    dateFrom: '2026-10-04',
    dateTo: '2026-10-04',
  });

  assert.equal(result.success, true);
  assert.equal(result.data.query.search, 'Tarek');
  assert.equal(result.data.query.courseCode, 'CSEN501');

  for (const status of SlotChangeRequest.schema.path('status').enumValues) {
    assert.equal(parse({ status }).success, true);
  }

  assert.equal(parse({ dateFrom: '2028-02-29' }).success, true);
});

test('Req 45: malformed filters and reversed dates are rejected', () => {
  const invalidQueries = [
    { status: 'NOT_A_STATUS' },
    { status: ['PENDING'] },
    { advisorId: '64-20005' },
    { advisorId: { $ne: '' } },
    { courseCode: '   ' },
    { courseCode: ['CSEN501'] },
    { courseCode: 'x'.repeat(101) },
    { dateFrom: '2026-02-29' },
    { dateTo: '2026-04-31' },
    { dateFrom: '2026-13-01' },
    { dateTo: '04/10/2026' },
    { dateFrom: ['2026-10-04'] },
    {
      dateFrom: '2026-10-05',
      dateTo: '2026-10-04',
    },
    { studentType: 'NORMAL' },
  ];

  for (const query of invalidQueries) {
    assert.equal(
      parse(query).success,
      false,
      JSON.stringify(query),
    );
  }
});

test('Req 45: filters combine with search before counting and pagination', async (t) => {
  t.mock.method(SlotChangeRequest, 'aggregate', async (pipeline) => {
    const matches = pipeline
      .filter((stage) => stage.$match)
      .map((stage) => stage.$match);

    assert.deepEqual(matches[0], {
      'student.studentType': 'ADVISING',
    });

    assert.equal(matches[1].status, 'PENDING');

    assert.equal(
      String(matches[1]['student.assignedAdvisorId']),
      staffId,
    );

    assert.ok(matches[1].$expr);

    assert.deepEqual(matches[2], {
      'course.courseCode': 'CSEN501',
    });

    assert.equal(matches[3].$or.length, 3);

    const facetIndex = pipeline.findIndex((stage) => stage.$facet);

    assert.equal(
      pipeline.slice(facetIndex + 1).some((stage) => stage.$match),
      false,
    );

    const facet = pipeline[facetIndex].$facet;

    assert.deepEqual(
      facet.data.find((stage) => '$skip' in stage),
      { $skip: 10 },
    );

    assert.deepEqual(facet.count, [{ $count: 'total' }]);

    return [{
      data: [{ id: 'match-1' }],
      count: [{ total: 21 }],
    }];
  });

  const result = await listStaffSlotChangeRequests({
    actor: 'coordinator',
    staffUserId: staffId,
    search: 'Tarek',
    status: 'PENDING',
    advisorId: staffId,
    courseCode: 'CSEN501',
    dateFrom: '2026-10-04',
    dateTo: '2026-10-04',
    page: 2,
    pageSize: 10,
  });

  assert.equal(result.meta.total, 21);
  assert.equal(result.meta.totalPages, 3);
  assert.equal(result.data[0].id, 'match-1');
});

test('Req 45: filtering by another advisor cannot overwrite access scope', async (t) => {
  t.mock.method(SlotChangeRequest, 'aggregate', async (pipeline) => {
    const matches = pipeline
      .filter((stage) => stage.$match)
      .map((stage) => stage.$match);

    assert.equal(
      String(matches[0]['student.assignedAdvisorId']),
      staffId,
    );

    assert.equal(
      String(matches[1]['student.assignedAdvisorId']),
      otherAdvisorId,
    );

    // Both match stages must apply; the filter cannot replace access scope.
    return [{ data: [], count: [] }];
  });

  const result = await listStaffSlotChangeRequests({
    actor: 'advisor',
    staffUserId: staffId,
    advisorId: otherAdvisorId,
  });

  assert.equal(result.meta.total, 0);
});

test('Req 45: course filtering works without a search term', async (t) => {
  t.mock.method(SlotChangeRequest, 'aggregate', async (pipeline) => {
    const lookupIndex = pipeline.findIndex(
      (stage) => stage.$lookup?.as === 'course',
    );

    const matchIndex = pipeline.findIndex(
      (stage) => stage.$match?.['course.courseCode'],
    );

    const facetIndex = pipeline.findIndex(
      (stage) => stage.$facet,
    );

    assert.ok(
      lookupIndex >= 0 &&
      matchIndex > lookupIndex &&
      facetIndex > matchIndex,
    );

    assert.equal(
      pipeline[matchIndex].$match['course.courseCode'],
      'CSEN501',
    );

    assert.equal(
      pipeline.some((stage) => stage.$match?.$or),
      false,
    );

    return [{ data: [], count: [] }];
  });

  await listStaffSlotChangeRequests({
    actor: 'coordinator',
    staffUserId: staffId,
    courseCode: ' csen501 ',
  });
});

test('Req 45: dates use inclusive Cairo days and allow one-sided ranges', async (t) => {
  const day = {
    $dateToString: {
      format: '%Y-%m-%d',
      date: '$submittedAt',
      timezone: 'Africa/Cairo',
    },
  };

  const lower = { $gte: [day, '2026-10-04'] };
  const upper = { $lte: [day, '2026-10-04'] };

  const cases = [
    [{ dateFrom: '2026-10-04' }, [lower]],
    [{ dateTo: '2026-10-04' }, [upper]],
    [
      {
        dateFrom: '2026-10-04',
        dateTo: '2026-10-04',
      },
      [lower, upper],
    ],
  ];

  let expected;

  t.mock.method(SlotChangeRequest, 'aggregate', async (pipeline) => {
    const expression = pipeline.find(
      (stage) => stage.$match?.$expr,
    ).$match.$expr;

    assert.deepEqual(expression, {
      $and: expected,
    });

    return [{ data: [], count: [] }];
  });

  for (const [filters, comparisons] of cases) {
    expected = comparisons;

    await listStaffSlotChangeRequests({
      actor: 'coordinator',
      staffUserId: staffId,
      ...filters,
    });
  }
});