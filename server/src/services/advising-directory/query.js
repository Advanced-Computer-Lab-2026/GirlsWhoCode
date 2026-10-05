// Internal query builder, not an HTTP contract. Call only after route authorization
// and strict request validation have been supplied by the shared foundation.
export function buildDirectoryPipeline(options, { userCollection, castId }) {
    const {
        search = '', advisorId, major, advisingReason, workflowStatus,
        page = 1, pageSize = 20, pendingRequestType,
    } = options;
    if (pendingRequestType) {
        throw new Error('Pending-request filtering is not implemented.');
    }
    if (!Number.isSafeInteger(page) || page < 1 ||
        !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100 ||
        !Number.isSafeInteger((page - 1) * pageSize)) {
        throw new TypeError('Invalid pagination.');
    }
    if (typeof search !== 'string' || search.length > 200) {
        throw new TypeError('Search must be text of at most 200 characters.');
    }
    const match = { studentType: 'ADVISING' };
    for (const [key, value] of Object.entries({ major, advisingReason, workflowStatus })) {
        if (value !== undefined) {
            if (typeof value !== 'string' || !value.trim()) throw new TypeError(`Invalid ${key}.`);
            match[key] = value.trim();
        }
    }
    if (advisorId !== undefined) {
        if (typeof advisorId !== 'string' || !/^[a-f\d]{24}$/i.test(advisorId)) {
            throw new TypeError('Invalid advisor ID.');
        }
        match.assignedAdvisorId = castId(advisorId);
    }
    const join = (localField, as) => ({
        $lookup: {
            from: userCollection, localField, foreignField: '_id', as,
            pipeline: [{ $project: { _id: 1, fullName: 1, gucEmail: 1, accountStatus: 1 } }],
        },
    });
    const pipeline = [
        { $match: match },
        join('userId', 'studentUser'),
        { $unwind: { path: '$studentUser', preserveNullAndEmptyArrays: true } },
    ];
    const text = search.trim();
    if (text) {
        const literal = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        pipeline.push({ $match: { $or: [
            { studentNumber: text },
            { 'studentUser.fullName': { $regex: literal, $options: 'i' } },
            { 'studentUser.gucEmail': { $regex: literal, $options: 'i' } },
        ] } });
    }
    pipeline.push({ $facet: {
        data: [
            { $sort: { studentNumber: 1, _id: 1 } },
            { $skip: (page - 1) * pageSize }, { $limit: pageSize },
            join('assignedAdvisorId', 'advisor'),
            { $unwind: { path: '$advisor', preserveNullAndEmptyArrays: true } },
            { $project: {
                _id: 1, studentNumber: 1, studentUser: 1, advisor: 1, assignedAdvisorId: 1,
                major: 1, enrollmentStatus: 1, advisingReason: 1,
                workflowStatus: 1, blockingStep: 1, workflowLastUpdatedAt: 1,
            } },
        ],
        count: [{ $count: 'total' }],
    } });
    return pipeline;
}
