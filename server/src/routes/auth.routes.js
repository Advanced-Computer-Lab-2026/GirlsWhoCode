import express from 'express';
import { login } from '../controllers/auth.controller.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { loginSchema } from '../validation/auth.validation.js';

const router = express.Router();

router.post('/login', validateRequest(loginSchema), login);

export default router;
