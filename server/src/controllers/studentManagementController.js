import { Student } from '../models/Student.js';
import { readStudentRequests } from '../services/pending-work/readStudentRequests.js';
import { readStudentDirectory } from '../services/student-management/readDirectory.js';
import { readStudentDetails } from '../services/student-management/readDetails.js';
import { readStudentDirectoryOptions } from '../services/student-management/readOptions.js';

export async function listStudents(req, res, next) {
    try {
        const result = await readStudentDirectory(req.validated.query);

        return res.status(200).json(result);
    } catch (error) {
        next(error);
    }
}

export async function getStudentDetails(req, res, next) {
    try {
        const student = await readStudentDetails(
            req.validated.params.studentId
        );

        if (!student) {
            return res.status(404).json({
                error: {
                    code: 'STUDENT_NOT_FOUND',
                    message: 'Student not found.',
                },
            });
        }

        return res.status(200).json({
            data: student,
        });
    } catch (error) {
        next(error);
    }

    
}
export async function getStudentDirectoryOptions(req, res, next) {
    try {
        const options = await readStudentDirectoryOptions();

        return res.status(200).json({
            data: options,
        });
    } catch (error) {
        next(error);
    }
}
export async function getStudentRequests(req, res, next) {
    try {
        const { studentId } = req.validated.params;
        const student = await Student.exists({ _id: studentId });
        if (!student) {
            return res.status(404).json({
                error: { code: 'STUDENT_NOT_FOUND', message: 'Student not found.' },
            });
        }
        const id = String(student._id);
        const requests = (await readStudentRequests([id], { includeHistory: true })).get(id);
        requests.sort((left, right) =>
            (right.submittedAt ?? '').localeCompare(left.submittedAt ?? '') || left.id.localeCompare(right.id)
        );
        return res.json({ data: requests });
    } catch (error) {
        next(error);
    }
}
