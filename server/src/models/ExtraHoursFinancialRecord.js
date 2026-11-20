import mongoose from "mongoose";

const RECORD_TYPES = [
  "PAYMENT_ATTEMPT",
  "DEFERRED_CHARGE",
  "REFUND",
  "DEFERRED_CHARGE_CANCELLATION",
];

const FINANCIAL_RECORD_STATUSES = [
  "PENDING",
  "SUCCEEDED",
  "FAILED",
  "CANCELLED",
];

const SETTLEMENT_OPTIONS = [
  "WALLET",
  "PAYMENT_GATEWAY",
  "NEXT_UNIVERSITY_INSTALLMENT",
];

const extraHoursFinancialRecordSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true,
    },

    extraHoursRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ExtraHoursRequest",
      required: true,
    },

    walletId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "StudentWallet",
      default: null,
    },

    recordType: {
      type: String,
      enum: RECORD_TYPES,
      required: true,
    },

    status: {
      type: String,
      enum: FINANCIAL_RECORD_STATUSES,
      required: true,
    },

    settlementOption: {
      type: String,
      enum: SETTLEMENT_OPTIONS,
      required: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    // New payment producers persist currency; legacy records are never backfilled.
    currency: { type: String, enum: ['EGP'] },

    transactionReference: {
      type: String,
      default: null,
    },

    deferredChargeReference: {
      type: String,
      default: null,
    },

    installmentReference: {
      type: String,
      default: null,
    },

    installmentDueDate: {
      type: Date,
      default: null,
    },

    balanceAfter: {
      type: Number,
      min: 0,
      default: null,
    },

    reversesRecordId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ExtraHoursFinancialRecord",
      default: null,
    },

    reversalRequestedByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    reversalRequestedAt: {
      type: Date,
      default: null,
    },

    reversalReason: {
      type: String,
      default: null,
    },

    reversalProcessedByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    reversalProcessedAt: {
      type: Date,
      default: null,
    },

    occurredAt: {
      type: Date,
      required: true,
      default: Date.now,
    },

    createdAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  {
    timestamps: false,
    versionKey: false,
  },
);

// The student ledger is most commonly read by owner in reverse chronological order.
extraHoursFinancialRecordSchema.index({
  studentId: 1,
  occurredAt: -1,
  _id: -1,
});

extraHoursFinancialRecordSchema.index(
  { reversesRecordId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: "SUCCEEDED",
      recordType: {
        $in: ["REFUND", "DEFERRED_CHARGE_CANCELLATION"],
      },
      reversesRecordId: { $type: "objectId" },
    },
  },
);

export const ExtraHoursFinancialRecord = mongoose.model(
  "ExtraHoursFinancialRecord",
  extraHoursFinancialRecordSchema,
);
