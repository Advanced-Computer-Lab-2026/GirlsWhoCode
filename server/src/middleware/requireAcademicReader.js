import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Student } from '../models/Student.js';

export function academicReadDenial(user, ownStudent, targetId) {
    if (!user || user.accountStatus !== 'ACTIVE') return [401, 'UNAUTHENTICATED', 'Please sign in with an active account.'];
    if (user.role === 'COORDINATOR') return null;
    if (user.role === 'ADVISOR' && user.advisorMembership?.isActive === true) return null;
    if (user.role === 'STUDENT' && ownStudent?.studentType === 'ADVISING' && String(ownStudent._id) === targetId) return null;
    return [403, 'FORBIDDEN', 'You cannot access these academic records.'];
}

// This resource policy does not widen the advisor-only directory policy.
export async function requireAcademicReader(req, res, next) {
    try {
        res.set('Cache-Control', 'no-store');
        const id = req.session?.userId;
        const user = mongoose.isObjectIdOrHexString(id)
            ? await User.findById(id).select('_id role accountStatus advisorMembership').lean() : null;
        const ownStudent = user?.accountStatus === 'ACTIVE' && user.role === 'STUDENT'
            ? await Student.findOne({ userId: user._id }).select('_id studentType').lean() : null;
        const requested = req.validated.params.studentId;
        const targetId = requested === 'me' ? String(ownStudent?._id ?? '') : requested;
        const denial = academicReadDenial(user, ownStudent, targetId);
        if (denial) return res.status(denial[0]).json({ error: { code: denial[1], message: denial[2] } });
        if (!targetId) return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'An advising student account is required.' } });
        req.validated.params.studentId = targetId;
        req.academicReaderCanViewNormal = user.role === 'COORDINATOR';
        next();
    } catch (error) { next(error); }
}
