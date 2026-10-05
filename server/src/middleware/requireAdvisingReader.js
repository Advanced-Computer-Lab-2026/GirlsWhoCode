import mongoose from 'mongoose';
import { User } from '../models/User.js';

export function advisingReadDenial(user) {
    if (!user || user.accountStatus !== 'ACTIVE') return [401, 'UNAUTHENTICATED', 'Please sign in with an active account.'];
    if (user.role !== 'ADVISOR') return [403, 'FORBIDDEN', 'Advisor access is required.'];
    if (user.advisorMembership?.isActive !== true) return [403, 'ADVISING_MEMBERSHIP_INACTIVE', 'Active advising membership is required.'];
    return null;
}

// Only directory reads use this policy. Never trust the cached session role.
export async function requireAdvisingReader(req, res, next) {
    try {
        res.set('Cache-Control', 'no-store');
        const id = req.session?.userId;
        const user = mongoose.isObjectIdOrHexString(id)
            ? await User.findById(id).select('_id fullName gucEmail role accountStatus advisorMembership').lean()
            : null;
        const denial = advisingReadDenial(user);
        if (denial) return res.status(denial[0]).json({ error: { code: denial[1], message: denial[2] } });
        req.user = { id: String(user._id), fullName: user.fullName, gucEmail: user.gucEmail, actor: 'advisor', advisorMembershipActive: true };
        next();
    } catch (error) { next(error); }
}
