import mongoose from 'mongoose';

const curriculumPlacementSchema = new mongoose.Schema({
    major: {type: String,required: true,trim: true,},
    recommendedSemester: {type: Number,required: true,min: 1,},
},
{
    _id: false,
}
);

const courseSchema = new mongoose.Schema({
    courseCode: {type: String,required: true,unique: true,trim: true,},
    name: {type: String,required: true,trim: true,},
    creditHours: {type: Number,required: true,min: 0,},
    courseType: {type: String,required: true,enum: ['CORE', 'ELECTIVE', 'HUMA'],},
    faculty: {type: String,required: true,trim: true,},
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