import mongoose from "mongoose";

const SWAP_REQUEST_STATUSES = [
  "OPEN",
  "COMPLETED",
  "WITHDRAWN",
  "EXPIRED",
];

const groupSnapshotSchema = new mongoose.Schema(
  {
    major: {
      type: String,
      required: true,
    },

    semester: {
      type: Number,
      required: true,
    },

    studyGroupNumber: {
      type: Number,
      required: true,
    },
  },
  {
    _id: false,
  },
);

const completionGroupSnapshotSchema =
  new mongoose.Schema(
    {
      requesterFrom: {
        type: groupSnapshotSchema,
        required: true,
      },

      completerFrom: {
        type: groupSnapshotSchema,
        required: true,
      },

      requesterTo: {
        type: groupSnapshotSchema,
        required: true,
      },

      completerTo: {
        type: groupSnapshotSchema,
        required: true,
      },
    },
    {
      _id: false,
    },
  );

const swapRequestSchema = new mongoose.Schema(
  {
    requesterStudentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true,
    },

    academicTermId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AcademicTerm",
      required: true,
    },

    sourceTemplateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "StandardScheduleTemplate",
      required: true,
    },

    desiredTemplateIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "StandardScheduleTemplate",
        required: true,
      },
    ],

    status: {
      type: String,
      enum: SWAP_REQUEST_STATUSES,
      required: true,
      default: "OPEN",
    },

    completedByStudentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      default: null,
    },

    completedDesiredTemplateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "StandardScheduleTemplate",
      default: null,
    },

    completionGroupSnapshot: {
      type: completionGroupSnapshotSchema,
      default: null,
    },

    submittedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },

    completedAt: {
      type: Date,
      default: null,
    },

    withdrawnAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: {
      createdAt: false,
      updatedAt: true,
    },
  },
);

swapRequestSchema.index(
  {
    requesterStudentId: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      status: "OPEN",
    },
  },
);

export const SwapRequest = mongoose.model(
  "SwapRequest",
  swapRequestSchema,
);