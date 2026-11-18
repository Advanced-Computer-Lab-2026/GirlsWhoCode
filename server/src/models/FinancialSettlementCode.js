import mongoose from "mongoose";

const settlementCodeSchema = new mongoose.Schema({
  _id: { type: mongoose.Schema.Types.ObjectId, ref: "ExtraHoursFinancialRecord" },
  code: { type: String, required: true, immutable: true, unique: true },
}, { versionKey: false });

const settlementSequenceSchema = new mongoose.Schema({
  _id: String,
  value: { type: Number, required: true },
}, { versionKey: false });

export const FinancialSettlementCode = mongoose.model("FinancialSettlementCode", settlementCodeSchema);
export const FinancialSettlementSequence = mongoose.model("FinancialSettlementSequence", settlementSequenceSchema);
