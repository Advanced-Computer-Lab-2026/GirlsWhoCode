import mongoose from "mongoose";

const COURSE_CATEGORIES = [
  "REPEATED",
  "NEW",
];

const REQUEST_STATUSES = [
  "SUBMITTED",
  "WITHDRAWN",
  "CANCELLED",
];

const COORDINATOR_DECISIONS = [
  "PENDING",
  "APPROVED",
  "REJECTED",
];

const SETTLEMENT_OPTIONS = [
  "WALLET",
  "PAYMENT_GATEWAY",
  "NEXT_UNIVERSITY_INSTALLMENT",
];

const SETTLEMENT_STATUSES = [
  "NOT_STARTED",
  "AWAITING_PAYMENT_CHOICE",
  "PAYMENT_PENDING",
  "PAID",
  "DEFERRED_TO_NEXT_INSTALLMENT",
  "FAILED",
  "CANCELLED",
  "REFUNDED",
];

const requestedCourseSchema = new mongoose.Schema(
  {
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: true,
    },

    requestedHours: {
      type: Number,
      required: true,
    },

    courseCategory: {
      type: String,
      enum: COURSE_CATEGORIES,
      required: true,
    },

    costPerHour: {
      type: Number,
      required: true,
    },

    calculatedCost: {
      type: Number,
      required: true,
    },
  },
  {
    _id: false,
  },
);

const eligibilitySnapshotSchema = new mongoose.Schema(
  {
    eligible: {
      type: Boolean,
      required: true,
    },

    checks: {
      type: mongoose.Schema.Types.Mixed, //mixed makes the field can contain almost any kind of data/structure 
      required: true,
    },
  },
  {
    _id: false,
  },
);

const statusHistorySchema = new mongoose.Schema(
  {
    eventType: {
      type: String,
      required: true,
    },

    value: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },

    changedByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    changedAt: {
      type: Date,
      required: true,
    },

    note: {
      type: String,
      required: true,
    },
  },
  {
    _id: false,
  },
);

const extraHoursRequestSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true,
    },

    academicTermId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AcademicTerm",
      required: true,
    },

    requestedByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    requestedCourses: {
      type: [requestedCourseSchema],
      default: [],
    },

    requestedHours: {
      type: Number,
      required: true,
    },

    eligibilitySnapshot: {
      type: eligibilitySnapshotSchema,
      required: true,
    },

    approvedTotalCost: {
      type: Number,
      default: null,
    },

    requestStatus: {
      type: String,
      enum: REQUEST_STATUSES,
      required: true,
      default: "SUBMITTED",
    },

    withdrawnByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    withdrawnAt: {
      type: Date,
      default: null,
    },

    coordinatorDecision: {
      type: String,
      enum: COORDINATOR_DECISIONS,
      required: true,
      default: "PENDING",
    },

    responseNote: {
      type: String,
      default: null,
    },

    respondedByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    respondedAt: {
      type: Date,
      default: null,
    },

    // Payment timing (Req 90) is independent of the eventual payment method.
    paymentChoice: {
      type: String,
      enum: ["PAY_NOW", "PAY_LATER"],
      default: null,
    },

    paymentChoiceConfirmedAt: {
      type: Date,
      default: null,
    },

    settlementOption: {
      type: String,
      enum: SETTLEMENT_OPTIONS,
      default: null,
    },

    settlementStatus: {
      type: String,
      enum: SETTLEMENT_STATUSES,
      required: true,
      default: "NOT_STARTED",
    },
    // Integrity hold only; does not invent a refund or alter historical payment.
    paymentReviewRequired: { type: Boolean, default: false },

    statusHistory: {
      type: [statusHistorySchema],
      default: [],
    },

    submittedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  {
    timestamps: {
      createdAt: false,
      updatedAt: true,
    },
  },
);

export const ExtraHoursRequest = mongoose.model(
  "ExtraHoursRequest",
  extraHoursRequestSchema,
);
