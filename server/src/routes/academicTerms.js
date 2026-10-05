import { Router } from 'express';

import {createAcademicTermController,updateAcademicTermController, getAcademicTermController} from '../controllers/academicTermController.js';

import {createAcademicTermSchema,updateAcademicTermSchema, getAcademicTermSchema} from '../validation/academicTermSchemas.js';

import { validateRequest } from '../middleware/validateRequest.js';

const router = Router();

router.post('/',validateRequest(createAcademicTermSchema),createAcademicTermController);

router.get('/',validateRequest(getAcademicTermSchema),getAcademicTermController);

router.patch('/:termId',validateRequest(updateAcademicTermSchema),updateAcademicTermController);

export default router;