
import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPendingWorkPipeline,
  buildPendingWorkGroupingPipeline,
} from "./query.js";

const collections = {
  group_swap: "swaprequests",
  slot_change: "slotchangerequests",
  extra_hours: "extrahoursrequests",
  mandatory_course_removal: "mandatorycourseremovalrequests",
  exit_exam: "exitexamrequests",
};

const validAdvisorId = "507f1f77bcf86cd799439011";

function build(options = {}) {
  return buildPendingWorkPipeline(options, {
    userCollection: "users",
    requestCollections: collections,
    castId: (id) => `cast:${id}`,
  });
}

test("Includes both student types by default", () => {
  const pipeline = build();

  assert.deepEqual(pipeline[0], { $match: {} });
});

test("Filters by student type and advisor", () => {
  const pipeline = build({
    studentType: "ADVISING",
    advisorId: validAdvisorId,
  });

  assert.deepEqual(pipeline[0].$match, {
    studentType: "ADVISING",
    assignedAdvisorId: `cast:${validAdvisorId}`,
  });
});

test("Filters pending slot-change requests before pagination", () => {
  const pipeline = build({ requestType: "slot_change" });

  assert.equal(pipeline[1].$lookup.from, "slotchangerequests");
  assert.equal(pipeline[1].$lookup.foreignField, "studentId");

  assert.deepEqual(pipeline[1].$lookup.pipeline, [
    { $match: { status: "PENDING" } },
    { $limit: 1 },
  ]);

  assert.deepEqual(pipeline[2], {
    $match: {
      $or: [
        { "_pending_slot_change.0": { $exists: true } },
      ],
    },
  });

  assert.ok(pipeline[3].$facet);
});

test("Filters open group-swap requests", () => {
  const pipeline = build({ requestType: "group_swap" });

  assert.equal(pipeline[1].$lookup.from, "swaprequests");
  assert.equal(
    pipeline[1].$lookup.foreignField,
    "requesterStudentId",
  );

  assert.deepEqual(pipeline[1].$lookup.pipeline[0], {
    $match: { status: "OPEN" },
  });
});

test("Filters extra-hours requests awaiting coordinator approval", () => {
  const pipeline = build({ requestType: "extra_hours" });

  assert.deepEqual(pipeline[1].$lookup.pipeline[0], {
    $match: {
      requestStatus: "SUBMITTED",
      coordinatorDecision: "PENDING",
    },
  });
});

test("Filters pending mandatory-course removals", () => {
  const pipeline = build({
    requestType: "mandatory_course_removal",
  });

  assert.equal(
    pipeline[1].$lookup.from,
    "mandatorycourseremovalrequests",
  );

  assert.deepEqual(pipeline[1].$lookup.pipeline[0], {
    $match: { status: "PENDING" },
  });
});

test("Filters pending exit-exam requests", () => {
  const pipeline = build({ requestType: "exit_exam" });

  assert.equal(pipeline[1].$lookup.from, "exitexamrequests");

  assert.deepEqual(pipeline[1].$lookup.pipeline[0], {
    $match: { status: "PENDING" },
  });
});

test("Any request type checks all pending request collections", () => {
  const pipeline = build({ requestType: "any" });

  const lookups = pipeline.filter(
    (stage) => stage.$lookup,
  );

  assert.equal(lookups.length, 5);

  assert.deepEqual(pipeline.at(-2), {
    $match: {
      $or: [
        { "_pending_group_swap.0": { $exists: true } },
        { "_pending_slot_change.0": { $exists: true } },
        { "_pending_extra_hours.0": { $exists: true } },
        {
          "_pending_mandatory_course_removal.0": {
            $exists: true,
          },
        },
        { "_pending_exit_exam.0": { $exists: true } },
      ],
    },
  });

  assert.ok(pipeline.at(-1).$facet);
});

test("Counts students before pagination", () => {
  const pipeline = build({
    requestType: "slot_change",
    page: 2,
    pageSize: 10,
  });

  const facet = pipeline.at(-1).$facet;

  assert.deepEqual(facet.count, [{ $count: "total" }]);
  assert.deepEqual(facet.data[1], { $skip: 10 });
  assert.deepEqual(facet.data[2], { $limit: 10 });
});

test("Rejects unsupported request types", () => {
  assert.throws(
    () => build({ requestType: "invalid_type" }),
    TypeError,
  );
});

test("Rejects invalid student types", () => {
  assert.throws(
    () => build({ studentType: "UNKNOWN" }),
    TypeError,
  );
});

test("Rejects invalid advisor IDs", () => {
  assert.throws(
    () => build({ advisorId: "advisor1" }),
    TypeError,
  );
});

test("Rejects invalid pagination", () => {
  assert.throws(
    () => build({ page: 0 }),
    TypeError,
  );

  assert.throws(
    () => build({ pageSize: 101 }),
    TypeError,
  );
});

test("Projects only approved user fields", () => {
  const pipeline = build();
  const data = pipeline.at(-1).$facet.data;

  const userLookup = data.find(
    (stage) =>
      stage.$lookup?.as === "studentUser",
  );

  assert.deepEqual(
    userLookup.$lookup.pipeline[0].$project,
    {
      _id: 1,
      fullName: 1,
      gucEmail: 1,
      accountStatus: 1,
    },
  );
});

test("Grouping pipeline does not paginate students", () => {
  const pipeline = buildPendingWorkGroupingPipeline(
    {
      studentType: "ADVISING",
      page: 3,
      pageSize: 10,
    },
    {
      userCollection: "users",
      requestCollections: collections,
      castId: (id) => `cast:${id}`,
    },
  );

  assert.deepEqual(pipeline[0], {
    $match: { studentType: "ADVISING" },
  });

  assert.equal(
    pipeline.some((stage) => stage.$skip || stage.$limit),
    false,
  );

  assert.equal(
    pipeline.some((stage) => stage.$facet),
    false,
  );
});

test("Grouping pipeline preserves pending-request filters", () => {
  const pipeline = buildPendingWorkGroupingPipeline(
    { requestType: "extra_hours" },
    {
      userCollection: "users",
      requestCollections: collections,
      castId: (id) => `cast:${id}`,
    },
  );

  const extraHoursLookup = pipeline.find(
    (stage) =>
      stage.$lookup?.from === "extrahoursrequests",
  );

  assert.ok(extraHoursLookup);

  assert.deepEqual(extraHoursLookup.$lookup.pipeline[0], {
    $match: {
      requestStatus: "SUBMITTED",
      coordinatorDecision: "PENDING",
    },
  });
});

test("Grouping pipeline includes advisor information", () => {
  const pipeline = buildPendingWorkGroupingPipeline(
    {},
    {
      userCollection: "users",
      requestCollections: collections,
      castId: (id) => `cast:${id}`,
    },
  );

  assert.ok(
    pipeline.some(
      (stage) => stage.$lookup?.as === "advisor",
    ),
  );
});
