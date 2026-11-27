import 'dotenv/config';
import { verifyEmailConnection, sendTestEmail } from '../services/mailer.service.js';

try {
  await verifyEmailConnection();
  await sendTestEmail();
} catch (error) {
  console.error('[email] Test failed:', error.code || 'Check email configuration and server logs');
  process.exitCode = 1;
}
