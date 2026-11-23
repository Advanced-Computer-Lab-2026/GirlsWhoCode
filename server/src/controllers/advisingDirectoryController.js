import { readAdvisingDirectory } from '../services/advising-directory/readDirectory.js';
import { directoryStudent } from '../services/advising-directory/response.js';
import { readAdvisingStudent, readDirectoryOptions } from '../services/advising-directory/readDetails.js';
import { readAcademicHistory, readAcademicOverview, readTranscript } from '../services/advising-directory/readAcademicHistory.js';

export async function listAdvisingStudents(req, res, next) {
    try {
        const { scheduleStatus, advisingReason, scope = 'all', ...query } = req.validated.query;
        if (scope === 'mine' && req.user.actor !== 'advisor') {
            return res.status(403).json({ error: { code: 'ADVISOR_REQUIRED', message: 'Only an Advisor can open their assigned students.' } });
        }
        // 'My students' is bound to the authenticated advisor, never a user-provided ID.
        const advisorId = scope === 'mine' ? req.user.id : query.advisorId;
        const result = await readAdvisingDirectory({ ...query, advisorId, workflowStatus: scheduleStatus, advisingReason: advisingReason?.toUpperCase() });
        res.json({ data: result.data.map(directoryStudent), meta: result.meta });
    } catch (error) { next(error); }
}

// GET /api/advising-students/attention — scoped to the authenticated advisor,
// never to a user-supplied advisorId.
export async function getAdvisorAttention(req, res, next) {
    try {
        if (req.user.actor !== 'advisor') {
            return res.status(403).json({ error: { code: 'ADVISOR_REQUIRED', message: 'Advisor access required.' } });
        }
        const result = await readAdvisingDirectory({
            advisorId: req.user.id, attentionOnly: true,
            page: req.validated.query.page, pageSize: 4,
        });
        res.json({ data: result.data.map(directoryStudent), meta: result.meta });
    } catch (error) { next(error); }
}

export async function getAdvisingStudent(req, res, next) {
    try {
        const student = await readAdvisingStudent(req.validated.params.studentId);

        if (!student) {
            return res.status(404).json({
                error: {
                    code: 'STUDENT_NOT_FOUND',
                    message: 'Advising student not found.',
                },
            });
        }

        return res.json({
            data: {
                ...student,
                isAssignedToCurrentAdvisor:
                    req.user.actor === 'advisor' &&
                    student.assignedAdvisorId === req.user.id,
            },
        });
    } catch (error) {
        next(error);
    }
}

export async function getDirectoryOptions(_req, res, next) {
    try {
        res.json({ data: await readDirectoryOptions() });
    } catch (error) { next(error); }
}

export async function getAcademicHistory(req, res, next) {
    try {
        const { studentId } = req.validated.params;
        const { termId, overview } = req.validated.query;
        const history = overview === 'true'
            ? await readAcademicOverview(studentId)
            : await readAcademicHistory(studentId, termId, {
            includeNormal: req.academicReaderCanViewNormal,
            includePlannedCourses: req.academicReaderCanViewNormal,
        });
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
        const transcript = await readTranscript(studentId, academicYear, {
            includeNormal: req.academicReaderCanViewNormal,
        });
        if (!transcript) return res.status(404).json({ error: { code: 'STUDENT_NOT_FOUND', message: 'Advising student not found.' } });
        res.json({ data: transcript });
    } catch (error) {
        if (['INVALID_TERM', 'INVALID_ACADEMIC_YEAR', 'ACADEMIC_DATA_INCOMPLETE'].includes(error.code)) return res.status(error.status).json({ error: { code: error.code, message: error.message } });
        next(error);
    }
}
