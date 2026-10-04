import { Router } from 'express';

import {createCourseController,getCoursesController,getCourseController,updateCourseController,deleteCourseController,
} from '../controllers/courseController.js';

import {createCourseSchema,getCoursesSchema,getCourseSchema,updateCourseSchema,deleteCourseSchema,} from '../validation/courseSchemas.js';

import { validateRequest } from '../middleware/validateRequest.js';

const router = Router();

//for requirement 18 (create course)
router.post('/',validateRequest(createCourseSchema),createCourseController);

//for requirement 19 (view course catalog plus details of each course)
router.get('/',validateRequest(getCoursesSchema),getCoursesController
);

//for requirement 19 (view course catalog plus details of each course)
router.get('/:courseId',validateRequest(getCourseSchema),getCourseController);

//for requirement 20 (update course details)
router.patch('/:courseId',validateRequest(updateCourseSchema),updateCourseController);

//for requirement 21 (delete course)
router.delete('/:courseId',validateRequest(deleteCourseSchema),deleteCourseController);

export default router;