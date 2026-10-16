
import test, { mock } from "node:test";
import assert from "node:assert/strict";

import { Student } from "../../models/Student.js";
import { ExtraHoursRequest } from "../../models/ExtraHoursRequest.js";

import {
  buildPendingWorkSummaryPipeline,
  readPendingWorkGroups,
} from "./readPendingWorkGroups.js";

test.afterEach(() => {
  mock.restoreAll();
});

test("Groups full dataset without pagination", () => {
  const pipeline = buildPendingWorkSummaryPipeline({
    page: 7,
    pageSize: 2,
  });

  assert.equal(
    pipeline.some(
      (stage) => "$skip" in stage || "$limit" in stage,
    ),
    false,
  );

  const facet = pipeline.at(-1).$facet;

  assert.ok(facet.byStudentType);
  assert.ok(facet.byAdvisor);
  assert.ok(facet.byRequestType);

  assert.equal(facet.data, undefined);
});

test("Applies request filters before grouping", () => {
  const pipeline = buildPendingWorkSummaryPipeline({
    requestType: "extra_hours",
  });

  const lookupIndex = pipeline.findIndex(
    (stage) =>
      stage.$lookup?.from ===
      ExtraHoursRequest.collection.name,
  );

  const firstCountIndex = pipeline.findIndex(
    (stage) =>
      stage.$lookup?.as === "_count_group_swap",
  );

  assert.ok(lookupIndex >= 0);
  assert.ok(lookupIndex < firstCountIndex);

  assert.deepEqual(
    pipeline[lookupIndex].$lookup.pipeline[0],
    {
      $match: {
        requestStatus: "SUBMITTED",
        coordinatorDecision: "PENDING",
      },
    },
  );
});

test("Counts students and requests separately", () => {
  const pipeline = buildPendingWorkSummaryPipeline();

  const typeFacet = pipeline.at(-1).$facet.byRequestType;

  const group = typeFacet.find(
    (stage) => stage.$group,
  ).$group;

  assert.deepEqual(
    group.studentCount,
    { $sum: 1 },
  );

  assert.deepEqual(
    group.pendingRequestCount,
    { $sum: "$counts.v" },
  );
});

test("Rejects invalid query options", () => {
  assert.throws(
    () =>
      buildPendingWorkSummaryPipeline({
        studentType: "INVALID",
      }),
    TypeError,
  );

  assert.throws(
    () =>
      buildPendingWorkSummaryPipeline({
        requestType: "INVALID",
      }),
    TypeError,
  );
});

test("Maps aggregation results into group summaries", async () => {
  mock.method(Student, "aggregate", async () => [
    {
      byStudentType: [
        {
          _id: "ADVISING",
          studentCount: 3,
          pendingRequestCount: 5,
        },
      ],
      byAdvisor: [
        {
          _id: null,
          studentCount: 1,
          pendingRequestCount: 0,
        },
      ],
      byRequestType: [
        {
          _id: "slot_change",
          studentCount: 2,
          pendingRequestCount: 4,
        },
      ],
    },
  ]);

  const result = await readPendingWorkGroups();

  assert.deepEqual(result, {
    byStudentType: [
      {
        key: "ADVISING",
        studentCount: 3,
        pendingRequestCount: 5,
      },
    ],
    byAdvisor: [
      {
        key: "unassigned",
        studentCount: 1,
        pendingRequestCount: 0,
      },
    ],
    byRequestType: [
      {
        key: "slot_change",
        studentCount: 2,
        pendingRequestCount: 4,
      },
    ],
  });
});

test("Handles an empty student dataset", async () => {
  mock.method(Student, "aggregate", async () => [
    {
      byStudentType: [],
      byAdvisor: [],
      byRequestType: [],
    },
  ]);

  const result = await readPendingWorkGroups();

  assert.deepEqual(result, {
    byStudentType: [],
    byAdvisor: [],
    byRequestType: [],
  });
});
