import mongoose from "mongoose";

const MANDATORY_COURSE_REMOVAL_REQUEST_STATUSES = [
  "PENDING",
  "APPROVED",
  "REJECTED",
];

const mandatoryCourseRemovalRequestSchema = new mongoose.Schema(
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


    reasonCode: {
  type: String,
  enum: [
    "FIRST_MAKEUP",
    "SECOND_MAKEUP",
    "OVER_157_HOURS",
    "RESTRICTED_COURSE_PAIR",
  ],
  default: null,
},

    reason: {
      type: String,
      required: true,
    },

    status: {
      type: String,
      enum: MANDATORY_COURSE_REMOVAL_REQUEST_STATUSES,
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

mandatoryCourseRemovalRequestSchema.index(
  {
    studentId: 1,
    academicTermId: 1,
    courseId: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      status: "PENDING",
    },
    name: "unique_pending_mandatory_removal",
  }
);

export const MandatoryCourseRemovalRequest = mongoose.model(
  "MandatoryCourseRemovalRequest",
  mandatoryCourseRemovalRequestSchema,
);