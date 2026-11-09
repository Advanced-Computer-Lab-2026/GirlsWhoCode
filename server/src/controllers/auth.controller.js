import bcrypt from 'bcrypt';
import { req91MockIdentity } from '../services/req91MockIdentityPolicy.js';
import { findUserByEmail } from '../services/auth.service.js';
import { Student } from '../models/Student.js';

export const login = async (req, res, next) => {
    try {
        const { email, password } = req.validated.body;
        const normalizedEmail = email.trim().toLowerCase();
        const user = await findUserByEmail(email);

        if (!user) {
            return res.status(401).json({
                error: {
                    code: 'INVALID_CREDENTIALS',
                    message: 'Invalid email or password.',
                },
            });
        }

        // Explicit domain enforcement during login
        const fictionalLocalIdentity = req91MockIdentity(normalizedEmail, user.role);
        if (!fictionalLocalIdentity && user.role === 'STUDENT') {
            if (!normalizedEmail.endsWith('@student.guc.edu.eg')) {
                return res.status(401).json({
                    error: {
                        code: 'INVALID_DOMAIN',
                        message: 'Student emails must end with @student.guc.edu.eg',
                    },
                });
            }
        } else if (!fictionalLocalIdentity) {
            if (!normalizedEmail.endsWith('@guc.edu.eg')) {
                return res.status(401).json({
                    error: {
                        code: 'INVALID_DOMAIN',
                        message: 'Staff emails must end with @guc.edu.eg',
                    },
                });
            }
        }

        if (user.accountStatus !== 'ACTIVE') {
            return res.status(403).json({
                error: {
                    code: 'ACCOUNT_INACTIVE',
                    message: 'Your account is inactive. Please contact administration.',
                },
            });
        }

        const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
        if (!isPasswordValid) {
            return res.status(401).json({
                error: {
                    code: 'INVALID_CREDENTIALS',
                    message: 'Invalid email or password.',
                },
            });
        }

        let resolvedRole = user.role;
        if (user.role === 'STUDENT') {
            const student = await Student.findOne({ userId: user._id });
            if (student) {
                resolvedRole = student.studentType === 'ADVISING' ? 'ADVISING_STUDENT' : 'NORMAL_STUDENT';
            } else {
                resolvedRole = 'NORMAL_STUDENT';
            }
        }

        await new Promise((resolve, reject) => req.session.regenerate((error) => error ? reject(error) : resolve()));
        req.session.userId = String(user._id);
        await new Promise((resolve, reject) => req.session.save((error) => error ? reject(error) : resolve()));

        res.set('Cache-Control', 'no-store');
        return res.json({
            data: {
                message: 'Login successful',
                role: resolvedRole,
            },
        });
    } catch (error) {
        next(error);
    }
};

export const logout = (req, res, next) => {
    try {
        if (req.session) {
            req.session.destroy((err) => {
                if (err) {
                    return next(err);
                }
                res.clearCookie('connect.sid', { path: '/', httpOnly: true, secure: process.env.NODE_ENV === 'production' });
                return res.json({
                    data: {
                        message: 'Logout successful',
                    },
                });
            });
        } else {
            return res.status(400).json({
                error: {
                    code: 'NO_SESSION',
                    message: 'No active session found.',
                },
            });
        }
    } catch (error) {
        next(error);
    }
};
