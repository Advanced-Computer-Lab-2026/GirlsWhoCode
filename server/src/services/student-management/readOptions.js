import { Student } from '../../models/Student.js';
import { User } from '../../models/User.js';

function toLabel(value) {
    return value
        .toLowerCase()
        .replaceAll('_', ' ')
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export async function readStudentDirectoryOptions() {
    const [majors, semesters, assignedAdvisorIds] =
    await Promise.all([
        Student.distinct('major'),
        Student.distinct('currentSemester'),
        Student.distinct('assignedAdvisorId'),
    ]);

    const blockingSteps = await Student.distinct('blockingStep', {
        blockingStep: { $ne: null },
    });

    const advisors = await User.find({
        $or: [
            {
                role: 'ADVISOR',
                accountStatus: 'ACTIVE',
                'advisorMembership.isActive': true,
            },
            {
                _id: {
                    $in: assignedAdvisorIds.filter(Boolean),
                },
            },
        ],
    })
        .select('_id fullName gucEmail accountStatus advisorMembership')
        .sort({ fullName: 1, _id: 1 })
        .lean();

    return {
        studentTypes: Student.schema
            .path('studentType')
            .enumValues.map((value) => ({
                value,
                label: toLabel(value),
            })),

        majors: majors
            .filter(Boolean)
            .sort()
            .map((value) => ({
                value,
                label: value,
            })),

        semesters: semesters
            .filter((value) => value !== null && value !== undefined)
            .sort((a, b) => a - b)
            .map((value) => ({
                value,
                label: `Semester ${value}`,
            })),

        academicStandings: Student.schema
            .path('academicStanding')
            .enumValues.map((value) => ({
                value,
                label: toLabel(value),
            })),

        workflowStatuses: Student.schema
            .path('workflowStatus')
            .enumValues.map((value) => ({
                value,
                label: toLabel(value),
            })),

        blockingSteps: blockingSteps
            .filter(Boolean)
            .sort()
            .map((value) => ({
                value,
                label: toLabel(value),
            })),

        accountStatuses: User.schema
            .path('accountStatus')
            .enumValues.map((value) => ({
                value: value.toLowerCase(),
                label: toLabel(value),
            })),

        advisors: advisors.map((advisor) => ({
            value: String(advisor._id),
            label: advisor.fullName,
            gucEmail: advisor.gucEmail,
            accountStatus:
                advisor.accountStatus?.toLowerCase() ?? null,
            advisorMembershipActive:
                advisor.advisorMembership?.isActive === true,
        })),
    };
}