import mongoose from 'mongoose';
import { AcademicTerm } from '../../models/AcademicTerm.js';
import { Course } from '../../models/Course.js';
import { CourseOffering } from '../../models/CourseOffering.js';
import { Schedule } from '../../models/Schedule.js';
import { Student } from '../../models/Student.js';
import { User } from '../../models/User.js';
import { isScheduleVisibleToStudent } from '../../services/studentFeaturePolicy.js';
import {
    TeamUpBookingLock as BookingLock, TeamUpCollaborationProfile as Profile,
    TeamUpMeeting as Meeting, TeamUpMeetingEvent as MeetingEvent,
    TeamUpMembership as Membership, TeamUpProject as Project,
} from './models.js';
import {
    TIME_ZONE, WEIGHTS, academicGaps, addDays, commonFree, contains, dayWindows, distinct,
    inRecruitment, localDate, localInstant, matchFactor, normalize, rankScore, ranked, recruitment,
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

export function presentProject(project, members, studentId) {
    const { title, description, category, deadline, maxTeamSize, interests, criteria } = project;
    const capacity = recruitment(project, members);
    const isOwner = same(project.ownerStudentId, studentId);
    return { id: String(project._id), termId: project.termId ? String(project.termId) : null, title, description, category, deadline, maxTeamSize,
        criteria: { majors: criteria.majors, minimumSemester: criteria.minimumSemester ?? null, completedCourses: criteria.completedCourses }, interests,
        status: project.recruitmentStatus === 'CLOSED' ? 'CLOSED' : !inRecruitment(project) ? 'EXPIRED' : capacity.remaining ? 'OPEN' : 'FULL',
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
    return view;
}

function listingPipeline(filter, scope) {
    return [
        { $match: filter },
        { $lookup: { from: Membership.collection.name, localField: '_id', foreignField: 'projectId',
            pipeline: [{ $match: accepted }, { $project: { studentId: 1, roleId: 1 } }], as: 'members' } },
        ...(scope === 'open' ? [{ $match: { $expr: { $lt: [{ $size: '$members' }, '$maxTeamSize'] } } }] : []),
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
    const filter = scope === 'owned' ? { ownerStudentId: objectId(studentId) }
        : { recruitmentStatus: 'OPEN', deadline: { $gt: new Date() } };
    if (scope === 'owned' && recruitment === 'closed') filter.recruitmentStatus = 'CLOSED';
    if (scope === 'owned' && recruitment === 'recruiting') {
        filter.recruitmentStatus = 'OPEN';
        filter.deadline = { $gt: new Date() };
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
    return { projects: result.projects.map(project => ({ ...presentProject(project, project.members, studentId),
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
                { $lt: [{ $size: '$members' }, '$maxTeamSize'] },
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

async function academicEvidence(student) {
    const courses = await Course.find({ _id: { $in: (student.courseRecords ?? []).filter(record => record.status === 'completed').map(record => record.courseId) } })
        .select('courseCode name').lean();
    return { major: student.major, currentSemester: student.currentSemester, completedCourses: courses.map(course => course.courseCode),
        courseNames: courses.map(course => normalize(course.name)) };
}

async function scheduleWindows(studentId, termId, session) {
    const student = await Student.findOne({ _id: studentId, enrollmentStatus: 'active' })
        .select('studentType userId').session(session ?? null).lean();
    if (!student || !await User.exists({ _id: student.userId, role: 'STUDENT', accountStatus: 'ACTIVE' }).session(session ?? null)) return null;
    const schedule = await Schedule.findOne({ studentId, academicTermId: termId })
        .select('scheduleType state courseAssignments').session(session ?? null).lean();
    if (!isScheduleVisibleToStudent(student.studentType, schedule)) return null;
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
            if (!slot || !academicClock.test(slot.startTime) || !academicClock.test(slot.endTime) || slot.startTime >= slot.endTime) return null;
            windows.push({ day: slot.day, start: slot.startTime, end: slot.endTime });
        }
    }
    return windows;
}

async function availabilityContext(studentIds, terms, from, to, session, ignoredMeeting) {
    const ids = [...new Set(studentIds.map(String))];
    const profiles = await Profile.find({ studentId: { $in: ids } }).select('studentId availability').session(session ?? null).lean();
    const declarations = new Map(profiles.map(profile => [String(profile.studentId), profile.availability]));
    const schedules = [];
    for (const term of terms) {
        for (const studentId of ids) schedules.push(await scheduleWindows(studentId, term._id, session));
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
            [...context.schedules.flatMap(windows => dayWindows(date, windows)), ...context.meetings],
        );
        days.push({ date, status: context.unknown ? 'UNKNOWN' : intervals.length ? 'AVAILABLE' : 'UNAVAILABLE', intervals });
    }
    return days;
}

async function dateAvailability(studentIds, from, to, session, ignoredMeeting) {
    const terms = await AcademicTerm.find({
        termStartDate: { $lt: localInstant(addDays(to, 1), '00:00') ?? localInstant(addDays(to, 1), '01:00') },
        termEndDate: { $gte: localInstant(from, '00:00') ?? localInstant(from, '01:00') },
    }).sort({ _id: 1 }).select('termStartDate termEndDate').session(session ?? null).lean();
    const contexts = new Map();
    const days = [];
    let outsideAcademicTerms = false;
    for (let day = from; day <= to; day = addDays(day, 1)) {
        const applicable = terms.filter(term => localDate(term.termStartDate) <= day && localDate(term.termEndDate) >= day);
        const key = applicable.map(term => String(term._id)).join(',');
        outsideAcademicTerms ||= !applicable.length;
        if (!contexts.has(key)) {
            contexts.set(key, await availabilityContext(studentIds, applicable, from, to, session, ignoredMeeting));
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
        return presentMeeting(meeting);
    });
}

async function availabilityFactor(studentIds, term) {
    const today = localDate(new Date());
    if (!term) {
        const { days } = await dateAvailability(studentIds, today, addDays(today, 6));
        return scoreAvailability(days);
    }
    const start = localDate(term.termStartDate), end = localDate(term.termEndDate);
    const first = today < start ? start : today;
    if (first > end) return { value: null };
    const week = addDays(first, 6);
    const last = week < end ? week : end;
    const context = await availabilityContext(studentIds, [term], first, last);
    if (context.unknown) return { value: null };
    return scoreAvailability(availabilityDays(context, first, last));
}

function scoreAvailability(days) {
    if (days.every(day => day.status === 'UNKNOWN')) return { value: null };
    const intervals = days.flatMap(day => day.intervals);
    const now = Date.now();
    const minutes = intervals.reduce((total, interval) => total + Math.max(0, (+interval.end - Math.max(now, +interval.start)) / 60000), 0);
    return { value: Math.min(minutes / 180, 1), minutes: Math.floor(minutes) };
}

export async function recommendTeammates(studentId, projectId, roleId) {
    const project = await Project.findById(projectId).lean();
    if (!project) throw unavailable();
    ownerOnly(project, studentId);
    const members = await acceptedMembers(projectId);
    const view = presentProject(project, members, studentId);
    const role = view.roles.find(item => item.id === roleId && item.remaining > 0);
    if (view.status !== 'OPEN' || !role) throw conflict('Select a vacant role in an open project.');
    const term = project.termId ? await AcademicTerm.findById(project.termId).lean() : null;
    const ids = members.map(member => String(member.studentId));
    const teamProfiles = await Profile.find({ studentId: { $in: ids } }).select('skills').lean();
    const teamSkills = new Set(teamProfiles.flatMap(profile => profile.skills.map(normalize)));
    const complements = distinct([...role.requiredSkills, ...role.preferredSkills]).filter(skill => !teamSkills.has(normalize(skill)));
    const candidates = Profile.find({ discoverable: true, studentId: { $nin: ids } }).sort({ _id: 1 }).lean().cursor();
    let results = [];
    for await (const profile of candidates) {
        const student = await Student.findOne({ _id: profile.studentId, enrollmentStatus: 'active' })
            .select('major currentSemester courseRecords userId').lean();
        if (!student) continue;
        const user = await User.findOne({ _id: student.userId, role: 'STUDENT', accountStatus: 'ACTIVE' }).select('fullName').lean();
        if (!user) continue;
        const evidence = await academicEvidence(student);
        if (academicGaps(view.criteria, evidence).length) continue;
        const factors = {
            required: matchFactor(role.requiredSkills, profile.skills),
            complementary: matchFactor(complements, profile.skills),
            academic: { value: view.criteria.completedCourses.length
                ? matchFactor(view.criteria.completedCourses, evidence.completedCourses).value
                : matchFactor(role.requiredSkills, role.requiredSkills.filter(skill =>
                    evidence.courseNames.some(name => name.includes(normalize(skill))))).value },
            interests: matchFactor(view.interests, profile.interests),
            availability: await availabilityFactor([...ids, profile.studentId], term),
        };
        results = ranked([...results, { id: String(profile.studentId), name: user.fullName, skills: profile.skills,
            preferredRoles: profile.preferredRoles, experience: profile.experience, recruiting: profile.recruiting,
            score: rankScore(WEIGHTS.teammates, factors), factors }]).slice(0, PAGE_SIZE);
    }
    return results;
}

export async function recommendProjects(studentId) {
    const profile = await Profile.findOne({ studentId }).lean();
    if (!profile) return [];
    const student = await Student.findById(studentId).select('major currentSemester courseRecords').lean();
    const evidence = await academicEvidence(student);
    const projects = Project.aggregate(listingPipeline({ recruitmentStatus: 'OPEN', deadline: { $gt: new Date() } }, 'open')).cursor();
    let results = [];
    for await (const project of projects) {
        const view = presentProject(project, project.members, studentId);
        if (view.isMember || view.isOwner) continue;
        const roles = view.roles.filter(role => role.remaining);
        if (!roles.length) continue;
        const availability = await availabilityFactor([studentId, ...project.members.map(member => member.studentId)], project.termId ? await AcademicTerm.findById(project.termId).lean() : null);
        const interests = matchFactor(view.interests, profile.interests);
        const best = ranked(roles.map(role => {
            const factors = { roles: matchFactor([role.title], profile.preferredRoles),
                skills: matchFactor(distinct([...role.requiredSkills, ...role.preferredSkills]), profile.skills), interests, availability };
            return { id: role.id, role: role.title, factors, score: rankScore(WEIGHTS.projects, factors),
                missingRequirements: [...academicGaps(view.criteria, evidence), ...matchFactor(role.requiredSkills, profile.skills).missing] };
        }))[0];
        results = ranked([...results, { ...view, recommendation: best, score: best.score }]).slice(0, PAGE_SIZE);
    }
    return results;
}
