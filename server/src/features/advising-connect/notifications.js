import { Student } from '../../models/Student.js';
import { User } from '../../models/User.js';
import { createInAppNotification } from '../../services/studentFeatureService.js';

// Resolve both participants again at delivery time, including background jobs.
export async function notificationParticipants(c, session) {
    if (!c) return null;
    const student = await Student.findOne({_id:c.studentId, studentType:'ADVISING', enrollmentStatus:'active', assignedAdvisorId:c.advisorId}).session(session ?? null).lean();
    if (!student) return null;
    const advisor = await User.findOne({_id:c.advisorId, role:'ADVISOR', accountStatus:'ACTIVE', 'advisorMembership.isActive':true}).session(session ?? null).lean();
    const account = await User.findOne({_id:student.userId, role:'STUDENT', accountStatus:'ACTIVE'}).session(session ?? null).lean();
    return advisor && account ? {advisor:advisor._id, advising_student:account._id} : null;
}
export async function deliverAdvisingNotification(c, recipientUserId, type, message, key, session) {
    return createInAppNotification({recipientUserId,type:'ADVISING_CONNECT_'+type,message,relatedEntityType:'AdvisingConversation',relatedEntityId:c._id,dedupeKey:'advising-connect:'+key,session});
}
const messages = {
    MESSAGE:'sent you a new message.', VOICE:'sent you a voice message.',
    APPOINTMENT_REQUESTED:'requested an advising appointment.', APPOINTMENT_CONFIRMED:'confirmed your advising appointment.',
    APPOINTMENT_DECLINED:'declined your advising appointment request.', APPOINTMENT_CANCELLED:'cancelled your advising appointment.',
    APPOINTMENT_RESCHEDULED:'proposed a new advising appointment time.', TASK:'assigned you a follow-up task.', TASK_COMPLETE:'completed a follow-up task.'
};
export async function notify(c, actor, type, entityId, key, session) {
    if (!['advisor','advising_student'].includes(actor) || !messages[type]) return;
    const participants = await notificationParticipants(c,session);
    if (!participants) return;
    const recipient = participants[actor==='advisor'?'advising_student':'advisor'];
    const sender = actor==='advisor'?'Your Advisor':'Your assigned student';
    return deliverAdvisingNotification(c,recipient,type,`${sender} ${messages[type]}`,key,session);
}
