// Internal query builder, not an HTTP contract. Call only after route authorization
// and strict request validation have been supplied by the shared foundation.
const validPendingTypes = ['slot_change', 'extra_hours', 'mandatory_course_removal', 'exit_exam', 'any'];
export const ADVISOR_ACTION_BLOCKS = Object.freeze([
    'ADVISOR_DRAFT_REQUIRED',
    'ADVISOR_REVIEW_REQUIRED',
    'ADVISOR_CHANGE_REVIEW_REQUIRED',
]);
const validSorts = ['student-number', 'name-asc', 'name-desc'];

export function buildDirectoryPipeline(options, { userCollection, requestCollections, castId }) {
    const {
        search = '', advisorId, major, advisingReason, workflowStatus,
        page = 1, pageSize = 20, pendingRequestType, sort = 'student-number', attentionOnly = false,
    } = options;
    if (!validSorts.includes(sort)) throw new TypeError('Invalid directory sort.');
    if (typeof attentionOnly !== 'boolean') throw new TypeError('Invalid attention flag.');
    if (attentionOnly && !advisorId) throw new TypeError('Advisor ID is required for attention queue.');
    if (pendingRequestType !== undefined) {
        if (typeof pendingRequestType !== 'string' || !validPendingTypes.includes(pendingRequestType)) {
            throw new TypeError('Invalid pendingRequestType.');
        }
        if (!requestCollections) {
            throw new Error('requestCollections context is required for pending-request filtering.');
        }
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
    // Only actual advisor-owned blocking steps belong in the personal queue.
    // Student, coordinator, payment and processing steps are excluded.
    if (attentionOnly) match.blockingStep = { $in: ADVISOR_ACTION_BLOCKS };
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

    function makePendingLookup(type, as) {
        if (type === 'slot_change') {
            return {
                $lookup: {
                    from: requestCollections.slot_change, localField: '_id', foreignField: 'studentId', as,
                    pipeline: [{ $match: { status: 'PENDING' } }, { $limit: 1 }],
                },
            };
        }
        if (type === 'extra_hours') {
            return {
                $lookup: {
                    from: requestCollections.extra_hours, localField: '_id', foreignField: 'studentId', as,
                    pipeline: [{ $match: { requestStatus: 'SUBMITTED', coordinatorDecision: 'PENDING' } }, { $limit: 1 }],
                },
            };
        }
        if (type === 'mandatory_course_removal') {
            return {
                $lookup: {
                    from: requestCollections.mandatory_course_removal, localField: '_id', foreignField: 'studentId', as,
                    pipeline: [{ $match: { status: 'PENDING' } }, { $limit: 1 }],
                },
            };
        }
        if (type === 'exit_exam') {
            return {
                $lookup: {
                    from: requestCollections.exit_exam, localField: '_id', foreignField: 'studentId', as,
                    pipeline: [{ $match: { status: 'PENDING' } }, { $limit: 1 }],
                },
            };
        }
    }

    const pipeline = [{ $match: match }];

    if (pendingRequestType === 'any') {
        pipeline.push(
            makePendingLookup('slot_change', '_p_slot'),
            makePendingLookup('extra_hours', '_p_extra'),
            makePendingLookup('mandatory_course_removal', '_p_mcr'),
            makePendingLookup('exit_exam', '_p_exit'),
            {
                $match: {
                    $or: [
                        { '_p_slot.0': { $exists: true } },
                        { '_p_extra.0': { $exists: true } },
                        { '_p_mcr.0': { $exists: true } },
                        { '_p_exit.0': { $exists: true } },
                    ],
                },
            }
        );
    } else if (pendingRequestType) {
        pipeline.push(
            makePendingLookup(pendingRequestType, '_pendingRequests'),
            { $match: { '_pendingRequests.0': { $exists: true } } }
        );
    }

    pipeline.push(
        join('userId', 'studentUser'),
        { $unwind: { path: '$studentUser', preserveNullAndEmptyArrays: true } }
    );
    const text = search.trim();
    if (text) {
        const literal = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        pipeline.push({ $match: { $or: [
            { studentNumber: text },
            { 'studentUser.fullName': { $regex: literal, $options: 'i' } },
            { 'studentUser.gucEmail': { $regex: literal, $options: 'i' } },
        ] } });
    }
    const sortStages = attentionOnly
        ? [{ $sort: { workflowLastUpdatedAt: 1, studentNumber: 1, _id: 1 } }]
        : sort === 'student-number'
            ? [{ $sort: { studentNumber: 1, _id: 1 } }]
            : [
                { $addFields: { _sortName: { $toLower: { $ifNull: ['$studentUser.fullName', ''] } } } },
                { $sort: { _sortName: sort === 'name-asc' ? 1 : -1, studentNumber: 1, _id: 1 } },
            ];
    pipeline.push({ $facet: {
        data: [
            ...sortStages,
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
