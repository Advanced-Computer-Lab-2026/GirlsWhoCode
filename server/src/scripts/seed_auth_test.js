import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import 'dotenv/config';
import { User } from '../models/User.js';
import { Student } from '../models/Student.js';

const PASSWORD = 'Password123!';
const SALT_ROUNDS = 10;

const TEST_USERS = [
    {
        fullName: 'Normal Student',
        email: 'normal.student@student.guc.edu.eg',
        role: 'STUDENT',
        studentType: 'NORMAL',
    },
    {
        fullName: 'Advising Student',
        email: 'advising.student@student.guc.edu.eg',
        role: 'STUDENT',
        studentType: 'ADVISING',
    },
    {
        fullName: 'Advisor Test',
        email: 'advisor@guc.edu.eg',
        role: 'ADVISOR',
        advisorMembership: { isActive: true },
    },
    {
        fullName: 'Coordinator Test',
        email: 'coordinator@guc.edu.eg',
        role: 'COORDINATOR',
    },
    {
        fullName: 'Administrator Test',
        email: 'admin@guc.edu.eg',
        role: 'ADMINISTRATOR',
    },
];

async function seed() {
    try {
        const uri = process.env.MONGO_URI;
        if (!uri) {
            console.error('Error: MONGO_URI not found in environment variables.');
            process.exit(1);
        }

        await mongoose.connect(uri);
        console.log('Connected to MongoDB for seeding...');

        const passwordHash = await bcrypt.hash(PASSWORD, SALT_ROUNDS);

        for (const userData of TEST_USERS) {
            const normalizedEmail = userData.email.trim().toLowerCase();

            // Idempotency: Check if user already exists
            let user = await User.findOne({ normalizedEmail });

            if (user) {
                console.log(`User ${normalizedEmail} already exists. Updating...`);
                user.passwordHash = passwordHash;
                user.accountStatus = 'ACTIVE';
                await user.save();
            } else {
                console.log(`Creating user ${normalizedEmail}...`);
                user = new User({
                    fullName: userData.fullName,
                    gucEmail: userData.email,
                    normalizedEmail: normalizedEmail,
                    passwordHash: passwordHash,
                    role: userData.role,
                    accountStatus: 'ACTIVE',
                    advisorMembership: userData.advisorMembership,
                });
                await user.save();
            }

            // Handle Student record for STUDENT role
            if (userData.role === 'STUDENT') {
                let student = await Student.findOne({ userId: user._id });

                if (student) {
                    console.log(`Student record for ${normalizedEmail} already exists. Updating...`);
                    student.studentType = userData.studentType;
                    await student.save();
                } else {
                    console.log(`Creating student record for ${normalizedEmail}...`);
                    student = new Student({
                        userId: user._id,
                        studentNumber: `TEST-${normalizedEmail.split('@')[0].toUpperCase()}`,
                        studentType: userData.studentType,
                        faculty: 'Computer Science', // Standard string
                        major: 'CS',               // Standard string
                        currentSemester: 1,
                        enrollmentStatus: 'active',
                        academicStanding: 'good_academic_standing',
                        workflowStatus: 'not_started',
                        workflowLastUpdatedAt: new Date(),
                        completedHours: 0,
                        gpa: 3.0,
                    });
                    await student.save();
                }
            }
        }

        console.log('Seeding completed successfully.');
        await mongoose.disconnect();
    } catch (error) {
        console.error('Seeding failed:', error);
        process.exit(1);
    }
}

seed();
