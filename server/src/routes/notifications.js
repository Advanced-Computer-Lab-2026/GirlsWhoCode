import { Router } from 'express';
import { isAuthenticated } from '../middleware/isAuthenticated.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
    getMyNotifications,
    markMyNotificationRead,
} from '../controllers/notificationController.js';
import {
    notificationListSchema,
    notificationReadSchema,
} from '../validation/notificationSchemas.js';

const router = Router();

router.get(
    '/',
    isAuthenticated,
    validateRequest(notificationListSchema),
    getMyNotifications,
);

router.patch(
    '/:notificationId/read',
    isAuthenticated,
    validateRequest(notificationReadSchema),
    markMyNotificationRead,
);

export default router;