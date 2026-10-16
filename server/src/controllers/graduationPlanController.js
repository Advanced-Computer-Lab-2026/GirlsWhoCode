import {
    getGraduationPlanContext,
    saveGraduationPlan,
    deleteGraduationPlan,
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
