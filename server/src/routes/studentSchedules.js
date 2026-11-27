import { Router } from "express";
import { requireCsrfToken } from '../middleware/csrfProtection.js';
import { draftSlotOptionsSchema, assignDraftSlotsSchema } from '../validation/advisingSlotAssignmentSchemas.js';
import { draftSlotAssignmentController } from '../controllers/advisingSlotAssignmentController.js';
import { validateRequest } from "../middleware/validateRequest.js";
import {
  requireFeatureUser,
  requireFeatureActors,
} from "../middleware/requireFeatureUser.js";
import { selectMandatoryCourseController } from "../controllers/advisingMandatoryCourseSelectionController.js";
import {
  createAdvisingDraftSchema,
  getRegisteredCoursesSchema,
  getRegisteredCourseDetailsSchema,
  getStudentScheduleSchema,
  getEligibleSwapGroupsSchema,
  getMandatoryCourseCandidatesSchema,
  getAdvisingEligibleCoursesSchema,
  addEligibleCourseSchema,
  removeNonMandatoryCourseSchema,
  getAdvisingCreditHoursSchema,
  getAdvisingAvailableSlotsSchema,
  assignStandardScheduleSchema,
  getStudentPreferencesSchema,
  updateStudentPreferencesSchema,
  selectMandatoryCourseSchema,
} from "../validation/studentScheduleSchemas.js";
import { submitMandatoryRemoval } from "../services/mandatoryCourseRemovalSubmissionService.js";
import { z } from "zod";
import {
  createAdvisingDraftController,
  getRegisteredCoursesController,
  getRegisteredCourseDetailsController,
  getStudentScheduleController,
  getEligibleSwapGroupsController,
  getMandatoryCourseCandidatesController,
  assignStandardScheduleController,
  readStandardScheduleStatusesController,
  readStandardScheduleAvailabilityController,
  getStudentPreferencesController,
  updateStudentPreferencesController,
} from "../controllers/studentScheduleController.js";

import {
  bachelorProjectOptionsSchema,
  assignBachelorProjectSchema,
} from "../validation/bachelorProjectSchemas.js";

import {
  getBachelorProjectOptionsController,
  assignBachelorProjectController,
} from "../controllers/bachelorProjectController.js";

import { getAdvisingAvailableSlotsController } from "../controllers/advisingAvailableSlotsController.js";

import { getAdvisingCreditHoursController } from "../controllers/advisingCreditHoursController.js";

import { addEligibleCourseController, removeNonMandatoryCourseController } from '../controllers/advisingCourseSelectionController.js';

import { getAdvisingEligibleCoursesController, getAdvisingEligibleCoursesPreviewController } from "../controllers/advisingEligibleCoursesController.js";

import { changeDraftSlotGroupSchema } from '../validation/advisingSlotChangeSchemas.js';
import { changeAdvisingDraftSlotGroupController } from '../controllers/advisingSlotChangeController.js';

import { removeDraftSlotGroupSchema } from '../validation/advisingSlotRemovalSchemas.js';
import { removeAdvisingDraftSlotGroupController } from '../controllers/advisingSlotRemovalController.js';

import { validateAdvisingDraftController } from '../controllers/advisingDraftValidationController.js';
import { markAdvisingScheduleReadyController } from '../controllers/advisingReadyForReviewController.js';
import { processAdvisingScheduleController } from '../controllers/advisingProcessingController.js';
import { reopenAdvisingScheduleController } from '../controllers/advisingReopeningController.js';
import { reopenAdvisingScheduleSchema } from '../validation/advisingReopeningSchemas.js';

const mandatoryRemovalSchema = z.object({
  params: z.object({
    studentId: z.string().regex(/^[0-9a-fA-F]{24}$/),
  }).strict(),

  query: z.object({}).strict(),

  body: z.object({
    termId: z.string().regex(/^[0-9a-fA-F]{24}$/),
    courseId: z.string().regex(/^[0-9a-fA-F]{24}$/),

    reasonCode: z.enum([
      "FIRST_MAKEUP",
      "SECOND_MAKEUP",
      "OVER_157_HOURS",
      "RESTRICTED_COURSE_PAIR",
    ]),

    reason: z.string().trim().min(10).max(2000),
  }).strict(),
}).strict();

const router = Router();

// Requirement 82: reopen a processed schedule with an audited reason.
router.patch('/:studentId/advising-schedules/reopen', requireFeatureUser,
  requireFeatureActors('advisor', 'coordinator'), requireCsrfToken,
  validateRequest(reopenAdvisingScheduleSchema), reopenAdvisingScheduleController);

// Requirement 81: finalize a ready schedule after revalidation and workflow checks.
router.patch('/:studentId/advising-schedules/process', requireFeatureUser,
  requireFeatureActors('advisor', 'coordinator'), requireCsrfToken,
  validateRequest(createAdvisingDraftSchema), processAdvisingScheduleController);

// Requirement 80: validate and mark an advising draft ready for student review.
router.patch('/:studentId/advising-drafts/ready-for-review', requireFeatureUser,
  requireFeatureActors('advisor', 'coordinator'), requireCsrfToken,
  validateRequest(createAdvisingDraftSchema), markAdvisingScheduleReadyController);

// Requirement 79: read-only validation; GET intentionally does not mutate the draft.
router.get('/:studentId/advising-draft-validation', requireFeatureUser,
  requireFeatureActors('advisor', 'coordinator'), validateRequest(getStudentScheduleSchema), validateAdvisingDraftController);

router.get('/:studentId/draft-slot-assignments', requireFeatureUser,
  requireFeatureActors('advisor', 'coordinator'), validateRequest(draftSlotOptionsSchema), draftSlotAssignmentController('options'));
router.post('/:studentId/draft-slot-assignments/:offeringId', requireFeatureUser,
  requireFeatureActors('advisor', 'coordinator'), requireCsrfToken,
  validateRequest(assignDraftSlotsSchema), draftSlotAssignmentController('assign'));

// Requirement 77: replace an existing assigned component group atomically.
router.patch('/:studentId/draft-slot-assignments/:offeringId/change-group', requireFeatureUser,
  requireFeatureActors('advisor', 'coordinator'), requireCsrfToken,
  validateRequest(changeDraftSlotGroupSchema), changeAdvisingDraftSlotGroupController);

// Requirement 78: remove one assigned component group while preserving the course.
router.delete('/:studentId/draft-slot-assignments/:offeringId/group', requireFeatureUser,
  requireFeatureActors('advisor', 'coordinator'), requireCsrfToken,
  validateRequest(removeDraftSlotGroupSchema), removeAdvisingDraftSlotGroupController);

// Requirements 32 and 33 grant students access to their own registrations only.
function requireOwnRegisteredCourses(req, res, next) {
  if (String(req.user.studentId) !== String(req.validated.params.studentId)) {
    return res.status(403).json({ message: "You can view only your own registered courses." });
  }
  next();
}

// Req 32: view registered courses + credit hours
router.get(
  "/:studentId/registered-courses",
  requireFeatureUser,
  requireFeatureActors("normal_student", "advising_student"),
  validateRequest(getRegisteredCoursesSchema),
  requireOwnRegisteredCourses,
  getRegisteredCoursesController,
);

// Req 31: view a student's weekly schedule
router.get(
  "/:studentId/schedule",
  requireFeatureUser,
  requireFeatureActors(
    "normal_student",
    "advising_student",
    "advisor",
    "coordinator",
    "administrator",
  ),
  validateRequest(getStudentScheduleSchema),
  getStudentScheduleController,
);

// Req 33: view assigned lecture/tutorial/lab details
router.get(
  "/:studentId/registered-courses/:courseOfferingId",
  requireFeatureUser,
  requireFeatureActors("normal_student", "advising_student"),
  validateRequest(getRegisteredCourseDetailsSchema),
  requireOwnRegisteredCourses,
  getRegisteredCourseDetailsController,
);

// Req 34: view eligible swap groups
router.get(
  "/:studentId/eligible-swap-groups",
  requireFeatureUser,
  requireFeatureActors("normal_student"),
  validateRequest(getEligibleSwapGroupsSchema),
  getEligibleSwapGroupsController,
);

// Req 62: open a new, empty advising draft (staff only).
router.post(
  "/:studentId/advising-drafts",
  requireFeatureUser,
  requireFeatureActors("advisor", "coordinator"),
  validateRequest(createAdvisingDraftSchema),
  createAdvisingDraftController,
);

// Req 70: read other eligible courses for an open advising draft (staff only).
router.get(
  "/:studentId/eligible-courses",
  requireFeatureUser,
  requireFeatureActors("advisor", "coordinator"),
  validateRequest(getAdvisingEligibleCoursesSchema),
  getAdvisingEligibleCoursesController,
);

// Req 70: read-only eligibility view for Academic Records; no draft is required.
router.get(
  "/:studentId/eligible-courses/preview",
  requireFeatureUser,
  requireFeatureActors("advisor", "coordinator"),
  validateRequest(getAdvisingEligibleCoursesSchema),
  getAdvisingEligibleCoursesPreviewController,
);

// Req 63: Select a mandatory course into the advising draft.
router.post(
  "/:studentId/mandatory-course-selections",
  requireFeatureUser,
  requireFeatureActors("advisor", "coordinator"),
  requireCsrfToken,
  validateRequest(selectMandatoryCourseSchema),
  selectMandatoryCourseController
);

// Req 71: add an eligible non-mandatory course to the existing ADVISING DRAFT.
router.post(
  '/:studentId/advising-draft-courses',
  requireFeatureUser,
  requireFeatureActors('advisor', 'coordinator'),
  requireCsrfToken,
  validateRequest(addEligibleCourseSchema),
  addEligibleCourseController,
);

// Req 72: remove a selected non-mandatory course and release reserved slot seats.
router.delete(
  '/:studentId/advising-draft-courses/:offeringId',
  requireFeatureUser,
  requireFeatureActors('advisor', 'coordinator'),
  requireCsrfToken,
  validateRequest(removeNonMandatoryCourseSchema),
  removeNonMandatoryCourseController,
);

// Req 75: view lecture/tutorial/lab slots of a chosen eligible course; no assignment.
router.get(
  "/:studentId/eligible-courses/:offeringId/slots",
  requireFeatureUser,
  requireFeatureActors("advisor", "coordinator"),
  validateRequest(getAdvisingAvailableSlotsSchema),
  getAdvisingAvailableSlotsController,
);

// Req 73: read selected, allowed, extra and remaining advising credit hours.
router.get(
  "/:studentId/advising-credit-hours",
  requireFeatureUser,
  requireFeatureActors("advisor", "coordinator"),
  validateRequest(getAdvisingCreditHoursSchema),
  getAdvisingCreditHoursController,
);

// Req 61: view mandatory-course candidates
router.get(
  "/:studentId/mandatory-course-candidates",
  requireFeatureUser,
  requireFeatureActors("advisor", "coordinator"),
  validateRequest(getMandatoryCourseCandidatesSchema),
  getMandatoryCourseCandidatesController,
);

// Req 64: Advisor submits a mandatory-course removal request.
router.post(
  "/:studentId/mandatory-course-removal-requests",
  requireFeatureUser,
  requireFeatureActors("advisor"),
  requireCsrfToken,
  validateRequest(mandatoryRemovalSchema),

  async (req, res, next) => {
    try {
      const data = await submitMandatoryRemoval({
        studentId: req.validated.params.studentId,
        ...req.validated.body,
        actor: req.user.actor,
        userId: req.user.id,
      });

      return res.status(201).json({ data });
    } catch (error) {
      if (Number.isInteger(error.status)) {
        return res.status(error.status).json({
          error: {
            code: error.code,
            message: error.message,
          },
        });
      }

      next(error);
    }
  }
);

router.get(
  "/standard-schedule-availability",
  requireFeatureUser,
  requireFeatureActors("coordinator"),
  validateRequest(z.object({
    query: z.object({
      termId: z.string().regex(/^[a-f0-9]{24}$/i),
      groupId: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
      major: z.string().trim().min(1).max(100),
      semester: z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int().min(1)),
    }).strict(),
  })),
  readStandardScheduleAvailabilityController,
);

router.get(
  "/standard-schedule-status",
  requireFeatureUser,
  requireFeatureActors("coordinator"),
  validateRequest(z.object({
    query: z.object({
      termId: z.string().regex(/^[a-f0-9]{24}$/i),
      studentIds: z.string().regex(/^[a-f0-9]{24}(?:,[a-f0-9]{24}){0,99}$/i),
    }).strict(),
  })),
  readStandardScheduleStatusesController,
);

// Req 30:
// Coordinator assigns/reassigns a Normal Student
// to a published standard schedule group.
router.patch(
  "/:studentId/standard-schedule",
  requireFeatureUser,
  requireFeatureActors("coordinator"),
  validateRequest(assignStandardScheduleSchema),
  assignStandardScheduleController,
);

// Req 58: staff view; Req 57: student view and update
router.get(
  "/:studentId/scheduling-preferences",
  requireFeatureUser,
  requireFeatureActors("advising_student", "advisor", "coordinator"),
  validateRequest(getStudentPreferencesSchema),
  getStudentPreferencesController,
);

router.put(
  "/:studentId/scheduling-preferences",
  requireFeatureUser,
  requireFeatureActors("advising_student"),
  validateRequest(updateStudentPreferencesSchema),
  updateStudentPreferencesController,
);

// Requirement 60: Bachelor-project scheduling
router.get(
  "/:studentId/bachelor-project/options",
  requireFeatureUser,
  requireFeatureActors("advisor", "coordinator"),
  validateRequest(bachelorProjectOptionsSchema),
  getBachelorProjectOptionsController,
);

router.post(
  "/:studentId/bachelor-project",
  requireFeatureUser,
  requireFeatureActors("advisor", "coordinator"),
  validateRequest(assignBachelorProjectSchema),
  assignBachelorProjectController,
);

export default router;
