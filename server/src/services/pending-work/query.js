
const PENDING_REQUEST_FILTERS = {
  group_swap: {
    studentField: "requesterStudentId",
    match: { status: "OPEN" },
  },
  slot_change: {
    studentField: "studentId",
    match: { status: "PENDING" },
  },
  extra_hours: {
    studentField: "studentId",
    match: {
      requestStatus: "SUBMITTED",
      coordinatorDecision: "PENDING",
    },
  },
  mandatory_course_removal: {
    studentField: "studentId",
    match: { status: "PENDING" },
  },
  exit_exam: {
    studentField: "studentId",
    match: { status: "PENDING" },
  },
};

export function buildPendingWorkPipeline(
  options,
  { userCollection, requestCollections, castId },
) {
  const {
    studentType,
    advisorId,
    requestType,
    page = 1,
    pageSize = 20,
  } = options;

  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(pageSize) ||
    pageSize < 1 ||
    pageSize > 100 ||
    !Number.isSafeInteger((page - 1) * pageSize)
  ) {
    throw new TypeError("Invalid pagination.");
  }

  if (
    studentType !== undefined &&
    !["NORMAL", "ADVISING"].includes(studentType)
  ) {
    throw new TypeError("Invalid student type.");
  }

  if (
    advisorId !== undefined &&
    (typeof advisorId !== "string" ||
      !/^[a-f\d]{24}$/i.test(advisorId))
  ) {
    throw new TypeError("Invalid advisor ID.");
  }

  if (
    requestType !== undefined &&
    requestType !== "any" &&
    !Object.hasOwn(PENDING_REQUEST_FILTERS, requestType)
  ) {
    throw new TypeError("Invalid request type.");
  }

  const match = {};

  if (studentType !== undefined) {
    match.studentType = studentType;
  }

  if (advisorId !== undefined) {
    match.assignedAdvisorId = castId(advisorId);
  }

  const pipeline = [{ $match: match }];

  if (requestType !== undefined) {
    const types =
      requestType === "any"
        ? Object.keys(PENDING_REQUEST_FILTERS)
        : [requestType];

    for (const type of types) {
      const config = PENDING_REQUEST_FILTERS[type];
      const collection = requestCollections[type];

      if (!collection) {
        throw new Error(`Missing request collection: ${type}.`);
      }

      pipeline.push({
        $lookup: {
          from: collection,
          localField: "_id",
          foreignField: config.studentField,
          as: `_pending_${type}`,
          pipeline: [
            { $match: config.match },
            { $limit: 1 },
          ],
        },
      });
    }

    pipeline.push({
      $match: {
        $or: types.map((type) => ({
          [`_pending_${type}.0`]: { $exists: true },
        })),
      },
    });
  }

  pipeline.push({
    $facet: {
      data: [
        { $sort: { studentNumber: 1, _id: 1 } },
        { $skip: (page - 1) * pageSize },
        { $limit: pageSize },

        {
          $lookup: {
            from: userCollection,
            localField: "userId",
            foreignField: "_id",
            as: "studentUser",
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
            path: "$studentUser",
            preserveNullAndEmptyArrays: false,
          },
        },

        {
          $lookup: {
            from: userCollection,
            localField: "assignedAdvisorId",
            foreignField: "_id",
            as: "advisor",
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
            path: "$advisor",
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

      count: [{ $count: "total" }],
    },
  });

  return pipeline;
}


export function buildPendingWorkGroupingPipeline(
  options,
  context,
) {
  const basePipeline = buildPendingWorkPipeline(
    {
      ...options,
      page: 1,
      pageSize: 20,
    },
    context,
  );

  // Reuse all student and request filters,
  // but exclude the paginated result facet.
  const matchingStages = basePipeline.slice(0, -1);

  const {
    userCollection,
  } = context;

  return [
    ...matchingStages,

    {
      $lookup: {
        from: userCollection,
        localField: "assignedAdvisorId",
        foreignField: "_id",
        as: "advisor",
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
        path: "$advisor",
        preserveNullAndEmptyArrays: true,
      },
    },

    ...buildPendingRequestCountStages(context.requestCollections),

    {
    $project: {
        studentType: 1,
        assignedAdvisorId: 1,
        advisor: 1,
        workflowStatus: 1,
        blockingStep: 1,
        pendingRequestCount: 1,
    },
    },
  ];
}

function buildPendingRequestCountStages(requestCollections) {
  const lookups = Object.entries(PENDING_REQUEST_FILTERS).map(
    ([type, config]) => {
      const collection = requestCollections[type];

      if (!collection) {
        throw new Error(`Missing request collection: ${type}.`);
      }

      return {
        $lookup: {
          from: collection,
          localField: "_id",
          foreignField: config.studentField,
          as: `_count_${type}`,
          pipeline: [
            { $match: config.match },
            { $count: "count" },
          ],
        },
      };
    },
  );

  const counts = Object.keys(PENDING_REQUEST_FILTERS).map(
    (type) => ({
      $ifNull: [
        {
          $arrayElemAt: [
            `$_count_${type}.count`,
            0,
          ],
        },
        0,
      ],
    }),
  );

  return [
    ...lookups,
    {
      $addFields: {
        pendingRequestCount: {
          $add: counts,
        },
      },
    },
  ];
}
