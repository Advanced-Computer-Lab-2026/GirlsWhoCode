import mongoose from 'mongoose';

const passwordResetOTPSchema = new mongoose.Schema({
    userId: {type: mongoose.Schema.Types.ObjectId,ref: 'User',required: true,},
    otpHash: {type: String,required: true,},
    expiresAt: {type: Date,required: true,},
    usedAt: {type: Date,default: null,},
},
{
    timestamps: {
    createdAt: true,
    updatedAt: false,
    },
}
);

// Automatically delete expired OTP records once expiresAt has passed.
passwordResetOTPSchema.index(
    { expiresAt: 1 },
    { expireAfterSeconds: 0 }
);

const PasswordResetOTP = mongoose.model('PasswordResetOTP',passwordResetOTPSchema);

export { PasswordResetOTP };