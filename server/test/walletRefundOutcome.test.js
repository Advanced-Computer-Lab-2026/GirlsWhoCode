import test from "node:test";
import assert from "node:assert/strict";
import { refundOutcomesForPage } from "../src/services/walletRefundOutcome.js";
const payment = { _id: "p1", extraHoursRequestId: "r1", amount: 1600 };
const refund = (id, amount, overrides = {}) => ({ _id: id, reversesRecordId: "p1", extraHoursRequestId: "r1", amount, recordType: "REFUND", status: "SUCCEEDED", ...overrides });
test("full refund is identified even when refund is outside visible page", () => {
  const outcome = refundOutcomesForPage([payment], [refund("f1",1600)]).get("p1");
  assert.deepEqual(outcome, { kind: "REFUNDED", refundedAmount: 1600 });
});
test("partial refunds accumulate only verified linked amounts", () => {
  const outcome = refundOutcomesForPage([payment],[refund("f1",400),refund("f2",500),refund("f3",700,{status:"PENDING"})]).get("p1");
  assert.deepEqual(outcome,{ kind:"PARTIALLY_REFUNDED", refundedAmount:900 });
});
test("other request, other payment, and failed refunds cannot relabel the payment", () => {
  const outcome = refundOutcomesForPage([payment],[refund("f1",1600,{extraHoursRequestId:"other"}),refund("f2",1600,{reversesRecordId:"other"}),refund("f3",1600,{status:"FAILED"})]).get("p1");
  assert.equal(outcome,null);
});
test("more than one paid record is independently reconciled", () => {
  const p2={_id:"p2",extraHoursRequestId:"r1",amount:100};
  const outcomes=refundOutcomesForPage([payment,p2],[refund("f1",1600),refund("f2",100,{reversesRecordId:"p2"})]);
  assert.equal(outcomes.get("p1").kind,"REFUNDED");
  assert.equal(outcomes.get("p2").kind,"REFUNDED");
});
