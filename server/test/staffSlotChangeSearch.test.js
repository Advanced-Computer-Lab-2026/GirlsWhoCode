import assert from 'node:assert/strict';
import test from 'node:test';

import { SlotChangeRequest } from '../src/models/SlotChangeRequest.js';
import { listStaffSlotChangeRequests } from '../src/services/staffSlotChangeRequestService.js';
import { staffSlotChangeRequestListSchema } from '../src/validation/staffSlotChangeRequestSchemas.js';

const staffId = '111111111111111111111111';

test('Req 44: search is trimmed and malformed values are rejected', () => {
  const parse = (search) =>
    staffSlotChangeRequestListSchema.safeParse({
      params: {},
      query: { search },
      body: {},
    });

  assert.equal(parse('  Salma  ').data.query.search, 'Salma');
  assert.equal(parse('   ').data.query.search, '');
  assert.equal(parse('x'.repeat(100)).success, true);

  for (const value of [
    'x'.repeat(101),
    ['Salma', 'Omar'],
    { $ne: '' },
    123,
  ]) {
    assert.equal(parse(value).success, false);
  }
});

test('Req 44: search preserves advisor scope and runs before pagination', async (t) => {
  t.mock.method(SlotChangeRequest, 'aggregate', async (pipeline) => {
    const scopeIndex = pipeline.findIndex((stage) => stage.$match);
    const searchIndex = pipeline.findIndex((stage) => stage.$match?.$or);
    const facetIndex = pipeline.findIndex((stage) => stage.$facet);

    const scope = pipeline[scopeIndex].$match;

    assert.equal(scope['student.studentType'], 'ADVISING');
    assert.equal(String(scope['student.assignedAdvisorId']), staffId);
    assert.ok(searchIndex > scopeIndex);
    assert.ok(facetIndex > searchIndex);

    const fields = pipeline[searchIndex].$match.$or;

    assert.deepEqual(
      fields.map((field) => Object.keys(field)[0]),
      [
        'student.studentNumber',
        'studentUser.fullName',
        'course.courseCode',
      ],
    );

    for (const field of fields) {
      assert.deepEqual(Object.values(field)[0], {
        $regex: 'csen',
        $options: 'i',
      });
    }

    // Name and course details must be available before searching.
    for (const alias of ['studentUser', 'offering', 'course']) {
      const index = pipeline.findIndex(
        (stage) => stage.$lookup?.as === alias,
      );

      assert.ok(index > scopeIndex && index < searchIndex);
    }

    const facet = pipeline[facetIndex].$facet;

    assert.deepEqual(
      facet.data.find((stage) => '$skip' in stage),
      { $skip: 20 },
    );

    assert.deepEqual(facet.count, [{ $count: 'total' }]);

    return [{ data: [], count: [] }];
  });

  const result = await listStaffSlotChangeRequests({
    actor: 'advisor',
    staffUserId: staffId,
    search: ' csen ',
    page: 2,
  });

  assert.equal(result.meta.total, 0);
  assert.equal(result.meta.totalPages, 0);
});

test('Req 44: special characters are literal and matching ignores case', async (t) => {
  t.mock.method(SlotChangeRequest, 'aggregate', async (pipeline) => {
    const filter = pipeline.find(
      (stage) => stage.$match?.$or,
    ).$match.$or;

    const condition = Object.values(filter[0])[0];
    const regex = new RegExp(condition.$regex, condition.$options);

    assert.equal(regex.test('Student A.*[B]'), true);
    assert.equal(regex.test('Student a.*[b]'), true);
    assert.equal(regex.test('Student AnythingB'), false);

    return [{ data: [], count: [] }];
  });

  await listStaffSlotChangeRequests({
    actor: 'coordinator',
    staffUserId: staffId,
    search: 'A.*[B]',
  });
});

test('Req 44: blank search preserves the unfiltered coordinator list', async (t) => {
  t.mock.method(SlotChangeRequest, 'aggregate', async (pipeline) => {
    assert.equal(
      pipeline.some((stage) => stage.$match?.$or),
      false,
    );

    assert.deepEqual(
      pipeline.find((stage) => stage.$match).$match,
      { 'student.studentType': 'ADVISING' },
    );

    return [{
      data: [{ id: 'request-1' }],
      count: [{ total: 21 }],
    }];
  });

  const result = await listStaffSlotChangeRequests({
    actor: 'coordinator',
    staffUserId: staffId,
    search: '   ',
  });

  assert.equal(result.data[0].id, 'request-1');
  assert.equal(result.meta.total, 21);
  assert.equal(result.meta.totalPages, 2);
});