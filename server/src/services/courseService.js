
import { Course } from '../models/Course.js';

const ENGLISH_COURSE_CODES = new Set([
    'AS102',
    'SM101',
    'CPS402',
    'RPW401',
]);

function normalizeCourseCode(courseCode) {
    return courseCode.trim().toUpperCase().replace(/\s+/g, '');
}

function isEnglishRequirement(courseCode) {
    return ENGLISH_COURSE_CODES.has(normalizeCourseCode(courseCode));
}

async function resolvePrerequisites(prerequisiteCodes) {
    const normalizedCodes = [...new Set(
        prerequisiteCodes.map((courseCode) => normalizeCourseCode(courseCode))
    )];

    if (normalizedCodes.length === 0) {
        return [];
    }

    const prerequisiteCourses = await Course.find({
        courseCode: { $in: normalizedCodes },
    });

    const foundCodes = new Set(
        prerequisiteCourses.map((course) => course.courseCode)
    );

    const missingCodes = normalizedCodes.filter(
        (courseCode) => !foundCodes.has(courseCode)
    );

    if (missingCodes.length > 0) {
        const error = new Error(
            `Prerequisite course(s) not found: ${missingCodes.join(', ')}`
        );
        error.code = 'PREREQUISITE_NOT_FOUND';
        error.missingCodes = missingCodes;
        throw error;
    }

    return prerequisiteCourses.map((course) => course._id);
}

// Requirement 18 - Create course
export async function createCourse(data) {
    const normalizedCourseCode = normalizeCourseCode(data.courseCode);
    const prerequisiteIds = await resolvePrerequisites(data.prerequisites);

    return Course.create({
        ...data,
        courseCode: normalizedCourseCode,
        isEnglishRequirement: isEnglishRequirement(normalizedCourseCode),
        prerequisites: prerequisiteIds,
    });
}

// Requirement 19 - View course catalogue
export async function getCourses(page, pageSize) {
    const skip = (page - 1) * pageSize;

    const [courses, total] = await Promise.all([
        Course.find()
            .populate('prerequisites', 'courseCode name')
            .sort({ courseCode: 1, _id: 1 })
            .skip(skip)
            .limit(pageSize),
        Course.countDocuments(),
    ]);

    return {
        courses,
        total,
        totalPages: Math.ceil(total / pageSize),
    };
}

// Requirement 19 - View course details
export async function getCourseById(courseId) {
    return Course.findById(courseId)
        .populate('prerequisites', 'courseCode name');
}

// Requirement 20 - Update course
export async function updateCourse(courseId, updates) {
    const course = await Course.findById(courseId);

    if (!course) {
        return null;
    }

    if (updates.courseCode !== undefined) {
        updates.courseCode = normalizeCourseCode(updates.courseCode);
        updates.isEnglishRequirement = isEnglishRequirement(updates.courseCode);
    }

    if (updates.prerequisites !== undefined) {
        updates.prerequisites = await resolvePrerequisites(updates.prerequisites);
    }

    Object.assign(course, updates);

    await course.save();

    return course.populate('prerequisites', 'courseCode name');
}

// Requirement 21 - Delete course
export async function deleteCourse(courseId) {
    // Delete the selected course without blocking deletion.
    const deletedCourse = await Course.findByIdAndDelete(courseId);

    if (!deletedCourse) {
        return null;
    }

    // Remove its ObjectId from other courses' prerequisites arrays.
    await Course.updateMany(
        { prerequisites: deletedCourse._id },
        { $pull: { prerequisites: deletedCourse._id } }
    );

    // Preserve all other collections, including student academic history.
    return deletedCourse;
}
