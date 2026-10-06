import { z } from 'zod';

export const loginSchema = z.object({
    body: z.object({
        email: z.string().email('Invalid email format.'),
        password: z.string().min(1, 'Password is required.'),
    }),
});

export const forgotPasswordSchema = z.object({
    body: z.object({
        email: z.string().email('Invalid email format.'),
    }),
});

export const resetPasswordSchema = z.object({
    body: z.object({
        email: z.string().email('Invalid email format.'),
        otp: z.string().length(6, 'OTP must be exactly 6 digits.'),
        password: z.string().min(6, 'Password must be at least 6 characters long.'),
    }),
});
