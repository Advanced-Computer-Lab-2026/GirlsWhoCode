import {
    listInAppNotifications,
    markInAppNotificationRead,
} from '../services/studentFeatureService.js';

function handleError(error, res, next) {
    if (error.status) {
        return res.status(error.status).json({
            error: {
                code: error.code,
                message: error.message,
            },
        });
    }

    next(error);
}

export async function getMyNotifications(req, res, next) {
    try {
        const result = await listInAppNotifications({
            userId: String(req.user._id),
            page: req.validated.query.page,
            pageSize: req.validated.query.pageSize,
        });

        return res.json(result);
    } catch (error) {
        return handleError(error, res, next);
    }
}

export async function markMyNotificationRead(req, res, next) {
    try {
        const data = await markInAppNotificationRead({
            userId: String(req.user._id),
            notificationId: req.validated.params.notificationId,
        });

        return res.json({ data });
    } catch (error) {
        return handleError(error, res, next);
    }
}