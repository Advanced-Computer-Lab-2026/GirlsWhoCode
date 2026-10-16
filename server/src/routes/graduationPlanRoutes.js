import { Router } from 'express';
import {
    requireFeatureUser,
    requireFeatureActors,
} from '../middleware/requireFeatureUser.js';
import {
    getGraduationPlan,
    savePlan,
    removePlan,
} from '../controllers/graduationPlanController.js';

const router = Router({ mergeParams: true });

// Require authenticated session
router.use(requireFeatureUser);

// GET /api/advising-students/:studentId/graduation-plan
router.get(
    '/',
    requireFeatureActors('advisor', 'coordinator', 'advising_student'),
    getGraduationPlan
);

// POST /api/advising-students/:studentId/graduation-plan (Create / Save draft or final)
router.post(
    '/',
    requireFeatureActors('advisor'),
    savePlan
);

// PUT /api/advising-students/:studentId/graduation-plan (Update draft)
router.put(
    '/',
    requireFeatureActors('advisor'),
    savePlan
);

// DELETE /api/advising-students/:studentId/graduation-plan (Delete draft)
router.delete(
    '/',
    requireFeatureActors('advisor'),
    removePlan
);

export { router as graduationPlanRouter };
