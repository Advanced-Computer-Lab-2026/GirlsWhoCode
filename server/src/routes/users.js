import { Router } from 'express';

import { updateUserAccountStatus } from '../controllers/accountManagementController.js';
import { updateAccountStatusSchema } from '../validation/accountManagementSchemas.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { isAuthenticated } from '../middleware/isAuthenticated.js';
import { requireAdministrator } from '../middleware/requireAdministrator.js';

const router = Router();

router.patch(
    '/:userId/account-status',
    isAuthenticated,
    requireAdministrator,
    validateRequest(updateAccountStatusSchema),
    updateUserAccountStatus,
);

export default router;