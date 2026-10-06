import nodemailer from 'nodemailer';

const transport = nodemailer.createTransport({
    host: process.env.EMAIL_HOST,
    port: parseInt(process.env.EMAIL_PORT || '587'),
    secure: process.env.EMAIL_PORT === '465',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
    },
});

export const sendPasswordResetOTP = async (email, otp) => {
    const mailOptions = {
        from: `"GUC ACL Support" <${process.env.EMAIL_USER}>`,
        to: email,
        subject: 'Password Reset Code',
        text: `Your password reset code is: ${otp}. This code expires in 15 minutes.`,
        html: `<p>Your password reset code is: <strong>${otp}</strong>.</p><p>This code expires in 15 minutes.</p>`,
    };

    return await transport.sendMail(mailOptions);
};
