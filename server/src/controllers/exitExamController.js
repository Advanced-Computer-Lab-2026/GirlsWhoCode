import {
    createExitExamRequest,
    listExitExamRequests,
    reviewExitExamRequest,
} from '../services/exitExamService.js';

export async function createRequest(req, res, next) {
    try {
        const { studentId } = req.params;
        const advisorUserId = req.user.id;
        const { courseId, reason } = req.body;

        if (!courseId) {
            return res.status(400).json({
                error: {
                    code: 'COURSE_ID_REQUIRED',
                    message: 'Course ID is required to request an exit exam.',
                },
            });
        }

        const data = await createExitExamRequest({
            studentId,
            advisorUserId,
            courseId,
            reason,
        });

        res.status(201).json({
            data,
            message: 'Exit-exam request submitted successfully and is awaiting Coordinator review.',
        });
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({
                error: {
                    code: error.code || 'BAD_REQUEST',
                    message: error.message,
                },
            });
        }
        next(error);
    }
}

export async function listRequests(req, res, next) {
    try {
        const { studentId } = req.params;
        const { status } = req.query;
        const userRole = req.user.actor;
        const userId = req.user.id;

        const data = await listExitExamRequests({
            userRole,
            userId,
            studentId,
            status,
        });

        res.status(200).json({ data });
    } catch (error) {
        next(error);
    }
}

export async function decideRequest(req, res, next) {
    try {
        const { requestId } = req.params;
        const coordinatorUserId = req.user.id;
        const { decision, responseNote } = req.body;

        const data = await reviewExitExamRequest({
            requestId,
            coordinatorUserId,
            decision,
            responseNote,
        });

        res.status(200).json({
            data,
            message: `Exit-exam request ${data.status.toLowerCase()} successfully.`,
        });
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({
                error: {
                    code: error.code || 'BAD_REQUEST',
                    message: error.message,
                },
            });
        }
        next(error);
    }
}
