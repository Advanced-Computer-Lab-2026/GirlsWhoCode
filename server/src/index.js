import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { advisorRouter } from "./routes/advisorRoutes.js";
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

    app.listen(port, () => {
      console.log(`API running at http://localhost:${port}`);
    });
  } catch (error) {
    console.error('Could not connect to MongoDB:', error.message);
    process.exit(1);
  }
}

startServer();