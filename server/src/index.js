import 'dotenv/config';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { CourseOffering } from './models/CourseOffering.js';

const app = createApp();
const port = process.env.PORT || 5000;
const mongoUri = process.env.MONGO_URI;

async function startServer() {
  if (!mongoUri) {
    console.error('MONGO_URI is missing. Check server/.env.');
    process.exit(1);
  }

  try {
    await mongoose.connect(mongoUri);
    console.log('Connected to MongoDB');

    await CourseOffering.init();

    app.listen(port, () => {
      console.log(`API running at http://localhost:${port}`);
    });
  } catch (error) {
    console.error('Could not connect to MongoDB:', error.message);
    process.exit(1);
  }
}

startServer();