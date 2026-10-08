import {createCourse,getCourses,getCourseById,updateCourse,deleteCourse,} from '../services/courseService.js';
import {CourseCsvImportValidationError,importCoursesFromCsv,
} from '../services/courseCsvImportService.js';

//for requirement 18 (create course)
export async function createCourseController(req, res, next) {
    try {
        const course = await createCourse(req.validated.body);

        await course.populate('prerequisites', 'courseCode name');

        return res.status(201).json({data: course,});
    } catch (error) {
        if (error.code === 11000) { //duplicate key error
            return res.status(409).json({
                error: {
                    code: 'COURSE_CONFLICT',
                    message: 'A course with the same course code already exists.',
                },
            });
        }

        if (error.code === 'PREREQUISITE_NOT_FOUND') {
            return res.status(400).json({
                error: {
                    code: 'PREREQUISITE_NOT_FOUND',
                    message: error.message,
                    details: {
                        missingCourseCodes: error.missingCodes,
                    },
                },
            });
        }

        next(error);
    }
}

//for requirement 19 (view course catalog plus details of each course)
export async function getCoursesController(req, res, next) {
    try {
        const {page, pageSize} = req.validated.query;

        const result = await getCourses(page, pageSize);

        return res.status(200).json({
            data: result.courses,
            meta: {
                page,
                pageSize,
                total: result.total,
                totalPages: result.totalPages,
            },
        });
    } catch (error) {
        next(error);
    }
}

//for requirement 19 (view course catalog plus details of each course)
export async function getCourseController(req, res, next) {
    try {
        const course = await getCourseById(req.validated.params.courseId);

        if (!course) {
            return res.status(404).json({
                error: {
                    code: 'COURSE_NOT_FOUND',
                    message: 'Course not found.',
                },
            });
        }

        return res.status(200).json({
            data: course,
        });
    } catch (error) {
        next(error);
    }
}

//for requirement 20 (update course details)
export async function updateCourseController(req, res, next) {
    try {
        const course = await updateCourse(
            req.validated.params.courseId,
            req.validated.body
        );

        if (!course) {
            return res.status(404).json({
                error: {
                    code: 'COURSE_NOT_FOUND',
                    message: 'Course not found.',
                },
            });
        }

        return res.status(200).json({
            data: course,
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                error: {
                    code: 'COURSE_CONFLICT',
                    message: 'A course with the same course code already exists.',
                },
            });
        }

        if (error.code === 'PREREQUISITE_NOT_FOUND') {
            return res.status(400).json({
                error: {
                    code: 'PREREQUISITE_NOT_FOUND',
                    message: error.message,
                    details: {
                        missingCourseCodes: error.missingCodes,
                    },
                },
            });
        }

        next(error);
    }
}

//for requirement 21 (delete course)
export async function deleteCourseController(req, res, next) {
    try {
        const course = await deleteCourse(req.validated.params.courseId);

        if (!course) {
            return res.status(404).json({
                error: {
                    code: 'COURSE_NOT_FOUND',
                    message: 'Course not found.',
                },
            });
        }

        return res.status(204).send();
    } catch (error) {
        next(error);
    }
}

export async function importCoursesController(
  req,
  res,
  next,
) {
  try {
    if (
      typeof req.body !==
        'string' ||
      req.body.trim().length ===
        0
    ) {
      return res
        .status(400)
        .json({
          error: {
            code:
              'CSV_FILE_REQUIRED',

            message:
              'Please upload a non-empty CSV file.',
          },
        });
    }

    const result =
      await importCoursesFromCsv(
        req.body,
      );

    return res
      .status(200)
      .json({
        data: {
          message:
            'Courses imported successfully.',

          ...result,
        },
      });
  } catch (error) {
    if (
      error instanceof
      CourseCsvImportValidationError
    ) {
      return res
        .status(400)
        .json({
          error: {
            code: error.code,

            message:
              error.message,

            details: {
              rows:
                error.rowErrors,
            },
          },
        });
    }

    if (
      error.code === 11000
    ) {
      return res
        .status(409)
        .json({
          error: {
            code:
              'COURSE_CONFLICT',

            message:
              'A course code conflict occurred while importing the CSV.',
          },
        });
    }

    next(error);
  }
}