import mongoose from "mongoose";

const CALENDAR_PROVIDERS = [
  "GOOGLE_CALENDAR",
];

const CONNECTION_STATUSES = [
  "CONNECTED",
  "DISCONNECTED",
  "REAUTH_REQUIRED",
];

const SYNC_STATUSES = [
  "NOT_SYNCED",
  "SYNCED",
  "FAILED",
];

const eventMappingSchema = new mongoose.Schema(
  {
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

    slotId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },

    externalEventId: {
      type: String,
      required: true,
    },
  },
  {
    _id: false,
  },
);

const calendarIntegrationSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true,
    },

    provider: {
      type: String,
      enum: CALENDAR_PROVIDERS,
      required: true,
    },

    externalCalendarId: {
      type: String,
      required: true,
    },

    connectionStatus: {
      type: String,
      enum: CONNECTION_STATUSES,
      required: true,
    },

    encryptedOAuthCredentials: {
      type: String,
      required: true,
    },

    tokenExpiresAt: {
      type: Date,
      default: null,
    },

    syncStatus: {
      type: String,
      enum: SYNC_STATUSES,
      required: true,
    },

    lastSyncedAt: {
      type: Date,
      default: null,
    },

    syncLockUntil: { type: Date, default: null },

    eventMappings: {
      type: [eventMappingSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  },
);

calendarIntegrationSchema.index({ studentId: 1, provider: 1 }, { unique: true });

export const CalendarIntegration = mongoose.model(
  "CalendarIntegration",
  calendarIntegrationSchema,
);