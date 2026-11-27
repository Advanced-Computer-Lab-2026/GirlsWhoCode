import test from 'node:test';
import assert from 'node:assert/strict';
import { createMailer } from '../src/services/mailer.service.js';

function setup(env = {}, result = { accepted: ['test@example.com'], rejected: [], messageId: 'test-id' }) {
  const calls = [], logs = [];
  const transport = {
    async verify() { return true; },
    async sendMail(options) { calls.push(options); if (result instanceof Error) throw result; return result; },
  };
  const logger = { info: (...args) => logs.push(args), error: (...args) => logs.push(args) };
  return { mailer: createMailer({ transport, env: { EMAIL_USER: 'sender@example.com', ...env }, logger }), calls, logs };
}

test('all three flows redirect to the test recipient without logging OTP', async () => {
  const { mailer, calls, logs } = setup({ EMAIL_TEST_RECIPIENT: 'test@example.com' });
  const advisor = { gucEmail: 'advisor@example.com', fullName: 'Test Advisor' };
  await mailer.sendPasswordResetOTP('admin@example.com', '123456');
  await mailer.sendAdvisorAddedEmail(advisor);
  await mailer.sendAdvisorRemovedEmail(advisor);
  assert.deepEqual(calls.map(call => call.to), Array(3).fill('test@example.com'));
  assert.match(calls[0].text, /123456/);
  assert.doesNotMatch(JSON.stringify(logs), /123456/);
  assert.match(JSON.stringify(logs), /SMTP ACCEPTED/);
});

test('without override the original address is used', async () => {
  const { mailer, calls } = setup();
  await mailer.sendPasswordResetOTP('admin@example.com', '123456');
  assert.equal(calls[0].to, 'admin@example.com');
});

test('production override fails closed', async () => {
  const { mailer, calls } = setup({ NODE_ENV: 'production', EMAIL_TEST_RECIPIENT: 'test@example.com' });
  await assert.rejects(mailer.sendPasswordResetOTP('admin@example.com', '123456'), /production/);
  assert.equal(calls.length, 0);
});

test('SMTP rejection is not reported as success', async () => {
  const { mailer, logs } = setup({}, { accepted: [], rejected: ['admin@example.com'] });
  await assert.rejects(mailer.sendPasswordResetOTP('admin@example.com', '123456'));
  assert.doesNotMatch(JSON.stringify(logs), /SMTP ACCEPTED/);
  assert.match(JSON.stringify(logs), /FAILED/);
});

test('SMTP errors propagate without logging message contents', async () => {
  const { mailer, logs } = setup({}, Object.assign(new Error('secret'), { code: 'EAUTH' }));
  await assert.rejects(mailer.sendPasswordResetOTP('admin@example.com', '123456'));
  assert.match(JSON.stringify(logs), /EAUTH/);
  assert.doesNotMatch(JSON.stringify(logs), /secret|123456/);
});

test('standalone test verifies and sends without an OTP', async () => {
  const { mailer, calls } = setup({ EMAIL_TEST_RECIPIENT: 'test@example.com' });
  await mailer.verifyEmailConnection();
  await mailer.sendTestEmail();
  assert.equal(calls[0].to, 'test@example.com');
  assert.match(calls[0].subject, /test/);
});

test('probation dual delivery sends saved and test addresses independently', async () => {
  const { mailer, calls } = setup({ EMAIL_TEST_RECIPIENT: 'test@example.com' });
  const student = { gucEmail: 'student@example.com', fullName: 'Test Student' };
  await mailer.sendProbationWarningEmail(student, 'saved');
  await mailer.sendProbationWarningEmail(student, 'test');
  assert.deepEqual(calls.map(c => c.to), ['student@example.com', 'test@example.com']);
});
