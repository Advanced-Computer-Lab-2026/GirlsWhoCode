import { Student } from '../../models/Student.js';
import { User } from '../../models/User.js';

// Call after requireFeatureUser, on every conversation operation.
export async function canAccessConversation(actor, conversation) {
    if (!actor || !conversation || !['advisor', 'advising_student'].includes(actor.actor)) return false;
    const student = await Student.findOne({ _id: conversation.studentId, studentType: 'ADVISING', enrollmentStatus: 'active', assignedAdvisorId: conversation.advisorId }).select('userId assignedAdvisorId').lean();
    if (!student) return false;
    const advisor = await User.findOne({ _id: student.assignedAdvisorId, role: 'ADVISOR', accountStatus: 'ACTIVE', 'advisorMembership.isActive': true }).select('_id').lean();
    if (!advisor) return false;
    return actor.actor === 'advisor' ? String(advisor._id) === actor.id : String(student.userId) === actor.id && String(student._id) === actor.studentId;
}
