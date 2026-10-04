import mongoose from "mongoose";

const SCHEDULE_ACTIVITY_ACTIONS = [
  "PROCESSED",
  "REOPENED",
];

const scheduleActivityHistorySchema = new mongoose.Schema(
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

    scheduleVersion: {
      type: Number,
      required: true,
    },

    action: {
      type: String,
      enum: SCHEDULE_ACTIVITY_ACTIONS,
      required: true,
    },

    staffUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    staffName: {
      type: String,
      required: true,
      trim: true,
    },

    staffEmail: {
      type: String,
      required: true,
      trim: true,
    },

    staffRole: {
      type: String,
      required: true,
    },

    occurredAt: {
      type: Date,
      required: true,
      default: Date.now,
    },

    reopeningReason: {
      type: String,
      default: null,
      trim: true,
      required: function () {
        return this.action === "REOPENED";
      },
      validate: {
        validator: function (value) {
          if (this.action === "REOPENED") {
            return typeof value === "string" && value.length > 0;
          }

          return value === null;
        },
        message:
          "reopeningReason must be provided for REOPENED and null for PROCESSED.",
      },
    },
  },
  {
    timestamps: false,
  },
);

export const ScheduleActivityHistory = mongoose.model(
  "ScheduleActivityHistory",
  scheduleActivityHistorySchema,
);