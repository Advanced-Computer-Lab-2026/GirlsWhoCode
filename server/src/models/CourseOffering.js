import mongoose from "mongoose";

const SLOT_TYPES = ["LECTURE", "TUTORIAL", "LAB"];

const eligibleGroupSchema = new mongoose.Schema(
  {
    major: {
      type: String,
      required: true,
      trim: true,
    },
    semester: {
      type: Number,
      required: true,
      min: 1,
    },
  },
  {
    _id: false, //to not create an id for every eglibleGroup
  },
);

const slotSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: SLOT_TYPES,
    required: true,
  },

  groupNumber: {
    type: Number,
    required: true,
    min: 1,
  },

  instructorIds: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Instructor",
      required: true,
    },
  ],

  day: {
    type: Number,
    required: true,
    min: 1,
    max: 7,
  },

  startTime: {
    type: String,
    required: true,
    trim: true,
  },

  endTime: {
    type: String,
    required: true,
    trim: true,
  },

  room: {
    type: String,
    required: true,
    trim: true,
  },

  maximumCapacity: {
    type: Number,
    required: true,
    min: 0,
  },

  assignedStudentCount: {
    type: Number,
    required: true,
    default: 0,
    min: 0,
  },
});

slotSchema.path("maximumCapacity").validate(function (maximumCapacity) {
  return maximumCapacity >= this.assignedStudentCount;
}, "Maximum capacity cannot be less than the assigned student count.");

const courseOfferingSchema = new mongoose.Schema(
  {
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

    eligibleGroups: {
      type: [eligibleGroupSchema],
      default: [],
    },

    isPublished: {
      type: Boolean,
      required: true,
      default: false,
    },

    slots: {
      type: [slotSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  },
);

courseOfferingSchema.index(
  {
    courseId: 1,
    academicTermId: 1,
  },
  {
    unique: true, //prevents from entering the same courseid and academicterm twice
  },
);

export const CourseOffering = mongoose.model(
  "CourseOffering",
  courseOfferingSchema,
);