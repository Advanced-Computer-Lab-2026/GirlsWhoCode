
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
