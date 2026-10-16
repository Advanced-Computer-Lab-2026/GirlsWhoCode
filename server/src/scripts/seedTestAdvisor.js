
import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { User } from '../models/User.js';

// Change these values to create your new advisor
const NEW_ADVISOR = {
  fullName: 'NOHA',
  gucEmail: 'noha.hamid@guc.edu.eg',
  password: 'Advisor123',
};

async function seedTestAdvisor() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Connected to MongoDB');

    const normalizedEmail = NEW_ADVISOR.gucEmail.trim().toLowerCase();

    // Check whether the user already exists
    const existingUser = await User.findOne({
      normalizedEmail,
    });

    if (existingUser) {
      console.log(
        `User ${normalizedEmail} already exists. No changes made.`
      );
      return;
    }

    // Hash the advisor's password
    const passwordHash = await bcrypt.hash(
      NEW_ADVISOR.password,
      10
    );

    // Create the new advisor
    const advisor = await User.create({
      fullName: NEW_ADVISOR.fullName,
      gucEmail: normalizedEmail,
      normalizedEmail,
      passwordHash,
      role: 'ADVISOR',
      accountStatus: 'ACTIVE',
      advisorMembership: {
        isActive: true,
      },
    });

    console.log('New advisor created successfully!');
    console.log(`Name: ${advisor.fullName}`);
    console.log(`Email: ${advisor.gucEmail}`);
    console.log(`Role: ${advisor.role}`);

  } catch (error) {
    console.error(
      'Could not create advisor:',
      error.message
    );
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seedTestAdvisor();
