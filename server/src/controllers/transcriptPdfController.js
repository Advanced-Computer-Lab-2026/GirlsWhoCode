import { readTranscript } from '../services/advising-directory/readAcademicHistory.js';
import { transcriptPdf } from '../services/advising-directory/transcriptPdf.js';

export async function downloadTranscript(req, res, next) {
    try {
        const { studentId } = req.validated.params;
        const { academicYear } = req.validated.query;
        const transcript = await readTranscript(studentId, academicYear, {
            includeNormal: req.academicReaderCanViewNormal,
        });
        if (!transcript) return res.status(404).json({ error: { code: 'STUDENT_NOT_FOUND', message: 'Advising student not found.' } });
        const pdf = await transcriptPdf(transcript);
        res.type('application/pdf').attachment(`transcript-${studentId}-${academicYear.replace('/', '-')}.pdf`).send(pdf);
    } catch (error) {
        if (['INVALID_ACADEMIC_YEAR', 'ACADEMIC_DATA_INCOMPLETE'].includes(error.code)) return res.status(error.status).json({ error: { code: error.code, message: error.message } });
        next(error);
    }
}
