import mongoose from 'mongoose';
import { Student } from '../../models/Student.js';
import { User } from '../../models/User.js';
import { SlotChangeRequest } from '../../models/SlotChangeRequest.js';
import { ExtraHoursRequest } from '../../models/ExtraHoursRequest.js';
import { MandatoryCourseRemovalRequest } from '../../models/MandatoryCourseRemovalRequest.js';
import { ExitExamRequest } from '../../models/ExitExamRequest.js';
import { buildDirectoryPipeline } from './query.js';

// Internal data reader; HTTP callers must pass the directory authorization policy.
export async function readAdvisingDirectory(options = {}) {
    for (const field of ['advisingReason', 'workflowStatus']) {
        if (options[field] !== undefined &&
            !Student.schema.path(field).enumValues.includes(options[field])) {
            throw new TypeError(`Invalid ${field}.`);
        }
    }
    const pipeline = buildDirectoryPipeline(options, {
        userCollection: User.collection.name,
        requestCollections: {
            slot_change: SlotChangeRequest.collection.name,
            extra_hours: ExtraHoursRequest.collection.name,
            mandatory_course_removal: MandatoryCourseRemovalRequest.collection.name,
            exit_exam: ExitExamRequest.collection.name,
        },
        castId: (id) => new mongoose.Types.ObjectId(id),
    });
    const [result] = await Student.aggregate(pipeline);
    const total = result?.count[0]?.total ?? 0;
    const page = options.page ?? 1;
    const pageSize = options.pageSize ?? 20;
    return {
        data: result?.data ?? [],
        meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
}
