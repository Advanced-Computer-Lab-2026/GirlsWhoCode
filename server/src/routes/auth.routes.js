import express from 'express';
import { login, logout } from '../controllers/auth.controller.js';
import { forgotPassword, resetPassword } from '../controllers/password-reset.controller.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { loginSchema, forgotPasswordSchema, resetPasswordSchema } from '../validation/auth.validation.js';
import { isAuthenticated } from '../middleware/isAuthenticated.js';
import { Student } from '../models/Student.js';

import { readProfilePicture } from '../controllers/profile.controller.js';

const router = express.Router();

router.post('/login', validateRequest(loginSchema), login);
router.post('/logout', logout);
router.post('/forgot-password', validateRequest(forgotPasswordSchema), forgotPassword);
router.post('/reset-password', validateRequest(resetPasswordSchema), resetPassword);

router.get('/me', isAuthenticated, async (req, res, next) => {
    try {
        let effectiveRole = req.user.role;

        if (req.user.role === 'STUDENT') {
            const student = await Student.findOne({ userId: req.user._id });
            if (student) {
                effectiveRole = student.studentType === 'ADVISING' ? 'ADVISING_STUDENT' : 'NORMAL_STUDENT';
            } else {
                effectiveRole = 'NORMAL_STUDENT';
            }
        }

        res.json({
            data: {
                user: {
                    fullName: req.user.fullName,
                    gucEmail: req.user.gucEmail,
                    role: effectiveRole,
                    ...await readProfilePicture(req.user, res),
                },
            },
        });
    } catch (error) {
        next(error);
    }
});

export default router;
