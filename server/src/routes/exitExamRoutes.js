import { Router } from 'express';
import {
    requireFeatureUser,
    requireFeatureActors,
} from '../middleware/requireFeatureUser.js';
import {
    createRequest,
    listRequests,
    decideRequest,
} from '../controllers/exitExamController.js';

const router = Router({ mergeParams: true });

router.use(requireFeatureUser);

// GET /api/advising-students/:studentId/exit-exam-requests
// or GET /api/exit-exam-requests
router.get(
    '/',
    requireFeatureActors('advisor', 'coordinator', 'advising_student'),
    listRequests
);

// POST /api/advising-students/:studentId/exit-exam-requests (Advisor creates request)
router.post(
    '/',
    requireFeatureActors('advisor'),
    createRequest
);

// PATCH /api/advising-students/exit-exam-requests/:requestId/decision (Coordinator approves/rejects)
router.patch(
    '/:requestId/decision',
    requireFeatureActors('coordinator'),
    decideRequest
);

export { router as exitExamRoutes };
