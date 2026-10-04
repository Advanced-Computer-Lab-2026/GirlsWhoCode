import 'dotenv/config';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { CourseOffering } from './models/CourseOffering.js';

const app = createApp();
const port = process.env.PORT || 5000;

if (process.env.MONGO_URI) {
  await mongoose.connect(process.env.MONGO_URI);
  await CourseOffering.init();
}

app.listen(port, () => {
  console.log(`API running at http://localhost:${port}`);
});
