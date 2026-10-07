import mongoose from 'mongoose';
import { Student } from '../../models/Student.js';
import { User } from '../../models/User.js';
import { buildStudentDirectoryPipeline } from './query.js';
import { mapStudentDirectoryResult } from './response.js';

export async function readStudentDirectory(options = {}) {
    const pipeline = buildStudentDirectoryPipeline(options, {
        userCollection: User.collection.name,
        castId: (id) => new mongoose.Types.ObjectId(id),
    });

    const [result] = await Student.aggregate(pipeline);

    const total = result?.count[0]?.total ?? 0;
    const page = options.page ?? 1;
    const pageSize = options.pageSize ?? 20;

    return mapStudentDirectoryResult({
        data: result?.data ?? [],
        meta: {
            page,
            pageSize,
            total,
            totalPages: Math.ceil(total / pageSize),
        },
    });
}