import test from "node:test";
import assert from "node:assert/strict";
import { Types } from "mongoose";
import { ExtraHoursRequest } from "../src/models/ExtraHoursRequest.js";
import { FinancialSettlementCode, FinancialSettlementSequence } from "../src/models/FinancialSettlementCode.js";
import { ExtraHoursFinancialRecord } from "../src/models/ExtraHoursFinancialRecord.js";
import { Student } from "../src/models/Student.js";
import {
  exportExtraHoursFinancialRecords,
  getExtraHoursFinancialRecordDetails,
  listAllExtraHoursFinancialRecords,
} from "../src/services/extraHoursFinancialService.js";

function query(result) {
  return {
    sort() { return this; },
    skip() { return this; },
    limit() { return this; },
    populate() { return this; },
    select() { return this; },
    async lean() { return result; },
  };
}

test("historical records reuse one request number for the list, details, search and export", async (t) => {
  const requestId = new Types.ObjectId();
  const records = [
    { _id: new Types.ObjectId(), extraHoursRequestId: requestId, transactionReference: "txn-first", settlementOption: "WALLET", recordType: "PAYMENT_ATTEMPT" },
    { _id: new Types.ObjectId(), extraHoursRequestId: requestId, deferredChargeReference: "def-second", recordType: "DEFERRED_CHARGE" },
  ];

  t.mock.method(Student, "find", () => query([]));
  const saved = new Map();
  let sequence = 0;
  t.mock.method(FinancialSettlementCode, "find", ({ _id }) =>
    query(_id.$in.map((id) => saved.get(String(id))).filter(Boolean)));
  t.mock.method(FinancialSettlementCode, "findOne", ({ code }) =>
    query([...saved.values()].find((entry) => entry.code === code)));
  t.mock.method(FinancialSettlementSequence, "findOneAndUpdate", (_filter, update) => {
    sequence += update.$inc.value;
    return query({ value: sequence });
  });
  t.mock.method(FinancialSettlementCode, "findOneAndUpdate", ({ _id }, update) => {
    const key = String(_id);
    if (!saved.has(key)) saved.set(key, { _id, code: update.$setOnInsert.code });
    return query(saved.get(key));
  });

  const legacyRecord = { ...records[0], studentId: new Types.ObjectId(), status: "SUCCEEDED", recordType: "PAYMENT_ATTEMPT" };
  t.mock.method(ExtraHoursRequest, "findOne", () => query(null));
  t.mock.method(ExtraHoursFinancialRecord, "findById", () => query(legacyRecord));
  t.mock.method(ExtraHoursFinancialRecord, "findOne", () => query(null));
  t.mock.method(ExtraHoursFinancialRecord, "aggregate", async (pipeline) => {
    assert.deepEqual(pipeline[0], { $group: { _id: "$extraHoursRequestId" } });
    assert.deepEqual(pipeline[1].$setWindowFields, {
      sortBy: { _id: 1 },
      output: { requestNumber: { $documentNumber: {} } },
    });
    if ("requestNumber" in pipeline[2].$match) {
      assert.deepEqual(pipeline[2].$match, { requestNumber: 7 });
    } else {
      assert.deepEqual(pipeline[2].$match._id.$in, [requestId]);
    }
    return [{ _id: requestId, requestNumber: 7 }];
  });
  t.mock.method(ExtraHoursFinancialRecord, "find", (filter) => {
    const term = filter.$or[0].transactionReference.$regex;
    assert.equal(filter.$or[1].deferredChargeReference.$regex, term);
    if (term === "wallet-001") {
      assert.deepEqual(filter.$or.at(-1), { _id: records[0]._id });
      return query([records[0]]);
    }
    assert.equal(term, "#7");
    assert.deepEqual(filter.$or.at(-1), { extraHoursRequestId: requestId });
    return query(records);
  });
  t.mock.method(ExtraHoursFinancialRecord, "countDocuments", async (filter) =>
    filter.$or[0].transactionReference.$regex === "wallet-001" ? 1 : records.length);

  const options = { actor: "coordinator", search: "#7" };
  const result = await listAllExtraHoursFinancialRecords({ ...options, pageSize: 2 });
  assert.deepEqual(result.records.map((record) => record.requestNumber), [7, 7]);
  assert.deepEqual(result.records.map((record) => record.settlementCode), ["WALLET-001", "DEFERRED-002"]);
  const filtered = await listAllExtraHoursFinancialRecords({ ...options, search: "wallet-001" });
  assert.deepEqual(filtered.records.map((record) => record.settlementCode), ["WALLET-001"]);
  assert.equal(result.records[0].transactionReference, "txn-first");
  assert.equal(result.records[1].deferredChargeReference, "def-second");
  const detail = await getExtraHoursFinancialRecordDetails({ actor: "coordinator", recordId: String(legacyRecord._id) });
  assert.equal(detail.requestNumber, 7);
  assert.equal(detail.settlementCode, "WALLET-001");
  assert.equal(detail.reversalAction, null);
  const csv = await exportExtraHoursFinancialRecords(options);
  assert.match(csv, /"Extra-Hours Request Number"/);
  assert.match(csv, new RegExp(`"${requestId}","7"`));
  assert.match(csv, /"Settlement Code"/);
  assert.match(csv, /"WALLET-001"/);
  assert.match(csv, /"DEFERRED-002"/);
  assert.equal(sequence, 2);
  assert.match(csv, /"txn-first"/);
  assert.match(csv, /"def-second"/);
});
