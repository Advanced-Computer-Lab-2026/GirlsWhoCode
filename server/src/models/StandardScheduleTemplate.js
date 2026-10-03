import mongoose from "mongoose";


const PUBLICATION_STATUSES = ["DRAFT", "PUBLISHED"];

const courseAssignmentSchema = new mongoose.Schema(
  {
    courseOfferingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CourseOffering",
      required: true,
    },

    assignedSlotIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
      },
    ],
  },
  {
    _id: false,
  },
);

const standardScheduleTemplateSchema = new mongoose.Schema(
  {
    academicTermId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AcademicTerm",
      required: true,
    },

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

    publicationStatus: {
      type: String,
      enum: PUBLICATION_STATUSES,
      default: "DRAFT",
      required: true,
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

standardScheduleTemplateSchema.index(
  {
    academicTermId: 1,
    major: 1,
    semester: 1,
    studyGroupNumber: 1,
  },
  {
    unique: true,
  },
);

export const StandardScheduleTemplate = mongoose.model(
  "StandardScheduleTemplate",
  standardScheduleTemplateSchema,
);