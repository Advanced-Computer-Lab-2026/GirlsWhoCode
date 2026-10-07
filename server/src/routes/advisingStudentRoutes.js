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

const router = Router();

router.get('/', requireAdvisingReader, validateRequest(directoryListSchema), listAdvisingStudents);
router.get('/filter-options', requireAdvisingReader, validateRequest(directoryOptionsSchema), getDirectoryOptions);

// Specific sub-resource routes must come before /:studentId to avoid shadowing
router.get('/:studentId/academic-history', validateRequest(academicHistorySchema), requireAcademicReader, getAcademicHistory);
router.get('/:studentId/transcript/pdf', validateRequest(transcriptSchema), requireAcademicReader, downloadTranscript);
router.get('/:studentId/transcript', validateRequest(transcriptSchema), requireAcademicReader, getTranscript);
router.get('/:studentId', requireAdvisingReader, validateRequest(directoryDetailsSchema), getAdvisingStudent);

router.patch(
    "/advisor",
    // TODO: Add shared Coordinator auth middleware once implemented.
    validateRequest(assignAdvisorSchema),
    assignAdvisor,
);

router.get(
  '/me/advisor',
  // TODO: Add requireActor('advising_student') when Gina's auth middleware is ready.
  validateRequest(getMyAssignedAdvisorSchema),
  getMyAssignedAdvisor,
);

export { router as advisingStudentRouter };
