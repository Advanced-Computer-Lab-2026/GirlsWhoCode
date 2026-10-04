import mongoose from "mongoose";

const PLAN_STATUSES = [
  "DRAFT",
  "SUBMITTED",
  "ACCEPTED",
];

const COORDINATOR_DECISIONS = [
  "PENDING",
  "ACCEPTED",
  "REJECTED",
];

const FULFILLMENT_TYPES = [
  "COURSE",
  "APPROVED_EXIT_EXAM",
];

const PLAN_DECISIONS = [
  "ACCEPTED",
  "REJECTED",
];

const courseAssignmentSchema = new mongoose.Schema(
  {
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: true,
    },

    targetAcademicTermId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AcademicTerm",
      default: null,
      required: function () {
        return this.fulfillmentType === "COURSE";
      },
    },

    fulfillmentType: {
      type: String,
      enum: FULFILLMENT_TYPES,
      required: true,
    },

    exitExamRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ExitExamRequest",
      default: null,
      required: function () {
        return this.fulfillmentType === "APPROVED_EXIT_EXAM";
      },
    },
  },
  {
    _id: false,
  },
);

const decisionHistorySchema = new mongoose.Schema(
  {
    decision: {
      type: String,
      enum: PLAN_DECISIONS,
      required: true,
    },

    responseNote: {
      type: String,
      default: null,
    },

    respondedByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    respondedAt: {
      type: Date,
      required: true,
    },
  },
  {
    _id: false,
  },
);

const graduationPlanSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true,
    },

    createdByAdvisorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    courseAssignments: {
      type: [courseAssignmentSchema],
      default: [],
    },

    status: {
      type: String,
      enum: PLAN_STATUSES,
      required: true,
      default: "DRAFT",
    },

    submittedAt: {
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

    decisionHistory: {
      type: [decisionHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
  },
);

graduationPlanSchema.index({
  createdByAdvisorId: 1,
  status: 1,
});

graduationPlanSchema.index({
  status: 1,
  submittedAt: -1,
});

export const GraduationPlan = mongoose.model(
  "GraduationPlan",
  graduationPlanSchema,
);