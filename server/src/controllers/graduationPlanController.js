import {
    getGraduationPlanContext,
    saveGraduationPlan,
    deleteGraduationPlan,
    listSubmittedGraduationPlans,
    reviewSubmittedGraduationPlan,
    getSubmittedGraduationPlanById,
} from '../services/graduationPlanService.js';

export async function getGraduationPlan(req, res, next) {
    try {
        const { studentId } = req.params;
        const currentUserId = req.user.id;
        const currentUserActor = req.user.actor;

        const data = await getGraduationPlanContext(studentId, currentUserId, currentUserActor);
        res.json({ data });
    } catch (error) {
        next(error);
    }
}

export async function savePlan(req, res, next) {
    try {
        const { studentId } = req.params;
        const advisorUserId = req.user.id;
        const { courseAssignments = [], isDraft = true } = req.body;

        const result = await saveGraduationPlan({
            studentId,
            advisorUserId,
            courseAssignments,
            isDraft: Boolean(isDraft),
        });

        if (result.failed) {
            return res.status(422).json({
                error: {
                    code: 'VALIDATION_FAILED',
                    message: 'Graduation plan cannot be finalized yet. Please resolve the following requirement(s):',
                    errors: result.validation.errors,
                },
                validation: result.validation,
            });
        }

        res.status(200).json({
            data: result.plan,
            validation: result.validation,
            message: isDraft
                ? 'Unfinished graduation plan saved as private draft.'
                : 'Graduation plan finalized and submitted successfully.',
        });
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({
                error: {
                    code: error.code || 'BAD_REQUEST',
                    message: error.message,
                    errors: error.errors || [],
                },
            });
        }
        next(error);
    }
}

export async function removePlan(req, res, next) {
    try {
        const { studentId } = req.params;
        const advisorUserId = req.user.id;

        const result = await deleteGraduationPlan({
            studentId,
            advisorUserId,
        });

        res.json({ data: result });
    } catch (error) {
        next(error);
    }
}

export async function listSubmittedPlans(req, res, next) {
    try {
        const userRole = req.user.actor;
        const userId = req.user.id;
        const { search, status, advisorId, submissionDate, submittedFrom, submittedTo } = req.query;

        const data = await listSubmittedGraduationPlans({
            userRole,
            userId,
            search,
            status,
            advisorId,
            submissionDate,
            submittedFrom,
            submittedTo,
        });

        res.status(200).json({ data });
    } catch (error) {
        next(error);
    }
}

export async function getSubmittedPlan(req, res, next) {
    try {
        const { planId } = req.params;
        const userRole = req.user.actor;
        const userId = req.user.id;

        const data = await getSubmittedGraduationPlanById({
            planId,
            userRole,
            userId,
        });

        res.status(200).json({ data });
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

export async function decidePlan(req, res, next) {
    try {
        const { planId } = req.params;
        const coordinatorUserId = req.user.id;
        const { decision, responseNote } = req.body;

        const data = await reviewSubmittedGraduationPlan({
            planId,
            coordinatorUserId,
            decision,
            responseNote,
        });

        res.status(200).json({
            data,
            message:
                data.status === 'ACCEPTED'
                    ? 'Graduation plan accepted successfully.'
                    : 'Graduation plan rejected and returned to creating advisor as an editable private draft.',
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
