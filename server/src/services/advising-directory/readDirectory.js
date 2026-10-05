import mongoose from 'mongoose';
import { Student } from '../../models/Student.js';
import { User } from '../../models/User.js';
import { buildDirectoryPipeline } from './query.js';

// Deliberately unmounted: shared session/role middleware must protect callers.
// Returns internal database field names; the approved API adapter belongs at
// the controller boundary once the feature contract is agreed.
export async function readAdvisingDirectory(options = {}) {
    for (const field of ['advisingReason', 'workflowStatus']) {
        if (options[field] !== undefined &&
            !Student.schema.path(field).enumValues.includes(options[field])) {
            throw new TypeError(`Invalid ${field}.`);
        }
    }
    const pipeline = buildDirectoryPipeline(options, {
        userCollection: User.collection.name,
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
