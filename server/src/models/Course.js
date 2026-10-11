import mongoose from 'mongoose';

function normalizeCourseCode(courseCode) {
    return courseCode.trim().toUpperCase().replace(/\s+/g, '');
}

const curriculumPlacementSchema = new mongoose.Schema({
    faculty: {type: String,required: true,trim: true,},
    major: {type: String,required: true,trim: true,},
    recommendedSemester: {type: Number,min: 1,},
},
{
    _id: false,
}
);

const courseSchema = new mongoose.Schema({
    courseCode: {type: String,required: true,unique: true,trim: true,set: normalizeCourseCode,},
    name: {type: String,required: true,trim: true,},
    creditHours: {type: Number,required: true,min: 0,},
    courseType: {type: String,required: true,enum: ['CORE', 'ELECTIVE', 'HUMA'],},

    curriculumPlacements: {type: [curriculumPlacementSchema],default: [],},

    offeringSeasons: [{type: String,enum: ['WINTER', 'SPRING', 'SUMMER'],}],

    isEnglishRequirement: {type: Boolean,required: true,},

    prerequisites: [{type: mongoose.Schema.Types.ObjectId,ref: 'Course',}],
},
{
    timestamps: true,
}
);

const Course = mongoose.model('Course', courseSchema);

export { Course };