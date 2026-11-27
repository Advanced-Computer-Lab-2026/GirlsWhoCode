import nodemailer from 'nodemailer';

const port = Number(process.env.EMAIL_PORT || '587');
const transport = nodemailer.createTransport({
  host: process.env.EMAIL_HOST,
  port,
  secure: port === 465,
  requireTLS: port !== 465,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
  connectionTimeout: 15000,
  greetingTimeout: 15000,
  socketTimeout: 30000,
});

export function createMailer({ transport, env = process.env, logger = console }) {
  function testRecipient() {
    const recipient = env.EMAIL_TEST_RECIPIENT?.trim();
    if (recipient && env.NODE_ENV === 'production') {
      throw new Error('EMAIL_TEST_RECIPIENT must be unset in production');
    }
    return recipient;
  }

  function reportFailure(operation, error) {
    logger.error(`[email] ${operation} FAILED`, {
      code: error.code || 'EMAIL_ERROR',
      responseCode: error.responseCode,
    });
  }

  async function verifyEmailConnection() {
    try {
      testRecipient();
      await transport.verify();
      logger.info('[email] SMTP connection and authentication OK');
    } catch (error) {
      reportFailure('SMTP verification', error);
      throw error;
    }
  }

  async function send({ to, subject, text, html, route = 'default' }) {
    try {
      const configured = testRecipient();
      if (route === 'test' && !configured) throw new Error('Test recipient required');
      const override = route === 'saved' ? undefined : configured;
      const recipient = override || to;
      logger.info('[email] Sending', { subject, testRedirect: Boolean(override) });
      const info = await transport.sendMail({
        from: `"GUC ACL Support" <${env.EMAIL_USER}>`,
        to: recipient,
        subject,
        text,
        ...(html ? { html } : {}),
      });
      if (!info.accepted?.length || info.rejected?.length) {
        throw Object.assign(new Error('SMTP did not accept all recipients'), { code: 'EMAIL_NOT_ACCEPTED' });
      }
      logger.info('[email] SMTP ACCEPTED (inbox delivery not confirmed)', {
        subject,
        testRedirect: Boolean(override),
        messageId: info.messageId,
        acceptedCount: info.accepted.length,
      });
      return info;
    } catch (error) {
      reportFailure(subject, error);
      throw error;
    }
  }

  return {
    verifyEmailConnection,
    sendPasswordResetOTP: (email, otp) => send({
      to: email,
      subject: 'Password Reset Code',
      text: `Your password reset code is: ${otp}. This code expires in 15 minutes.`,
      html: `<p>Your password reset code is: <strong>${otp}</strong>.</p><p>This code expires in 15 minutes.</p>`,
    }),
    sendAdvisorAddedEmail: (advisor) => send({
      to: advisor.gucEmail,
      subject: 'Added to GUC Advising System',
      text: `Dear ${advisor.fullName},\n\nYou have been added to the GUC advising system.\n\nGUC ACL Support`,
    }),
    sendAdvisorRemovedEmail: (advisor) => send({
      to: advisor.gucEmail,
      subject: 'Removed from GUC Advising System',
      text: `Dear ${advisor.fullName},\n\nYou have been removed from the GUC advising system.\n\nGUC ACL Support`,
    }),
    sendProbationWarningEmail: (student, route = 'default') => send({
      route,
      to: student.gucEmail,
      subject: 'Academic Probation Warning',
      text: `Dear ${student.fullName},\n\nYou have remained on academic probation for two consecutive semesters. If you do not leave probation in the following semester, you may be exposed to termination from the university. Please contact your academic advisor for guidance.\n\nGUC ACL Support`,
    }),
    sendTestEmail: () => {
      const recipient = testRecipient();
      if (env.NODE_ENV === 'production' || !recipient) {
        throw new Error('Test email requires EMAIL_TEST_RECIPIENT in a non-production environment');
      }
      return send({ to: recipient, subject: 'ACL email service test', text: 'This is a test of the ACL email service. No account was changed.' });
    },
  };
}

export const {
  verifyEmailConnection,
  sendPasswordResetOTP,
  sendAdvisorAddedEmail,
  sendAdvisorRemovedEmail,
  sendTestEmail,
  sendProbationWarningEmail,
} = createMailer({ transport });
