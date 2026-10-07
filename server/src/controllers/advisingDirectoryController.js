import { readAdvisingDirectory } from '../services/advising-directory/readDirectory.js';
import { directoryStudent } from '../services/advising-directory/response.js';
import { readAdvisingStudent, readDirectoryOptions } from '../services/advising-directory/readDetails.js';
import { readAcademicHistory, readTranscript } from '../services/advising-directory/readAcademicHistory.js';

export async function listAdvisingStudents(req, res, next) {
    try {
        const { scheduleStatus, advisingReason, ...query } = req.validated.query;
        const result = await readAdvisingDirectory({ ...query, workflowStatus: scheduleStatus, advisingReason: advisingReason?.toUpperCase() });
        res.json({ data: result.data.map(directoryStudent), meta: result.meta });
    } catch (error) { next(error); }
}

export async function getAdvisingStudent(req, res, next) {
    try {
        const student = await readAdvisingStudent(req.validated.params.studentId);
        if (!student) return res.status(404).json({ error: { code: 'STUDENT_NOT_FOUND', message: 'Advising student not found.' } });
        res.json({ data: student });
    } catch (error) { next(error); }
}

export async function getDirectoryOptions(_req, res, next) {
    try {
        res.json({ data: await readDirectoryOptions() });
    } catch (error) { next(error); }
}

export async function getAcademicHistory(req, res, next) {
    try {
        const history = await readAcademicHistory(req.validated.params.studentId, req.validated.query.termId);
        if (!history) return res.status(404).json({ error: { code: 'STUDENT_NOT_FOUND', message: 'Advising student not found.' } });
        res.json({ data: history });
    } catch (error) {
        if (['INVALID_TERM', 'INVALID_ACADEMIC_YEAR', 'ACADEMIC_DATA_INCOMPLETE'].includes(error.code)) return res.status(error.status).json({ error: { code: error.code, message: error.message } });
        next(error);
    }
}

export async function getTranscript(req, res, next) {
    try {
        const { studentId } = req.validated.params;
        const { academicYear } = req.validated.query;
        const transcript = await readTranscript(studentId, academicYear);
        if (!transcript) return res.status(404).json({ error: { code: 'STUDENT_NOT_FOUND', message: 'Advising student not found.' } });
        res.json({ data: transcript });
    } catch (error) {
        if (['INVALID_TERM', 'INVALID_ACADEMIC_YEAR', 'ACADEMIC_DATA_INCOMPLETE'].includes(error.code)) return res.status(error.status).json({ error: { code: error.code, message: error.message } });
        next(error);
    }
}
