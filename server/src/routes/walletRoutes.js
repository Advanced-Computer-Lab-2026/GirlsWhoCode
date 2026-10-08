import { Router } from 'express';

import { isAuthenticated } from '../middleware/isAuthenticated.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { myWalletSchema } from '../validation/walletSchema.js';
import { getMyWallet } from '../controllers/walletController.js';

const router = Router();

router.get(
  '/me',
  isAuthenticated,
  validateRequest(myWalletSchema),
  getMyWallet,
);

export { router as walletRouter };