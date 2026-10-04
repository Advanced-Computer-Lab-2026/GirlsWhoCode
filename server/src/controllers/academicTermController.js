import {createAcademicTerm,updateAcademicTerm,} from '../services/academicTermService.js';

//requirement 16 - create a new academic term.
export async function createAcademicTermController(req, res, next) {
    try {
        const academicTerm = await createAcademicTerm(req.validated.body);
        return res.status(201).json({data: academicTerm,});

    } catch (error) {
        if (error.code === 11000) { //duplicate key error, meaning an academic term with the same academic year and season already exists
            return res.status(409).json({
                error: {
                    code: 'ACADEMIC_TERM_CONFLICT',
                    message: 'An academic term with the same academic year and season already exists.',
                },
            });
        }

        if (error.code === 'INVALID_DATE_RANGE') {
            return res.status(400).json({
                error: {
                    code: 'INVALID_DATE_RANGE',
                    message: error.message,
                },
            });
        }

        next(error);
    }
}

export async function updateAcademicTermController(req, res, next) {
    try {
        const academicTerm = await updateAcademicTerm(req.validated.params.termId,req.validated.body);

        if (!academicTerm) { //returns null if the academic term with the given ID does not exist
            return res.status(404).json({
                error: {
                    code: 'ACADEMIC_TERM_NOT_FOUND',
                    message: 'Academic term not found.',
                },
            });
        }

        return res.status(200).json({
            data: academicTerm,
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                error: {
                    code: 'ACADEMIC_TERM_CONFLICT',
                    message: 'An academic term with the same academic year and season already exists.',
                },
            });
        }

        if (error.code === 'INVALID_DATE_RANGE') {
            return res.status(400).json({
                error: {
                    code: 'INVALID_DATE_RANGE',
                    message: error.message,
                },
            });
        }

        next(error);
    }
}