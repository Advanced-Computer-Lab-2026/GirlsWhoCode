import mongoose from "mongoose";

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];

const PREFERENCE_CATEGORIES = [
  "PREFERRED_DAYS",
  "AVOIDED_DAYS",
  "PREFERRED_TIME_RANGES",
  "AVOIDED_TIME_RANGES",
  "PREFERRED_GROUPS",
  "DESIRED_DAYS_OFF",
];

const timeRangeSchema = new mongoose.Schema(
  {
    startTime: {
      type: Number,
      required: true,
      min: 0,
      max: 1439,
    },

    endTime: {
      type: Number,
      required: true,
      min: 1,
      max: 1440,
      validate: {
        validator: function (value) {
          return value > this.startTime;
        },
        message: "endTime must be later than startTime.",
      },
    },
  },
  {
    _id: false,
  },
);

const preferredGroupSchema = new mongoose.Schema(
  {
    courseOfferingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CourseOffering",
      required: true,
    },

    groupNumber: {
      type: Number,
      required: true,
    },
  },
  {
    _id: false,
  },
);

const studentSchedulingPreferenceSchema = new mongoose.Schema(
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

    preferredDays: {
      type: [{ type: Number, enum: WEEKDAYS }],
      default: [],
    },

    avoidedDays: {
      type: [{ type: Number, enum: WEEKDAYS }],
      default: [],
    },

    preferredTimeRanges: {
      type: [timeRangeSchema],
      default: [],
    },

    avoidedTimeRanges: {
      type: [timeRangeSchema],
      default: [],
    },

    preferredGroups: {
      type: [preferredGroupSchema],
      default: [],
    },

    desiredDaysOff: {
      type: [{ type: Number, enum: WEEKDAYS }],
      default: [],
    },

    priorityOrder: {
      type: [{ type: String, enum: PREFERENCE_CATEGORIES }],
      default: [],
    },

    note: {
      type: String,
      default: null,
      trim: true,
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

studentSchedulingPreferenceSchema.index(
  { studentId: 1, academicTermId: 1 },
  { unique: true },
);

export const StudentSchedulingPreference = mongoose.model(
  "StudentSchedulingPreference",
  studentSchedulingPreferenceSchema,
);