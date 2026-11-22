
import test, { mock } from "node:test";
import assert from "node:assert/strict";

import { Course } from "../../models/Course.js";
import { CourseOffering } from "../../models/CourseOffering.js";
import { SwapRequest } from "../../models/SwapRequest.js";
import { SlotChangeRequest } from "../../models/SlotChangeRequest.js";
import { MandatoryCourseRemovalRequest } from "../../models/MandatoryCourseRemovalRequest.js";
import { ExitExamRequest } from "../../models/ExitExamRequest.js";
import { readStudentRequests } from "./readStudentRequests.js";
import { ExtraHoursRequest } from "../../models/ExtraHoursRequest.js";

function mockRequestCollections({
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


test.afterEach(() => {
  mock.restoreAll();
});

test("Returns an empty map without querying MongoDB", async () => {
  const result = await readStudentRequests([]);

  assert.equal(result.size, 0);
});

test("Groups requests under the correct students", async () => {
  mockRequestCollections({
    swaps: [
      {
        _id: "swap1",
        requesterStudentId: "student1",
        status: "OPEN",
        submittedAt: new Date("2026-10-01"),
      },
    ],
    slotChanges: [
      {
        _id: "slot1",
        studentId: "student2",
        status: "PENDING",
        submittedAt: new Date("2026-10-02"),
      },
    ],
  });

  const result = await readStudentRequests([
    "student1",
    "student2",
  ]);

  assert.equal(result.get("student1").length, 1);
  assert.equal(result.get("student2").length, 1);

  assert.equal(
    result.get("student1")[0].requestType,
    "group_swap",
  );

  assert.equal(
    result.get("student2")[0].requestType,
    "slot_change",
  );
});

test("Includes completed requests without marking them pending", async () => {
  mockRequestCollections({
    swaps: [
      {
        _id: "swap2",
        requesterStudentId: "student1",
        status: "COMPLETED",
        submittedAt: new Date("2026-10-03"),
      },
    ],
  });

  const result = await readStudentRequests(["student1"]);

  assert.equal(result.get("student1")[0].isPending, false);
  assert.equal(result.get("student1")[0].status, "COMPLETED");
});

test("Excludes unrecognized request statuses", async () => {
  mockRequestCollections({
    slotChanges: [
      {
        _id: "slot2",
        studentId: "student1",
        status: "UNKNOWN",
      },
    ],
  });

  const result = await readStudentRequests(["student1"]);

  assert.deepEqual(result.get("student1"), []);
});

test("Returns empty arrays for students without requests", async () => {
  mockRequestCollections();

  const result = await readStudentRequests([
    "student1",
    "student2",
  ]);

  assert.deepEqual(result.get("student1"), []);
  assert.deepEqual(result.get("student2"), []);
});

test("Supports mandatory removals and exit exams", async () => {
  mockRequestCollections({
    removals: [
      {
        _id: "removal1",
        studentId: "student1",
        status: "PENDING",
        submittedAt: new Date("2026-10-04"),
      },
    ],
    exitExams: [
      {
        _id: "exam1",
        studentId: "student1",
        status: "APPROVED",
        submittedAt: new Date("2026-10-05"),
      },
    ],
  });

  const result = await readStudentRequests(["student1"]);

  assert.equal(result.get("student1").length, 2);

  assert.equal(
    result.get("student1")[0].isPending,
    true,
  );

  assert.equal(
    result.get("student1")[1].isPending,
    false,
  );
});

test("Includes extra-hours requests awaiting coordinator approval", async () => {
  mockRequestCollections({
    extraHours: [
      {
        _id: "extra1",
        studentId: "student1",
        requestStatus: "SUBMITTED",
        coordinatorDecision: "PENDING",
        submittedAt: new Date("2026-10-10"),
      },
    ],
  });

  const result = await readStudentRequests(["student1"]);

  assert.deepEqual(result.get("student1"), [
    {
      id: "extra1",
      requestType: "extra_hours",
      status: "PENDING",
      isPending: true,
      submittedAt: "2026-10-10T00:00:00.000Z",
    },
  ]);
});

test("Does not attach another student's requests", async () => {
  mockRequestCollections({
    extraHours: [
      {
        _id: "extra2",
        studentId: "student2",
        requestStatus: "SUBMITTED",
        coordinatorDecision: "PENDING",
        submittedAt: new Date("2026-10-11"),
      },
    ],
  });

  const result = await readStudentRequests(["student1"]);

  assert.deepEqual(result.get("student1"), []);
});


test("Queries only extra-hours requests awaiting coordinator approval", async () => {
  mockRequestCollections();

  await readStudentRequests(["student1"]);

  const calls = ExtraHoursRequest.find.mock.calls;

  assert.equal(calls.length, 1);

  assert.deepEqual(calls[0].arguments[0], {
    studentId: { $in: ["student1"] },
    requestStatus: "SUBMITTED",
    coordinatorDecision: "PENDING",
  });
});

test("Student request history includes resolved courses and approved extra hours without reopening decisions", async () => {
  mockRequestCollections({
    slotChanges: [{ _id: "slot", studentId: "student1", courseOfferingId: "offering", status: "PENDING" }],
    removals: [{ _id: "remove", studentId: "student1", courseId: "course", status: "APPROVED", responseNote: "Approved" }],
    extraHours: [
      { _id: "hours", studentId: "student1", requestStatus: "SUBMITTED", coordinatorDecision: "APPROVED",
        requestedHours: 4, settlementStatus: "AWAITING_PAYMENT_CHOICE" },
      { _id: "withdrawn", studentId: "student1", requestStatus: "WITHDRAWN", coordinatorDecision: "PENDING" },
    ],
  });
  mock.method(CourseOffering, "find", () => ({
    select: () => ({ lean: async () => [{ _id: "offering", courseId: "course" }] }),
  }));
  mock.method(Course, "find", () => ({
    select: () => ({ lean: async () => [{ _id: "course", courseCode: "CSEN 602", name: "Theory of Computation" }] }),
  }));

  const result = await readStudentRequests(["student1"], { includeHistory: true });
  const [slot, removal, approved, withdrawn] = result.get("student1");
  assert.deepEqual(ExtraHoursRequest.find.mock.calls[0].arguments[0], { studentId: { $in: ["student1"] } });
  assert.equal(slot.courseCode, "CSEN 602");
  assert.equal(slot.isPending, true);
  assert.equal(removal.courseName, "Theory of Computation");
  assert.equal(removal.responseNote, "Approved");
  assert.equal(removal.isPending, false);
  assert.equal(approved.requestedHours, 4);
  assert.equal(approved.settlementStatus, "AWAITING_PAYMENT_CHOICE");
  assert.equal(approved.isPending, false);
  assert.equal(withdrawn.status, "WITHDRAWN");
  assert.equal(withdrawn.isPending, false);
});
