// A redirect must never silently turn a live batch into a test batch.
export function probationWarningConfig(env = process.env) {
  const enabled = env.PROBATION_WARNINGS_ENABLED?.trim().toLowerCase();
  if (enabled === 'false' || env.NODE_ENV === 'test') return { reason: 'disabled' };
  if (enabled && enabled !== 'true') return { reason: 'invalid PROBATION_WARNINGS_ENABLED' };
  const recipient = env.EMAIL_TEST_RECIPIENT?.trim();
  const studentNumber = env.PROBATION_WARNING_TEST_STUDENT?.trim();
  const dual = env.PROBATION_WARNING_DUAL_TEST?.trim().toLowerCase();
  if (dual && dual !== 'true' && dual !== 'false') return { reason: 'invalid PROBATION_WARNING_DUAL_TEST' };
  if (dual === 'true') {
    if (env.NODE_ENV === 'production' || !recipient || studentNumber || !env.PROBATION_WARNING_EVAL_DB?.trim()) return { reason: 'dual test requires non-production, recipient, evaluation database and no student scope' };
    return { mode: 'dual', database: env.PROBATION_WARNING_EVAL_DB.trim(), recipient };
  }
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

export function probationWarningDeliveries(config, savedEmail) {
  if (config.mode !== 'dual') return [{ mode: config.mode, route: 'default' }];
  // Each submission has an independent claim; a failed student send cannot suppress the copy.
  if (savedEmail.trim().toLowerCase() === config.recipient.toLowerCase()) return [{ mode: 'test', route: 'test' }];
  return [{ mode: 'evaluation-student', route: 'saved' }, { mode: 'test', route: 'test' }];
}
export const evaluationWarningFilter = { mode: { $in: ['test', 'evaluation-student'] }, status: { $in: ['sent', 'failed', 'retry'] } };
