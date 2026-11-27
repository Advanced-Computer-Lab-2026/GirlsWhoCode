// A redirect must never silently turn a live batch into a test batch.
export function probationWarningConfig(env = process.env) {
  const enabled = env.PROBATION_WARNINGS_ENABLED?.trim().toLowerCase();
  if (enabled === 'false' || env.NODE_ENV === 'test') return { reason: 'disabled' };
  if (enabled && enabled !== 'true') return { reason: 'invalid PROBATION_WARNINGS_ENABLED' };
  const recipient = env.EMAIL_TEST_RECIPIENT?.trim();
  const studentNumber = env.PROBATION_WARNING_TEST_STUDENT?.trim();
  if (recipient && env.NODE_ENV === 'production') return { reason: 'remove EMAIL_TEST_RECIPIENT in production' };
  if (recipient && !studentNumber) return { reason: 'test redirect requires PROBATION_WARNING_TEST_STUDENT' };
  if (!recipient && studentNumber) return { reason: 'test student requires EMAIL_TEST_RECIPIENT' };
  return { mode: recipient ? 'test' : 'live', studentNumber };
}

// Retry only failures known to precede message submission. A dropped connection
// during DATA may mean SMTP accepted the message, so never retry it blindly.
export function isSafeProbationRetry(error) {
  return ['EAUTH', 'EDNS', 'ECONNECTION'].includes(error?.code)
    && !error?.command?.toUpperCase().startsWith('DATA')
    || ['MAIL FROM', 'RCPT TO', 'AUTH', 'AUTH PLAIN', 'AUTH LOGIN', 'AUTH XOAUTH2', 'CONN', 'EHLO', 'HELO', 'STARTTLS'].includes(error?.command?.toUpperCase());
}
