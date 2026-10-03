import mongoose from "mongoose";

const COMPONENT_TYPES = [
  "LECTURE",
  "TUTORIAL",
  "LAB",
];

const SLOT_CHANGE_REQUEST_STATUSES = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "WITHDRAWN",
];

const slotChangeRequestSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true,
    },

    scheduleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Schedule",
      required: true,
    },

    courseOfferingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CourseOffering",
      required: true,
    },

    componentType: {
      type: String,
      enum: COMPONENT_TYPES,
      required: true,
    },

    currentSlotId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },

    preferenceNote: {
      type: String,
      default: null,
    },

    status: {
      type: String,
      enum: SLOT_CHANGE_REQUEST_STATUSES,
      required: true,
      default: "PENDING",
    },

    replacementSlotId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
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

    withdrawnAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: { //because Mongoose's timestamps option normally creates both
      createdAt: false,
      updatedAt: true,
    },
  },
);

export const SlotChangeRequest = mongoose.model(
  "SlotChangeRequest",
  slotChangeRequestSchema,
);