import { User } from '../models/User.js';
import { PasswordResetOTP } from '../models/PasswordResetOTP.js';
import bcrypt from 'bcrypt';

export const findUserByEmail = async (email) => {
    const normalizedEmail = email.trim().toLowerCase();
    return await User.findOne({ normalizedEmail });
};

export const createPasswordResetOTP = async (userId, otp) => {
    // Invalidate all existing unused OTPs for this user to ensure only the latest is valid
    await PasswordResetOTP.updateMany(
        { userId, usedAt: null },
        { usedAt: new Date() }
    );

    const otpHash = await bcrypt.hash(otp, 10);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    const otpRecord = new PasswordResetOTP({
        userId,
        otpHash,
        expiresAt,
    });

    await otpRecord.save();
    return otpRecord;
};

export const verifyPasswordResetOTP = async (userId, otp) => {
    const otpRecord = await PasswordResetOTP.findOne({
        userId,
        usedAt: null,
        expiresAt: { $gt: new Date() },
    }).sort({ createdAt: -1 });

    if (!otpRecord) return null;

    const isValid = await bcrypt.compare(otp, otpRecord.otpHash);
    if (!isValid) return null;

    return otpRecord;
};

export const updateUserPassword = async (userId, newPassword) => {
    const passwordHash = await bcrypt.hash(newPassword, 10);
    await User.findByIdAndUpdate(userId, { passwordHash });
};
