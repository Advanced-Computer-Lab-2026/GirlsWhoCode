import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import {
  issueCsrfToken,
  requireCsrfToken,
} from './middleware/csrfProtection.js';
import { walletRouter } from './routes/walletRoutes.js';
import { createExtraHoursPaymentChoiceRouter } from './routes/extraHoursPaymentChoiceRoutes.js';
import { createExtraHoursConfirmationRouter } from './routes/extraHoursConfirmationRoutes.js';
import { createExtraHoursDeferralRouter } from './routes/extraHoursDeferralRoutes.js';
import { createStudentExtraHoursRouter } from './routes/studentExtraHoursRoutes.js';
import { createExtraHoursRouter } from './routes/extraHoursRoutes.js';
import { createExtraHoursDeferralConfirmationRouter } from './routes/extraHoursDeferralConfirmationRoutes.js';
import { createExtraHoursDeferralEligibilityService } from './services/extraHoursDeferralEligibilityService.js';
import { req92LocalConfig, activateReq92Local, req92Disabled } from './services/req92LocalActivation.js';
import { connectToDatabase } from './config/db.js';
import { errorHandler } from './middleware/errorHandler.js';
import { CourseOffering } from './models/CourseOffering.js';
import { createAuthenticatedCourseOfferingsRouter } from './routes/courseOfferingsRoutes.js';
import { createCourseOfferingsService } from './services/courseOfferingsService.js';
import pendingWorkRoutes from "./routes/pendingWorkRoutes.js";

import mandatoryCourseRemovalRoutes from "./routes/mandatoryCourseRemovalRoutes.js";

import scheduleActivityHistoryRoutes from "./routes/scheduleActivityHistoryRoutes.js";
import dns from "node:dns";

dns.setServers(["8.8.8.8", "1.1.1.1"]);

import courseOfferingsRouter from "./routes/courseOfferings.js";
import standardScheduleTemplatesRouter from './routes/standardScheduleTemplates.js';
import studentSchedulesRouter from './routes/studentSchedules.js';
import usersRouter from './routes/users.js';
import notificationsRouter from './routes/notifications.js';
import academicTermsRouter from './routes/academicTerms.js';
import authRoutes from './routes/auth.routes.js';
import profileRoutes from './routes/profile.routes.js';
import coursesRouter from './routes/courses.js';
import studentsRouter from './routes/students.js';
import swapRequestsRouter from './routes/swapRequests.js';
import slotChangeRequestsRouter from './routes/slotChangeRequests.js';
import { advisorRouter } from './routes/advisorRoutes.js';
import { advisingStudentRouter } from "./routes/advisingStudentRoutes.js";
import extraHoursFinancialRoutes from "./routes/extraHoursFinancialRoutes.js";
const app = express();
const port = process.env.PORT || 5000;
const mongoUri = process.env.MONGO_URI;
// Validate local activation before constructing either database client.
const req92Config = req92LocalConfig();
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
if (req92Config) app.use((req, res, next) => {
  if (!['127.0.0.1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
      || !/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.get('host') || '')) return res.sendStatus(403);
  next();
});
app.use(express.json());

app.use(
  session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({ mongoUrl: mongoUri }),
    cookie: {
      secure: process.env.NODE_ENV === 'production',
      httpOnly: true,
      maxAge: 1000 * 60 * 60 * 24,
    },
  }),
);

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

app.use('/api/auth', authRoutes);
app.use('/api/notifications', notificationsRouter);

app.use('/api/profile', profileRoutes);
app.use('/api/academic-terms', academicTermsRouter);
app.use('/api/courses', coursesRouter);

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
app.use('/api/student-extra-hours', createStudentExtraHoursRouter());
app.use('/api/extra-hours-requests', createExtraHoursRouter());
app.use('/api/extra-hours-payments', createExtraHoursPaymentChoiceRouter());
app.use('/api/extra-hours-payments', createExtraHoursConfirmationRouter());
app.use('/api/extra-hours-payments', createExtraHoursDeferralRouter({ service: { async get(args) {
  if (req92Runtime) return req92Runtime.get(args);
  const data = await req92ReadOnly.get(args);
  return { ...data, confirmationEnabled: false, blockingReasons: data.blockingReasons.map(reason =>
    reason.code === 'DEFERRAL_EXECUTION_NOT_ENABLED' ? { ...reason,
      message: 'Pay Later confirmation is disabled on this server. Explicit isolated local activation is required.' } : reason) };
} } }));
app.use('/api/extra-hours-payments', createExtraHoursDeferralConfirmationRouter({ service: {
  confirm: args => req92Runtime ? req92Runtime.confirm(args) : req92Disabled(),
} }));
app.use("/api/coordinator/pending-work", pendingWorkRoutes);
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

async function startServer() {
  try {
    await connectToDatabase();
    if (req92Config) req92Runtime = await activateReq92Local(req92Config);

    await CourseOffering.init();

    app.listen(port, req92Config ? '127.0.0.1' : process.env.HOST, () => {
      console.log(
        `API running at http://localhost:${port}`,
      );
    });
  } catch (error) {
    console.error(
      'Failed to start API:',
      error.message,
    );
    process.exit(1);
  }
}

startServer();
