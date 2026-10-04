import { Router } from 'express';

import {createAcademicTermController,updateAcademicTermController,} from '../controllers/academicTermController.js';

import {createAcademicTermSchema,updateAcademicTermSchema,} from '../validation/academicTermSchemas.js';

import { validateRequest } from '../middleware/validateRequest.js';

const router = Router();

router.post('/',validateRequest(createAcademicTermSchema),createAcademicTermController);

router.patch('/:termId',validateRequest(updateAcademicTermSchema),updateAcademicTermController);

export default router;