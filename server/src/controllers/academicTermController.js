import {
    createAcademicTerm,
    getAcademicTermById,
    getAcademicTermByYearAndSeason,
    getAcademicTerms,
    updateAcademicTerm,
} from '../services/academicTermService.js';

const calendarDateFields = [
    'registrationStartDate',
    'registrationEndDate',
    'termStartDate',
    'termEndDate',
    'teachingStartDate',
    'teachingEndDate',
    'advisingDeadline',
    'wholeScheduleSwapDeadline',
];

function serializeAcademicTerm(
    academicTerm
) {
    const data =
        typeof academicTerm.toObject ===
        'function'
            ? academicTerm.toObject()
            : { ...academicTerm };

    for (
        const field of
        calendarDateFields
    ) {
        if (
            data[field] instanceof
            Date
        ) {
            data[field] =
                data[
                    field
                ]
                    .toISOString()
                    .slice(0, 10);
        }
    }

    return data;
}

export async function createAcademicTermController(
    req,
    res,
    next
) {
    try {
        const academicTerm =
            await createAcademicTerm(
                req.validated.body
            );

        return res
            .status(201)
            .json({
                data:
                    serializeAcademicTerm(
                        academicTerm
                    ),
            });
    } catch (error) {
        if (
            error.code === 11000
        ) {
            return res
                .status(409)
                .json({
                    error: {
                        code:
                            'ACADEMIC_TERM_CONFLICT',

                        message:
                            'An academic term with the same academic year and season already exists.',
                    },
                });
        }

        if (
            error.code ===
            'INVALID_DATE_RANGE'
        ) {
            return res
                .status(400)
                .json({
                    error: {
                        code:
                            'INVALID_DATE_RANGE',

                        message:
                            error.message,
                    },
                });
        }

        next(error);
    }
}

export async function updateAcademicTermController(
    req,
    res,
    next
) {
    try {
        const academicTerm =
            await updateAcademicTerm(
                req.validated.params
                    .termId,

                req.validated.body
            );

        if (!academicTerm) {
            return res
                .status(404)
                .json({
                    error: {
                        code:
                            'ACADEMIC_TERM_NOT_FOUND',

                        message:
                            'Academic term not found.',
                    },
                });
        }

        return res
            .status(200)
            .json({
                data:
                    serializeAcademicTerm(
                        academicTerm
                    ),
            });
    } catch (error) {
        if (
            error.code === 11000
        ) {
            return res
                .status(409)
                .json({
                    error: {
                        code:
                            'ACADEMIC_TERM_CONFLICT',

                        message:
                            'An academic term with the same academic year and season already exists.',
                    },
                });
        }

        if (
            error.code ===
            'INVALID_DATE_RANGE'
        ) {
            return res
                .status(400)
                .json({
                    error: {
                        code:
                            'INVALID_DATE_RANGE',

                        message:
                            error.message,
                    },
                });
        }

        next(error);
    }
}

export async function getAcademicTermsController(
    req,
    res,
    next
) {
    try {
        const {
            academicYear,
            season,
        } = req.validated.query;

        if (
            academicYear &&
            season
        ) {
            const academicTerm =
                await getAcademicTermByYearAndSeason(
                    academicYear,
                    season
                );

            if (!academicTerm) {
                return res
                    .status(404)
                    .json({
                        error: {
                            code:
                                'ACADEMIC_TERM_NOT_FOUND',

                            message:
                                'Academic term not found.',
                        },
                    });
            }

            return res
                .status(200)
                .json({
                    data:
                        serializeAcademicTerm(
                            academicTerm
                        ),
                });
        }

        const academicTerms =
            await getAcademicTerms();

        return res
            .status(200)
            .json({
                data:
                    academicTerms.map(
                        serializeAcademicTerm
                    ),
            });
    } catch (error) {
        next(error);
    }
}

export async function getAcademicTermByIdController(
    req,
    res,
    next
) {
    try {
        const academicTerm =
            await getAcademicTermById(
                req.validated.params
                    .termId
            );

        if (!academicTerm) {
            return res
                .status(404)
                .json({
                    error: {
                        code:
                            'ACADEMIC_TERM_NOT_FOUND',

                        message:
                            'Academic term not found.',
                    },
                });
        }

        return res
            .status(200)
            .json({
                data:
                    serializeAcademicTerm(
                        academicTerm
                    ),
            });
    } catch (error) {
        next(error);
    }
}