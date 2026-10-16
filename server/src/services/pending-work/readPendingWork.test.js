
import test, { mock } from "node:test";
import assert from "node:assert/strict";

import { Student } from "../../models/Student.js";
import { readPendingWork } from "./readPendingWork.js";
import { SwapRequest } from "../../models/SwapRequest.js";
import { SlotChangeRequest } from "../../models/SlotChangeRequest.js";
import { MandatoryCourseRemovalRequest } from "../../models/MandatoryCourseRemovalRequest.js";
import { ExitExamRequest } from "../../models/ExitExamRequest.js";
import { ExtraHoursRequest } from "../../models/ExtraHoursRequest.js";

test.afterEach(() => {
  mock.restoreAll();
});

function mockStudentDirectory(students, total = students.length) {
  mock.method(Student, "aggregate", async () => [
    {
      data: students,
      count: [{ total }],
    },
  ]);
}

function mockRequests({
  swaps = [],
  slotChanges = [],
  removals = [],
  exitExams = [],
  extraHours = [],
} = {}) {
  const collections = [
    [SwapRequest, swaps],
    [SlotChangeRequest, slotChanges],
    [MandatoryCourseRemovalRequest, removals],
    [ExitExamRequest, exitExams],
    [ExtraHoursRequest, extraHours],
  ];

  for (const [Model, records] of collections) {
    mock.method(Model, "find", () => ({
      lean: async () => records,
    }));
  }
}

function student(id, number, type = "ADVISING") {
  return {
    _id: id,
    studentNumber: number,
    studentType: type,
    major: "CS",
    currentSemester: 5,
    academicStanding: "good_academic_standing",
    assignedAdvisorId: null,
    workflowStatus: "draft",
    blockingStep: "ADVISOR_REVIEW_REQUIRED",
    workflowLastUpdatedAt: new Date("2026-10-10"),
    studentUser: {
      fullName: "Test Student",
      gucEmail: "test@student.guc.edu.eg",
      accountStatus: "ACTIVE",
    },
    advisor: null,
  };
}

test("Combines student information with pending requests", async () => {
  mockStudentDirectory([student("student1", "1001")]);

  mockRequests({
    slotChanges: [
      {
        _id: "request1",
        studentId: "student1",
        status: "PENDING",
        submittedAt: new Date("2026-10-11"),
      },
    ],
  });

  const result = await readPendingWork();

  assert.equal(result.data.length, 1);
  assert.equal(result.data[0].studentNumber, "1001");
  assert.equal(result.data[0].requests.length, 1);
  assert.equal(result.data[0].pendingRequestCount, 1);
});

test("Returns zero pending requests for students without requests", async () => {
  mockStudentDirectory([student("student1", "1001")]);
  mockRequests();

  const result = await readPendingWork();

  assert.deepEqual(result.data[0].requests, []);
  assert.equal(result.data[0].pendingRequestCount, 0);
});

test("Does not count completed requests as pending", async () => {
  mockStudentDirectory([student("student1", "1001", "NORMAL")]);

  mockRequests({
    swaps: [
      {
        _id: "swap1",
        requesterStudentId: "student1",
        status: "COMPLETED",
        submittedAt: new Date("2026-10-11"),
      },
    ],
  });

  const result = await readPendingWork();

  assert.equal(result.data[0].requests.length, 1);
  assert.equal(result.data[0].pendingRequestCount, 0);
});

test("Preserves the directory pagination metadata", async () => {
  mockStudentDirectory([student("student1", "1001")], 25);
  mockRequests();

  const result = await readPendingWork({
    page: 2,
    pageSize: 10,
  });

  assert.deepEqual(result.meta, {
    page: 2,
    pageSize: 10,
    total: 25,
    totalPages: 3,
  });
});

test("Returns an empty dashboard when no students match", async () => {
  mockStudentDirectory([], 0);

  const result = await readPendingWork();

  assert.deepEqual(result.data, []);
  assert.equal(result.meta.total, 0);
});

test("Supports normal and advising students", async () => {
  mockStudentDirectory([
    student("student1", "1001", "NORMAL"),
    student("student2", "1002", "ADVISING"),
  ]);

  mockRequests();

  const result = await readPendingWork();

  assert.equal(result.data.length, 2);
  assert.equal(result.data[0].studentType, "NORMAL");
  assert.equal(result.data[1].studentType, "ADVISING");
});

test("Applies request-type filtering before pagination", async () => {
  mockStudentDirectory([student("student1", "1001")], 1);
  mockRequests();

  const result = await readPendingWork({
    studentType: "ADVISING",
    requestType: "extra_hours",
    page: 2,
    pageSize: 10,
  });

  const calls = Student.aggregate.mock.calls;

  assert.equal(calls.length, 1);

  const pipeline = calls[0].arguments[0];

  assert.deepEqual(pipeline[0], {
    $match: { studentType: "ADVISING" },
  });

  const lookupIndex = pipeline.findIndex(
    (stage) =>
      stage.$lookup?.from === ExtraHoursRequest.collection.name,
  );

  const facetIndex = pipeline.findIndex(
    (stage) => stage.$facet,
  );

  assert.ok(lookupIndex > 0);
  assert.ok(facetIndex > lookupIndex);

  assert.deepEqual(
    pipeline[lookupIndex].$lookup.pipeline[0],
    {
      $match: {
        requestStatus: "SUBMITTED",
        coordinatorDecision: "PENDING",
      },
    },
  );

  assert.deepEqual(
    pipeline[facetIndex].$facet.data[1],
    { $skip: 10 },
  );

  assert.equal(result.meta.page, 2);
  assert.equal(result.meta.pageSize, 10);
});
