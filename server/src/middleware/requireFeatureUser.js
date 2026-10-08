import mongoose from 'mongoose';
import { Student } from '../models/Student.js';
import { User } from '../models/User.js';

// Feature routes resolve identity from the existing server-side session and
// reload the account from MongoDB. Never trust the cached session role.
export async function requireFeatureUser(req, res, next) {
    try {
        res.set('Cache-Control', 'no-store');
        const sessionUserId = req.session?.userId;
        const user = mongoose.isObjectIdOrHexString(sessionUserId)
            ? await User.findById(sessionUserId)
                .select('_id fullName gucEmail role accountStatus advisorMembership')
                .lean()
            : null;

        if (!user || user.accountStatus !== 'ACTIVE') {
            return res.status(401).json({
                error: { code: 'UNAUTHENTICATED', message: 'Please sign in with an active account.' },
            });
        }

        let actor;
        let student = null;
        if (user.role === 'STUDENT') {
            student = await Student.findOne({ userId: user._id })
                .select('_id studentType studentNumber')
                .lean();
            if (!student) {
                return res.status(403).json({
                    error: { code: 'STUDENT_PROFILE_REQUIRED', message: 'An active student profile is required.' },
                });
            }
            actor = student.studentType === 'NORMAL' ? 'normal_student' : 'advising_student';
        } else if (user.role === 'ADVISOR') {
            if (user.advisorMembership?.isActive !== true) {
                return res.status(403).json({
                    error: { code: 'ADVISING_MEMBERSHIP_INACTIVE', message: 'Active advising membership is required.' },
                });
            }
            actor = 'advisor';
        } else if (user.role === 'COORDINATOR') {
            actor = 'coordinator';
        } else if (user.role === 'ADMINISTRATOR') {
            actor = 'administrator';
        }

        if (!actor) {
            return res.status(403).json({
                error: { code: 'FORBIDDEN', message: 'This account cannot access the scheduling system.' },
            });
        }

        req.user = {
            id: String(user._id),
            fullName: user.fullName,
            gucEmail: user.gucEmail,
            actor,
            studentId: student ? String(student._id) : null,
            studentType: student?.studentType ?? null,
            studentNumber: student?.studentNumber ?? null,
        };
        next();
    } catch (error) {
        next(error);
    }
}

export function requireFeatureActors(...allowedActors) {
    return (req, res, next) => {
        if (!allowedActors.includes(req.user?.actor)) {
            return res.status(403).json({
                error: { code: 'FORBIDDEN', message: 'You cannot access this resource.' },
            });
        }
        next();
    };
}
