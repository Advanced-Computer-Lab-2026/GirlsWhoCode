import { Router } from "express";

import { assignAdvisor } from "../controllers/advisingStudentController.js";
import { validateRequest } from "../middleware/validateRequest.js";
import { assignAdvisorSchema } from "../validation/advisingStudentSchema.js";
import { requireAdvisingReader } from '../middleware/requireAdvisingReader.js';
import { directoryListSchema, directoryDetailsSchema, directoryOptionsSchema } from '../validation/advisingDirectorySchemas.js';
import { listAdvisingStudents, getAdvisingStudent, getDirectoryOptions } from '../controllers/advisingDirectoryController.js';

const router = Router();

router.get('/', requireAdvisingReader, validateRequest(directoryListSchema), listAdvisingStudents);
router.get('/filter-options', requireAdvisingReader, validateRequest(directoryOptionsSchema), getDirectoryOptions);
router.get('/:studentId', requireAdvisingReader, validateRequest(directoryDetailsSchema), getAdvisingStudent);

router.patch(
  "/advisor",
  // TODO: Add shared Coordinator auth middleware once implemented.
  validateRequest(assignAdvisorSchema),
  assignAdvisor,
);

export { router as advisingStudentRouter };
