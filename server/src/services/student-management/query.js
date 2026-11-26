
export function buildStudentDirectoryScope(
    options,
    { userCollection, castId }
) {
    const {
        search = '',
        studentType,
        advisorId,
        major,
        currentSemester,
        academicStanding,
        workflowStatus,
        blockingStep,
        accountStatus,
    } = options;

    const match = {};

    if (studentType !== undefined) {
        match.studentType = studentType;
    }

    if (advisorId !== undefined) {
        match.assignedAdvisorId = castId(advisorId);
    }

    if (major !== undefined) {
        match.major = major;
    }

    if (currentSemester !== undefined) {
        match.currentSemester = currentSemester;
    }

    if (academicStanding !== undefined) {
        match.academicStanding = academicStanding;
    }

    if (workflowStatus !== undefined) {
        match.workflowStatus = workflowStatus;
    }

    if (blockingStep !== undefined) {
        match.blockingStep = blockingStep;
    }

    const pipeline = [
        {
            $match: match,
        },

        {
            $lookup: {
                from: userCollection,
                localField: 'userId',
                foreignField: '_id',
                as: 'studentUser',
                pipeline: [
                    {
                        $project: {
                            _id: 1,
                            fullName: 1,
                            gucEmail: 1,
                            accountStatus: 1,
                        },
                    },
                ],
            },
        },

        {
            $unwind: {
                path: '$studentUser',
                preserveNullAndEmptyArrays: false,
            },
        },
    ];

    if (accountStatus !== undefined) {
        pipeline.push({
            $match: {
                'studentUser.accountStatus': accountStatus.toUpperCase(),
            },
        });
    }

    const text = search.trim();

    if (text) {
        const literal = text.replace(
            /[.*+?^${}()|[\]\\]/g,
            '\\$&'
        );

        pipeline.push({
            $match: {
                $or: [
                    {
                        studentNumber: {
                            $regex: literal,
                            $options: 'i',
                        },
                    },
                    {
                        'studentUser.fullName': {
                            $regex: literal,
                            $options: 'i',
                        },
                    },
                    {
                        'studentUser.gucEmail': {
                            $regex: literal,
                            $options: 'i',
                        },
                    },
                ],
            },
        });
    }

    return pipeline;
}

export function buildStudentDirectoryPipeline(options, dependencies) {
    const { page = 1, pageSize = 20, sort = 'student-number' } = options;
    if (!['student-number', 'name-asc', 'name-desc'].includes(sort)) {
        throw new TypeError('Invalid student directory sort.');
    }
    const pipeline = buildStudentDirectoryScope(options, dependencies);

    const sortStages = sort === 'student-number'
        ? [{ $sort: { studentNumber: 1, _id: 1 } }]
        : [
            { $addFields: { _sortName: { $toLower: { $ifNull: ['$studentUser.fullName', ''] } } } },
            { $sort: { _sortName: sort === 'name-asc' ? 1 : -1, studentNumber: 1, _id: 1 } },
        ];

    pipeline.push({
        $facet: {
            data: [
                ...sortStages,

                {
                    $skip: (page - 1) * pageSize,
                },

                {
                    $limit: pageSize,
                },

                {
                    $lookup: {
                        from: dependencies.userCollection,
                        localField: 'assignedAdvisorId',
                        foreignField: '_id',
                        as: 'advisor',
                        pipeline: [
                            {
                                $project: {
                                    _id: 1,
                                    fullName: 1,
                                    gucEmail: 1,
                                },
                            },
                        ],
                    },
                },

                {
                    $unwind: {
                        path: '$advisor',
                        preserveNullAndEmptyArrays: true,
                    },
                },

                {
                    $project: {
                        _id: 1,
                        studentNumber: 1,
                        studentType: 1,
                        major: 1,
                        currentSemester: 1,
                        academicStanding: 1,
                        assignedAdvisorId: 1,
                        workflowStatus: 1,
                        blockingStep: 1,
                        workflowLastUpdatedAt: 1,
                        studentUser: 1,
                        advisor: 1,
                    },
                },
            ],

            count: [
                {
                    $count: 'total',
                },
            ],
        },
    });

    return pipeline;
}
