import { Router } from 'express';
import { requireFeatureUser, requireFeatureActors } from '../middleware/requireFeatureUser.js';
import { calendarClientOrigin, calendarConnectionStatus, beginCalendarAuthorization, finishCalendarAuthorization,
  syncProcessedCalendar, disconnectCalendar } from '../services/calendarIntegrationService.js';

export const calendarIntegrationRouter = Router();
calendarIntegrationRouter.use(requireFeatureUser, requireFeatureActors('normal_student', 'advising_student'));
calendarIntegrationRouter.get('/status', async (req, res, next) => {
  try { res.json({ data: await calendarConnectionStatus(req.user.studentId) }); } catch (error) { next(error); }
});
calendarIntegrationRouter.get('/google/start', async (req, res, next) => {
  try { res.set('Cache-Control', 'no-store'); res.json({ data: await beginCalendarAuthorization(req) }); }
  catch (error) { next(error); }
});
calendarIntegrationRouter.get('/google/callback', async (req, res, next) => {
  let result = 'connected';
  try { await finishCalendarAuthorization(req); }
  catch (error) {
    // Never put provider responses, authorization codes, or tokens in redirect URLs.
    result = ['OAUTH_STATE_INVALID', 'OAUTH_NOT_COMPLETED', 'OAUTH_REFRESH_TOKEN_MISSING', 'OAUTH_SCOPE_MISSING'].includes(error.code)
      ? error.code : 'CONNECT_FAILED';
  }
  try {
    const redirect = new URL('/student/schedule', calendarClientOrigin());
    redirect.searchParams.set('calendar', result);
    res.redirect(303, redirect.toString());
  } catch (error) { next(error); }
});
calendarIntegrationRouter.post('/sync', async (req, res, next) => {
  try { res.json({ data: await syncProcessedCalendar(req.user.studentId, req.body?.termId) }); }
  catch (error) { next(error); }
});
calendarIntegrationRouter.post('/disconnect', async (req, res, next) => {
  try { res.json({ data: await disconnectCalendar(req.user.studentId) }); }
  catch (error) { next(error); }
});
