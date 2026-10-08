import nodemailer from 'nodemailer';

const createTransport = () => {
    if (process.env.EMAIL_SERVICE && process.env.EMAIL_USER && process.env.EMAIL_PASS) {
        return nodemailer.createTransport({
            service: process.env.EMAIL_SERVICE,
            auth: {
                user: process.env.EMAIL_USER,
                pass: process.env.EMAIL_PASS,
            },
        });
    }

    if (process.env.EMAIL_HOST && process.env.EMAIL_USER && process.env.EMAIL_PASS) {
        return nodemailer.createTransport({
            host: process.env.EMAIL_HOST,
            port: parseInt(process.env.EMAIL_PORT || '587'),
            secure: process.env.EMAIL_PORT === '465',
            auth: {
                user: process.env.EMAIL_USER,
                pass: process.env.EMAIL_PASS,
            },
        });
    }

    return null;
};

export const sendPasswordResetOTP = async (email, otp) => {
    console.log('\n======================================================');
    console.log(`[PASSWORD RESET OTP] Target: ${email}`);
    console.log(`[PASSWORD RESET OTP] 6-Digit Code: ${otp}`);
    console.log('======================================================\n');

    const transport = createTransport();
    if (!transport) {
        console.warn('[MAILER] EMAIL_HOST/EMAIL_USER not configured. OTP printed above.');
        return { devMode: true, otp };
    }

    const mailOptions = {
        from: `"GUC ACL Support" <${process.env.EMAIL_USER}>`,
        to: email,
        subject: 'Password Reset Code',
        text: `Your password reset code is: ${otp}. This code expires in 15 minutes.`,
        html: `<p>Your password reset code is: <strong>${otp}</strong>.</p><p>This code expires in 15 minutes.</p>`,
    };

    try {
        return await transport.sendMail(mailOptions);
    } catch (err) {
        console.error('[MAILER ERROR] Could not deliver email:', err.message);
        if (process.env.NODE_ENV === 'production') {
            throw err;
        }
        return { devMode: true, error: err.message, otp };
    }
};

export const sendAdvisorAddedEmail = async (advisor) => {
  return transport.sendMail({
    from: `"GUC ACL Support" <${process.env.EMAIL_USER}>`,
    to: advisor.gucEmail,
    subject: 'Added to GUC Advising System',
    text: `Dear ${advisor.fullName},

You have been added to the GUC advising system.

GUC ACL Support`,
  });
};

export const sendAdvisorRemovedEmail = async (advisor) => {
  return transport.sendMail({
    from: `"GUC ACL Support" <${process.env.EMAIL_USER}>`,
    to: advisor.gucEmail,
    subject: 'Removed from GUC Advising System',
    text: `Dear ${advisor.fullName},

You have been removed from the GUC advising system.

GUC ACL Support`,
  });
};