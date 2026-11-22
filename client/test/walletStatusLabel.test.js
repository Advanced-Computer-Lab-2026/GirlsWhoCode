import test from "node:test";
import assert from "node:assert/strict";
import { walletStatusLabel } from "../src/components/Wallet/walletStatusLabel.js";

test("completed payment without verified refund remains completed", () => {
  assert.equal(walletStatusLabel({ recordType: "PAYMENT_ATTEMPT", status: "SUCCEEDED" }), "Completed");
});
test("payment with verified linked full refund is refunded", () => {
  assert.equal(walletStatusLabel({ recordType: "PAYMENT_ATTEMPT", status: "SUCCEEDED", refundOutcome: { kind: "REFUNDED" } }), "Refunded");
});
test("partial refund and refund event have distinct statuses", () => {
  assert.equal(walletStatusLabel({ recordType: "PAYMENT_ATTEMPT", status: "SUCCEEDED", refundOutcome: { kind: "PARTIALLY_REFUNDED" } }), "Partially refunded");
  assert.equal(walletStatusLabel({ recordType: "REFUND", status: "SUCCEEDED" }), "Refund completed");
});
test("failed and pending events are not converted to refunded", () => {
  assert.equal(walletStatusLabel({ recordType: "PAYMENT_ATTEMPT", status: "FAILED", refundOutcome: { kind: "REFUNDED" } }), "Failed");
  assert.equal(walletStatusLabel({ recordType: "REFUND", status: "PENDING" }), "Pending");
});
