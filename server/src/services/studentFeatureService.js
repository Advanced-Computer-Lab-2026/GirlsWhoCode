import { AcademicTerm } from '../models/AcademicTerm.js';
import { Course } from '../models/Course.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { MandatoryCourseRemovalRequest } from '../models/MandatoryCourseRemovalRequest.js';
import { Notification } from '../models/Notification.js';
import { Schedule } from '../models/Schedule.js';
import { StandardScheduleTemplate } from '../models/StandardScheduleTemplate.js';
import { Student } from '../models/Student.js';
import { StudentSchedulingPreference } from '../models/StudentSchedulingPreferences.js';
import { clockTimeToMinutes, findDaysOff, isAdvisingDeadlineOpen, isScheduleVisibleToStudent, sameCourseCodeSet, toMandatoryCandidates } from './studentFeaturePolicy.js';

function featureError(status, code, message) {
    const error = new Error(message);
    error.status = status;
    error.code = code;
    return error;
}
export async function countUnreadInAppNotifications(userId) {
    return Notification.countDocuments({
        recipientUserId: userId,
        channel: 'IN_APP',
        isRead: false,
    });
}
async function requireTerm(termId) {
    const term = await AcademicTerm.findById(termId).select('_id academicYear season advisingDeadline').lean();
    if (!term) throw featureError(404, 'TERM_NOT_FOUND', 'No academic term was found for this ID.');
    return term;
}

async function requireStudent(studentId) {
    const student = await Student.findById(studentId)
        .select('_id userId studentType studentNumber major currentSemester courseRecords assignedAdvisorId')
        .lean();
    if (!student) throw featureError(404, 'STUDENT_NOT_FOUND', 'No student was found for this ID.');
    return student;
}

function assertOwnStudent(actor, studentId, currentStudentId) {
    if (!['normal_student', 'advising_student'].includes(actor) || String(currentStudentId) !== String(studentId)) {
        throw featureError(403, 'FORBIDDEN', 'You cannot access another student’s resource.');
    }
}

function assertAdvisingStaff(actor, student) {
    if (!['advisor', 'coordinator'].includes(actor)) {
        throw featureError(403, 'FORBIDDEN', 'Advisor or Coordinator access is required.');
    }
    if (student.studentType !== 'ADVISING') {
        throw featureError(404, 'STUDENT_NOT_FOUND', 'No advising student was found for this ID.');
    }
}

function buildAssignedCourses(schedule) {
    return schedule.courseAssignments.map((assignment) => {
        const offering = assignment.courseOfferingId;
        if (!offering || typeof offering !== 'object' || !offering.courseId || typeof offering.courseId !== 'object') {
            throw featureError(409, 'SCHEDULE_DATA_INCONSISTENT', 'The schedule references an unavailable course offering.');
        }
        const slots = assignment.assignedSlotIds.map((slotId) => {
            const slot = offering.slots.find((candidate) => String(candidate._id) === String(slotId));
            if (!slot) throw featureError(409, 'SCHEDULE_DATA_INCONSISTENT', 'The schedule references an unavailable slot.');
            let startMinute;
            let endMinute;
            try {
                startMinute = clockTimeToMinutes(slot.startTime);
                endMinute = clockTimeToMinutes(slot.endTime);
            } catch {
                throw featureError(409, 'SCHEDULE_DATA_INCONSISTENT', 'A schedule slot has an invalid time.');
            }
            if (endMinute <= startMinute) {
                throw featureError(409, 'SCHEDULE_DATA_INCONSISTENT', 'A schedule slot ends before it starts.');
            }
            return {
                slotId: String(slot._id),
                type: slot.type,
                groupNumber: slot.groupNumber,
                day: slot.day,
                startMinute,
                endMinute,
                room: slot.room,
            };
        });

        return {
            courseOfferingId: String(offering._id),
            courseCode: offering.courseId.courseCode,
            courseName: offering.courseId.name,
            creditHours: offering.courseId.creditHours,
            selectionType: assignment.selectionType,
            slots,
        };
    });
}

async function findSchedule(studentId, termId) {
    return Schedule.findOne({ studentId, academicTermId: termId })
        .populate({
            path: 'courseAssignments.courseOfferingId',
            select: '_id academicTermId isPublished slots courseId',
            populate: { path: 'courseId', select: '_id courseCode name creditHours' },
        })
        .lean();
}

export async function readStudentSchedule({ actor, currentStudentId, studentId, termId }) {
    const term = await requireTerm(termId);
    const student = await requireStudent(studentId);
    const isStudentActor = ['normal_student', 'advising_student'].includes(actor);
    if (isStudentActor) {
        assertOwnStudent(actor, studentId, currentStudentId);
        if (actor === 'normal_student' && student.studentType !== 'NORMAL') {
            throw featureError(403, 'FORBIDDEN', 'A Normal Student account is required.');
        }
        if (actor === 'advising_student' && student.studentType !== 'ADVISING') {
            throw featureError(403, 'FORBIDDEN', 'An Advising Student account is required.');
        }
    } else if (actor === 'advisor') {
        if (student.studentType !== 'ADVISING') {
            throw featureError(404, 'SCHEDULE_NOT_FOUND', 'No advising-student schedule was found for this term.');
        }
    } else if (!['administrator', 'coordinator'].includes(actor)) {
        throw featureError(403, 'FORBIDDEN', 'You cannot access this schedule.');
    }

    const schedule = await findSchedule(studentId, termId);
    if (!schedule) throw featureError(404, 'SCHEDULE_NOT_FOUND', 'No schedule was found for this student and term.');
    const coordinatorViewingStandard = actor === 'coordinator' && student.studentType === 'NORMAL';
    if ((isStudentActor || coordinatorViewingStandard) && !isScheduleVisibleToStudent(student.studentType, schedule)) {
        throw featureError(404, 'SCHEDULE_NOT_FOUND', 'No student-visible schedule was found for this term.');
    }

    const assignments = buildAssignedCourses(schedule);
    for (const assignment of schedule.courseAssignments) {
        const offering = assignment.courseOfferingId;
        if (!offering || String(offering.academicTermId) !== String(termId)) {
            throw featureError(409, 'SCHEDULE_DATA_INCONSISTENT', 'A course offering does not belong to the requested term.');
        }
    }

    const standardTemplate = coordinatorViewingStandard && schedule.standardTemplateId
        ? await StandardScheduleTemplate.findById(schedule.standardTemplateId).select('studyGroupNumber').lean()
        : null;

    return {
        schedule: {
            id: String(schedule._id),
            studentId: String(student._id),
            studentNumber: student.studentNumber,
            termId: String(schedule.academicTermId),
            academicYear: term.academicYear,
            season: term.season,
            scheduleType: schedule.scheduleType,
            ...(coordinatorViewingStandard && { studyGroupNumber: standardTemplate?.studyGroupNumber ?? null }),
            state: schedule.state,
            version: schedule.version,
            daysOff: findDaysOff(assignments),
            courses: assignments,
        },
    };
}

export async function readEligibleSwapGroups({ actor, currentStudentId, studentId, termId }) {
    await requireTerm(termId);
    if (actor !== 'normal_student') throw featureError(403, 'FORBIDDEN', 'Only Normal Students can view eligible swap groups.');
    assertOwnStudent(actor, studentId, currentStudentId);

    const student = await requireStudent(studentId);
    if (student.studentType !== 'NORMAL') throw featureError(403, 'FORBIDDEN', 'A Normal Student account is required.');

    const schedule = await findSchedule(studentId, termId);
    if (!schedule || schedule.scheduleType !== 'STANDARD' || schedule.state !== 'PROCESSED' || !schedule.standardTemplateId) {
        throw featureError(409, 'PROCESSED_STANDARD_SCHEDULE_REQUIRED', 'A processed standard schedule is required to find swap groups.');
    }

    const currentTemplate = await StandardScheduleTemplate.findOne({
        _id: schedule.standardTemplateId,
        academicTermId: termId,
        publicationStatus: 'PUBLISHED',
    }).select('_id studyGroupNumber').lean();
    if (!currentTemplate) throw featureError(409, 'SCHEDULE_DATA_INCONSISTENT', 'The assigned published schedule template is unavailable.');

    const currentAssignments = schedule.courseAssignments;
    const currentOfferings = await CourseOffering.find({
        _id: { $in: currentAssignments.map((item) => item.courseOfferingId?._id).filter(Boolean) },
        academicTermId: termId,
        isPublished: true,
    }).populate({ path: 'courseId', select: '_id courseCode name creditHours' }).lean();
    if (currentOfferings.length !== currentAssignments.length) {
        throw featureError(409, 'SCHEDULE_DATA_INCONSISTENT', 'The processed schedule has an unavailable course offering.');
    }
    const currentCodes = currentOfferings.map((offering) => offering.courseId?.courseCode).filter(Boolean);
    if (currentCodes.length !== currentOfferings.length || currentCodes.length === 0) {
        throw featureError(409, 'SCHEDULE_DATA_INCONSISTENT', 'The processed schedule has an unresolved course.');
    }

    const templates = await StandardScheduleTemplate.find({
        academicTermId: termId,
        publicationStatus: 'PUBLISHED',
        _id: { $ne: currentTemplate._id },
    }).lean();
    const candidateOfferingIds = [...new Set(templates.flatMap((template) =>
        template.courseAssignments.map((item) => String(item.courseOfferingId))))];
    const candidateOfferings = await CourseOffering.find({
        _id: { $in: candidateOfferingIds },
        academicTermId: termId,
        isPublished: true,
    }).populate({ path: 'courseId', select: '_id courseCode name creditHours' }).lean();
    const offeringById = new Map(candidateOfferings.map((item) => [String(item._id), item]));

    const groups = [];
    for (const template of templates) {
        const assignments = template.courseAssignments.map((item) => ({
            courseOfferingId: offeringById.get(String(item.courseOfferingId)),
            assignedSlotIds: item.assignedSlotIds,
        }));
        if (assignments.some((item) => !item.courseOfferingId || !item.courseOfferingId.courseId)) continue;
        const candidateCodes = assignments.map((item) => item.courseOfferingId.courseId.courseCode);
        if (!sameCourseCodeSet(currentCodes, candidateCodes)) continue;

        try {
            const courses = buildAssignedCourses({ courseAssignments: assignments });
            groups.push({
                templateId: String(template._id),
                major: template.major,
                semester: template.semester,
                studyGroupNumber: template.studyGroupNumber,
                daysOff: findDaysOff(courses),
                courses,
            });
        } catch (error) {
            if (error.code === 'SCHEDULE_DATA_INCONSISTENT') continue;
            throw error;
        }
    }

    return {
        studentId: String(student._id),
        termId: String(termId),
        currentGroupNumber: currentTemplate.studyGroupNumber,
        groups: groups.sort((a, b) => a.studyGroupNumber - b.studyGroupNumber),
    };
}

export async function readStudentPreferences({ actor, currentStudentId, studentId, termId }) {
    const term = await requireTerm(termId);
    const student = await requireStudent(studentId);
    if (actor === 'advising_student') {
        assertOwnStudent(actor, studentId, currentStudentId);
        if (student.studentType !== 'ADVISING') {
            throw featureError(403, 'FORBIDDEN', 'An Advising Student account is required.');
        }
    } else {
        assertAdvisingStaff(actor, student);
    }

    const preferences = await StudentSchedulingPreference.findOne({ studentId, academicTermId: termId })
        .select('-__v')
        .lean();
    const offerings = await CourseOffering.find({ academicTermId: termId, isPublished: true })
        .populate({ path: 'courseId', select: 'courseCode name' })
        .select('_id courseId slots.groupNumber')
        .lean();
    const availableGroups = offerings.flatMap((offering) => {
        const groupNumbers = [...new Set(offering.slots.map((slot) => slot.groupNumber))];
        return groupNumbers.map((groupNumber) => ({
            courseOfferingId: String(offering._id),
            courseCode: offering.courseId?.courseCode ?? null,
            courseName: offering.courseId?.name ?? null,
            groupNumber,
        }));
    }).filter((group) => group.courseCode);
    return {
        studentId: String(student._id),
        termId: String(termId),
        advisingDeadline: term.advisingDeadline,
        availableGroups,
        preferences: preferences ? {
            id: String(preferences._id),
            preferredDays: preferences.preferredDays,
            avoidedDays: preferences.avoidedDays,
            preferredTimeRanges: preferences.preferredTimeRanges,
            avoidedTimeRanges: preferences.avoidedTimeRanges,
            preferredGroups: preferences.preferredGroups,
            desiredDaysOff: preferences.desiredDaysOff,
            priorityOrder: preferences.priorityOrder,
            note: preferences.note,
            submittedAt: preferences.submittedAt,
            updatedAt: preferences.updatedAt,
        } : null,
    };
}

export async function updateStudentPreferences({ actor, currentStudentId, studentId, input }) {
    assertOwnStudent(actor, studentId, currentStudentId);
    const student = await requireStudent(studentId);
    if (actor !== 'advising_student' || student.studentType !== 'ADVISING') {
        throw featureError(403, 'FORBIDDEN', 'Only an Advising Student may update their own scheduling preferences.');
    }

    const term = await requireTerm(input.termId);
    if (!isAdvisingDeadlineOpen(new Date(), term.advisingDeadline)) {
        throw featureError(409, 'PREFERENCES_CLOSED', 'The advising deadline has passed, so these preferences can no longer be changed.');
    }

    const updates = { ...input };
    delete updates.termId;
    if (updates.preferredGroups?.length) {
        const offeringIds = [...new Set(updates.preferredGroups.map((group) => group.courseOfferingId))];
        const validOfferings = await CourseOffering.find({
            academicTermId: input.termId,
            isPublished: true,
            _id: { $in: offeringIds },
        }).select('_id slots.groupNumber').lean();
        const availablePairs = new Set(validOfferings.flatMap((offering) =>
            offering.slots.map((slot) => `${offering._id}:${slot.groupNumber}`)));
        if (updates.preferredGroups.some((group) =>
            !availablePairs.has(`${group.courseOfferingId}:${group.groupNumber}`))) {
            throw featureError(400, 'INVALID_PREFERRED_GROUP', 'One or more preferred groups are not available in this term.');
        }
    }

    try {
        const preferences = await StudentSchedulingPreference.findOneAndUpdate(
            { studentId, academicTermId: input.termId },
            {
                $set: updates,
                $setOnInsert: { submittedAt: new Date() },
            },
            { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
        ).lean();
        return {
            studentId: String(studentId),
            termId: String(input.termId),
            preferences: {
                id: String(preferences._id),
                preferredDays: preferences.preferredDays,
                avoidedDays: preferences.avoidedDays,
                preferredTimeRanges: preferences.preferredTimeRanges,
                avoidedTimeRanges: preferences.avoidedTimeRanges,
                preferredGroups: preferences.preferredGroups,
                desiredDaysOff: preferences.desiredDaysOff,
                priorityOrder: preferences.priorityOrder,
                note: preferences.note,
                submittedAt: preferences.submittedAt,
                updatedAt: preferences.updatedAt,
            },
        };
    } catch (error) {
        if (error.code === 11000) {
            throw featureError(409, 'PREFERENCE_UPDATE_CONFLICT', 'The preferences changed at the same time. Reload and try again.');
        }
        throw error;
    }
}

export async function readMandatoryCourseCandidates({
    actor,
    userId,
    studentId,
    termId,
}) {
    await requireTerm(termId);

    const student = await requireStudent(studentId);
    if (actor !== 'coordinator') assertAdvisingStaff(actor, student);

    const canManageMandatoryCourses = student.studentType === 'ADVISING' && (
        actor === 'coordinator' ||
        (actor === 'advisor' && Boolean(userId) && String(student.assignedAdvisorId) === String(userId))
    );

    const removals = await MandatoryCourseRemovalRequest.find({
        studentId,
        academicTermId: termId,
        status: 'APPROVED',
    })
        .select('courseId')
        .lean();

        // Find removal requests that are still waiting for Coordinator approval.
const pendingRemovals = await MandatoryCourseRemovalRequest.find({
  studentId,
  academicTermId: termId,
  status: 'PENDING',
})
  .select('courseId')
  .lean();

const pendingRemovalCourseIds = new Set(
  pendingRemovals.map((request) => String(request.courseId))
);

    const approvedRemovalCourseIds = removals.map(
        (request) => request.courseId,
    );

    const courseRecords = student.courseRecords ?? [];
    const candidateCourseIds = [
        ...new Set(
            courseRecords
                .filter((record) =>
                    ['failed', 'unattended'].includes(
                        record.status?.toLowerCase(),
                    ),
                )
                .map((record) => String(record.courseId)),
        ),
    ];

    const courses = await Course.find({
        _id: { $in: candidateCourseIds },
    })
        .select('_id courseCode name creditHours')
        .lean();

    const coursesById = new Map(
        courses.map((course) => [String(course._id), course]),
    );

    const candidates = toMandatoryCandidates(
  courseRecords,
  coursesById,
  approvedRemovalCourseIds
);

const offerings = await CourseOffering.find({
  academicTermId: termId,
  isPublished: true,
  courseId: {
    $in: candidates.map((course) => course.courseId),
  },
})
  .select("_id courseId")
  .lean();

const schedule = await Schedule.findOne({
  studentId,
  academicTermId: termId,
  scheduleType: "ADVISING",
})
  .select("state courseAssignments")
  .lean();

const selectedOfferingIds = new Set(
  (schedule?.courseAssignments ?? []).map(
    (assignment) => String(assignment.courseOfferingId)
  )
);

const selectedOfferings = await CourseOffering.find({
  _id: { $in: [...selectedOfferingIds] },
})
  .select("courseId")
  .lean();

const selectedCourseIds = new Set(
  selectedOfferings.map((offering) => String(offering.courseId))
);

return {
  studentId: String(student._id),
  termId: String(termId),
  canManageMandatoryCourses,
  draftEditable: student.studentType === 'ADVISING' && schedule?.state === 'DRAFT',

  courses: candidates.map((course) => ({
    ...course,

    offerings: offerings
      .filter(
        (offering) =>
          String(offering.courseId) === String(course.courseId)
      )
      .map((offering) => ({
        offeringId: String(offering._id),
      })),

    selected: selectedCourseIds.has(String(course.courseId)),

    // NEW: Tell the frontend whether a removal request is pending.
    removalRequestPending: pendingRemovalCourseIds.has(
      String(course.courseId)
    ),
  })),
};
}

export async function createInAppNotification({
    recipientUserId, type, message, relatedEntityType, relatedEntityId, dedupeKey, session,
}) {
    if (!recipientUserId || !type || !message || !dedupeKey) {
        throw featureError(400, 'INVALID_NOTIFICATION', 'Recipient, type, message, and event key are required.');
    }
    return Notification.findOneAndUpdate(
        { recipientUserId, channel: 'IN_APP', dedupeKey },
        { $setOnInsert: {
            recipientUserId, type, message, relatedEntityType, relatedEntityId, dedupeKey,
            channel: 'IN_APP', deliveryStatus: 'sent', sentAt: new Date(),
            isRead: false, readAt: null,
        } },
        { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true, session },
    );
}

export const createStudentInAppNotification = createInAppNotification;

export async function listInAppNotifications({ userId, page, pageSize, isRead }) {
    const filter = { recipientUserId: userId, channel: 'IN_APP', ...(typeof isRead === 'boolean' && { isRead }) };
    const [notifications, total] = await Promise.all([
        Notification.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
        Notification.countDocuments(filter),
    ]);

    return {
        data: notifications.map((notification) => ({
            id: String(notification._id),
            type: notification.type,
            message: notification.message,
            relatedEntityType: notification.relatedEntityType ?? null,
            relatedEntityId: notification.relatedEntityId ? String(notification.relatedEntityId) : null,
            isRead: notification.isRead,
            readAt: notification.readAt ?? null,
            createdAt: notification.createdAt,
        })),
        meta: {
            page,
            pageSize,
            total,
            totalPages: Math.ceil(total / pageSize),
        },
    };
}

export async function markInAppNotificationRead({ userId, notificationId }) {
    const now = new Date();
    const updated = await Notification.findOneAndUpdate(
        { _id: notificationId, recipientUserId: userId, channel: 'IN_APP', isRead: false },
        { $set: { isRead: true, readAt: now } },
        { new: true, runValidators: true },
    ).lean();

    const notification = updated ?? await Notification.findOne({
        _id: notificationId,
        recipientUserId: userId,
        channel: 'IN_APP',
    }).lean();
    if (!notification) throw featureError(404, 'NOTIFICATION_NOT_FOUND', 'No in-app notification was found.');

    return {
        id: String(notification._id),
        isRead: notification.isRead,
        readAt: notification.readAt ?? null,
    };
}

export { featureError };