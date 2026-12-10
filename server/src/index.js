import 'dotenv/config';
import express from 'express';
import { req91SharedStripeConfig, activateReq91SharedStripe } from './services/req91SharedStripeRuntime.js';
import { req92SharedWalletConfig, activateReq92SharedWallet, activateStandardWallet } from './services/req92SharedWalletRuntime.js';
import { sharedWalletPaymentDispatch } from './services/sharedWalletPaymentDispatch.js';
import { createStripeWebhookRouter } from './routes/stripeWebhookRoutes.js';
import { stripeCheckoutConfig } from './services/stripeCheckoutProvider.js';
import helmet from 'helmet';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { req91LocalConfig, activateReq91Payments, req91Disabled } from './services/req91PaymentRuntime.js';
import { createExtraHoursImmediatePaymentRouter } from './routes/extraHoursImmediatePaymentRoutes.js';
import { createExtraHoursPaymentEligibilityRouter } from './routes/extraHoursPaymentEligibilityRoutes.js';
import {
  issueCsrfToken,
  requireCsrfToken,
} from './middleware/csrfProtection.js';
import { walletRouter } from './routes/walletRoutes.js';
import { createExtraHoursConfirmationRouter } from './routes/extraHoursConfirmationRoutes.js';
import { createExtraHoursPaymentChoiceRouter } from './routes/extraHoursPaymentChoiceRoutes.js';
import { createExtraHoursDeferralRouter } from './routes/extraHoursDeferralRoutes.js';
import { createStudentExtraHoursRouter } from './routes/studentExtraHoursRoutes.js';
import { createExtraHoursRouter } from './routes/extraHoursRoutes.js';
import { createExtraHoursDeferralConfirmationRouter } from './routes/extraHoursDeferralConfirmationRoutes.js';
import { createExtraHoursDeferralEligibilityService } from './services/extraHoursDeferralEligibilityService.js';
import { req92LocalConfig, activateReq92Local, req92Disabled } from './services/req92LocalActivation.js';
import { req92SharedProjectConfig, activateReq92SharedProject } from './services/req92SharedProjectRuntime.js';
import { createInstallmentImportRouter } from './routes/installmentImportRoutes.js';
import { connectToDatabase } from './config/db.js';
import { errorHandler } from './middleware/errorHandler.js';
import { CourseOffering } from './models/CourseOffering.js';
import { Notification } from './models/Notification.js';
import { createAuthenticatedCourseOfferingsRouter } from './routes/courseOfferingsRoutes.js';
import { createCourseOfferingsService } from './services/courseOfferingsService.js';
import pendingWorkRoutes from "./routes/pendingWorkRoutes.js";
import staffDeskRoutes from "./routes/staffDeskRoutes.js";

import mandatoryCourseRemovalRoutes from "./routes/mandatoryCourseRemovalRoutes.js";

import scheduleActivityHistoryRoutes from "./routes/scheduleActivityHistoryRoutes.js";
import dns from "node:dns";

dns.setServers(["8.8.8.8", "1.1.1.1"]);

import courseOfferingsRouter from "./routes/courseOfferings.js";
import standardScheduleTemplatesRouter from './routes/standardScheduleTemplates.js';
import studentSchedulesRouter from './routes/studentSchedules.js';
import { startTeamUpMeetingReminders } from './features/teamup/service.js';
import teamUpRouter from './features/teamup/router.js';
import { calendarIntegrationRouter } from './routes/calendarIntegrationRoutes.js';
import usersRouter from './routes/users.js';
import notificationsRouter from './routes/notifications.js';
import { startProbationWarnings } from './services/probationWarningService.js';
import { startAdvisingDeadlineReminders } from './services/advisingDeadlineReminderService.js';
import { startGucFuturesOpportunityReminders } from './services/gucFuturesReminderService.js';
import academicTermsRouter from './routes/academicTerms.js';
import authRoutes from './routes/auth.routes.js';
import profileRoutes from './routes/profile.routes.js';
import coursesRouter from './routes/courses.js';
import courseFilterOptionsRouter from './routes/courseFilterOptions.js';
import studentsRouter from './routes/students.js';
import swapRequestsRouter from './routes/swapRequests.js';
import { startSwapRequestExpiry } from './services/swapWorkflowService.js';
import slotChangeRequestsRouter from './routes/slotChangeRequests.js';
import { advisorRouter } from './routes/advisorRoutes.js';
import { advisingStudentRouter } from "./routes/advisingStudentRoutes.js";
import extraHoursFinancialRoutes from "./routes/extraHoursFinancialRoutes.js";
import gucFuturesRouter from './routes/gucFuturesRoutes.js';
import { advisingConnectRouter } from './features/advising-connect/conversationRoutes.js';
import { mochiRouter } from './features/mochi/router.js';
import { createMochiWorld } from './features/mochi-world/index.js';
const app = express();
const mochiWorld = createMochiWorld();
const port = process.env.PORT || 5000;
const mongoUri = process.env.MONGO_URI;
// Validate local activation before constructing either database client.
const req92Config = req92LocalConfig();
const req92SharedConfig = req92SharedProjectConfig();
let req92SharedRuntime = null;
const req91Config = req91LocalConfig();
const req91SharedStripe = req91SharedStripeConfig();
const req92WalletConfig = req92SharedWalletConfig(process.env, req91SharedStripe?.requestIds || []);
stripeCheckoutConfig(); // Fail closed before constructing database clients.
let req91Runtime = null;
let req92WalletDispatch = null;
let req92Runtime = null;
const req92ReadOnly = createExtraHoursDeferralEligibilityService();

if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
  throw new Error('SESSION_SECRET must be at least 32 characters');
}

if (!mongoUri) {
  console.error('MONGO_URI is missing. Check server/.env.');
  process.exit(1);
}

app.use(helmet());
if (req92Config || req91Config) app.use((req, res, next) => {
  if (!['127.0.0.1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
      || !/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.get('host') || '')) return res.sendStatus(403);
  next();
});
app.use('/api/extra-hours-payments', createStripeWebhookRouter({ runtime: () => req91Runtime }));
// Mochi's World study material: up to 40,000 characters (any script) per upload.
app.use('/api/mochi-world/library', express.json({ limit: '192kb' }));
app.use('/api/guc-futures/admin/scad-booklet', express.json({ limit: '15mb' }));
app.use(express.json());

// Shared with the Mochi's World cafe socket so it authenticates with the same session.
const sessionMiddleware = session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  store: MongoStore.create({ mongoUrl: mongoUri }),
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    maxAge: 1000 * 60 * 60 * 24,
  },
});
app.use(sessionMiddleware);

app.get('/api/auth/csrf-token', issueCsrfToken);

app.use((req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  if (
    req.path === '/api/auth/login' ||
    req.path === '/api/auth/forgot-password' ||
    req.path === '/api/auth/reset-password'
  ) {
    return next();
  }

  return requireCsrfToken(req, res, next);
});

// Ends Mochi's World cafe sockets/voice for a session once logout succeeds.
app.post('/api/auth/logout', mochiWorld.onLogout);
app.use('/api/auth', authRoutes);
app.use('/api/notifications', notificationsRouter);
app.use('/api/guc-futures', gucFuturesRouter);

app.use('/api/profile', profileRoutes);
app.use('/api/academic-terms', academicTermsRouter);
app.use('/api/courses', coursesRouter);

app.use('/api/profile', profileRoutes);
app.use('/api/academic-terms', academicTermsRouter);
app.use('/api/courses', coursesRouter);

// Dynamically load course codes and names for filters
app.use(
  '/api/course-filter-options',
  courseFilterOptionsRouter
);

// CRUD uses shared session authentication, Administrator authorization and CSRF.
// Its exact CRUD paths do not match the separate /:offeringId/publication route.
app.use(
  '/api/course-offerings',
  createAuthenticatedCourseOfferingsRouter({
    service: createCourseOfferingsService(),
  }),
);

app.use('/api/course-offerings', courseOfferingsRouter);

app.use('/api/advisors', advisorRouter);
app.use('/api/users', usersRouter);

app.use(
  '/api/standard-schedule-templates',
  standardScheduleTemplatesRouter,
);

app.use('/api/calendar', calendarIntegrationRouter);
app.use('/api/advising-connect', advisingConnectRouter);
app.use('/api/mochi', mochiRouter);
app.use('/api/mochi-world', mochiWorld.router);
app.use('/api/teamup', teamUpRouter);
app.use('/api/students', studentSchedulesRouter);
app.use('/api/students', studentsRouter);

app.use('/api/swap-requests', swapRequestsRouter);
app.use('/api/slot-change-requests', slotChangeRequestsRouter);

app.get('/api/health', (_req, res) => {
  res.json({
    data: {
      service: 'acl-api',
      status: 'ok',
    },
  });
});

app.use(
  "/api/advising-students",
  advisingStudentRouter,
);

app.use('/api/wallets', walletRouter);
app.use('/api/admin/installment-imports', createInstallmentImportRouter({ runtime: () => req92SharedRuntime }));
app.use('/api/student-extra-hours', createStudentExtraHoursRouter());
app.use('/api/extra-hours-requests', createExtraHoursRouter());
app.use('/api/extra-hours-payments', createExtraHoursPaymentChoiceRouter());
app.use('/api/extra-hours-payments', createExtraHoursConfirmationRouter());
app.use('/api/extra-hours-payments', createExtraHoursPaymentEligibilityRouter());
app.use('/api/extra-hours-payments', createExtraHoursImmediatePaymentRouter({ runtime: () => req92WalletDispatch || req91Runtime || req91Disabled() }));
app.use('/api/extra-hours-payments', createExtraHoursDeferralRouter({ service: { async get(args) {
  if (req92Runtime) return req92Runtime.get(args);
  if (req92SharedRuntime) return req92SharedRuntime.get(args);
  const data = await req92ReadOnly.get(args);
  return { ...data, confirmationEnabled: false, blockingReasons: data.blockingReasons.map(reason =>
    reason.code === 'DEFERRAL_EXECUTION_NOT_ENABLED' ? { ...reason,
      message: 'Pay Later confirmation is disabled on this server. Explicit isolated local activation is required.' } : reason) };
} } }));
app.use('/api/extra-hours-payments', createExtraHoursDeferralConfirmationRouter({ service: {
  confirm: args => req92Runtime ? req92Runtime.confirm(args) : req92SharedRuntime ? req92SharedRuntime.confirm(args) : req92Disabled(),
} }));
app.use("/api/coordinator/pending-work", pendingWorkRoutes);
app.use("/api/staff-desk", staffDeskRoutes);
app.use(
  "/api/extra-hours-financial-records",
  extraHoursFinancialRoutes,
);
app.use(
  "/api/coordinator/mandatory-course-removals",
  mandatoryCourseRemovalRoutes
);

app.use("/api/schedule-activity-history", scheduleActivityHistoryRoutes);
app.use(errorHandler);

export async function startServer({ paymentProvider } = {}) {
  try {
    // Shared activation validates existing schema without creating collections/indexes.
    await connectToDatabase(req92SharedConfig || req91SharedStripe || req92WalletConfig ? { autoCreate: false, autoIndex: false } : {});
    if (req92Config) req92Runtime = await activateReq92Local(req92Config);
    if (req92SharedConfig) req92SharedRuntime = await activateReq92SharedProject(req92SharedConfig);
    if (req91Config) req91Runtime = await activateReq91Payments(req91Config, { provider: paymentProvider });
    if (req91SharedStripe) req91Runtime = await activateReq91SharedStripe(req91SharedStripe);
    if (!req91Config && !req92Config) req92WalletDispatch = sharedWalletPaymentDispatch({
      wallet: req92WalletConfig ? await activateReq92SharedWallet(req92WalletConfig)
        : process.env.REQ92_SHARED_WALLET === 'disabled' ? await activateReq92SharedWallet(null)
          : await activateStandardWallet().catch(error => {
            console.error(`Wallet payments unavailable: ${error.message}`);
            return activateReq92SharedWallet(null);
          }),
      stripe: req91Runtime,
      stripeRequestIds: req91SharedStripe?.requestIds || [],
      stripeScope: req91SharedStripe?.scope || 'requests',
    });

    await CourseOffering.init();
    await Notification.init();
    await Notification.createIndexes();

   const server = app.listen(port, req92Config || req91Config ? '127.0.0.1' : process.env.HOST, () => {
      console.log(`API running at http://localhost:${port}`);

      if (!req91Config && !req92Config) {
        const stopProbationWarnings = startProbationWarnings();
        server.once('close', stopProbationWarnings);
        server.once('close', startTeamUpMeetingReminders());
        const stopReminders = startAdvisingDeadlineReminders();
        server.once('close', stopReminders);
        const stopSwapExpiry = startSwapRequestExpiry();
        server.once('close', stopSwapExpiry);
        const stopGucFuturesReminders = startGucFuturesOpportunityReminders();
        server.once('close', stopGucFuturesReminders);
      }
    });
    const cafeSocket = mochiWorld.attach({ httpServer: server, sessionMiddleware });
    server.once('close', () => cafeSocket.close());
  } catch (error) {
    console.error(
      'Failed to start API:',
      error.message,
    );
    process.exit(1);
  }
}

export { app };
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) startServer();
