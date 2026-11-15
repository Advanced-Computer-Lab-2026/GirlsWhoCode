/**
 * Evaluation DB seed — requirements 50–56
 *
 * Creates:
 *   - 5 advisors  (advisor1–5@guc.edu.eg)
 *   - 1 coordinator  (coordinator@guc.edu.eg)
 *   - 1 administrator  (admin@guc.edu.eg)
 *   - 10 advising students with varied GPA, major, semester, standing,
 *     advising reason, workflow status and course records
 *   - All MET CS and DMET core courses from the curriculum sheet
 *   - 10 elective courses
 *   - 2 academic terms (2025/2026 WINTER already processed, 2025/2026 SPRING current)
 *
 * All writes are idempotent (upsert by stable identifier).
 * Run:  node --env-file=.env src/scripts/seedEvaluation.js
 * or:   node -r dotenv/config src/scripts/seedEvaluation.js  (older Node)
 */

import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import 'dotenv/config';
import { User } from '../models/User.js';
import { Student } from '../models/Student.js';
import { Course } from '../models/Course.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { Schedule } from '../models/Schedule.js';
import { SlotChangeRequest } from '../models/SlotChangeRequest.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { MandatoryCourseRemovalRequest } from '../models/MandatoryCourseRemovalRequest.js';
import { ExitExamRequest } from '../models/ExitExamRequest.js';
import { StudentSchedulingPreference } from  '../models/StudentSchedulingPreferences.js';
// ─── constants ────────────────────────────────────────────────────────────────
const PASSWORD = 'Password123!';
const SALT_ROUNDS = 10;

// ─── academic terms ───────────────────────────────────────────────────────────
const TERMS = [
    {
        academicYear: '2023/2024',
        season: 'WINTER',
        registrationStartDate: '2023-09-01',
        registrationEndDate: '2023-09-15',
        termStartDate: '2023-09-16',
        termEndDate: '2024-01-31',
        teachingStartDate: '2023-09-16',
        teachingEndDate: '2024-01-10',
        advisingDeadline: '2023-10-01',
        wholeScheduleSwapDeadline: '2023-09-30',
    },
    {
        academicYear: '2023/2024',
        season: 'SPRING',
        registrationStartDate: '2024-01-20',
        registrationEndDate: '2024-02-05',
        termStartDate: '2024-02-10',
        termEndDate: '2024-06-30',
        teachingStartDate: '2024-02-10',
        teachingEndDate: '2024-06-15',
        advisingDeadline: '2024-02-25',
        wholeScheduleSwapDeadline: '2024-02-20',
    },
    {
        academicYear: '2024/2025',
        season: 'WINTER',
        registrationStartDate: '2024-09-01',
        registrationEndDate: '2024-09-15',
        termStartDate: '2024-09-16',
        termEndDate: '2025-01-31',
        teachingStartDate: '2024-09-16',
        teachingEndDate: '2025-01-10',
        advisingDeadline: '2024-10-01',
        wholeScheduleSwapDeadline: '2024-09-30',
    },
    {
        academicYear: '2024/2025',
        season: 'SPRING',
        registrationStartDate: '2025-01-20',
        registrationEndDate: '2025-02-05',
        termStartDate: '2025-02-10',
        termEndDate: '2025-06-30',
        teachingStartDate: '2025-02-10',
        teachingEndDate: '2025-06-15',
        advisingDeadline: '2025-02-25',
        wholeScheduleSwapDeadline: '2025-02-20',
    },
    {
        academicYear: '2025/2026',
        season: 'WINTER',
        registrationStartDate: '2025-09-01',
        registrationEndDate: '2025-09-15',
        termStartDate: '2025-09-16',
        termEndDate: '2026-01-31',
        teachingStartDate: '2025-09-16',
        teachingEndDate: '2026-01-10',
        advisingDeadline: '2025-10-01',
        wholeScheduleSwapDeadline: '2025-09-30',
    },
    {
        academicYear: '2025/2026',
        season: 'SPRING',
        registrationStartDate: '2026-01-20',
        registrationEndDate: '2026-02-05',
        termStartDate: '2026-02-10',
        termEndDate: '2026-06-30',
        teachingStartDate: '2026-02-10',
        teachingEndDate: '2026-06-15',
        // Advising deadline in the future so advising actions are not blocked
        advisingDeadline: '2027-01-01',
        wholeScheduleSwapDeadline: '2026-02-20',
    },
];



// ─── courses — MET CS curriculum ─────────────────────────────────────────────
// creditHours from curriculum sheet: each 2-hour block = 1 credit here.
// The schema stores creditHours as an explicit number per requirement 18.
const CS_COURSES = [
    // Semester 1
    { courseCode: 'CSEN102', name: 'Introduction to Computer Science', creditHours: 6, courseType: 'CORE', major: 'CS', semester: 1, seasons: ['WINTER', 'SPRING'], prereqs: [] },
    { courseCode: 'MATH103', name: 'Maths', creditHours: 8, courseType: 'CORE', major: 'CS', semester: 1, seasons: ['WINTER', 'SPRING'], prereqs: [] },
    { courseCode: 'PHYS101', name: 'Physics I', creditHours: 5, courseType: 'CORE', major: 'CS', semester: 1, seasons: ['WINTER', 'SPRING'], prereqs: [] },
    { courseCode: 'CHEMP102', name: 'Chemistry Lab', creditHours: 2, courseType: 'CORE', major: 'CS', semester: 1, seasons: ['WINTER', 'SPRING'], prereqs: [] },
    { courseCode: 'CHEMT102', name: 'Chemistry', creditHours: 4, courseType: 'CORE', major: 'CS', semester: 1, seasons: ['WINTER', 'SPRING'], prereqs: [] },
    { courseCode: 'EDPT201', name: 'Production Technology', creditHours: 3, courseType: 'CORE', major: 'CS', semester: 1, seasons: ['WINTER', 'SPRING'], prereqs: [] },
    // Semester 2
    { courseCode: 'MATH203', name: 'Mathematics I', creditHours: 8, courseType: 'CORE', major: 'CS', semester: 2, seasons: ['WINTER', 'SPRING'], prereqs: ['MATH103'] },
    { courseCode: 'PHYS202', name: 'Physics II', creditHours: 5, courseType: 'CORE', major: 'CS', semester: 2, seasons: ['WINTER', 'SPRING'], prereqs: ['PHYS101'] },
    { courseCode: 'CSEN202', name: 'Introduction to Computer Programming', creditHours: 6, courseType: 'CORE', major: 'CS', semester: 2, seasons: ['WINTER', 'SPRING'], prereqs: ['CSEN102'] },
    { courseCode: 'ENGD301', name: 'Engineering Drawing & Design', creditHours: 3, courseType: 'CORE', major: 'CS', semester: 2, seasons: ['WINTER', 'SPRING'], prereqs: [] },
    { courseCode: 'ELCT201', name: 'Digital Logic Design', creditHours: 4, courseType: 'CORE', major: 'CS', semester: 2, seasons: ['WINTER', 'SPRING'], prereqs: [] },
    // Semester 3
    { courseCode: 'MATH301', name: 'Mathematics III', creditHours: 8, courseType: 'CORE', major: 'CS', semester: 3, seasons: ['WINTER', 'SPRING'], prereqs: ['MATH103', 'MATH203'] },
    { courseCode: 'PHYSP301', name: 'Physics III Lab', creditHours: 2, courseType: 'CORE', major: 'CS', semester: 3, seasons: ['WINTER', 'SPRING'], prereqs: [] },
    { courseCode: 'PHYST301', name: 'Physics III', creditHours: 5, courseType: 'CORE', major: 'CS', semester: 3, seasons: ['WINTER', 'SPRING'], prereqs: ['PHYS101', 'PHYS202'] },
    { courseCode: 'ELCT301', name: 'Electric Circuits I', creditHours: 6, courseType: 'CORE', major: 'CS', semester: 3, seasons: ['WINTER', 'SPRING'], prereqs: [] },
    { courseCode: 'CSEN301', name: 'Data Structures and Algorithms', creditHours: 6, courseType: 'CORE', major: 'CS', semester: 3, seasons: ['WINTER', 'SPRING'], prereqs: ['CSEN102', 'CSEN202'] },
    // Semester 4
    { courseCode: 'MATH401', name: 'Mathematics IV Probability and Statistics', creditHours: 4, courseType: 'CORE', major: 'CS', semester: 4, seasons: ['WINTER', 'SPRING'], prereqs: ['MATH103', 'MATH203', 'MATH301'] },
    { courseCode: 'CSEN403', name: 'Concepts of Programming Languages', creditHours: 4, courseType: 'CORE', major: 'CS', semester: 4, seasons: ['WINTER', 'SPRING'], prereqs: ['CSEN202'] },
    { courseCode: 'CSIS402', name: 'Computer Organization and System Programming', creditHours: 4, courseType: 'CORE', major: 'CS', semester: 4, seasons: ['WINTER', 'SPRING'], prereqs: ['ELCT201'] },
    { courseCode: 'CSEN401', name: 'Computer Programming Lab', creditHours: 4, courseType: 'CORE', major: 'CS', semester: 4, seasons: ['WINTER', 'SPRING'], prereqs: ['CSEN202', 'CSEN301'] },
    { courseCode: 'ELCT401', name: 'Electric Circuits II', creditHours: 6, courseType: 'CORE', major: 'CS', semester: 4, seasons: ['WINTER', 'SPRING'], prereqs: ['ELCT301'] },
    { courseCode: 'COMM401', name: 'Signal and System Theory', creditHours: 6, courseType: 'CORE', major: 'CS', semester: 4, seasons: ['WINTER', 'SPRING'], prereqs: ['MATH103'] },
    // Semester 5
    { courseCode: 'MATH501', name: 'Mathematics V (Discrete Math)', creditHours: 4, courseType: 'CORE', major: 'CS', semester: 5, seasons: ['WINTER', 'SPRING'], prereqs: [] },
    { courseCode: 'CSEN501', name: 'Data Base I', creditHours: 6, courseType: 'CORE', major: 'CS', semester: 5, seasons: ['WINTER', 'SPRING'], prereqs: [] },
    { courseCode: 'CSEN503', name: 'Introduction to Communication Networks', creditHours: 4, courseType: 'CORE', major: 'CS', semester: 5, seasons: ['WINTER', 'SPRING'], prereqs: ['CSEN301'] },
    { courseCode: 'CSEN605', name: 'Digital System Design', creditHours: 4, courseType: 'CORE', major: 'CS', semester: 5, seasons: ['WINTER', 'SPRING'], prereqs: [] },
    { courseCode: 'CSEN502', name: 'Theory of Computation', creditHours: 6, courseType: 'CORE', major: 'CS', semester: 5, seasons: ['WINTER', 'SPRING'], prereqs: ['CSEN202'] },
    // Semester 6
    { courseCode: 'CSEN601', name: 'Computer System Architecture', creditHours: 6, courseType: 'CORE', major: 'CS', semester: 6, seasons: ['WINTER', 'SPRING'], prereqs: ['ELCT201', 'CSIS402'] },
    { courseCode: 'CSEN602', name: 'Operating Systems', creditHours: 4, courseType: 'CORE', major: 'CS', semester: 6, seasons: ['WINTER', 'SPRING'], prereqs: ['CSEN301'] },
    { courseCode: 'MNGT601', name: 'Introduction to Management', creditHours: 2, courseType: 'HUMA', major: 'CS', semester: 6, seasons: ['WINTER', 'SPRING'], prereqs: [] },
    { courseCode: 'DMET602', name: 'Network and Media Lab', creditHours: 4, courseType: 'CORE', major: 'CS', semester: 6, seasons: ['WINTER', 'SPRING'], prereqs: ['CSEN503'] },
    { courseCode: 'CSEN603', name: 'Software Engineering', creditHours: 4, courseType: 'CORE', major: 'CS', semester: 6, seasons: ['WINTER', 'SPRING'], prereqs: [] },
    { courseCode: 'CSEN604', name: 'Data Bases II', creditHours: 4, courseType: 'CORE', major: 'CS', semester: 6, seasons: ['WINTER', 'SPRING'], prereqs: ['CSEN501'] },
    // Semester 7 (CS)
    { courseCode: 'CSEN701', name: 'Embedded System Architecture', creditHours: 5, courseType: 'CORE', major: 'CS', semester: 7, seasons: ['WINTER', 'SPRING'], prereqs: [] },
    { courseCode: 'DMET502', name: 'Computer Graphics', creditHours: 6, courseType: 'CORE', major: 'CS', semester: 7, seasons: ['WINTER', 'SPRING'], prereqs: ['CSEN202', 'CSEN301'] },
    { courseCode: 'CSEN703', name: 'Analysis and Design of Algorithms', creditHours: 4, courseType: 'CORE', major: 'CS', semester: 7, seasons: ['WINTER', 'SPRING'], prereqs: [] },
    { courseCode: 'CSEN702', name: 'Microprocessors', creditHours: 5, courseType: 'CORE', major: 'CS', semester: 7, seasons: ['WINTER', 'SPRING'], prereqs: ['CSEN601'] },
    { courseCode: 'CSEN704', name: 'Advanced Computer Lab', creditHours: 4, courseType: 'CORE', major: 'CS', semester: 7, seasons: ['WINTER', 'SPRING'], prereqs: [] },
    // Semester 9 (CS)
    { courseCode: 'DMET901', name: 'Computer Vision', creditHours: 4, courseType: 'CORE', major: 'CS', semester: 9, seasons: ['WINTER', 'SPRING'], prereqs: ['DMET502'] },
    { courseCode: 'CSEN901', name: 'Artificial Intelligence', creditHours: 4, courseType: 'CORE', major: 'CS', semester: 9, seasons: ['WINTER', 'SPRING'], prereqs: ['CSEN301'] },
    { courseCode: 'CSEN903', name: 'Advanced Computer Lab', creditHours: 4, courseType: 'CORE', major: 'CS', semester: 9, seasons: ['WINTER', 'SPRING'], prereqs: [] },
    // Semester 10 (CS)
    { courseCode: 'HUMA1001', name: 'Project Management', creditHours: 4, courseType: 'HUMA', major: 'CS', semester: 10, seasons: ['WINTER', 'SPRING'], prereqs: [] },
    { courseCode: 'CSEN1001', name: 'Computer and Network Security', creditHours: 4, courseType: 'CORE', major: 'CS', semester: 10, seasons: ['WINTER', 'SPRING'], prereqs: [] },
    { courseCode: 'CSEN1002', name: 'Advanced Computer Lab', creditHours: 4, courseType: 'CORE', major: 'CS', semester: 10, seasons: ['WINTER', 'SPRING'], prereqs: [] },
    { courseCode: 'CSEN1003', name: 'Compiler', creditHours: 4, courseType: 'CORE', major: 'CS', semester: 10, seasons: ['WINTER', 'SPRING'], prereqs: ['CSEN502'] },
    // English requirements
    { courseCode: 'AS102', name: 'English for Academic Purposes', creditHours: 2, courseType: 'CORE', major: 'CS', semester: 1, seasons: ['WINTER', 'SPRING', 'SUMMER'], prereqs: [], isEnglish: true },
    { courseCode: 'SM101', name: 'Scientific Methods', creditHours: 2, courseType: 'CORE', major: 'CS', semester: 2, seasons: ['WINTER', 'SPRING', 'SUMMER'], prereqs: [], isEnglish: true },
    { courseCode: 'CPS402', name: 'Communication and Presentation Skills', creditHours: 2, courseType: 'CORE', major: 'CS', semester: 3, seasons: ['WINTER', 'SPRING', 'SUMMER'], prereqs: [], isEnglish: true },
    { courseCode: 'RPW401', name: 'Research Paper Writing', creditHours: 2, courseType: 'CORE', major: 'CS', semester: 4, seasons: ['WINTER', 'SPRING', 'SUMMER'], prereqs: [], isEnglish: true },
    // German (HUMA)
    { courseCode: 'DE101', name: 'German 1', creditHours: 4, courseType: 'HUMA', major: 'CS', semester: 1, seasons: ['WINTER', 'SPRING'], prereqs: [] },
    { courseCode: 'DE202', name: 'German 2', creditHours: 4, courseType: 'HUMA', major: 'CS', semester: 2, seasons: ['WINTER', 'SPRING'], prereqs: ['DE101'] },
    { courseCode: 'DE303', name: 'German 3', creditHours: 4, courseType: 'HUMA', major: 'CS', semester: 3, seasons: ['WINTER', 'SPRING'], prereqs: ['DE202'] },
    { courseCode: 'DE404', name: 'German 4', creditHours: 4, courseType: 'HUMA', major: 'CS', semester: 4, seasons: ['WINTER', 'SPRING'], prereqs: ['DE303'] },
];

// ─── 10 elective courses ──────────────────────────────────────────────────────
const ELECTIVE_COURSES = [
    { courseCode: 'CSEN910', name: 'Machine Learning', creditHours: 4, courseType: 'ELECTIVE', major: 'CS', semester: 9, seasons: ['WINTER', 'SPRING'], prereqs: ['CSEN301'] },
    { courseCode: 'CSEN911', name: 'Cloud Computing', creditHours: 4, courseType: 'ELECTIVE', major: 'CS', semester: 9, seasons: ['WINTER', 'SPRING'], prereqs: [] },
    { courseCode: 'CSEN912', name: 'Cybersecurity', creditHours: 4, courseType: 'ELECTIVE', major: 'CS', semester: 9, seasons: ['WINTER', 'SPRING'], prereqs: [] },
    { courseCode: 'CSEN913', name: 'Distributed Systems', creditHours: 4, courseType: 'ELECTIVE', major: 'CS', semester: 10, seasons: ['WINTER', 'SPRING'], prereqs: ['CSEN503'] },
    { courseCode: 'CSEN914', name: 'Mobile Application Development', creditHours: 4, courseType: 'ELECTIVE', major: 'CS', semester: 9, seasons: ['WINTER', 'SPRING'], prereqs: ['CSEN202'] },
    { courseCode: 'DMET910', name: 'Game Development', creditHours: 4, courseType: 'ELECTIVE', major: 'DMET', semester: 9, seasons: ['WINTER', 'SPRING'], prereqs: ['DMET502'] },
    { courseCode: 'DMET911', name: 'Augmented Reality', creditHours: 4, courseType: 'ELECTIVE', major: 'DMET', semester: 9, seasons: ['WINTER', 'SPRING'], prereqs: [] },
    { courseCode: 'CSEN915', name: 'Natural Language Processing', creditHours: 4, courseType: 'ELECTIVE', major: 'CS', semester: 10, seasons: ['WINTER', 'SPRING'], prereqs: ['CSEN901'] },
    { courseCode: 'CSEN916', name: 'Computer Vision Advanced', creditHours: 4, courseType: 'ELECTIVE', major: 'CS', semester: 10, seasons: ['WINTER', 'SPRING'], prereqs: ['DMET901'] },
    { courseCode: 'DMET912', name: 'Interactive Media Design', creditHours: 4, courseType: 'ELECTIVE', major: 'DMET', semester: 10, seasons: ['WINTER', 'SPRING'], prereqs: [] },
];

// ─── staff users ──────────────────────────────────────────────────────────────
const STAFF_USERS = [
    { fullName: 'Dr. Ahmed Hassan', email: 'advisor1@guc.edu.eg', role: 'ADVISOR', advisorMembership: { isActive: true } },
    { fullName: 'Dr. Sara El-Sayed', email: 'advisor2@guc.edu.eg', role: 'ADVISOR', advisorMembership: { isActive: true } },
    { fullName: 'Dr. Mohamed Ali', email: 'advisor3@guc.edu.eg', role: 'ADVISOR', advisorMembership: { isActive: true } },
    { fullName: 'Dr. Nadia Kamal', email: 'advisor4@guc.edu.eg', role: 'ADVISOR', advisorMembership: { isActive: true } },
    { fullName: 'Dr. Khaled Mostafa', email: 'advisor5@guc.edu.eg', role: 'ADVISOR', advisorMembership: { isActive: false } }, // inactive — tests req 52 filter
    { fullName: 'Ms. Rania Mahmoud', email: 'coordinator@guc.edu.eg', role: 'COORDINATOR' },
    { fullName: 'Mr. Tarek Ibrahim', email: 'admin@guc.edu.eg', role: 'ADMINISTRATOR' },
];

// ─── advising students ────────────────────────────────────────────────────────
// Each entry is the user + student record data.
// courseRecords are added after courses are seeded so we can reference ObjectIds.
const ADVISING_STUDENTS = [
    {
        fullName: 'Layla Nasser',
        email: 'layla.nasser@student.guc.edu.eg',
        studentNumber: '64-10001',
        major: 'CS', faculty: 'MET', currentSemester: 5,
        gpa: 2.8, completedHours: 106,
        academicStanding: 'good_academic_standing',
        advisingReason: 'MORE_THAN_TWO_FAILED_COURSES_IN_A_SEASON',
        workflowStatus: 'not_started',
        blockingStep: 'ADVISOR_DRAFT_REQUIRED',
        advisorEmail: 'advisor1@guc.edu.eg',
        // Course records: completed semesters 1–4, plus semester 5 Winter
        completedCourseCodes: ['CSEN102','MATH103','PHYS101','CHEMP102','CHEMT102','EDPT201','AS102',
            'MATH203','PHYS202','CSEN202','ENGD301','ELCT201','SM101',
            'MATH301','ELCT301','CSEN301','CPS402',
            'MATH401','CSEN403','CSIS402','CSEN401','COMM401','RPW401',
            'MATH501','CSEN501'],
        failedCourseCodes: ['ELCT401'],
    },
    {
        fullName: 'Mohamed Fathy',
        email: 'mohamed.fathy@student.guc.edu.eg',
        studentNumber: '64-10002',
        major: 'CS', faculty: 'MET', currentSemester: 7,
        gpa: 3.8, completedHours: 144,
        academicStanding: 'probation',
        advisingReason: 'PROBATION',
        workflowStatus: 'draft',
        blockingStep: 'ADVISOR_REVIEW_REQUIRED',
        advisorEmail: 'advisor1@guc.edu.eg',
        completedCourseCodes: ['CSEN102','MATH103','PHYS101','CHEMP102','CHEMT102','EDPT201','AS102',
            'MATH203','PHYS202','CSEN202','ENGD301','ELCT201','SM101',
            'MATH301','ELCT301','CSEN301','CPS402',
            'MATH401','CSEN403','CSIS402','CSEN401','ELCT401','COMM401','RPW401',
            'MATH501','CSEN501','CSEN503','CSEN605','CSEN502',
            'CSEN601','CSEN602','MNGT601','DMET602','CSEN603','CSEN604'],
        failedCourseCodes: [],
    },
    {
        fullName: 'Nour Salah',
        email: 'nour.salah@student.guc.edu.eg',
        studentNumber: '64-10003',
        major: 'CS', faculty: 'MET', currentSemester: 3,
        gpa: 1.9, completedHours: 48,
        academicStanding: 'good_academic_standing',
        advisingReason: 'UNATTENDED_COURSES',
        workflowStatus: 'ready_for_student_review',
        blockingStep: 'STUDENT_REVIEW_REQUIRED',
        advisorEmail: 'advisor2@guc.edu.eg',
        completedCourseCodes: ['CSEN102','MATH103','PHYS101','CHEMP102','CHEMT102','EDPT201','AS102',
            'MATH203','PHYS202','CSEN202','ENGD301','ELCT201','SM101'],
        failedCourseCodes: [],
        unattendedCourseCodes: ['MATH301'],
    },
    {
        fullName: 'Youssef Adel',
        email: 'youssef.adel@student.guc.edu.eg',
        studentNumber: '64-10004',
        major: 'DMET', faculty: 'MET', currentSemester: 6,
        gpa: 2.5, completedHours: 120,
        academicStanding: 'good_academic_standing',
        advisingReason: 'MORE_THAN_TWO_FAILED_COURSES_IN_A_SEASON',
        workflowStatus: 'processed',
        blockingStep: null,
        advisorEmail: 'advisor2@guc.edu.eg',
        completedCourseCodes: ['CSEN102','MATH103','PHYS101','CHEMP102','CHEMT102','EDPT201','AS102',
            'MATH203','PHYS202','CSEN202','ENGD301','ELCT201','SM101',
            'MATH301','ELCT301','CSEN301','CPS402',
            'MATH401','CSEN403','CSIS402','CSEN401','ELCT401','COMM401','RPW401',
            'MATH501','CSEN501','CSEN503','CSEN605'],
        failedCourseCodes: ['CSEN502','CSEN601'],
    },
    {
        fullName: 'Mariam Tarek',
        email: 'mariam.tarek@student.guc.edu.eg',
        studentNumber: '64-10005',
        major: 'CS', faculty: 'MET', currentSemester: 4,
        gpa: 3.9, completedHours: 72,
        academicStanding: 'probation',
        advisingReason: 'PROBATION',
        workflowStatus: 'change_request_pending',
        blockingStep: 'ADVISOR_CHANGE_REVIEW_REQUIRED',
        advisorEmail: 'advisor3@guc.edu.eg',
        completedCourseCodes: ['CSEN102','MATH103','PHYS101','CHEMP102','CHEMT102','EDPT201','AS102',
            'MATH203','PHYS202','CSEN202','ENGD301','ELCT201','SM101',
            'MATH301','ELCT301','CSEN301','CPS402'],
        failedCourseCodes: ['MATH401'],
    },
    {
        fullName: 'Hassan Magdy',
        email: 'hassan.magdy@student.guc.edu.eg',
        studentNumber: '64-10006',
        major: 'CS', faculty: 'MET', currentSemester: 2,
        gpa: 2.1, completedHours: 24,
        academicStanding: 'good_academic_standing',
        advisingReason: 'TRANSFER_FROM_OTHER_MAJOR_OR_UNIVERSITY',
        workflowStatus: 'not_started',
        blockingStep: 'ADVISOR_DRAFT_REQUIRED',
        advisorEmail: 'advisor3@guc.edu.eg',
        completedCourseCodes: ['CSEN102','MATH103','PHYS101','CHEMP102','CHEMT102','EDPT201','AS102'],
        failedCourseCodes: [],
    },
    {
        fullName: 'Dina Ramadan',
        email: 'dina.ramadan@student.guc.edu.eg',
        studentNumber: '64-10007',
        major: 'DMET', faculty: 'MET', currentSemester: 5,
        gpa: 1.5, completedHours: 96,
        academicStanding: 'good_academic_standing',
        advisingReason: 'UNDECLARED_CS_OR_DMET_MAJOR',
        workflowStatus: 'pending_approval',
        blockingStep: 'COORDINATOR_APPROVAL_REQUIRED',
        advisorEmail: 'advisor4@guc.edu.eg',
        completedCourseCodes: ['CSEN102','MATH103','PHYS101','CHEMP102','CHEMT102','EDPT201','AS102',
            'MATH203','PHYS202','CSEN202','ENGD301','ELCT201','SM101',
            'MATH301','ELCT301','CSEN301','CPS402',
            'MATH401','CSEN403','CSIS402','CSEN401','ELCT401','COMM401','RPW401'],
        failedCourseCodes: [],
    },
    {
        fullName: 'Karim Sherif',
        email: 'karim.sherif@student.guc.edu.eg',
        studentNumber: '64-10008',
        major: 'CS', faculty: 'MET', currentSemester: 8,
        gpa: 2.3, completedHours: 168,
        academicStanding: 'good_academic_standing',
        advisingReason: 'MORE_THAN_TWO_FAILED_COURSES_IN_A_SEASON',
        workflowStatus: 'ready_to_process',
        blockingStep: 'PROCESSING_REQUIRED',
        advisorEmail: 'advisor4@guc.edu.eg',
        completedCourseCodes: ['CSEN102','MATH103','PHYS101','CHEMP102','CHEMT102','EDPT201','AS102',
            'MATH203','PHYS202','CSEN202','ENGD301','ELCT201','SM101',
            'MATH301','ELCT301','CSEN301','CPS402',
            'MATH401','CSEN403','CSIS402','CSEN401','ELCT401','COMM401','RPW401',
            'MATH501','CSEN501','CSEN503','CSEN605','CSEN502',
            'CSEN601','CSEN602','MNGT601','DMET602','CSEN603','CSEN604',
            'CSEN701','DMET502','CSEN703','CSEN702','CSEN704'],
        failedCourseCodes: ['CSEN901'],
    },
    {
        fullName: 'Salma Wael',
        email: 'salma.wael@student.guc.edu.eg',
        studentNumber: '64-10009',
        major: 'CS', faculty: 'MET', currentSemester: 6,
        gpa: 3.75, completedHours: 120,
        academicStanding: 'probation',
        advisingReason: 'PROBATION',
        workflowStatus: 'awaiting_payment_choice',
        blockingStep: 'PAYMENT_CHOICE_REQUIRED',
        advisorEmail: 'advisor1@guc.edu.eg',
        completedCourseCodes: ['CSEN102','MATH103','PHYS101','CHEMP102','CHEMT102','EDPT201','AS102',
            'MATH203','PHYS202','CSEN202','ENGD301','ELCT201','SM101',
            'MATH301','ELCT301','CSEN301','CPS402',
            'MATH401','CSEN403','CSIS402','CSEN401','ELCT401','COMM401','RPW401',
            'MATH501','CSEN501','CSEN503','CSEN605','CSEN502'],
        failedCourseCodes: [],
    },
    {
        fullName: 'Ramy Essam',
        email: 'ramy.essam@student.guc.edu.eg',
        studentNumber: '64-10010',
        major: 'DMET', faculty: 'MET', currentSemester: 4,
        gpa: 2.0, completedHours: 72,
        academicStanding: 'good_academic_standing',
        advisingReason: 'UNATTENDED_COURSES',
        workflowStatus: 'reopened',
        blockingStep: 'ADVISOR_REVIEW_REQUIRED',
        advisorEmail: 'advisor2@guc.edu.eg',
        completedCourseCodes: ['CSEN102','MATH103','PHYS101','CHEMP102','CHEMT102','EDPT201','AS102',
            'MATH203','PHYS202','CSEN202','ENGD301','ELCT201','SM101',
            'MATH301','ELCT301','CSEN301','CPS402'],
        failedCourseCodes: [],
        unattendedCourseCodes: ['MATH401'],
    },


{
    fullName: 'Omar Samir',
    email: 'omar.samir@student.guc.edu.eg',
    studentNumber: '64-10011',
    major: 'CS', faculty: 'MET', currentSemester: 5,
    gpa: 2.6, completedHours: 96,
    academicStanding: 'good_academic_standing',
    advisingReason: 'TRANSFER_FROM_OTHER_MAJOR_OR_UNIVERSITY',
    workflowStatus: 'not_started',
    blockingStep: 'ADVISOR_DRAFT_REQUIRED',
    advisorEmail: 'advisor3@guc.edu.eg',
    completedCourseCodes: ['CSEN102','MATH103','PHYS101','CHEMP102','CHEMT102','EDPT201','AS102',
        'MATH203','PHYS202','CSEN202','ENGD301','ELCT201','SM101',
        'MATH301','ELCT301','CSEN301','CPS402',
        'MATH401','CSEN403','CSIS402','CSEN401','ELCT401','COMM401','RPW401'],
    failedCourseCodes: [],
},

];

// ─── helpers ──────────────────────────────────────────────────────────────────
async function upsertUser(data, passwordHash) {
    const normalizedEmail = data.email.trim().toLowerCase();
    let user = await User.findOne({ normalizedEmail });
    if (user) {
        user.fullName = data.fullName;
        user.passwordHash = passwordHash;
        user.accountStatus = 'ACTIVE';
        if (data.role === 'ADVISOR') user.advisorMembership = data.advisorMembership;
        await user.save();
        console.log(`  updated user ${normalizedEmail}`);
    } else {
        user = await User.create({
            fullName: data.fullName,
            gucEmail: data.email,
            normalizedEmail,
            passwordHash,
            role: data.role,
            accountStatus: 'ACTIVE',
            advisorMembership: data.advisorMembership,
        });
        console.log(`  created user ${normalizedEmail}`);
    }
    return user;
}

async function upsertCourse(data, prereqMap) {
    const prereqIds = (data.prereqs ?? [])
        .map((code) => prereqMap.get(code))
        .filter(Boolean);

    const update = {
        name: data.name,
        creditHours: data.creditHours,
        courseType: data.courseType,
        curriculumPlacements: [{ faculty: data.faculty ?? 'MET', major: data.major, recommendedSemester: data.semester }],
        offeringSeasons: data.seasons,
        isEnglishRequirement: data.isEnglish ?? false,
        prerequisites: prereqIds,
    };

    const course = await Course.findOneAndUpdate(
        { courseCode: data.courseCode },
        { $set: update },
        { upsert: true, new: true, runValidators: true }
    );
    return course;
}

// ─── main ─────────────────────────────────────────────────────────────────────
async function seed() {
    const uri = process.env.MONGO_URI;
    if (!uri) { console.error('MONGO_URI missing'); process.exit(1); }

    await mongoose.connect(uri);
    console.log('Connected to MongoDB');

    const passwordHash = await bcrypt.hash(PASSWORD, SALT_ROUNDS);

    // 1. Academic terms
    console.log('\n── Academic terms');
    const termMap = new Map(); // "academicYear|season" → ObjectId
    for (const t of TERMS) {
        const d = (s) => new Date(`${s}T00:00:00.000Z`);
        const term = await AcademicTerm.findOneAndUpdate(
            { academicYear: t.academicYear, season: t.season },
            {
                $set: {
                    registrationStartDate: d(t.registrationStartDate),
                    registrationEndDate: d(t.registrationEndDate),
                    termStartDate: d(t.termStartDate),
                    termEndDate: d(t.termEndDate),
                    teachingStartDate: d(t.teachingStartDate),
                    teachingEndDate: d(t.teachingEndDate),
                    advisingDeadline: d(t.advisingDeadline),
                    wholeScheduleSwapDeadline: d(t.wholeScheduleSwapDeadline),
                },
            },
            { upsert: true, new: true, runValidators: true }
        );
        termMap.set(`${t.academicYear}|${t.season}`, term._id);
        console.log(`  ${t.academicYear} ${t.season}`);
    }

    // Pick stable term IDs for course records
    const winterTerm2425 = termMap.get('2024/2025|WINTER');
    const springTerm2425 = termMap.get('2024/2025|SPRING');
    const winterTerm2526 = termMap.get('2025/2026|WINTER');

    // 2. Courses (all CS/DMET + electives)
    console.log('\n── Courses');
    const allCourseDefs = [...CS_COURSES, ...ELECTIVE_COURSES];

    // First pass: create without prereqs to get all IDs
    const courseMap = new Map(); // courseCode → ObjectId
    const courseSemesterMap = new Map(); // courseCode → semester
    for (const c of allCourseDefs) {
        const course = await Course.findOneAndUpdate(
            { courseCode: c.courseCode },
            {
                $set: {
                    name: c.name,
                    creditHours: c.creditHours,
                    courseType: c.courseType,
                    curriculumPlacements: [{ faculty: c.faculty ?? 'MET', major: c.major, recommendedSemester: c.semester }],
                    offeringSeasons: c.seasons,
                    isEnglishRequirement: c.isEnglish ?? false,
                },
            },
            { upsert: true, new: true }
        );
        courseMap.set(c.courseCode, course._id);
        courseSemesterMap.set(c.courseCode, c.semester);
        console.log(`  ${c.courseCode} — ${c.name}`);
    }

    // Second pass: wire prerequisites now that all IDs exist
    for (const c of allCourseDefs) {
        if (!c.prereqs?.length) continue;
        const prereqIds = c.prereqs.map((code) => courseMap.get(code)).filter(Boolean);
        await Course.updateOne({ courseCode: c.courseCode }, { $set: { prerequisites: prereqIds } });
    }
    console.log(`  Prerequisites wired.`);

    // 3. Staff users
    console.log('\n── Staff');
    const advisorMap = new Map(); // email → User._id
    for (const u of STAFF_USERS) {
        const user = await upsertUser(u, passwordHash);
        if (u.role === 'ADVISOR') advisorMap.set(u.email, user._id);
    }

    // 4. Advising students
    console.log('\n── Advising students');
    for (const s of ADVISING_STUDENTS) {
        const user = await upsertUser(
            { fullName: s.fullName, email: s.email, role: 'STUDENT' },
            passwordHash
        );

        // Build course records from completed + failed + unattended lists
        const getTermForCourse = (code) => {
            const sem = courseSemesterMap.get(code);
            if (sem === 1) return termMap.get('2023/2024|WINTER');
            if (sem === 2) return termMap.get('2023/2024|SPRING');
            if (sem === 3) return termMap.get('2024/2025|WINTER');
            if (sem === 4) return termMap.get('2024/2025|SPRING');
            if (sem === 5) return termMap.get('2025/2026|WINTER');
            if (sem === 6) return termMap.get('2025/2026|SPRING');
            return termMap.get('2024/2025|WINTER');
        };

        const courseRecords = [];
        const addRecords = (codes, status) => {
            for (const code of (codes ?? [])) {
                const courseId = courseMap.get(code);
                if (!courseId) { console.warn(`    ⚠ course not found: ${code}`); continue; }
                courseRecords.push({
                    courseId,
                    academicTermId: getTermForCourse(code),
                    status,
                    grade: status === 'completed' ? pickGrade() : null,
                    attemptType: 'REGULAR',
                });
            }
        };
        addRecords(s.completedCourseCodes, 'completed');
        addRecords(s.failedCourseCodes, 'failed');
        addRecords(s.unattendedCourseCodes, 'unattended');

        const advisorId = advisorMap.get(s.advisorEmail) ?? null;

        const studentData = {
            userId: user._id,
            studentType: 'ADVISING',
            faculty: s.faculty,
            major: s.major,
            currentSemester: s.currentSemester,
            enrollmentStatus: 'active',
            academicStanding: s.academicStanding,
            assignedAdvisorId: advisorId,
            advisingReason: s.advisingReason,
            workflowStatus: s.workflowStatus,
            blockingStep: s.blockingStep ?? null,
            workflowLastUpdatedAt: new Date(),
            completedHours: s.completedHours,
            gpa: s.gpa,
            courseRecords,
            advisorHistory: advisorId
                ? [{ advisorId, assignedAt: new Date('2025-09-01'), unassignedAt: null }]
                : [],
        };

        await Student.findOneAndUpdate(
            { studentNumber: s.studentNumber },
            { $set: { ...studentData, userId: user._id, studentNumber: s.studentNumber } },
            { upsert: true, new: true, runValidators: true }
        );
        console.log(`  ${s.studentNumber} ${s.fullName} (${s.major}, sem ${s.currentSemester}, GPA ${s.gpa})`);
    }


    // 4.1 Req 62 — Student with submitted preferences but no draft
    console.log('\n── Req 62: Scheduling Preferences');

    const omar = await Student.findOne({
        studentNumber: '64-10011',
    });

    const req62TermId = termMap.get('2025/2026|SPRING');

    if (!omar || !req62TermId) {
        throw new Error('Req 62 test student or term not found');
    }

    await StudentSchedulingPreference.findOneAndUpdate(
        {
            studentId: omar._id,
            academicTermId: req62TermId,
        },
        {
            $set: {
                preferredDays: [1, 3, 5],
                avoidedDays: [6],
                preferredTimeRanges: [
                    { startTime: 540, endTime: 780 },
                ],
                avoidedTimeRanges: [
                    { startTime: 900, endTime: 1080 },
                ],
                preferredGroups: [],
                desiredDaysOff: [7],
                priorityOrder: [
                    'PREFERRED_TIME_RANGES',
                    'DESIRED_DAYS_OFF',
                    'PREFERRED_DAYS',
                    'AVOIDED_DAYS',
                    'AVOIDED_TIME_RANGES',
                ],
                note: 'I prefer morning classes and would like Sunday off.',
                submittedAt: new Date('2026-11-10T10:00:00Z'),
            },
        },
        { upsert: true, new: true, runValidators: true },
    );

    console.log('  Submitted preferences seeded for Omar Samir (64-10011)');


    // 5. Course Offerings & Processed Schedules (Req 54 Current Courses)
    console.log('\n── Course Offerings & Processed Schedules');
    const currentTermId = termMap.get('2025/2026|SPRING');
    if (currentTermId) {
        const currentCourseCodes = ['CSEN501', 'CSEN502', 'CSEN503', 'CSEN605', 'MATH501', 'DMET501', 'DMET502'];
       const offeringMap = new Map();

const demoMeetingsByCourse = {
    CSEN501: [
        { type: 'LECTURE', day: 1, startTime: '08:30', endTime: '10:00' },
        { type: 'TUTORIAL', day: 3, startTime: '10:30', endTime: '12:00' },
    ],
    CSEN502: [
        { type: 'LECTURE', day: 2, startTime: '08:30', endTime: '10:00' },
        { type: 'TUTORIAL', day: 4, startTime: '10:30', endTime: '12:00' },
    ],
    CSEN503: [
        { type: 'LECTURE', day: 3, startTime: '12:30', endTime: '14:00' },
        { type: 'TUTORIAL', day: 5, startTime: '08:30', endTime: '10:00' },
        { type: 'LAB', day: 6, startTime: '10:30', endTime: '12:00' },
    ],
    CSEN605: [
        { type: 'LECTURE', day: 4, startTime: '08:30', endTime: '10:00' },
        { type: 'TUTORIAL', day: 6, startTime: '12:30', endTime: '14:00' },
        { type: 'LAB', day: 1, startTime: '14:30', endTime: '16:00' },
    ],
    MATH501: [
        { type: 'LECTURE', day: 5, startTime: '12:30', endTime: '14:00' },
        { type: 'TUTORIAL', day: 2, startTime: '14:30', endTime: '16:00' },
    ],
    DMET501: [
        { type: 'LECTURE', day: 6, startTime: '14:30', endTime: '16:00' },
        { type: 'LAB', day: 2, startTime: '12:30', endTime: '14:00' },
    ],
    DMET502: [
        { type: 'LECTURE', day: 1, startTime: '10:30', endTime: '12:00' },
        { type: 'TUTORIAL', day: 3, startTime: '14:30', endTime: '16:00' },
        { type: 'LAB', day: 5, startTime: '10:30', endTime: '12:00' },
    ],
};

for (const code of currentCourseCodes) {
    const courseId = courseMap.get(code);
    if (!courseId) continue;

    const slots = (demoMeetingsByCourse[code] ?? []).map((meeting, index) => ({
        _id: new mongoose.Types.ObjectId(),
        ...meeting,
        groupNumber: 1,
        room: `C3.${201 + index}`,
        maximumCapacity: 35,
        assignedStudentCount: 5,
    }));

    const offering = await CourseOffering.findOneAndUpdate(
        { courseId, academicTermId: currentTermId },
        {
            $set: {
                isPublished: true,
                slots,
            },
        },
        { upsert: true, new: true },
    );

    offeringMap.set(code, offering);
}
        // Processed schedules for Layla (64-10001) and Youssef (64-10004)
        const layla = await Student.findOne({ studentNumber: '64-10001' });
        if (layla) {
            const laylaOfferings = ['CSEN502', 'CSEN503', 'CSEN605', 'DMET501']
                .map((code) => offeringMap.get(code))
                .filter(Boolean);
            await Schedule.findOneAndUpdate(
                { studentId: layla._id, academicTermId: currentTermId },
                {
                    $set: {
                        scheduleType: 'ADVISING',
                        state: 'PROCESSED',
                        version: 1,
                        courseAssignments: laylaOfferings.map((offering) => ({
                            courseOfferingId: offering._id,
                   assignedSlotIds: offering.slots
    .filter((slot) => slot.groupNumber === 1)
    .map((slot) => slot._id),
                            selectionType: 'MANDATORY',
                        })),
                    },
                },
                { upsert: true, new: true }
            );
            console.log(`  Processed schedule seeded for Layla Nasser (64-10001) with ${laylaOfferings.length} courses`);
        }

        const youssef = await Student.findOne({ studentNumber: '64-10004' });
        if (youssef) {
            const youssefOfferings = ['DMET501', 'DMET502', 'CSEN501', 'CSEN503']
                .map((code) => offeringMap.get(code))
                .filter(Boolean);
            await Schedule.findOneAndUpdate(
                { studentId: youssef._id, academicTermId: currentTermId },
                {
                    $set: {
                        scheduleType: 'ADVISING',
                        state: 'PROCESSED',
                        version: 1,
                        courseAssignments: youssefOfferings.map((offering) => ({
                            courseOfferingId: offering._id,
                            assignedSlotIds: offering.slots
    .filter((slot) => slot.groupNumber === 1)
    .map((slot) => slot._id),
                            selectionType: 'MANDATORY',
                        })),
                    },
                },
                { upsert: true, new: true }
            );
            console.log(`  Processed schedule seeded for Youssef Adel (64-10004) with ${youssefOfferings.length} courses`);
        }

        // 6. Pending Requests (Req 52 Pending-Request Filter)
        console.log('\n── Pending Requests (Req 52)');
        const advisor1Id = advisorMap.get('advisor1@guc.edu.eg');

        // 6.1 Slot Change Request for Mariam Tarek (64-10005)
        const mariam = await Student.findOne({ studentNumber: '64-10005' });
        const mariamOffering = offeringMap.get('CSEN501');
        if (mariam && mariamOffering) {
            const mariamSchedule = await Schedule.findOneAndUpdate(
                { studentId: mariam._id, academicTermId: currentTermId },
                {
                    $set: {
                        scheduleType: 'ADVISING',
                        state: 'READY_FOR_STUDENT_REVIEW',
                        version: 1,
                        courseAssignments: [{
                            courseOfferingId: mariamOffering._id,
                            assignedSlotIds: [mariamOffering.slots[0]._id],
                            selectionType: 'MANDATORY',
                        }],
                    },
                },
                { upsert: true, new: true }
            );
            await SlotChangeRequest.findOneAndUpdate(
                { studentId: mariam._id, courseOfferingId: mariamOffering._id },
                {
                    $set: {
                        scheduleId: mariamSchedule._id,
                        componentType: 'LECTURE',
                        currentSlotId: mariamOffering.slots[0]._id,
                        preferenceNote: 'Prefer afternoon slot due to commute time',
                        status: 'PENDING',
                        submittedAt: new Date(),
                    },
                },
                { upsert: true, new: true }
            );
            console.log(`  Pending SlotChangeRequest seeded for Mariam Tarek (64-10005)`);
        }

        // 6.2 Extra Hours Request for Salma Wael (64-10009)
        const salma = await Student.findOne({ studentNumber: '64-10009' });
        const extraCourseId = courseMap.get('CSEN605');
        if (salma && extraCourseId && advisor1Id) {
            await ExtraHoursRequest.findOneAndUpdate(
                { studentId: salma._id, academicTermId: currentTermId },
                {
                    $set: {
                        requestedByUserId: advisor1Id,
                        requestedHours: 4,
                        requestedCourses: [{
                            courseId: extraCourseId,
                            requestedHours: 4,
                            courseCategory: 'NEW',
                            costPerHour: 800,
                            calculatedCost: 3200,
                        }],
                        eligibilitySnapshot: { eligible: true, checks: { gpa: salma.gpa } },
                        requestStatus: 'SUBMITTED',
                        coordinatorDecision: 'PENDING',
                    },
                },
                { upsert: true, new: true }
            );
            console.log(`  Pending ExtraHoursRequest seeded for Salma Wael (64-10009)`);
        }

        // 6.3 Mandatory Course Removal Request for Mohamed Fathy (64-10002)
        const mohamed = await Student.findOne({ studentNumber: '64-10002' });
        const removalCourseId = courseMap.get('MATH401');
        if (mohamed && removalCourseId && advisor1Id) {
            await MandatoryCourseRemovalRequest.findOneAndUpdate(
                { studentId: mohamed._id, courseId: removalCourseId, academicTermId: currentTermId },
                {
                    $set: {
                        requestedByUserId: advisor1Id,
                        reason: 'Student eligible for makeup examination before semester enrollment',
                        status: 'PENDING',
                        submittedAt: new Date(),
                    },
                },
                { upsert: true, new: true }
            );
            console.log(`  Pending MandatoryCourseRemovalRequest seeded for Mohamed Fathy (64-10002)`);
        }

        // 6.4 Exit Exam Request for Karim Sherif (64-10008)
        const karim = await Student.findOne({ studentNumber: '64-10008' });
        const exitCourseId = courseMap.get('CSEN901');
        const advisor4Id = advisorMap.get('advisor4@guc.edu.eg');
        if (karim && exitCourseId && advisor4Id) {
            await ExitExamRequest.findOneAndUpdate(
                { studentId: karim._id, courseId: exitCourseId },
                {
                    $set: {
                        requestedByAdvisorId: advisor4Id,
                        reason: 'Final failed course preventing graduation in 8th semester',
                        status: 'PENDING',
                        submittedAt: new Date(),
                    },
                },
                { upsert: true, new: true }
            );
            console.log(`  Pending ExitExamRequest seeded for Karim Sherif (64-10008)`);
        }
    }

    console.log('\n✓ Seed complete.');
    console.log(`\nLogin credentials (all users): Password123!`);
    console.log('Sample advisor logins:');
    console.log('  advisor1@guc.edu.eg  (active, has 3 assigned students)');
    console.log('  advisor5@guc.edu.eg  (membership inactive — tests 403 on directory)');
    console.log('Sample student login:');
    console.log('  layla.nasser@student.guc.edu.eg');

    await mongoose.disconnect();
}

// Random but deterministic-looking grade
function pickGrade() {
    const grades = ['A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'D+', 'D'];
    return grades[Math.floor(Math.random() * grades.length)];
}

seed().catch((err) => { console.error(err); process.exit(1); });
