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

export const sendAdvisorAddedEmail = async (advisor) => {
  return transport.sendMail({
    from: `"GUC ACL Support" <${process.env.EMAIL_USER}>`,
    to: process.env.EMAIL_TEST_RECIPIENT || advisor.gucEmail,
    subject: 'Added to GUC Advising System',
    text: `Dear ${advisor.fullName},

You have been added to the GUC advising system.

GUC ACL Support`,
  });
};

export const sendAdvisorRemovedEmail = async (advisor) => {
  return transport.sendMail({
    from: `"GUC ACL Support" <${process.env.EMAIL_USER}>`,
    to: process.env.EMAIL_TEST_RECIPIENT || advisor.gucEmail,
    subject: 'Removed from GUC Advising System',
    text: `Dear ${advisor.fullName},

You have been removed from the GUC advising system.

GUC ACL Support`,
  });
};

export const sendProbationWarningEmail = async (
  email,
  { mailTransport = transport, fromEmail = process.env.EMAIL_USER } = {},
) => {
  if (typeof email !== 'string' || !email.trim() || typeof fromEmail !== 'string' || !fromEmail.trim()) {
    throw Object.assign(new Error('A student email and configured sender are required.'), {
      code: 'EMAIL_PROVIDER_NOT_CONFIGURED',
    });
  }

  const text = 'You have been on probation for two consecutive academic semesters. If you do not leave probation in the following semester, you may be exposed to termination from the university.';
  return mailTransport.sendMail({
    from: `"GUC ACL Support" <${fromEmail.trim()}>`,
    to: email.trim(),
    subject: 'Academic Probation Warning',
    text,
    html: `<p>${text}</p>`,
  });
};
