import { Student } from '../../models/Student.js';
import { User } from '../../models/User.js';
import { createInAppNotification } from '../../services/studentFeatureService.js';

// Recipients are derived from persisted TeamUp records, never request payloads.
export async function notifyTeamUp(studentIds, type, message, projectId, key, session) {
    const students = await Student.find({ _id: { $in: studentIds }, studentType: { $in: ['NORMAL', 'ADVISING'] } })
        .select('userId').session(session).lean();
    const users = await User.find({ _id: { $in: students.map(s => s.userId) }, role: 'STUDENT', accountStatus: 'ACTIVE' })
        .select('_id').session(session).lean();
    for (const user of users) {
        await createInAppNotification({ recipientUserId: user._id, type: `TEAMUP_${type}`, message,
            relatedEntityType: 'TeamUpProject', relatedEntityId: projectId, dedupeKey: `teamup:${key}`, session });
    }
}

export const meetingTime = date => new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Cairo', dateStyle: 'medium', timeStyle: 'short',
}).format(new Date(date)) + ' Cairo time';
