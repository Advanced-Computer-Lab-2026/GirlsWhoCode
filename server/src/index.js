import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import { doubleCsrf } from 'csrf-csrf';
import { walletRouter } from './routes/walletRoutes.js';
import { connectToDatabase } from './config/db.js';
import { errorHandler } from './middleware/errorHandler.js';
import { CourseOffering } from './models/CourseOffering.js';
import { createCourseOfferingsRouter } from './routes/courseOfferingsRoutes.js';
import { createCourseOfferingsService } from './services/courseOfferingsService.js';


import courseOfferingsRouter from "./routes/courseOfferings.js";
import standardScheduleTemplatesRouter from './routes/standardScheduleTemplates.js';
import studentSchedulesRouter from './routes/studentSchedules.js';

import academicTermsRouter from './routes/academicTerms.js';
import authRoutes from './routes/auth.routes.js';
import profileRoutes from './routes/profile.routes.js';
import coursesRouter from './routes/courses.js';
import studentsRouter from './routes/students.js';
import { advisorRouter } from './routes/advisorRoutes.js';
import { advisingStudentRouter } from "./routes/advisingStudentRoutes.js";
const app = express();
const port = process.env.PORT || 5000;
const mongoUri = process.env.MONGO_URI;

if (!mongoUri) {
  console.error('MONGO_URI is missing. Check server/.env.');
  process.exit(1);
}

app.use(helmet());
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

const {
  generateToken,
  getTokenFromRequest,
  doubleCsrfProtection,
} = doubleCsrf({
  getSecret: () => process.env.SESSION_SECRET || 'csrf-secret-fallback',
  cookieName: 'x-csrf-token',
  cookieOptions: {
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'Lax',
    httpOnly: false,
  },
  getTokenFromRequest: (req) => getTokenFromRequest(req),
});

app.get('/api/auth/csrf-token', (req, res) => {
  res.json({
    data: {
      csrfToken: generateToken(req, res),
    },
  });
});

app.use((req, res, next) => {
    if (req.path === '/api/auth/login' || req.path === '/api/auth/forgot-password' || req.path === '/api/auth/reset-password') {
        return next();
    }
    doubleCsrfProtection(req, res, next);
});

app.use('/api/auth', authRoutes);

app.use('/api/profile', profileRoutes);
app.use('/api/academic-terms', academicTermsRouter);
app.use('/api/courses', coursesRouter);
// Keep CRUD fail-closed: shared auth/authz/CSRF integration is still pending.
// Its exact CRUD paths do not match the separate /:offeringId/publication route.
app.use('/api/course-offerings', createCourseOfferingsRouter({
  service: createCourseOfferingsService(),
}));
app.use('/api/course-offerings', courseOfferingsRouter);
app.use('/api/advisors', advisorRouter);
app.use(
  '/api/standard-schedule-templates',
  standardScheduleTemplatesRouter,
);

app.use('/api/students', studentSchedulesRouter);
app.use('/api/students', studentsRouter);

app.get('/api/health', (_req, res) => {
  res.json({ data: { service: 'acl-api', status: 'ok' } });
});

app.use(
  "/api/advising-students",
  advisingStudentRouter,
);

app.use('/api/wallets', walletRouter);
app.use(errorHandler);

async function startServer() {
  try {
    await connectToDatabase();

    await CourseOffering.init();

    app.listen(port, () => {
      console.log(`API running at http://localhost:${port}`);
    });
  } catch (error) {
    console.error('Failed to start API:', error.message);
    process.exit(1);
  }
}

startServer();
