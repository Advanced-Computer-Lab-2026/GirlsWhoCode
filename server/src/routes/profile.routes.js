import express from 'express';
import { getMe, removeProfilePicture, verifyPictureAccount, saveProfilePicture } from '../controllers/profile.controller.js';
import { isAuthenticated } from '../middleware/isAuthenticated.js';

import { maxPictureBytes, pictureMimeTypes } from '../services/profilePicture.js';

const router = express.Router();

router.get('/me', isAuthenticated, getMe);

const parsePhoto = express.raw({ type: pictureMimeTypes, limit: maxPictureBytes, inflate: false });

router.put('/me/picture', isAuthenticated, verifyPictureAccount, (req, res, next) => {
    parsePhoto(req, res, (error) => {
        if (error?.status === 413) {
            return res.status(413).json({ error: { message: 'Choose an image no larger than 5 MB.' } });
        }
        if (error?.status === 415) {
            return res.status(415).json({ error: { message: 'Send an uncompressed JPEG, PNG, or WebP upload.' } });
        }
        return next(error);
    });
}, saveProfilePicture);
router.delete('/me/picture', isAuthenticated, verifyPictureAccount, removeProfilePicture);

export default router;
