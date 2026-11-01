import { Router } from "express";

import { assignAdvisor } from "../controllers/advisingStudentController.js";
import { validateRequest } from "../middleware/validateRequest.js";
import { assignAdvisorSchema } from "../validation/advisingStudentSchema.js";
import { requireAdvisingReader } from '../middleware/requireAdvisingReader.js';
import { getMyAssignedAdvisor } from "../controllers/studentAdvisorController.js";
import { getMyAssignedAdvisorSchema } from "../validation/studentAdvisorSchema.js";
import {
    directoryListSchema,
    directoryDetailsSchema,
    directoryOptionsSchema,
    academicHistorySchema,
    transcriptSchema,
} from '../validation/advisingDirectorySchemas.js';
import {
    listAdvisingStudents,
    getAdvisingStudent,
    getDirectoryOptions,
    getAcademicHistory,
    getTranscript,
} from '../controllers/advisingDirectoryController.js';

import { requireAcademicReader } from '../middleware/requireAcademicReader.js';
import { downloadTranscript } from '../controllers/transcriptPdfController.js';
import { requireFeatureUser, requireFeatureActors } from '../middleware/requireFeatureUser.js';
import { graduationPlanRouter } from './graduationPlanRoutes.js';
import { exitExamRoutes } from './exitExamRoutes.js';
import {
    listSubmittedPlans,
    getSubmittedPlan,
    decidePlan,
} from '../controllers/graduationPlanController.js';

const router = Router();

router.get('/', requireAdvisingReader, validateRequest(directoryListSchema), listAdvisingStudents);
router.get('/filter-options', requireAdvisingReader, validateRequest(directoryOptionsSchema), getDirectoryOptions);

// Specific sub-resource routes must come before /:studentId to avoid shadowing
router.use('/exit-exam-requests', exitExamRoutes);
router.use('/:studentId/exit-exam-requests', exitExamRoutes);
router.get('/graduation-plans/submitted', requireFeatureUser, requireFeatureActors('advisor', 'coordinator'), listSubmittedPlans);
router.get('/graduation-plans/:planId', requireFeatureUser, requireFeatureActors('advisor', 'coordinator'), getSubmittedPlan);
router.post('/graduation-plans/:planId/decision', requireFeatureUser, requireFeatureActors('coordinator'), decidePlan);
router.use('/:studentId/graduation-plan', graduationPlanRouter);
router.get('/:studentId/academic-history', validateRequest(academicHistorySchema), requireAcademicReader, getAcademicHistory);
router.get('/:studentId/transcript/pdf', validateRequest(transcriptSchema), requireAcademicReader, downloadTranscript);
router.get('/:studentId/transcript', validateRequest(transcriptSchema), requireAcademicReader, getTranscript);

router.get(
  '/:studentId',
  requireFeatureUser,
  requireFeatureActors(
    'advisor',
    'coordinator',
    'administrator'
  ),
  validateRequest(directoryDetailsSchema),
  getAdvisingStudent
);


router.patch(
    "/advisor",
    requireFeatureUser,
    requireFeatureActors('coordinator'),
    validateRequest(assignAdvisorSchema),
    assignAdvisor,
);

router.get(
  '/me/advisor',
  requireFeatureUser,
  requireFeatureActors('advising_student'),
  validateRequest(getMyAssignedAdvisorSchema),
  getMyAssignedAdvisor,
);

export { router as advisingStudentRouter };
