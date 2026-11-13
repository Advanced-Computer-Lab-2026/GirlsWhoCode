
import { Router } from 'express';
import { isAuthenticated } from '../middleware/isAuthenticated.js';
import { validateRequest } from '../middleware/validateRequest.js';

import {
    notificationListSchema,
    notificationReadSchema,
} from '../validation/notificationSchemas.js';

import {
    getMyNotifications,
    markMyNotificationRead,
    getUnreadNotificationCount,
} from '../controllers/notificationController.js';

const router = Router();

// Get the logged-in user's notifications
router.get(
    '/',
    isAuthenticated,
    validateRequest(notificationListSchema),
    getMyNotifications,
);

// Get the number of unread notifications
router.get(
    '/unread-count',
    isAuthenticated,
    getUnreadNotificationCount,
);

// Mark a notification as read
router.patch(
    '/:notificationId/read',
    isAuthenticated,
    validateRequest(notificationReadSchema),
    markMyNotificationRead,
);

export default router;
