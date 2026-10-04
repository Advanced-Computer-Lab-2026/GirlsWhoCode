import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import { errorHandler } from './middleware/errorHandler.js';

import academicTermsRouter from './routes/academicTerms.js';

const app = express();
const port = process.env.PORT || 5000;

app.use(helmet());
app.use(express.json());

app.use('/api/academic-terms', academicTermsRouter);

app.get('/api/health', (_req, res) => {
  res.json({ data: { service: 'acl-api', status: 'ok' } });
});

app.use(errorHandler);

app.listen(port, () => {
  console.log(`API running at http://localhost:${port}`);
});