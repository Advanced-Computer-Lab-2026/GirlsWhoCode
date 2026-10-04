import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { advisorRouter } from "./routes/advisorRoutes.js";
import session from 'express-session';
import MongoStore from 'connect-mongo';

import { connectToDatabase } from './config/db.js';
import { errorHandler } from './middleware/errorHandler.js';

import academicTermsRouter from './routes/academicTerms.js';
import authRoutes from './routes/auth.routes.js';

const app = express();
const port = process.env.PORT || 5000;
const mongoUri = process.env.MONGO_URI;

app.use(helmet());
app.use(express.json());
 app.get('/api/health', (_req, res) => {
  res.json({ data: { service: 'acl-api', status: 'ok' } });
});

app.use("/api/advisors", advisorRouter);

async function startServer() {
  if (!mongoUri) {
    console.error('MONGO_URI is missing. Check server/.env.');
    process.exit(1);
  }

  try {
    await mongoose.connect(mongoUri);
    console.log('Connected to MongoDB');

app.use(
  session({
    secret: process.env.SESSION_SECRET || 'guc-acl-secret-key',
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
      mongoUrl: mongoUri,
    }),
    cookie: {
      secure: process.env.NODE_ENV === 'production',
      httpOnly: true,
      maxAge: 1000 * 60 * 60 * 24, // 24 hours
    },
  })
);

app.use('/api/auth', authRoutes);
app.use('/api/academic-terms', academicTermsRouter);

app.get('/api/health', (_req, res) => {
  res.json({ data: { service: 'acl-api', status: 'ok' } });
});

app.use(errorHandler);

async function startServer() {
  try {
    await connectToDatabase();

    app.listen(port, () => {
      console.log(`API running at http://localhost:${port}`);
    });
  } catch (error) {
    console.error('Could not connect to MongoDB:', error.message);
    console.error('Failed to start API:', error);
    process.exit(1);
  }
}

startServer();