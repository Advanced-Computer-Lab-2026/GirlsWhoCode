import test from 'node:test';
import assert from 'node:assert/strict';
import { mock } from 'node:test';
import express from 'express';
import { User } from '../src/models/User.js';
import { ScheduleActivityHistory } from '../src/models/ScheduleActivityHistory.js';
import historyRouter from '../src/routes/scheduleActivityHistoryRoutes.js';
import { recordScheduleActivity } from '../src/services/schedule-activity-history/recordScheduleActivity.js';

const id = '507f1f77bcf86cd799439011';
const schedule = { _id: '507f1f77bcf86cd799439012', studentId: id,
  scheduleType: 'ADVISING', version: 1 };
const advisor = { _id: id, fullName: 'Test Advisor', gucEmail: 'advisor@guc.edu.eg',
  role: 'ADVISOR', accountStatus: 'ACTIVE', advisorMembership: { isActive: true } };

test('Req 123 recorder permits authenticated Advisor identity and forwards session, version and reason', async t => {
  const session = { id: 'transaction' };
  t.mock.method(ScheduleActivityHistory, 'create', async (entries, options) => {
    assert.equal(options.session, session);
    assert.equal(entries.length, 1);
    assert.equal(entries[0].scheduleVersion, 1);
    assert.equal(entries[0].staffRole, 'ADVISOR');
    assert.equal(entries[0].reopeningReason, 'Fix timetable');
    return entries;
  });
  const result = await recordScheduleActivity({ studentId: id, schedule, action: 'REOPENED',
    staff: advisor, reopeningReason: ' Fix timetable ', session });
  assert.equal(result.action, 'REOPENED');
});

async function getAs(role, path) {
  const app = express();
  app.use((req, _res, next) => { req.session = { userId: id }; next(); });
  app.use('/api/schedule-activity-history', historyRouter);
  const server = app.listen(0);
  try {
    await new Promise(resolve => server.listening ? resolve() : server.once('listening', resolve));
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/schedule-activity-history${path}`);
    return response.status;
  } finally { await new Promise(resolve => server.close(resolve)); }
}

test('Req 123 history reads still reject Advisors on both endpoints', async t => {
  t.mock.method(User, 'findById', () => ({ select: () => ({ lean: async () => advisor }) }));
  assert.equal(await getAs('ADVISOR', '/'), 403);
  assert.equal(await getAs('ADVISOR', `/${id}/schedule-activity-history`), 403);
});
