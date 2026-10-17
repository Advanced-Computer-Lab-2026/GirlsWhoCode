
import test from "node:test";
import assert from "node:assert/strict";

import { Student } from "../../models/Student.js";
import { ScheduleActivityHistory } from "../../models/ScheduleActivityHistory.js";

import { readScheduleActivityHistory } from "./readScheduleActivityHistory.js";
import { recordScheduleActivity } from "./recordScheduleActivity.js";

const studentId = "507f1f77bcf86cd799439011";
const scheduleId = "507f1f77bcf86cd799439012";
const staffId = "507f1f77bcf86cd799439013";

test("global history returns paginated records", async (t) => {
  const originalAggregate = ScheduleActivityHistory.aggregate;

  ScheduleActivityHistory.aggregate = async (pipeline) => {
    assert.ok(pipeline.some((stage) => stage.$lookup));
    assert.ok(pipeline.some((stage) => stage.$facet));

    return [{
      data: [{
        id: "entry1",
        studentId,
        action: "PROCESSED",
      }],
      count: [{ total: 1 }],
    }];
  };

  t.after(() => {
    ScheduleActivityHistory.aggregate = originalAggregate;
  });

  const result = await readScheduleActivityHistory({
    page: 1,
    pageSize: 20,
  });

  assert.equal(result.data.length, 1);
  assert.equal(result.meta.total, 1);
  assert.equal(result.meta.totalPages, 1);
});

test("student history checks that the student is advising", async (t) => {
  const originalExists = Student.exists;

  Student.exists = async () => null;

  t.after(() => {
    Student.exists = originalExists;
  });

  await assert.rejects(
    readScheduleActivityHistory({ studentId }),
    { status: 404 },
  );
});

test("history recording captures staff and schedule details", async (t) => {
  const originalCreate = ScheduleActivityHistory.create;
  let recorded;

  ScheduleActivityHistory.create = async ([entry]) => {
    recorded = entry;
    return [entry];
  };

  t.after(() => {
    ScheduleActivityHistory.create = originalCreate;
  });

  const result = await recordScheduleActivity({
    studentId,
    schedule: {
      _id: scheduleId,
      studentId,
      scheduleType: "ADVISING",
      version: 3,
    },
    action: "REOPENED",
    staff: {
      _id: staffId,
      fullName: "Test Coordinator",
      gucEmail: "coordinator@guc.edu.eg",
      role: "COORDINATOR",
    },
    reopeningReason: "Student requested changes",
  });

  assert.equal(recorded.action, "REOPENED");
  assert.equal(recorded.scheduleVersion, 3);
  assert.equal(recorded.staffName, "Test Coordinator");
  assert.equal(recorded.reopeningReason, "Student requested changes");
  assert.equal(result.studentId, studentId);
});

test("reopening requires a reason", async () => {
  await assert.rejects(
    recordScheduleActivity({
      studentId,
      schedule: {
        _id: scheduleId,
        studentId,
        scheduleType: "ADVISING",
        version: 2,
      },
      action: "REOPENED",
      staff: {
        _id: staffId,
        fullName: "Test Coordinator",
        gucEmail: "coordinator@guc.edu.eg",
        role: "COORDINATOR",
      },
    }),
    /reopening reason is required/i,
  );
});

test("normal schedule activities are rejected", async () => {
  await assert.rejects(
    recordScheduleActivity({
      studentId,
      schedule: {
        _id: scheduleId,
        studentId,
        scheduleType: "STANDARD",
        version: 1,
      },
      action: "PROCESSED",
      staff: {
        _id: staffId,
        fullName: "Test Coordinator",
        gucEmail: "coordinator@guc.edu.eg",
        role: "COORDINATOR",
      },
    }),
    /advising schedule/i,
  );
});

import { globalScheduleHistorySchema } from '../../validation/scheduleActivityHistorySchemas.js';
const parseQuery = query => globalScheduleHistorySchema.parse({ params: {}, body: {}, query }).query;

test('date ranges reject invalid dates and reversed bounds', () => {
  assert.equal(parseQuery({ dateFrom: '2024-02-29' }).dateFrom, '2024-02-29');
  for (const query of [{dateFrom: '2026-02-29'}, {dateFrom: '2026-13-01'}, {dateFrom: '2026-10-12', dateTo: '2026-10-01'}, {search: 'x'.repeat(201)}]) {
    assert.throws(() => parseQuery(query));
  }
  assert.equal(parseQuery({search: '  Alice  '}).search, 'Alice');
  assert.equal(parseQuery({dateTo: '2026-10-11'}).page, 1);
});

test('combined filters precede pagination and search treats regex as literal text', async t => {
  t.mock.method(ScheduleActivityHistory, 'aggregate', async pipeline => {
    assert.equal(pipeline[0].$match.action, 'REOPENED');
    const bounds = pipeline[0].$match.$expr.$and;
    assert.equal(bounds[0].$gte[0].$dateToString.timezone, 'Africa/Cairo');
    assert.equal(bounds[0].$gte[1], '2026-10-01');
    assert.equal(bounds[1].$lte[1], '2026-10-11');
    const searchIndex = pipeline.findIndex(stage => stage.$match?.$or);
    assert.ok(searchIndex > pipeline.findIndex(stage => stage.$unwind));
    assert.ok(searchIndex < pipeline.findIndex(stage => stage.$facet));
    const alternatives = pipeline[searchIndex].$match.$or;
    assert.deepEqual(alternatives.map(item => Object.keys(item)[0]), ['student.studentNumber', 'staffName', 'staffEmail']);
    const regex = new RegExp(alternatives[1].staffName.$regex, 'i');
    assert.ok(regex.test('Staff a.* (test)'));
    assert.ok(!regex.test('Staff Alice (test)'));
    assert.equal(pipeline.find(stage => stage.$facet).$facet.data[1].$skip, 20);
    return [{data: [], count: [{total: 21}]}];
  });
  const result = await readScheduleActivityHistory({page: 2, action: 'REOPENED', dateFrom: '2026-10-01', dateTo: '2026-10-11', search: 'A.*'});
  assert.equal(result.meta.totalPages, 2);
});

test('search cannot replace student scope', async t => {
  t.mock.method(Student, 'exists', async () => true);
  t.mock.method(ScheduleActivityHistory, 'aggregate', async pipeline => {
    assert.equal(String(pipeline[0].$match.studentId), studentId);
    assert.equal(String(pipeline.find(stage => stage.$match?.$or).$match.$or[3].studentId), staffId);
    return [];
  });
  const result = await readScheduleActivityHistory({studentId, search: staffId});
  assert.equal(result.meta.total, 0);
});
