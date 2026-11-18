import { FinancialSettlementCode, FinancialSettlementSequence } from "../models/FinancialSettlementCode.js";

const prefixes = {
  REFUND: "REFUND",
  DEFERRED_CHARGE: "DEFERRED",
  DEFERRED_CHARGE_CANCELLATION: "CANCEL",
};

function settlementPrefix(record) {
  return prefixes[record.recordType]
    ?? (record.settlementOption === "WALLET" ? "WALLET" : "GATEWAY");
}

export async function findFinancialRecordBySettlementCode(search) {
  const code = search.toUpperCase();
  if (!/^(?:WALLET|GATEWAY|DEFERRED|REFUND|CANCEL)-\d{3,}$/.test(code)) return null;
  return FinancialSettlementCode.findOne({ code }).select("_id").lean();
}

export async function readFinancialSettlementCodes(records) {
  const referenced = records.filter((record) => record.transactionReference || record.deferredChargeReference);
  if (!referenced.length) return new Map();

  const stored = await FinancialSettlementCode.find({
    _id: { $in: referenced.map((record) => record._id) },
  }).select("_id code").lean();
  const codes = new Map(stored.map((item) => [String(item._id), item.code]));
  const missing = referenced.filter((record) => !codes.has(String(record._id)));
  if (!missing.length) return codes;

  const sequence = await FinancialSettlementSequence.findOneAndUpdate(
    { _id: "extra-hours" },
    { $inc: { value: missing.length } },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: false },
  ).lean();

  const first = sequence.value - missing.length + 1;
  // An atomic reservation gives concurrent readers distinct ranges. The per-record
  // upsert retains the first code assigned if two readers see the same record.
  for (const [index, record] of missing.entries()) {
    const code = `${settlementPrefix(record)}-${String(first + index).padStart(3, "0")}`;
    let entry;
    try {
      entry = await FinancialSettlementCode.findOneAndUpdate(
        { _id: record._id },
        { $setOnInsert: { code } },
        { upsert: true, returnDocument: "after" },
      ).lean();
    } catch (error) {
      if (error.code !== 11000) throw error;
      entry = await FinancialSettlementCode.findById(record._id).lean();
      if (!entry) throw error;
    }
    codes.set(String(record._id), entry.code);
  }
  return codes;
}
