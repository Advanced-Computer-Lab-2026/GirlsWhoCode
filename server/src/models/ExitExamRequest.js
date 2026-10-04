import mongoose from "mongoose";

const EXIT_EXAM_REQUEST_STATUSES = [
  "PENDING",
  "APPROVED",
  "REJECTED",
];

const exitExamRequestSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true,
    },

    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: true,
    },

    requestedByAdvisorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    reason: {
      type: String,
      required: true,
      trim: true,
    },

    status: {
      type: String,
      enum: EXIT_EXAM_REQUEST_STATUSES,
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

export const ExitExamRequest = mongoose.model(
  "ExitExamRequest",
  exitExamRequestSchema,
);