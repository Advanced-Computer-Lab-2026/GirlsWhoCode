import { notifyTeamUp, meetingTime } from './notifications.js';
import mongoose from 'mongoose';
import { AcademicTerm } from '../../models/AcademicTerm.js';
import { Course } from '../../models/Course.js';
import { CourseOffering } from '../../models/CourseOffering.js';
import { Schedule } from '../../models/Schedule.js';
import { Student } from '../../models/Student.js';
import { User } from '../../models/User.js';
import { isScheduleVisibleToStudent } from '../../services/studentFeaturePolicy.js';
import {
    TeamUpApplication as Application, TeamUpInvitation as Invitation, TeamUpBookingLock as BookingLock, TeamUpCollaborationProfile as Profile,
    TeamUpMeeting as Meeting, TeamUpMeetingEvent as MeetingEvent,
    TeamUpMembership as Membership, TeamUpProject as Project, TeamUpWorkItem as WorkItem,
} from './models.js';
import {
    TIME_ZONE, WEIGHTS, academicGaps, academicRelevance, addDays, commonFree, contains, dayWindows, distinct,
    inRecruitment, localDate, localInstant, matchFactor, rankScore, ranked, recruitment, recruitmentState, roleFactor, skillFactor, skillKey,
} from './policy.js';

const PAGE_SIZE = 12;
const academicClock = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const objectId = value => new mongoose.Types.ObjectId(value);
const same = (left, right) => String(left) === String(right);
const problem = (status, code, message) => Object.assign(new Error(message), { status, code });
const unavailable = () => problem(404, 'TEAMUP_NOT_FOUND', 'This TeamUp item is unavailable.');
const invalid = (message) => problem(400, 'TEAMUP_INVALID', message);
const conflict = (message) => problem(409, 'TEAMUP_CONFLICT', message);
const ownerOnly = (project, studentId) => {
    if (!same(project.ownerStudentId, studentId)) throw problem(403, 'TEAMUP_OWNER_REQUIRED', 'Only the project owner can do this.');
};
const profileProjection = '_id skills experience interests preferredRoles recruiting discoverable availability';
const accepted = { status: 'ACCEPTED' };

export function presentProfile(value) {
    if (!value) return null;
    const { skills, experience, interests, preferredRoles, recruiting, discoverable, availability } = value;
    return { skills, experience, interests, preferredRoles, recruiting, discoverable, availability };
}

export async function assertActiveStudent(studentId) {
    if (!await Student.exists({ _id: studentId, studentType: { $in: ['NORMAL', 'ADVISING'] }, enrollmentStatus: 'active' })) {
        throw problem(403, 'TEAMUP_ACTIVE_STUDENT_REQUIRED', 'TeamUp requires active student enrollment.');
    }
}

export async function readProfile(studentId) {
    return presentProfile(await Profile.findOne({ studentId }).select(profileProjection).lean());
}

export async function saveProfile(studentId, input) {
    return teamUpTransaction(async session => {
        await lockParticipants([studentId], session);
        const profile = await Profile.findOneAndUpdate({ studentId },
            { $set: { ...input, skills: distinct(input.skills), interests: distinct(input.interests), preferredRoles: distinct(input.preferredRoles) } },
            { upsert: true, returnDocument: 'after', runValidators: true, session }).lean();
        return presentProfile(profile);
    });
}

// Catalogue vocabulary only. These distinct values contain no student records or counts.
export async function academicOptions() {
    const [studentMajors, catalogueMajors, studentSemesters, catalogueSemesters] = await Promise.all([
        Student.distinct('major', { enrollmentStatus: 'active' }),
        Course.distinct('curriculumPlacements.major'),
        Student.distinct('currentSemester', { enrollmentStatus: 'active' }),
        Course.distinct('curriculumPlacements.recommendedSemester'),
    ]);
    return {
        majors: distinct([...studentMajors, ...catalogueMajors].filter(Boolean)).sort((a, b) => a.localeCompare(b)),
        semesters: [...new Set([...studentSemesters, ...catalogueSemesters])].filter(value =>
            Number.isInteger(value) && value >= 1 && value <= 50).sort((a, b) => a - b),
    };
}

export const readTerms = () => AcademicTerm.find().sort({ termStartDate: -1 })
    .select('academicYear season termStartDate termEndDate').lean();
const readTerm = async (id, session) => {
    const term = await AcademicTerm.findById(id).session(session ?? null).lean();
    if (!term) throw invalid('Select an existing academic term.');
    return term;
};

export const acceptedMembers = (projectId, session) =>
    Membership.find({ projectId, ...accepted }).select('studentId roleId').session(session ?? null).lean();

export async function lockProject(projectId, session) {
    const project = await Project.findOneAndUpdate({ _id: projectId }, { $inc: { revision: 1 } }, { returnDocument: 'after', session });
    if (!project) throw unavailable();
    return project;
}

export async function lockParticipants(studentIds, session) {
    for (const studentId of [...new Set(studentIds.map(String))].sort()) {
        await BookingLock.updateOne({ _id: studentId }, { $inc: { revision: 1 } }, { upsert: true, session });
    }
}

export async function teamUpTransaction(action) {
    // A lock's first concurrent upsert can raise a duplicate key instead of a write conflict.
    for (let attempt = 0; ; attempt++) {
        try {
            return await mongoose.connection.transaction(action);
        } catch (error) {
            if (error.code !== 11000 || attempt >= 2) throw error;
        }
    }
}

function projectFields(input, project, members) {
    if (input.maxTeamSize < members.length) throw conflict('Team size cannot be smaller than accepted membership.');
    const previous = new Map(project?.roles.map(role => [String(role._id), role]));
    const roles = input.roles.map(({ id, ...role }) => {
        if (id && !previous.has(id)) throw invalid('The role does not belong to this project.');
        return { ...role, ...(id ? { _id: id } : {}),
            requiredSkills: distinct(role.requiredSkills), preferredSkills: distinct(role.preferredSkills) };
    });
    for (const { roleId } of members) {
        if (!roleId) continue;
        const role = roles.find(item => same(item._id, roleId));
        const filled = members.filter(member => same(member.roleId, roleId)).length;
        if (!role || role.openings < filled) throw conflict('Keep roles occupied by accepted members and their existing seats.');
    }
    if (input.roles.some(role => role.openings > input.maxTeamSize)) throw invalid('Role seats cannot exceed the maximum team size.');
    return { ...input, roles, interests: distinct(input.interests), criteria: {
        ...input.criteria, majors: distinct(input.criteria.majors), completedCourses: distinct(input.criteria.completedCourses),
    } };
}

export function presentProject(project, members, studentId, now) {
    const { title, description, category, deadline, maxTeamSize, interests, criteria } = project;
    const capacity = recruitment(project, members);
    const isOwner = same(project.ownerStudentId, studentId);
    return { id: String(project._id), termId: project.termId ? String(project.termId) : null, title, description, category, deadline, maxTeamSize,
        criteria: { majors: criteria.majors, minimumSemester: criteria.minimumSemester ?? null, completedCourses: criteria.completedCourses }, interests,
        status: recruitmentState(project, capacity, now),
        ...capacity, isOwner, isMember: members.some(member => same(member.studentId, studentId)) };
}

export async function saveProject(studentId, input, projectId) {
    return teamUpTransaction(async session => {
        if (input.termId) await readTerm(input.termId, session);
        if (!projectId) {
            if (new Date(input.deadline) <= new Date()) throw invalid('Recruitment deadline must be in the future.');
            const [project] = await Project.create([{ ...projectFields(input, null, [{ studentId }]), ownerStudentId: studentId }], { session });
            const [owner] = await Membership.create([{ projectId: project._id, studentId }], { session });
            return presentProject(project, [owner], studentId);
        }
        const project = await lockProject(projectId, session);
        ownerOnly(project, studentId);
        if (project.recruitmentStatus === 'OPEN' && +new Date(input.deadline) !== +project.deadline && new Date(input.deadline) <= new Date()) {
            throw invalid('A revised recruitment deadline must be in the future.');
        }
        const members = await acceptedMembers(projectId, session);
        project.set(projectFields(input, project, members));
        await project.save({ session });
        return presentProject(project, members, studentId);
    });
}

export async function closeProject(studentId, projectId) {
    return teamUpTransaction(async session => {
        const project = await lockProject(projectId, session);
        ownerOnly(project, studentId);
        project.recruitmentStatus = 'CLOSED';
        await project.save({ session });
        return presentProject(project, await acceptedMembers(projectId, session), studentId);
    });
}

export async function projectDetails(studentId, projectId) {
    const project = await Project.findById(projectId).lean();
    if (!project) throw unavailable();
    const view = presentProject(project, await acceptedMembers(projectId), studentId);
    if (!view.isMember && !view.isOwner && !inRecruitment(project)) throw unavailable();
    const pending = await Application.find({ projectId, studentId, status: 'PENDING' }).select('roleId').lean();
    return { ...view, pendingApplicationRoleIds: pending.map(item => String(item.roleId)) };
}

export async function applyForProject(studentId, projectId, { roleId, message }) {
    return teamUpTransaction(async session => {
        // Serialize with project edits, closure and future membership acceptance.
        const project = await lockProject(projectId, session);
        await lockParticipants([studentId], session);
        const student = await Student.findOne({ _id: studentId, studentType: { $in: ['NORMAL', 'ADVISING'] },
            enrollmentStatus: 'active' }).session(session).lean();
        if (!student || !await User.exists({ _id: student.userId, role: 'STUDENT', accountStatus: 'ACTIVE' }).session(session)) {
            throw problem(403, 'TEAMUP_ACTIVE_STUDENT_REQUIRED', 'TeamUp requires active student enrollment.');
        }
        if (!await Profile.exists({ studentId }).session(session)) {
            throw problem(403, 'TEAMUP_PROFILE_REQUIRED', 'Create your collaboration profile before applying.');
        }
        const members = await acceptedMembers(projectId, session);
        if (same(project.ownerStudentId, studentId) || members.some(member => same(member.studentId, studentId))) {
            throw conflict('You already belong to this project.');
        }
        if (!inRecruitment(project)) throw conflict('Recruitment is closed or the deadline has passed.');
        const capacity = recruitment(project, members);
        if (!capacity.remaining) throw conflict('This team is full.');
        const role = capacity.roles.find(item => same(item.id, roleId));
        if (!role || !role.remaining) throw conflict('This role is no longer available.');
        const gaps = academicGaps(project.criteria, await academicEvidence(student, session));
        if (gaps.length) throw problem(403, 'TEAMUP_INELIGIBLE', `Academic requirements not met: ${gaps.join(', ')}.`);
        if (await Application.exists({ projectId, studentId, roleId, status: 'PENDING' }).session(session)) {
            throw conflict('You already have a pending application for this role.');
        }
        const [application] = await Application.create([{ projectId, studentId, roleId, roleTitle: role.title, message }], { session });
        await notifyTeamUp([project.ownerStudentId], 'APPLICATION_RECEIVED', `New application for ${role.title} in ${project.title}.`, projectId, `application:${application._id}:submitted`, session);
        return { id: String(application._id), projectId: String(projectId), roleId: String(roleId),
            roleTitle: application.roleTitle, message: application.message, status: application.status, createdAt: application.createdAt };
    });
}

export async function inviteStudent(ownerId, projectId, { studentId, roleId, message }) {
    return teamUpTransaction(async session => {
        const project = await lockProject(projectId, session);
        ownerOnly(project, ownerId);
        await lockParticipants([ownerId, studentId], session);
        const student = await Student.findOne({ _id: studentId, studentType: { $in: ['NORMAL', 'ADVISING'] },
            enrollmentStatus: 'active' }).session(session).lean();
        if (!student || !await User.exists({ _id: student.userId, role: 'STUDENT', accountStatus: 'ACTIVE' }).session(session)
            || !await Profile.exists({ studentId, discoverable: true }).session(session)) throw unavailable();
        const members = await acceptedMembers(projectId, session);
        if (same(ownerId, studentId) || members.some(member => same(member.studentId, studentId))) {
            throw conflict('This student already belongs to the project.');
        }
        if (!inRecruitment(project)) throw conflict('Recruitment is closed or the deadline has passed.');
        const capacity = recruitment(project, members);
        if (!capacity.remaining) throw conflict('This team is full.');
        const role = capacity.roles.find(item => same(item.id, roleId));
        if (!role || !role.remaining) throw conflict('This role is no longer available.');
        if (academicGaps(project.criteria, await academicEvidence(student, session)).length) {
            throw conflict('This student does not meet the project requirements.');
        }
        if (await Invitation.exists({ projectId, studentId, roleId, status: 'PENDING' }).session(session)) {
            throw conflict('An invitation is already pending for this student and role.');
        }
        const [invitation] = await Invitation.create([{ projectId, studentId, invitedByStudentId: ownerId,
            roleId, roleTitle: role.title, message }], { session });
        await notifyTeamUp([studentId], 'INVITATION_RECEIVED', `You were invited to join ${project.title} as ${role.title}.`, projectId, `invitation:${invitation._id}:submitted`, session);
        return { id: String(invitation._id), projectId: String(projectId), studentId: String(studentId),
            roleId: String(roleId), roleTitle: invitation.roleTitle, message: invitation.message,
            status: invitation.status, createdAt: invitation.createdAt };
    });
}

// Recruitment history is visible only to the project owner. Never return academic records.
export async function listProjectApplications(ownerId, projectId) {
    return listProjectRecruitment(Application, ownerId, projectId);
}

export async function listProjectInvitations(ownerId, projectId) {
    return listProjectRecruitment(Invitation, ownerId, projectId);
}

async function listProjectRecruitment(Model, ownerId, projectId) {
    const project = await Project.findById(projectId).lean();
    if (!project) throw unavailable();
    ownerOnly(project, ownerId);
    const records = await Model.find({ projectId }).sort({ createdAt: -1, _id: -1 }).lean();
    const students = await Student.find({ _id: { $in: records.map(record => record.studentId) } }).select('userId').lean();
    const users = await User.find({ _id: { $in: students.map(student => student.userId) } }).select('fullName').lean();
    const names = new Map(users.map(user => [String(user._id), user.fullName]));
    const byStudent = new Map(students.map(student => [String(student._id), names.get(String(student.userId))]));
    return records.map(record => ({ ...presentApplication(record), name: byStudent.get(String(record.studentId)) || 'Student' }));
}

function presentApplication(record) {
    return { id: String(record._id), projectId: String(record.projectId), roleId: String(record.roleId),
        roleTitle: record.roleTitle, message: record.message, status: record.status,
        createdAt: record.createdAt, updatedAt: record.updatedAt };
}

// Shared by application and invitation acceptance workflows.
// Caller must hold the project lock and use the same transaction for the decision.
export async function acceptRecruitmentMember(project, studentId, roleId, session) {
    const members = await acceptedMembers(project._id, session);
    await lockParticipants([...members.map(member => member.studentId), studentId], session);
    const student = await Student.findOne({ _id: studentId, studentType: { $in: ['NORMAL', 'ADVISING'] },
        enrollmentStatus: 'active' }).session(session).lean();
    if (!student || !await User.exists({ _id: student.userId, role: 'STUDENT', accountStatus: 'ACTIVE' }).session(session)
        || !await Profile.exists({ studentId }).session(session)) throw conflict('The applicant is no longer eligible.');
    if (members.some(member => same(member.studentId, studentId))) throw conflict('This student already belongs to the project.');
    if (!inRecruitment(project)) throw conflict('Recruitment is closed or the deadline has passed.');
    const capacity = recruitment(project, members);
    if (!capacity.remaining) throw conflict('This team is full.');
    const role = capacity.roles.find(item => same(item.id, roleId));
    if (!role?.remaining) throw conflict('This role is no longer available.');
    if (academicGaps(project.criteria, await academicEvidence(student, session)).length) {
        throw conflict('The student no longer meets the academic requirements.');
    }
    const meetings = await Meeting.find({ projectId: project._id, status: 'CONFIRMED', end: { $gt: new Date() } }).session(session).lean();
    if (meetings.length) {
        for (const meeting of meetings) {
            const day = localDate(meeting.start);
            const { days: [{ intervals }] } = await dateAvailability([studentId], day, day, session);
            if (!intervals.some(interval => contains(interval, meeting))) {
                throw conflict('The student cannot be verified as available for an existing team meeting.');
            }
        }
    }
    const [membership] = await Membership.create([{ projectId: project._id, studentId, roleId }], { session });
    await notifyTeamUp(members.map(member => member.studentId), 'MEMBER_JOINED', `A new ${role.title} joined ${project.title}.`, project._id, `membership:${membership._id}:joined`, session);
    return membership;
}

// Called after the winning request is saved, under the same project lock and transaction.
async function resolveObsoleteRecruitment(projectId, studentId, session) {
    const filter = { projectId, studentId, status: 'PENDING' };
    const update = { $set: { status: 'SUPERSEDED' } };
    await Application.updateMany(filter, update, { session, runValidators: true });
    await Invitation.updateMany(filter, update, { session, runValidators: true });
}

export async function decideApplication(ownerId, projectId, applicationId, decision) {
    return teamUpTransaction(async session => {
        const project = await lockProject(projectId, session);
        ownerOnly(project, ownerId);
        const application = await Application.findOne({ _id: applicationId, projectId }).session(session);
        if (!application) throw unavailable();
        if (application.status !== 'PENDING') throw conflict('This application has already been resolved.');
        if (decision === 'ACCEPTED') {
            await acceptRecruitmentMember(project, application.studentId, application.roleId, session);
        } else if (decision !== 'REJECTED') throw invalid('Invalid application decision.');
        application.status = decision;
        await application.save({ session });
        if (decision === 'ACCEPTED') await resolveObsoleteRecruitment(projectId, application.studentId, session);
        await notifyTeamUp([application.studentId], 'APPLICATION_DECIDED', `Your application for ${application.roleTitle} in ${project.title} was ${decision.toLowerCase()}.`, projectId, `application:${application._id}:${decision}`, session);
        return presentApplication(application);
    });
}

// Personal recruitment history remains available even after recruitment closes.
async function personalRecruitment(Model, studentId) {
    const records = await Model.find({ studentId }).sort({ createdAt: -1, _id: -1 }).lean();
    const projects = await Project.find({ _id: { $in: records.map(record => record.projectId) } }).select('title').lean();
    const titles = new Map(projects.map(project => [String(project._id), project.title]));
    return records.map(record => ({ ...presentApplication(record),
        projectTitle: titles.get(String(record.projectId)) || 'Unavailable project' }));
}

export const listMyApplications = studentId => personalRecruitment(Application, studentId);
export const listMyInvitations = studentId => personalRecruitment(Invitation, studentId);

export async function withdrawApplication(studentId, applicationId) {
    const target = await Application.findOne({ _id: applicationId, studentId }).select('projectId').lean();
    if (!target) throw unavailable();
    return teamUpTransaction(async session => {
        const project = await lockProject(target.projectId, session);
        const application = await Application.findOne({ _id: applicationId, studentId, projectId: target.projectId }).session(session);
        if (!application) throw unavailable();
        if (application.status !== 'PENDING') throw conflict('Only pending applications can be withdrawn.');
        application.status = 'WITHDRAWN';
        await application.save({ session });
        await notifyTeamUp([project.ownerStudentId], 'APPLICATION_WITHDRAWN', `An application for ${application.roleTitle} in ${project.title} was withdrawn.`, project._id, `application:${application._id}:withdrawn`, session);
        return presentApplication(application);
    });
}

export async function decideInvitation(studentId, invitationId, decision) {
    // Resolve the project only through the authenticated recipient's invitation.
    const target = await Invitation.findOne({ _id: invitationId, studentId }).select('projectId').lean();
    if (!target) throw unavailable();
    return teamUpTransaction(async session => {
        const project = await lockProject(target.projectId, session);
        const invitation = await Invitation.findOne({ _id: invitationId, studentId, projectId: project._id }).session(session);
        if (!invitation) throw unavailable();
        if (invitation.status !== 'PENDING') throw conflict('This invitation has already been resolved.');
        if (decision === 'ACCEPTED') {
            await acceptRecruitmentMember(project, studentId, invitation.roleId, session);
        } else if (decision !== 'DECLINED') throw invalid('Invalid invitation decision.');
        invitation.status = decision;
        await invitation.save({ session });
        if (decision === 'ACCEPTED') await resolveObsoleteRecruitment(project._id, studentId, session);
        await notifyTeamUp([project.ownerStudentId], 'INVITATION_DECIDED', `Your invitation for ${invitation.roleTitle} in ${project.title} was ${decision.toLowerCase()}.`, project._id, `invitation:${invitation._id}:${decision}`, session);
        return presentApplication(invitation);
    });
}

// Mirror recruitment() in MongoDB so totals and pagination use the same vacancy rule.
const hasRecruitmentCapacity = { $and: [
    { $lt: [{ $size: '$members' }, '$maxTeamSize'] },
    { $anyElementTrue: [{ $map: {
        input: { $ifNull: ['$roles', []] }, as: 'role',
        in: { $gt: ['$$role.openings', { $size: { $filter: {
            input: '$members', as: 'member', cond: { $eq: ['$$member.roleId', '$$role._id'] },
        } } }] },
    } }] },
] };

function listingPipeline(filter, scope) {
    return [
        { $match: filter },
        { $lookup: { from: Membership.collection.name, localField: '_id', foreignField: 'projectId',
            pipeline: [{ $match: accepted }, { $project: { studentId: 1, roleId: 1 } }], as: 'members' } },
        ...(scope === 'open' ? [{ $match: { $expr: hasRecruitmentCapacity } }] : []),
    ];
}

// Initials are only included in owner and accepted-team views.
async function rosterInitials(projects) {
    const ids = [...new Set(projects.flatMap(project => project.members.slice(0, 8).map(member => String(member.studentId))))];
    const students = await Student.find({ _id: { $in: ids } }).select('userId').lean();
    const users = await User.find({ _id: { $in: students.map(student => student.userId) } }).select('fullName').lean();
    const names = new Map(users.map(user => [String(user._id), user.fullName?.trim() || null]));
    const initials = new Map(students.map(student => [String(student._id),
        names.get(String(student.userId))?.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() ?? null]));
    return project => project.members.slice(0, 8).map(member => initials.get(String(member.studentId)) ?? null);
}

export async function listProjects(studentId, { scope, page, category, search, recruitment }) {
    const now = new Date();
    const filter = scope === 'owned' ? { ownerStudentId: objectId(studentId) }
        : { recruitmentStatus: 'OPEN', deadline: { $gt: now } };
    if (scope === 'owned' && recruitment === 'closed') filter.recruitmentStatus = 'CLOSED';
    if (scope === 'owned' && recruitment === 'recruiting') {
        filter.recruitmentStatus = 'OPEN';
        filter.deadline = { $gt: now };
    }
    if (category) filter.category = category;
    if (search) {
        const literal = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        filter.$or = ['title', 'description', 'roles.title', 'roles.requiredSkills', 'roles.preferredSkills'].map(key =>
            ({ [key]: { $regex: literal, $options: 'i' } }));
    }
    const [result] = await Project.aggregate([...listingPipeline(filter, recruitment === 'recruiting' ? 'open' : scope), { $facet: {
        projects: [{ $sort: { deadline: 1, _id: 1 } }, { $skip: (page - 1) * PAGE_SIZE }, { $limit: PAGE_SIZE }],
        count: [{ $count: 'total' }],
    } }]);
    const initials = scope === 'owned' && result.projects.length ? await rosterInitials(result.projects) : null;
    return { projects: result.projects.map(project => ({ ...presentProject(project, project.members, studentId, now),
        ...(initials ? { memberInitials: initials(project) } : {}) })),
        page, pageSize: PAGE_SIZE, total: result.count[0]?.total ?? 0 };
}

export async function ownedProjectSummary(studentId) {
    const [counts] = await Project.aggregate([
        ...listingPipeline({ ownerStudentId: objectId(studentId) }, 'owned'),
        { $group: { _id: null, total: { $sum: 1 },
            closed: { $sum: { $cond: [{ $eq: ['$recruitmentStatus', 'CLOSED'] }, 1, 0] } },
            recruiting: { $sum: { $cond: [{ $and: [
                { $eq: ['$recruitmentStatus', 'OPEN'] }, { $gt: ['$deadline', new Date()] },
                hasRecruitmentCapacity,
            ] }, 1, 0] } },
        } },
        { $project: { _id: 0 } },
    ]);
    return counts ?? { total: 0, recruiting: 0, closed: 0 };
}

export async function listMyTeams(studentId) {
    const memberships = await Membership.find({ studentId, ...accepted }).select('projectId').lean();
    const projects = await Project.aggregate([
        ...listingPipeline({ _id: { $in: memberships.map(item => item.projectId) } }, 'owned'), { $sort: { title: 1, _id: 1 } },
        { $lookup: { from: Meeting.collection.name, localField: '_id', foreignField: 'projectId', pipeline: [
            { $match: { status: 'CONFIRMED', end: { $gt: new Date() } } }, { $sort: { start: 1, _id: 1 } }, { $limit: 1 },
        ], as: 'upcoming' } },
    ]);
    if (!projects.length) return [];
    const initials = await rosterInitials(projects);
    return projects.map(project => {
        const { id, title, category, status, maxTeamSize, remaining, isOwner } = presentProject(project, project.members, studentId);
        return { id, title, category, status, maxTeamSize, remaining, isOwner, acceptedCount: project.members.length, memberInitials: initials(project), nextMeeting: project.upcoming[0] ? presentMeeting(project.upcoming[0]) : null };
    });
}

// The roster exposes only accepted members and their project roles.
export async function listTeamMembers(studentId, projectId) {
    const { project, members } = await teamAccess(studentId, projectId);
    const students = await Student.find({ _id: { $in: members.map(member => member.studentId) } }).select('userId').lean();
    const users = await User.find({ _id: { $in: students.map(student => student.userId) } }).select('fullName').lean();
    const names = new Map(users.map(user => [String(user._id), user.fullName]));
    const byStudent = new Map(students.map(student => [String(student._id), names.get(String(student.userId))]));
    return members.map(member => ({ id: String(member._id), name: byStudent.get(String(member.studentId)) || 'Student',
        isOwner: same(member.studentId, project.ownerStudentId), isMe: same(member.studentId, studentId),
        roleTitle: same(member.studentId, project.ownerStudentId) ? 'Project owner' :
            project.roles.find(role => same(role._id, member.roleId))?.title ?? 'Team member' }));
}

export async function endMembership(studentId, projectId, membershipId) {
    return teamUpTransaction(async session => {
        const project = await lockProject(projectId, session);
        const members = await acceptedMembers(projectId, session);
        if (!members.some(member => same(member.studentId, studentId))) throw unavailable();
        const member = members.find(item => same(item._id, membershipId));
        if (!member) throw unavailable();
        const leaving = same(member.studentId, studentId);
        if (!leaving) ownerOnly(project, studentId);
        if (same(member.studentId, project.ownerStudentId)) throw conflict('The project owner cannot leave or be removed.');
        await lockParticipants(members.map(item => item.studentId), session);
        const status = leaving ? 'LEFT' : 'REMOVED';
        const changed = await Membership.updateOne({ _id: member._id, projectId, status: 'ACCEPTED' }, { $set: { status } }, { session });
        if (changed.modifiedCount !== 1) throw conflict('Membership is no longer active.');
        await notifyTeamUp(members.filter(item => !same(item.studentId, member.studentId)).map(item => item.studentId), 'MEMBERSHIP_CHANGED', `A member ${leaving ? 'left' : 'was removed from'} ${project.title}.`, projectId, `membership:${member._id}:${status}:team`, session);
        if (!leaving) await notifyTeamUp([member.studentId], 'MEMBERSHIP_CHANGED', `You were removed from ${project.title}.`, projectId, `membership:${member._id}:${status}:member`, session);
        return { id: String(member._id), status };
    });
}

async function academicEvidence(student, session) {
    const courses = await Course.find({ _id: { $in: (student.courseRecords ?? []).filter(record => record.status === 'completed').map(record => record.courseId) } })
        .select('courseCode').session(session ?? null).lean();
    return { major: student.major, currentSemester: student.currentSemester, completedCourses: courses.map(course => course.courseCode) };
}

async function scheduleWindows(studentId, termId, session) {
    const student = await Student.findOne({ _id: studentId, enrollmentStatus: 'active' })
        .select('studentType userId').session(session ?? null).lean();
    if (!student || !await User.exists({ _id: student.userId, role: 'STUDENT', accountStatus: 'ACTIVE' }).session(session ?? null)) return null;
    const schedule = await Schedule.findOne({ studentId, academicTermId: termId })
        .select('scheduleType state courseAssignments').session(session ?? null).lean();
    if (!isScheduleVisibleToStudent(student.studentType, schedule) || !Array.isArray(schedule.courseAssignments)) return null;
    if (schedule.courseAssignments.some(assignment => !assignment.assignedSlotIds?.length)) return null;
    if (!schedule.courseAssignments.length) return [];
    const ids = schedule.courseAssignments.map(item => item.courseOfferingId);
    const offerings = await CourseOffering.find({ _id: { $in: ids }, academicTermId: termId }).select('slots')
        .session(session ?? null).lean();
    const byOffering = new Map(offerings.map(offering => [String(offering._id), offering]));
    const windows = [];
    for (const assignment of schedule.courseAssignments) {
        const offering = byOffering.get(String(assignment.courseOfferingId));
        if (!offering) return null;
        for (const id of assignment.assignedSlotIds) {
            const slot = offering.slots.find(item => same(item._id, id));
            if (!slot || !Number.isInteger(slot.day) || slot.day < 1 || slot.day > 7 || !academicClock.test(slot.startTime) || !academicClock.test(slot.endTime) || slot.startTime >= slot.endTime) return null;
            windows.push({ day: slot.day, start: slot.startTime, end: slot.endTime });
        }
    }
    return windows;
}

async function availabilityContext(studentIds, terms, from, to, session, ignoredMeeting, cache) {
    const ids = [...new Set(studentIds.map(String))];
    const profiles = await Profile.find({ studentId: { $in: ids } }).select('studentId availability').session(session ?? null).lean();
    const declarations = new Map(profiles.map(profile => [String(profile.studentId), profile.availability]));
    const schedules = [];
    for (const term of terms) {
        for (const studentId of ids) {
            const key = `${studentId}/${term._id}`;
            if (cache?.schedules.has(key)) schedules.push(cache.schedules.get(key));
            else {
                const windows = await scheduleWindows(studentId, term._id, session);
                cache?.schedules.set(key, windows);
                schedules.push(windows);
            }
        }
    }
    const memberships = await Membership.find({ studentId: { $in: ids }, ...accepted }).select('projectId').session(session ?? null).lean();
    const start = localInstant(from, '00:00') ?? localInstant(from, '01:00');
    const end = localInstant(addDays(to, 1), '00:00') ?? localInstant(addDays(to, 1), '01:00');
    const meetings = await Meeting.find({ projectId: { $in: memberships.map(item => item.projectId) }, status: 'CONFIRMED',
        start: { $lt: end }, end: { $gt: start }, ...(ignoredMeeting ? { _id: { $ne: ignoredMeeting } } : {}),
    }).select('start end').session(session ?? null).lean();
    const missingSchedules = schedules.some(schedule => schedule === null);
    const missingDeclarations = ids.some(id => !declarations.get(id)?.length);
    return { unknown: !terms.length || missingSchedules || missingDeclarations, missingSchedules, missingDeclarations, declared: ids.map(id => declarations.get(id) ?? []), schedules, meetings };
}

function availabilityDays(context, from, to) {
    const days = [];
    for (let date = from; date <= to; date = addDays(date, 1)) {
        const intervals = context.unknown ? [] : commonFree(
            context.declared.map(windows => dayWindows(date, windows)),
            [...context.schedules.flatMap(windows => dayWindows(date, windows, true)), ...context.meetings],
        );
        days.push({ date, status: context.unknown ? 'UNKNOWN' : intervals.length ? 'AVAILABLE' : 'UNAVAILABLE', intervals });
    }
    return days;
}

async function dateAvailability(studentIds, from, to, session, ignoredMeeting, cache) {
    const terms = cache?.terms ?? await AcademicTerm.find({
        termStartDate: { $lt: localInstant(addDays(to, 1), '00:00') ?? localInstant(addDays(to, 1), '01:00') },
        termEndDate: { $gte: localInstant(from, '00:00') ?? localInstant(from, '01:00') },
    }).sort({ _id: 1 }).select('termStartDate termEndDate').session(session ?? null).lean();
    if (cache) cache.terms = terms;
    const contexts = new Map();
    const days = [];
    let outsideAcademicTerms = false;
    for (let day = from; day <= to; day = addDays(day, 1)) {
        const applicable = terms.filter(term => localDate(term.termStartDate) <= day && localDate(term.termEndDate) >= day);
        const key = applicable.map(term => String(term._id)).join(',');
        outsideAcademicTerms ||= !applicable.length;
        if (!contexts.has(key)) {
            contexts.set(key, await availabilityContext(studentIds, applicable, from, to, session, ignoredMeeting, cache));
        }
        days.push(...availabilityDays(contexts.get(key), day, day));
    }
    return { days, outsideAcademicTerms,
        missingSchedules: [...contexts.values()].some(context => context.missingSchedules),
        missingDeclarations: [...contexts.values()].some(context => context.missingDeclarations) };
}

async function teamAccess(studentId, projectId) {
    const project = await Project.findById(projectId).lean();
    if (!project) throw unavailable();
    const members = await acceptedMembers(projectId);
    if (!members.some(member => same(member.studentId, studentId))) throw unavailable();
    return { project, members };
}

export async function teamAvailability(studentId, projectId, from, meetingId) {
    const { project, members } = await teamAccess(studentId, projectId);
    const isOwner = same(project.ownerStudentId, studentId);
    if (meetingId) {
        ownerOnly(project, studentId);
        if (!await Meeting.exists({ _id: meetingId, projectId, status: 'CONFIRMED', end: { $gt: new Date() } })) throw unavailable();
    }
    const first = localDate(new Date());
    from ??= first;
    const to = addDays(from, 6);
    const { days, missingSchedules, missingDeclarations, outsideAcademicTerms } =
        await dateAvailability(members.map(member => member.studentId), from, to, null, meetingId);
    return { title: project.title, termId: project.termId ? String(project.termId) : null,
        timezone: TIME_ZONE, from, to, first, last: null, memberCount: members.length, days, isOwner,
        missingSchedules, missingDeclarations, outsideAcademicTerms };
}

const presentMeeting = ({ _id, title, start, end, status }) => ({ id: String(_id), title, start, end, status });

export async function listMeetings(studentId, projectId) {
    const { project } = await teamAccess(studentId, projectId);
    const meetings = await Meeting.find({ projectId }).sort({ start: -1, _id: 1 }).limit(100).lean();
    return { title: project.title, meetings: meetings.map(presentMeeting), isOwner: same(project.ownerStudentId, studentId), timezone: TIME_ZONE };
}

export async function writeMeeting(studentId, projectId, meetingId, input) {
    return teamUpTransaction(async session => {
        const project = await lockProject(projectId, session);
        ownerOnly(project, studentId);
        const members = await acceptedMembers(projectId, session);
        if (!members.some(member => same(member.studentId, studentId))) throw unavailable();
        const studentIds = members.map(member => member.studentId);
        const existing = meetingId ? await Meeting.findOne({ _id: meetingId, projectId }).session(session) : null;
        if (meetingId && !existing) throw unavailable();
        if (existing?.status === 'CANCELLED') throw conflict('This meeting is already cancelled.');
        await lockParticipants(studentIds, session);
        let meeting = existing;
        if (input) {
            const start = new Date(input.start), end = new Date(input.end);
            const day = localDate(start);
            if (start <= new Date() || end <= start || localDate(end) !== day) {
                throw invalid('Choose a future period on one Cairo calendar day.');
            }
            const { days: [{ status, intervals }] } = await dateAvailability(studentIds, day, day, session, meetingId);
            if (status === 'UNKNOWN') throw conflict('Availability cannot be verified for all accepted members.');
            if (!intervals.some(interval => contains(interval, { start, end }))) {
                throw conflict('The selected time conflicts with a schedule, declared availability, or another confirmed meeting.');
            }
            if (!meeting) meeting = new Meeting({ projectId });
            meeting.set({ title: input.title, start, end });
        } else {
            meeting.status = 'CANCELLED';
        }
        meeting.revision += 1;
        await meeting.save({ session });
        await MeetingEvent.create([{ meetingId: meeting._id, projectId, revision: meeting.revision,
            type: !input ? 'CANCELLED' : existing ? 'RESCHEDULED' : 'CREATED', studentIds,
            title: meeting.title, start: meeting.start, end: meeting.end }], { session });
        const action = !input ? 'CANCELLED' : existing ? 'RESCHEDULED' : 'CREATED';
        await notifyTeamUp(studentIds, 'MEETING_CHANGED', `Meeting ${meeting.title} in ${project.title} was ${action.toLowerCase()} (${meetingTime(meeting.start)}).`, projectId, `meeting:${meeting._id}:${meeting.revision}:change`, session);
        return presentMeeting(meeting);
    });
}

function recommendationAvailability() {
    const now = new Date();
    const from = localDate(now);
    const to = addDays(from, 6);
    const cache = { schedules: new Map() };
    return async studentIds => {
        const { days } = await dateAvailability(studentIds, from, to, null, undefined, cache);
        const unknownDays = days.filter(day => day.status === 'UNKNOWN').length;
        if (unknownDays === days.length) return { value: null, unknownDays };
        const minutes = days.flatMap(day => day.intervals).reduce((sum, interval) =>
            sum + Math.max(0, (+interval.end - Math.max(+now, +interval.start)) / 60000), 0);
        return { value: Math.min(minutes / 180, 1), minutes: Math.floor(minutes), unknownDays };
    };
}

export async function recommendTeammates(studentId, projectId, roleId) {
    const project = await Project.findById(projectId).lean();
    if (!project) throw unavailable();
    ownerOnly(project, studentId);
    const members = await acceptedMembers(projectId);
    const view = presentProject(project, members, studentId);
    const role = view.roles.find(item => item.id === roleId && item.remaining > 0);
    if (view.status !== 'OPEN' || !role) throw conflict('Select a vacant role in an open project.');
    const scoreAvailability = recommendationAvailability();
    const ids = members.map(member => String(member.studentId));
    const teamProfiles = await Profile.find({ studentId: { $in: ids } }).select('skills').lean();
    const teamSkills = new Set(teamProfiles.flatMap(profile => profile.skills.map(skillKey)));
    const complements = distinct([...role.requiredSkills, ...role.preferredSkills]).filter(skill => !teamSkills.has(skillKey(skill)));
    const candidates = Profile.find({ discoverable: true, studentId: { $nin: ids } }).sort({ _id: 1 }).lean().cursor();
    let results = [];
    for await (const profile of candidates) {
        const student = await Student.findOne({ _id: profile.studentId, enrollmentStatus: 'active', studentType: { $in: ['NORMAL', 'ADVISING'] } })
            .select('major currentSemester courseRecords userId').lean();
        if (!student) continue;
        const user = await User.findOne({ _id: student.userId, role: 'STUDENT', accountStatus: 'ACTIVE' }).select('fullName').lean();
        if (!user) continue;
        const evidence = await academicEvidence(student);
        if (academicGaps(view.criteria, evidence).length) continue;
        const factors = {
            required: skillFactor(role.requiredSkills, profile.skills),
            complementary: skillFactor(complements, profile.skills),
            academic: { value: academicRelevance(view.criteria.completedCourses, evidence.completedCourses, [...role.requiredSkills, ...role.preferredSkills]) },
            interests: matchFactor(view.interests, profile.interests),
            availability: await scoreAvailability([...ids, profile.studentId]),
        };
        const score = rankScore(WEIGHTS.teammates, factors);
        if (!score) continue;
        results = ranked([...results, { id: String(profile.studentId), name: user.fullName, skills: profile.skills,
            preferredRoles: profile.preferredRoles, experience: profile.experience, recruiting: profile.recruiting,
            score, factors }]).slice(0, PAGE_SIZE);
    }
    const pending = await Invitation.find({ projectId, roleId, status: 'PENDING',
        studentId: { $in: results.map(item => item.id) } }).select('studentId').lean();
    const invited = new Set(pending.map(item => String(item.studentId)));
    return results.map(item => invited.has(item.id) ? { ...item, invitationPending: true } : item);
}

export async function recommendProjects(studentId) {
    const profile = await Profile.findOne({ studentId }).lean();
    if (!profile) return [];
    const student = await Student.findById(studentId).select('major currentSemester courseRecords').lean();
    const evidence = await academicEvidence(student);
    const scoreAvailability = recommendationAvailability();
    const now = new Date();
    const projects = Project.aggregate(listingPipeline({ recruitmentStatus: 'OPEN', deadline: { $gt: now } }, 'open')).cursor();
    let results = [];
    for await (const project of projects) {
        const view = presentProject(project, project.members, studentId, now);
        if (view.isMember || view.isOwner) continue;
        const roles = view.roles.filter(role => role.remaining);
        if (!roles.length) continue;
        const availability = await scoreAvailability([studentId, ...project.members.map(member => member.studentId)]);
        const interests = matchFactor(view.interests, profile.interests);
        const academicRequirements = academicGaps(view.criteria, evidence);
        const best = ranked(roles.map(role => {
            const factors = { roles: roleFactor(role.title, profile.preferredRoles),
                skills: skillFactor([...role.requiredSkills, ...role.preferredSkills], profile.skills), interests, availability };
            return { id: role.id, role: role.title, factors, score: rankScore(WEIGHTS.projects, factors),
                academicEligible: academicRequirements.length === 0,
                missingRequirements: [...academicRequirements, ...skillFactor(role.requiredSkills, profile.skills).missing] };
        }))[0];
        if (!best.score) continue;
        results = ranked([...results, { ...view, recommendation: best, score: best.score }]).slice(0, PAGE_SIZE);
    }
    return results;
}

export async function listWorkItems(studentId, projectId) {
    const { members } = await teamAccess(studentId, projectId);
    const items = await WorkItem.find({ projectId }).sort({ deadline: 1, _id: 1 }).lean();
    const assignees = await Membership.find({ projectId, _id: { $in: items.flatMap(item => item.assigneeMembershipId ? [item.assigneeMembershipId] : []) } }).lean();
    const students = await Student.find({ _id: { $in: assignees.map(member => member.studentId) } }).select('userId').lean();
    const users = await User.find({ _id: { $in: students.map(student => student.userId) } }).select('fullName').lean();
    const names = new Map(users.map(user => [String(user._id), user.fullName]));
    const studentNames = new Map(students.map(student => [String(student._id), names.get(String(student.userId))]));
    const byId = new Map(assignees.map(member => [String(member._id), member]));
    const activeStudentIds = new Set(members.map(member => String(member.studentId)));
    return items.map(item => {
        const assignee = byId.get(String(item.assigneeMembershipId));
        // The membership ID records the assignment's history, not the student's current tenure.
        const assigneeActive = Boolean(assignee && activeStudentIds.has(String(assignee.studentId)));
        return { id: String(item._id), kind: item.kind, title: item.title, deadline: item.deadline, status: item.status,
            milestoneId: item.milestoneId ? String(item.milestoneId) : null,
            assigneeName: assignee ? studentNames.get(String(assignee.studentId)) || 'Student' : null,
            assigneeActive,
            assignedToMe: assigneeActive && same(assignee.studentId, studentId) };
    });
}

export async function createWorkItem(studentId, projectId, input) {
    return teamUpTransaction(async session => {
        const project = await lockProject(projectId, session);
        ownerOnly(project, studentId);
        const members = await acceptedMembers(projectId, session);
        if (!members.some(member => same(member.studentId, studentId))) throw unavailable();
        if (new Date(input.deadline) <= new Date()) throw invalid('Choose a future deadline.');
        if (input.kind === 'TASK') {
            if (!members.some(member => same(member._id, input.assigneeMembershipId))) throw conflict('Assign tasks only to accepted team members.');
            if (input.milestoneId && !await WorkItem.exists({ _id: input.milestoneId, projectId, kind: 'MILESTONE' }).session(session)) throw invalid('Select a milestone from this project.');
        }
        const [item] = await WorkItem.create([{ ...input, projectId }], { session });
        return { id: String(item._id), status: item.status };
    });
}

// Resolve the historical assignment within this project. A returning student
// keeps their own tasks, but never recovers tasks reassigned to another student.
async function assignedStudentId(item, projectId, session) {
    if (!item.assigneeMembershipId) return null;
    const assignee = await Membership.findOne({ _id: item.assigneeMembershipId, projectId })
        .select('studentId').session(session).lean();
    return assignee?.studentId ?? null;
}

// Recover unfinished work without changing its status, deadline or milestone.
export async function reassignWorkItem(studentId, projectId, itemId, assigneeMembershipId) {
    return teamUpTransaction(async session => {
        const project = await lockProject(projectId, session);
        ownerOnly(project, studentId);
        const members = await acceptedMembers(projectId, session);
        if (!members.some(member => same(member.studentId, studentId))) throw unavailable();
        const item = await WorkItem.findOne({ _id: itemId, projectId, kind: 'TASK' }).session(session);
        if (!item) throw unavailable();
        if (item.status === 'DONE') throw conflict('Completed tasks retain their assignment history.');
        const next = members.find(member => same(member._id, assigneeMembershipId));
        if (!next) throw conflict('Assign tasks only to accepted team members.');
        if (same(item.assigneeMembershipId, next._id)) return { id: String(item._id) };
        const previousStudentId = await assignedStudentId(item, projectId, session);
        if (members.some(member => same(member.studentId, previousStudentId))) {
            throw conflict('Only tasks assigned to former members can be reassigned.');
        }
        item.assignmentHistory.push({ fromMembershipId: item.assigneeMembershipId,
            toMembershipId: next._id, changedAt: new Date() });
        item.assigneeMembershipId = next._id;
        await item.save({ session });
        return { id: String(item._id) };
    });
}

// Serialize status changes with membership removal and other project writes.
export async function updateWorkItemStatus(studentId, projectId, itemId, status) {
    return teamUpTransaction(async session => {
        const project = await lockProject(projectId, session);
        const members = await acceptedMembers(projectId, session);
        const member = members.find(entry => same(entry.studentId, studentId));
        if (!member) throw unavailable();
        const item = await WorkItem.findOne({ _id: itemId, projectId, kind: 'TASK' }).session(session);
        if (!item) throw unavailable();
        if (!same(project.ownerStudentId, studentId) && !same(await assignedStudentId(item, projectId, session), studentId)) {
            throw problem(403, 'TEAMUP_TASK_PERMISSION', 'Only the project owner or assigned member can update this task.');
        }
        if (item.status !== status) {
            item.status = status;
            await item.save({ session });
        }
        return { id: String(item._id), status: item.status };
    });
}

// A reminder is delivered once per recipient and meeting revision, only while
// the meeting is confirmed and the recipient is still an accepted member.
export async function deliverTeamUpMeetingReminders(now = new Date()) {
    const candidates = await Meeting.find({ status: 'CONFIRMED', start: { $gt: now, $lte: new Date(now.getTime() + 30 * 60_000) } }).select('projectId').lean();
    for (const candidate of candidates) {
        await teamUpTransaction(async session => {
            const project = await lockProject(candidate.projectId, session);
            const meeting = await Meeting.findOne({ _id: candidate._id, status: 'CONFIRMED', start: { $gt: now, $lte: new Date(now.getTime() + 30 * 60_000) } }).session(session).lean();
            if (!meeting || meeting.start <= new Date()) return;
            const members = await acceptedMembers(project._id, session);
            await notifyTeamUp(members.map(member => member.studentId), 'MEETING_REMINDER', `Upcoming meeting ${meeting.title} in ${project.title}: ${meetingTime(meeting.start)}.`, project._id, `meeting:${meeting._id}:${meeting.revision}:reminder`, session);
        });
    }
}

export function startTeamUpMeetingReminders() {
    let running = false;
    const check = async () => {
        if (running) return;
        running = true;
        try { await deliverTeamUpMeetingReminders(); }
        catch (error) { console.error('TeamUp meeting reminder check failed:', error.message); }
        finally { running = false; }
    };
    void check();
    const timer = setInterval(check, 60_000);
    timer.unref?.();
    return () => clearInterval(timer);
}
