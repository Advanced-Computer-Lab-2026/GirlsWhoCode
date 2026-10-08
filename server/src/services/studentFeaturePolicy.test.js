import test from "node:test";
import assert from "node:assert/strict";
import { isScheduleVisibleToStudent } from "./studentFeaturePolicy.js";

test("Normal Students see only processed standard schedules", () => {
  assert.equal(
    isScheduleVisibleToStudent("NORMAL", {
      scheduleType: "STANDARD",
      state: "PROCESSED",
    }),
    true,
  );

  assert.equal(
    isScheduleVisibleToStudent("NORMAL", {
      scheduleType: "STANDARD",
      state: "DRAFT",
    }),
    false,
  );

  assert.equal(
    isScheduleVisibleToStudent("NORMAL", {
      scheduleType: "ADVISING",
      state: "PROCESSED",
    }),
    false,
  );
});

test("Advising Students see review-ready or processed advising schedules", () => {
  assert.equal(
    isScheduleVisibleToStudent("ADVISING", {
      scheduleType: "ADVISING",
      state: "DRAFT",
    }),
    false,
  );

  assert.equal(
    isScheduleVisibleToStudent("ADVISING", {
      scheduleType: "ADVISING",
      state: "READY_FOR_STUDENT_REVIEW",
    }),
    true,
  );

  assert.equal(
    isScheduleVisibleToStudent("ADVISING", {
      scheduleType: "ADVISING",
      state: "PROCESSED",
    }),
    true,
  );

  assert.equal(
    isScheduleVisibleToStudent("ADVISING", {
      scheduleType: "STANDARD",
      state: "PROCESSED",
    }),
    false,
  );
});

test("unknown student types and missing schedules are not visible", () => {
  assert.equal(isScheduleVisibleToStudent("OTHER", { scheduleType: "STANDARD", state: "PROCESSED" }), false);
  assert.equal(isScheduleVisibleToStudent("NORMAL", null), false);
});