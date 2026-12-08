import mongoose from 'mongoose';

const { Schema } = mongoose;
const reference = (ref) => ({ type: Schema.Types.ObjectId, ref, required: true });
const options = { timestamps: true, strict: 'throw' };
const windowSchema = new Schema({
    day: { type: Number, required: true }, start: { type: String, required: true }, end: { type: String, required: true },
}, { _id: false });
const criteriaSchema = new Schema({
    majors: [String], minimumSemester: Number, completedCourses: [String],
}, { _id: false });
const roleSchema = new Schema({
    title: { type: String, required: true }, openings: { type: Number, required: true },
    requiredSkills: [String], preferredSkills: [String],
});
const profileSchema = new Schema({
    studentId: { ...reference('Student'), unique: true },
    skills: [String], experience: String, interests: [String], preferredRoles: [String],
    recruiting: { type: Boolean, default: false }, discoverable: { type: Boolean, default: false },
    availability: [windowSchema],
}, options);
profileSchema.index({ discoverable: 1, _id: 1 });

const projectSchema = new Schema({
    ownerStudentId: { ...reference('Student'), immutable: true }, termId: { type: Schema.Types.ObjectId, ref: 'AcademicTerm' },
    title: String, description: String, category: String, deadline: Date, maxTeamSize: Number,
    roles: [roleSchema], interests: [String], criteria: { type: criteriaSchema, default: () => ({}) },
    recruitmentStatus: { type: String, enum: ['OPEN', 'CLOSED'], default: 'OPEN' },
    revision: { type: Number, default: 0 },
}, options);
projectSchema.index({ recruitmentStatus: 1, deadline: 1 });
projectSchema.index({ ownerStudentId: 1, _id: 1 });

const membershipSchema = new Schema({
    projectId: reference('TeamUpProject'), studentId: reference('Student'),
    roleId: { type: Schema.Types.ObjectId, default: null },
    status: { type: String, enum: ['ACCEPTED', 'LEFT', 'REMOVED'], default: 'ACCEPTED' },
}, options);
membershipSchema.index({ projectId: 1, studentId: 1 }, { unique: true, partialFilterExpression: { status: 'ACCEPTED' } });
membershipSchema.index({ studentId: 1, status: 1 });

const meetingSchema = new Schema({
    projectId: reference('TeamUpProject'), title: String, start: Date, end: Date,
    status: { type: String, enum: ['CONFIRMED', 'CANCELLED'], default: 'CONFIRMED' },
    revision: { type: Number, default: 0 },
}, options);
meetingSchema.index({ projectId: 1, status: 1, start: 1, end: 1 });

const eventSchema = new Schema({
    meetingId: reference('TeamUpMeeting'), projectId: reference('TeamUpProject'),
    revision: Number, type: { type: String, enum: ['CREATED', 'RESCHEDULED', 'CANCELLED'] },
    studentIds: [Schema.Types.ObjectId], title: String, start: Date, end: Date,
}, options);
eventSchema.index({ meetingId: 1, revision: 1 }, { unique: true });

// One lock document per student. Concurrent transactions contend on the same document.
const bookingLockSchema = new Schema({ _id: Schema.Types.ObjectId, revision: Number }, { versionKey: false });

export const TeamUpCollaborationProfile = mongoose.model('TeamUpCollaborationProfile', profileSchema);
export const TeamUpProject = mongoose.model('TeamUpProject', projectSchema);
export const TeamUpMembership = mongoose.model('TeamUpMembership', membershipSchema);
export const TeamUpMeeting = mongoose.model('TeamUpMeeting', meetingSchema);
export const TeamUpMeetingEvent = mongoose.model('TeamUpMeetingEvent', eventSchema);
export const TeamUpBookingLock = mongoose.model('TeamUpBookingLock', bookingLockSchema);

// Pending applications never reserve a seat. Resolved records remain as history.
const applicationSchema = new Schema({
    projectId: reference('TeamUpProject'), studentId: reference('Student'),
    roleId: { type: Schema.Types.ObjectId, required: true },
    roleTitle: { type: String, required: true },
    message: { type: String, required: true, trim: true, maxlength: 4000 },
    status: { type: String, enum: ['PENDING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN', 'SUPERSEDED'], default: 'PENDING' },
}, options);
applicationSchema.index({ projectId: 1, studentId: 1, roleId: 1 }, {
    unique: true, partialFilterExpression: { status: 'PENDING' },
});
applicationSchema.index({ studentId: 1, status: 1 });
applicationSchema.index({ projectId: 1, status: 1 });
export const TeamUpApplication = mongoose.model('TeamUpApplication', applicationSchema);

// Invitations are offers, not reservations. Keep resolved outcomes for recruitment history.
const invitationSchema = new Schema({
    projectId: reference('TeamUpProject'), studentId: reference('Student'),
    invitedByStudentId: reference('Student'),
    roleId: { type: Schema.Types.ObjectId, required: true },
    roleTitle: { type: String, required: true },
    message: { type: String, trim: true, maxlength: 4000, default: '' },
    status: { type: String, enum: ['PENDING', 'ACCEPTED', 'DECLINED', 'SUPERSEDED'], default: 'PENDING' },
}, options);
invitationSchema.index({ projectId: 1, studentId: 1, roleId: 1 }, {
    unique: true, partialFilterExpression: { status: 'PENDING' },
});
invitationSchema.index({ studentId: 1, status: 1 });
export const TeamUpInvitation = mongoose.model('TeamUpInvitation', invitationSchema);

// Milestones and tasks share the project scope; tasks may belong to a milestone.
const workItemSchema = new Schema({
    projectId: reference('TeamUpProject'),
    kind: { type: String, enum: ['TASK', 'MILESTONE'], required: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    assigneeMembershipId: { type: Schema.Types.ObjectId, ref: 'TeamUpMembership', default: null },
    assignmentHistory: { type: [new Schema({
        fromMembershipId: reference('TeamUpMembership'),
        toMembershipId: reference('TeamUpMembership'),
        changedAt: { type: Date, required: true },
    }, { _id: false })], default: [] },
    milestoneId: { type: Schema.Types.ObjectId, ref: 'TeamUpWorkItem', default: null },
    deadline: { type: Date, required: true },
    status: { type: String, enum: ['TODO', 'IN_PROGRESS', 'DONE'], default: 'TODO' },
}, options);
workItemSchema.index({ projectId: 1, kind: 1, deadline: 1 });
export const TeamUpWorkItem = mongoose.model('TeamUpWorkItem', workItemSchema);
