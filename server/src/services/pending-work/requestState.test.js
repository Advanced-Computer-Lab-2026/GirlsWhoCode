
import test from "node:test";
import assert from "node:assert/strict";
import { getRequestState } from "./requestState.js";

test("OPEN group swaps are pending", () => {
  const result = getRequestState("group_swap", "OPEN");

  assert.deepEqual(result, {
    requestType: "group_swap",
    status: "OPEN",
    isPending: true,
  });
});

test("COMPLETED group swaps are not pending", () => {
  const result = getRequestState("group_swap", "COMPLETED");

  assert.equal(result.isPending, false);
});

test("PENDING slot changes are pending", () => {
  const result = getRequestState("slot_change", "PENDING");

  assert.equal(result.isPending, true);
});

test("WITHDRAWN slot changes are not pending", () => {
  const result = getRequestState("slot_change", "WITHDRAWN");

  assert.equal(result.isPending, false);
});

test("PENDING mandatory course removals are pending", () => {
  const result = getRequestState(
    "mandatory_course_removal",
    "PENDING",
  );

  assert.equal(result.isPending, true);
});

test("APPROVED mandatory course removals are not pending", () => {
  const result = getRequestState(
    "mandatory_course_removal",
    "APPROVED",
  );

  assert.equal(result.isPending, false);
});

test("PENDING exit exam requests are pending", () => {
  const result = getRequestState("exit_exam", "PENDING");

  assert.equal(result.isPending, true);
});

test("REJECTED exit exam requests are not pending", () => {
  const result = getRequestState("exit_exam", "REJECTED");

  assert.equal(result.isPending, false);
});

test("Unknown request types are rejected", () => {
  assert.equal(getRequestState("unknown", "PENDING"), null);
});

test("Invalid statuses are rejected", () => {
  assert.equal(getRequestState("group_swap", "INVALID"), null);
});
