import express from 'express';
import session from 'express-session';
import helmet from 'helmet';
import mongoose from 'mongoose';
import authRouter from '../routes/auth.routes.js';
import { issueCsrfToken, requireCsrfToken } from '../middleware/csrfProtection.js';
import { requireFeatureUser } from '../middleware/requireFeatureUser.js';
import { errorHandler } from '../middleware/errorHandler.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { StudentInstallment } from '../models/StudentInstallment.js';
import { InstallmentDeferredCharge } from '../models/InstallmentDeferredCharge.js';
import { createExtraHoursPaymentChoiceRouter } from '../routes/extraHoursPaymentChoiceRoutes.js';
import { createExtraHoursDeferralRouter } from '../routes/extraHoursDeferralRoutes.js';
import { createExtraHoursDeferralConfirmationRouter } from '../routes/extraHoursDeferralConfirmationRoutes.js';
import { createExtraHoursDeferralEligibilityService } from '../services/extraHoursDeferralEligibilityService.js';
import { createExtraHoursDeferralService } from '../services/extraHoursDeferralService.js';
import { createInstallmentBillingService } from '../services/installmentBillingService.js';
import { req92DemoConfig, verifyReq92DemoDatabase } from './req92DemoConfig.js';

export async function createReq92DemoApp({ connection = mongoose.connection, env = process.env, sessionSecret } = {}) {
  const config = req92DemoConfig(env);
  await verifyReq92DemoDatabase(connection, config);
  const settings = connection.db.collection('req92_demo_settings');
  const marker = await settings.findOne({ _id: 'fictional-only', datasetId: config.datasetId, fictional: true });
  if (!marker || !marker.studentIds?.length || !marker.academicTermIds?.length) throw new Error('Explicit fictional provisioning must complete before demo activation.');
  for (const [model, keys] of [[StudentInstallment, [{ studentId: 1, reference: 1 }, { sourceSystem: 1, sourceReference: 1 }]],
    [InstallmentDeferredCharge, [{ postingKey: 1 }, { extraHoursRequestId: 1 }]]]) {
    const indexes = await model.collection.listIndexes().toArray();
    if (keys.some(key => !indexes.some(index => index.unique && JSON.stringify(index.key) === JSON.stringify(key)))) {
      throw new Error('Required demo unique indexes are missing.');
    }
  }
  if (typeof sessionSecret !== 'string' || sessionSecret.length < 32) throw new Error('A strong ephemeral demo session secret is required.');
  const billing = createInstallmentBillingService({ demoDatasetId: config.datasetId });
  const eligibility = createExtraHoursDeferralEligibilityService({ billing });
  const app = express();
  app.use((req, res, next) => {
    if (!['127.0.0.1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
        || !/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.get('host') || '')) return res.sendStatus(403);
    next();
  });
  app.use(helmet()); app.use(express.json());
  app.use(session({ secret: sessionSecret, resave: false, saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'strict', secure: false } }));
  app.get('/api/auth/csrf-token', issueCsrfToken);
  app.use((req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)
        || ['/api/auth/login', '/api/auth/forgot-password', '/api/auth/reset-password'].includes(req.path)) return next();
    return requireCsrfToken(req, res, next);
  });
  // Reuse password verification/session rotation, without exposing mail/reset
  // operations in a fictional demonstration database.
  app.use('/api/auth', (req, res, next) => ['/login', '/logout', '/me'].includes(req.path) ? next() : res.sendStatus(404), authRouter);
  app.use('/api/extra-hours-payments', requireFeatureUser, async (req, res, next) => {
    const current = await settings.findOne({ _id: 'fictional-only', datasetId: config.datasetId, fictional: true });
    if (!current?.studentIds?.includes(req.user.studentId)) return res.status(403).json({ error: { code: 'DEMO_STUDENT_REQUIRED', message: 'Only explicitly registered fictional students may use this demo.' } });
    const requestId = req.path.split('/')[1];
    if (mongoose.isObjectIdOrHexString(requestId)) {
      const request = await ExtraHoursRequest.findOne({ _id: requestId, studentId: req.user.studentId }).select('academicTermId').lean();
      if (!request || !current.academicTermIds.includes(String(request.academicTermId))) return res.status(404).json({ error: { code: 'REQUEST_NOT_FOUND', message: 'Extra-hours request unavailable.' } });
    }
    next();
  });
  app.use('/api/extra-hours-payments', createExtraHoursPaymentChoiceRouter());
  app.use('/api/extra-hours-payments', createExtraHoursDeferralRouter({ service: { async get(args) {
    const data = await eligibility.get(args);
    if (data.status === 'BLOCKED' && data.installmentAvailable) {
      return { ...data, status: 'READY', readyForConfirmation: true, demoExecutionEnabled: true, blockingReasons: [] };
    }
    return { ...data, demoExecutionEnabled: true };
  } } }));
  app.use('/api/extra-hours-payments', createExtraHoursDeferralConfirmationRouter({ service: createExtraHoursDeferralService({ billing }) }));
  app.use(errorHandler);
  return app;
}
