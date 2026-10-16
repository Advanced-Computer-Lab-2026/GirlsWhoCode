
import test from "node:test";
import assert from "node:assert/strict";
import { groupPendingWork } from "./groupPendingWork.js";

function makeStudent({
  id,
  studentType = "ADVISING",
  advisorId = null,
  requests = [],
}) {
  return {
    id,
    studentType,
    assignedAdvisor: advisorId
      ? { id: advisorId, fullName: "Test Advisor" }
      : null,
    requests,
    pendingRequestCount: requests.filter(
      (request) => request.isPending,
    ).length,
  };
}

test("Groups students by student type", () => {
  const students = [
    makeStudent({ id: "1", studentType: "NORMAL" }),
    makeStudent({ id: "2", studentType: "ADVISING" }),
    makeStudent({ id: "3", studentType: "ADVISING" }),
  ];

  const groups = groupPendingWork(students, "studentType");

  assert.deepEqual(groups, [
    {
      key: "NORMAL",
      studentCount: 1,
      pendingRequestCount: 0,
    },
    {
      key: "ADVISING",
      studentCount: 2,
      pendingRequestCount: 0,
    },
  ]);
});

test("Groups students by assigned advisor", () => {
  const students = [
    makeStudent({ id: "1", advisorId: "advisor1" }),
    makeStudent({ id: "2", advisorId: "advisor1" }),
    makeStudent({ id: "3", advisorId: "advisor2" }),
    makeStudent({ id: "4" }),
  ];

  const groups = groupPendingWork(students, "advisor");

  assert.deepEqual(groups, [
    {
      key: "advisor1",
      studentCount: 2,
      pendingRequestCount: 0,
    },
    {
      key: "advisor2",
      studentCount: 1,
      pendingRequestCount: 0,
    },
    {
      key: "unassigned",
      studentCount: 1,
      pendingRequestCount: 0,
    },
  ]);
});

test("Groups pending requests by request type", () => {
  const students = [
    makeStudent({
      id: "1",
      requests: [
        { requestType: "slot_change", isPending: true },
        { requestType: "extra_hours", isPending: true },
      ],
    }),
    makeStudent({
      id: "2",
      requests: [
        { requestType: "slot_change", isPending: true },
      ],
    }),
  ];

  const groups = groupPendingWork(students, "requestType");

  assert.deepEqual(groups, [
    {
      key: "slot_change",
      studentCount: 2,
      pendingRequestCount: 2,
    },
    {
      key: "extra_hours",
      studentCount: 1,
      pendingRequestCount: 1,
    },
  ]);
});

test("Does not count completed requests as pending", () => {
  const students = [
    makeStudent({
      id: "1",
      requests: [
        { requestType: "group_swap", isPending: false },
      ],
    }),
  ];

  const groups = groupPendingWork(students, "requestType");

  assert.deepEqual(groups, [
    {
      key: "no_pending_requests",
      studentCount: 1,
      pendingRequestCount: 0,
    },
  ]);
});

test("Counts multiple pending requests of the same type", () => {
  const students = [
    makeStudent({
      id: "1",
      requests: [
        { requestType: "slot_change", isPending: true },
        { requestType: "slot_change", isPending: true },
      ],
    }),
  ];

  const groups = groupPendingWork(students, "requestType");

  assert.deepEqual(groups, [
    {
      key: "slot_change",
      studentCount: 1,
      pendingRequestCount: 2,
    },
  ]);
});

test("Returns empty groups for an empty student list", () => {
  assert.deepEqual(groupPendingWork([], "advisor"), []);
});

test("Rejects unsupported grouping options", () => {
  assert.throws(
    () => groupPendingWork([], "invalid"),
    TypeError,
  );
});
