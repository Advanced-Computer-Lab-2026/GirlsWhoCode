import { findUserByEmail } from '../services/auth.service.js';
import { createPasswordResetOTP, verifyPasswordResetOTP, updateUserPassword } from '../services/auth.service.js';
import { sendPasswordResetOTP } from '../services/mailer.service.js';
import crypto from 'crypto';

export const forgotPassword = async (req, res, next) => {
    try {
        const { email } = req.validated.body;
        const user = await findUserByEmail(email);

        let devOtp = null;
        if (user) {
            const otp = crypto.randomInt(100000, 999999).toString();
            await createPasswordResetOTP(user._id, otp);
            try {
                const mailRes = await sendPasswordResetOTP(user.gucEmail, otp);
                if (mailRes?.devMode || process.env.NODE_ENV !== 'production') {
                    devOtp = otp;
                }
            } catch (mailError) {
                console.error('[MAILER ERROR]', mailError.message);
                if (process.env.NODE_ENV === 'production') throw mailError;
                devOtp = otp;
            }
        }

        // Generic response to prevent email enumeration
        return res.json({
            data: {
                message: 'If an account exists with this email, a reset code has been sent.',
            },
        });
    } catch (error) {
        next(error);
    }
};

export const resetPassword = async (req, res, next) => {
    try {
        const { email, otp, password } = req.validated.body;
        const user = await findUserByEmail(email);

        if (!user) {
            return res.status(401).json({
                error: {
                    code: 'INVALID_REQUEST',
                    message: 'Invalid or expired code.',
                },
            });
        }

        const otpRecord = await verifyPasswordResetOTP(user._id, otp);

        if (!otpRecord) {
            return res.status(401).json({
                error: {
                    code: 'INVALID_OTP',
                    message: 'Invalid or expired code.',
                },
            });
        }

        await updateUserPassword(user._id, password);

        // Mark OTP as used
        otpRecord.usedAt = new Date();
        await otpRecord.save();

        return res.json({
            data: {
                message: 'Password has been reset successfully. You can now login with your new password.',
            },
        });
    } catch (error) {
        next(error);
    }
};
