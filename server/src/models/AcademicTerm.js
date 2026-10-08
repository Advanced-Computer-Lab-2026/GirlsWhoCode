import mongoose from 'mongoose';

function isValidAcademicYear(academicYear) {
    const match = /^(\d{4})\/(\d{4})$/.exec(academicYear);

    if (!match) return false;

    const startYear = Number(match[1]);
    const endYear = Number(match[2]);

    return endYear === startYear + 1;
}

const academicTermSchema = new mongoose.Schema({
    academicYear: {type: String,required: true,trim: true, validate: {
        validator: isValidAcademicYear,
        message: 'Academic year must use YYYY/YYYY with consecutive years.',
    },},
    season: {type: String,required: true,enum: ['WINTER', 'SPRING', 'SUMMER'],},
    registrationStartDate: {type: Date,required: true,},
    registrationEndDate: {type: Date,required: true,},
    termStartDate: {type: Date,required: true,},
    termEndDate: {type: Date,required: true,},
    teachingStartDate: {type: Date,required: true,},
    teachingEndDate: {type: Date,required: true,},
    advisingDeadline: {type: Date,required: true,},
    wholeScheduleSwapDeadline: {type: Date,required: true,},
},
{
    timestamps: true,
}
);

academicTermSchema.index({academicYear: 1, season: 1},{unique: true});

const AcademicTerm = mongoose.model('AcademicTerm', academicTermSchema);

export { AcademicTerm };