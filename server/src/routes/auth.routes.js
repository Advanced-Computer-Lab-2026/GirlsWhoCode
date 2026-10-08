import express from 'express';
import { login, logout } from '../controllers/auth.controller.js';
import { forgotPassword, resetPassword } from '../controllers/password-reset.controller.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { loginSchema, forgotPasswordSchema, resetPasswordSchema } from '../validation/auth.validation.js';

const router = express.Router();

router.post('/login', validateRequest(loginSchema), login);
router.post('/logout', logout);
router.post('/forgot-password', validateRequest(forgotPasswordSchema), forgotPassword);
router.post('/reset-password', validateRequest(resetPasswordSchema), resetPassword);

export default router;
