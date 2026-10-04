import 'dotenv/config';
import mongoose from 'mongoose';
import { User } from '../models/User.js';

async function seedTestAdvisor() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Connected to MongoDB');

    const existingUser = await User.findOne({
      normalizedEmail: 'test.advisor@guc.edu.eg',
    });

    if (existingUser) {
      console.log('Test advisor already exists.');
      return;
    }

    const advisor = await User.create({
      fullName: 'Test Advisor',
      gucEmail: 'test.advisor@guc.edu.eg',
      passwordHash: 'test-only-not-a-real-password-hash',
      role: 'ADVISOR',
      accountStatus: 'ACTIVE',
      advisorMembership: {
        isActive: true,
      },
    });

    console.log('Test advisor created:', advisor.gucEmail);
  } catch (error) {
    console.error('Could not create test advisor:', error.message);
  } finally {
    await mongoose.disconnect();
  }
}

seedTestAdvisor();