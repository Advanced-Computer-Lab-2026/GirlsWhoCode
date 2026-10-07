import mongoose from 'mongoose';
import { User } from '../models/User.js';

export async function isAuthenticated(req, res, next) {
    try {
        const id = req.session?.userId;
        if (!id) {
            return res.status(401).json({
                error: {
                    code: 'UNAUTHENTICATED',
                    message: 'Please sign in to access this resource.',
                },
            });
        }

        const user = mongoose.isObjectIdOrHexString(id)
            ? await User.findById(id).select('_id fullName gucEmail role accountStatus').lean()
            : null;

        if (!user || user.accountStatus !== 'ACTIVE') {
            return res.status(401).json({
                error: {
                    code: 'UNAUTHENTICATED',
                    message: 'Please sign in with an active account.',
                },
            });
        }

        req.user = user;
        next();
    } catch (error) {
        next(error);
    }
}
