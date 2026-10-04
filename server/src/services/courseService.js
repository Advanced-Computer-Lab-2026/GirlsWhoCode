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
        courseCode: {$in: normalizedCodes},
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

//requirement 18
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

//for requirement 19 (view course catalog plus details of each course)
//get one page of courses from MongoDB, plus enough information to build pagination metadata.
export async function getCourses(page, pageSize) {
    const skip = (page - 1) * pageSize;

    const [courses, total] = await Promise.all([
        Course.find()
            .populate('prerequisites', 'courseCode name') //replace each prerequisite ObjectId with the referenced course, but only include its courseCode and name.
            .sort({courseCode: 1, _id: 1})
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

export async function getCourseById(courseId) {
    return Course.findById(courseId)
        .populate('prerequisites', 'courseCode name');
        //replace each prerequisite ObjectId with the referenced course, but only include its courseCode and name.
}

//requirement 20 (update course details)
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

//requirement 21 (delete course)
export async function deleteCourse(courseId) {
    return Course.findByIdAndDelete(courseId);
}