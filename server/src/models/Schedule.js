import mongoose from "mongoose";

const SCHEDULE_TYPES = ["STANDARD", "ADVISING"];

const SCHEDULE_STATES = [
  "DRAFT",
  "READY_FOR_STUDENT_REVIEW",
  "PROCESSED",
];

const SELECTION_TYPES = [
  "MANDATORY",
  "NON_MANDATORY",
  "BACHELOR_PROJECT",
];

const courseAssignmentSchema = new mongoose.Schema(
  {
    courseOfferingId: {
      type:  mongoose.Schema.Types.ObjectId,
      ref: "CourseOffering",
      required: true,
    },

    assignedSlotIds: [
      {
        type:  mongoose.Schema.Types.ObjectId,
        required: true,
      },
    ],

    selectionType: {
      type: String,
      enum: SELECTION_TYPES,
      required: true,
    },

    addedByExtraHoursRequestId: {
      type:  mongoose.Schema.Types.ObjectId,
      ref: "ExtraHoursRequest",
      default: null,
    },
  },
  {
    _id: false,
  },
);

const scheduleSchema = new  mongoose.Schema(
  {
    studentId: {
      type:  mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true,
    },

    academicTermId: {
      type:  mongoose.Schema.Types.ObjectId,
      ref: "AcademicTerm",
      required: true,
    },

    scheduleType: {
      type: String,
      enum: SCHEDULE_TYPES,
      required: true,
    },

    version: {
      type: Number,
      default: 0,
      required: true,
    },

    standardTemplateId: {
      type:  mongoose.Schema.Types.ObjectId,
      ref: "StandardScheduleTemplate",
      default: null,
    },

    state: {
      type: String,
      enum: SCHEDULE_STATES,
      required: true,
      default: "DRAFT",
    },

    courseAssignments: {
      type: [courseAssignmentSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  },
);

scheduleSchema.index(
  {
    studentId: 1,
    academicTermId: 1,
  },
  {
    unique: true,
  },
);

export const Schedule = mongoose.model("Schedule", scheduleSchema);