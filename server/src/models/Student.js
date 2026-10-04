import mongoose from 'mongoose';

const advisorHistorySchema = new mongoose.Schema({
    advisorId: {type: mongoose.Schema.Types.ObjectId,ref: 'User',required: true,},
    assignedAt: {type: Date,required: true},
    unassignedAt: {type: Date,default: null,},
},
{
    _id: false,
}
);

const courseRecordSchema = new mongoose.Schema({
    courseId: {type: mongoose.Schema.Types.ObjectId,ref: 'Course',required: true,},
    academicTermId: {type: mongoose.Schema.Types.ObjectId,ref: 'AcademicTerm',required: true,},
    status: {type: String,required: true,enum: ['completed', 'failed', 'unattended'],},
    grade: {type: String, default: null,},
    attemptType: {type: String,required: true,enum: ['REGULAR', 'FIRST_MAKEUP', 'SECOND_MAKEUP'],},
},
{
    _id: false,
}
);

const academicStandingHistorySchema = new mongoose.Schema({
    academicTermId: {type: mongoose.Schema.Types.ObjectId,ref: 'AcademicTerm',required: true,},
    standing: {type: String,required: true,enum: ['probation', 'good_academic_standing'],},
    assessedAt: {type: Date,required: true,},
},
{
    _id: false,
}
);


const studentSchema = new mongoose.Schema({
    userId: {type: mongoose.Schema.Types.ObjectId,ref: 'User',required: true,unique: true,},
    studentNumber: {type: String,required: true,unique: true,trim: true,},
    studentType: {type: String,required: true,enum: ['NORMAL', 'ADVISING'],},
    faculty: {type: String,required: true,trim: true,},
    major: {type: String,required: true,trim: true,},
    currentSemester: {type: Number,required: true,min: 1,},

    enrollmentStatus: {type: String,required: true,enum: ['active', 'inactive'],},
    academicStanding: {type: String,required: true,enum: ['probation', 'good_academic_standing'],},
    assignedAdvisorId: {type: mongoose.Schema.Types.ObjectId,ref: 'User',default: null,},

    advisorHistory: {type: [advisorHistorySchema],default: [],},

    advisingReason: {type: String,default: null,
    enum: ['PROBATION','MORE_THAN_TWO_FAILED_COURSES_IN_A_SEASON','UNATTENDED_COURSES','UNDECLARED_CS_OR_DMET_MAJOR',
    'TRANSFER_FROM_OTHER_MAJOR_OR_UNIVERSITY',null,],},

    workflowStatus: {type: String,required: true,
        enum: [
        'schedule_assigned',
        'swap_request_open',
        'swap_completed',
        'swap_withdrawn',
        'swap_expired',
        'not_started',
        'draft',
        'ready_for_student_review',
        'change_request_pending',
        'pending_approval',
        'awaiting_payment_choice',
        'deferred_to_next_installment',
        'ready_to_process',
        'processed',
        'reopened',
    ],},
    //null means nothing is currently blocking the student's workflow.
    blockingStep: {type: String,default: null,},

    workflowLastUpdatedAt: {type: Date,required: true,},

    completedHours: {type: Number,required: true,min: 0,},
    gpa: {type: Number,required: true,},

    courseRecords: {type: [courseRecordSchema],default: [],},

    academicStandingHistory: {type: [academicStandingHistorySchema],default: [],},
},
{
    timestamps: true,
}
);

studentSchema.index({ studentType: 1 });
studentSchema.index({ assignedAdvisorId: 1 });
studentSchema.index({ major: 1 });
studentSchema.index({ currentSemester: 1 });
studentSchema.index({ academicStanding: 1 });
studentSchema.index({ workflowStatus: 1 });
studentSchema.index({ blockingStep: 1 });
studentSchema.index({ advisingReason: 1 });

const Student = mongoose.model('Student', studentSchema);

export { Student };