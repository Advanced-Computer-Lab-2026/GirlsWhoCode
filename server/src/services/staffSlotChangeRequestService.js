import mongoose from 'mongoose';

import { SlotChangeRequest } from '../models/SlotChangeRequest.js';
import { Student } from '../models/Student.js';
import { User } from '../models/User.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { Course } from '../models/Course.js';
import { Schedule } from '../models/Schedule.js';

import {
  buildStaffSlotChangeComparison,
} from './staffSlotChangeComparisonPolicy.js';

export async function listStaffSlotChangeRequests({
  actor,
  staffUserId,
  search = '',
  status,
  advisorId,
  courseCode,
  dateFrom,
  dateTo,
  page = 1,
  pageSize = 20,
}) {
  // Protect the service even when called outside the HTTP route.
  if (!['advisor', 'coordinator'].includes(actor)) {
    throw Object.assign(
      new Error('You cannot view staff slot-change requests.'),
      {
        status: 403,
        code: 'FORBIDDEN',
      },
    );
  }

  const studentScope = {
    'student.studentType': 'ADVISING',
  };

  // Advisors can only see their currently assigned advising students.
  if (actor === 'advisor') {
    studentScope['student.assignedAdvisorId'] =
      new mongoose.Types.ObjectId(staffUserId);
  }

  // Escape special characters so the search matches literal text.
  const searchText = search.trim();
  const searchPattern = searchText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const selectedCourseCode = courseCode
    ?.trim()
    .toUpperCase()
    .replace(/\s+/g, '');

  const needsDetails = Boolean(searchText || selectedCourseCode);

  const filters = {};

  if (status) {
    filters.status = status;
  }

  if (advisorId) {
    filters['student.assignedAdvisorId'] =
      new mongoose.Types.ObjectId(advisorId);
  }

  // Convert each submission timestamp to its Cairo calendar day.
  const submittedDay = {
    $dateToString: {
      format: '%Y-%m-%d',
      date: '$submittedAt',
      timezone: 'Africa/Cairo',
    },
  };

  // Include the entire start and end days.
  if (dateFrom || dateTo) {
    filters.$expr = {
      $and: [
        ...(dateFrom
          ? [{ $gte: [submittedDay, dateFrom] }]
          : []),

        ...(dateTo
          ? [{ $lte: [submittedDay, dateTo] }]
          : []),
      ],
    };
  }
  const detailsLookups = [
    {
      $lookup: {
        from: User.collection.name,
        localField: 'student.userId',
        foreignField: '_id',
        as: 'studentUser',
      },
    },
    {
      $lookup: {
        from: CourseOffering.collection.name,
        localField: 'courseOfferingId',
        foreignField: '_id',
        as: 'offering',
      },
    },
    {
      $lookup: {
        from: Course.collection.name,
        localField: 'offering.courseId',
        foreignField: '_id',
        as: 'course',
      },
    },
  ];

  const [result] = await SlotChangeRequest.aggregate([
    {
      $lookup: {
        from: Student.collection.name,
        localField: 'studentId',
        foreignField: '_id',
        as: 'student',
      },
    },
    {
      $unwind: '$student',
    },

    // Apply access restrictions before searching.
    {
      $match: studentScope,
    },

        // Filters narrow the authorized list; they cannot replace its scope.
    ...(Object.keys(filters).length
      ? [{ $match: filters }]
      : []),

    ...(needsDetails ? detailsLookups : []),

    ...(selectedCourseCode
      ? [{
          $match: {
            'course.courseCode': selectedCourseCode,
          },
        }]
      : []),

    // Apply search before pagination and counting.
    ...(searchText ? [
      {
        $match: {
          $or: [
            {
              'student.studentNumber': {
                $regex: searchPattern,
                $options: 'i',
              },
            },
            {
              'studentUser.fullName': {
                $regex: searchPattern,
                $options: 'i',
              },
            },
            {
              'course.courseCode': {
                $regex: searchPattern,
                $options: 'i',
              },
            },
          ],
        },
      },
    ] : []),

    {
      $facet: {
        data: [
          {
            $sort: {
              submittedAt: -1,
              _id: -1,
            },
          },
          {
            $skip: (page - 1) * pageSize,
          },
          {
            $limit: pageSize,
          },

            // Search/course filters already loaded these details.
          ...(needsDetails ? [] : detailsLookups),

          {
            $lookup: {
              from: User.collection.name,
              localField: 'student.assignedAdvisorId',
              foreignField: '_id',
              as: 'advisorUser',
            },
          },
          {
            $project: {
              _id: 0,
              id: { $toString: '$_id' },
              studentId: { $toString: '$studentId' },
              studentNumber: '$student.studentNumber',

              studentName: {
                $ifNull: [
                  { $arrayElemAt: ['$studentUser.fullName', 0] },
                  null,
                ],
              },
              advisorName: {
                $ifNull: [
                  { $arrayElemAt: ['$advisorUser.fullName', 0] },
                  null,
                ],
              },
              courseCode: {
                $ifNull: [
                  { $arrayElemAt: ['$course.courseCode', 0] },
                  null,
                ],
              },
              courseName: {
                $ifNull: [
                  { $arrayElemAt: ['$course.name', 0] },
                  null,
                ],
              },

              componentType: 1,
              status: 1,
              submittedAt: 1,
            },
          },
        ],
        count: [
          {
            $count: 'total',
          },
        ],
      },
    },
  ]);

  const total = result?.count?.[0]?.total ?? 0;

  return {
    data: result?.data ?? [],
    meta: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  };
}
export async function getStaffSlotChangeRequest({
  actor,
  staffUserId,
  requestId,
}) {
  if (!['advisor', 'coordinator'].includes(actor)) {
    throw Object.assign(
      new Error('You cannot view staff slot-change requests.'),
      {
        status: 403,
        code: 'FORBIDDEN',
      },
    );
  }

  if (!mongoose.isObjectIdOrHexString(requestId)) {
    throw Object.assign(new Error('Invalid request ID.'), {
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  }

  function notFound() {
    throw Object.assign(
      new Error('No accessible slot-change request was found.'),
      {
        status: 404,
        code: 'REQUEST_NOT_FOUND',
      },
    );
  }

  const request = await SlotChangeRequest.findById(requestId).lean();

  if (!request) notFound();

  // Check the student's current advisor before loading display details.
  const scope = {
    _id: request.studentId,
    studentType: 'ADVISING',
  };

  if (actor === 'advisor') {
    scope.assignedAdvisorId = staffUserId;
  }

  const student = await Student.findOne(scope)
    .select('studentNumber userId assignedAdvisorId')
    .lean();

  if (!student) notFound();

  const [studentUser, advisor, offering, responder] = await Promise.all([
    User.findById(student.userId)
      .select('fullName')
      .lean(),

    student.assignedAdvisorId
      ? User.findById(student.assignedAdvisorId)
          .select('fullName')
          .lean()
      : null,

    CourseOffering.findById(request.courseOfferingId)
      .select('courseId academicTermId slots')
      .populate('courseId', 'courseCode name')
      .lean(),

    request.respondedByUserId
      ? User.findById(request.respondedByUserId)
          .select('fullName')
          .lean()
      : null,
  ]);

  function slotDetails(slotId) {
    if (!slotId) return null;

    const slot = offering?.slots?.find(
      (item) => String(item._id) === String(slotId),
    );

    // Preserve the referenced ID if the slot no longer exists.
    return {
      id: String(slotId),
      available: Boolean(slot),
      type: slot?.type ?? null,
      groupNumber: slot?.groupNumber ?? null,
      day: slot?.day ?? null,
      startTime: slot?.startTime ?? null,
      endTime: slot?.endTime ?? null,
      room: slot?.room ?? null,
    };
  }

  return {
    id: String(request._id),

    studentId: String(request.studentId),
    studentNumber: student.studentNumber,
    studentName: studentUser?.fullName ?? null,
    advisorName: advisor?.fullName ?? null,

    scheduleId: String(request.scheduleId),
    courseOfferingId: String(request.courseOfferingId),

    termId: offering?.academicTermId
      ? String(offering.academicTermId)
      : null,

    courseCode: offering?.courseId?.courseCode ?? null,
    courseName: offering?.courseId?.name ?? null,

    componentType: request.componentType,
    currentSlot: slotDetails(request.currentSlotId),
    replacementSlot: slotDetails(request.replacementSlotId),

    preferenceNote: request.preferenceNote ?? null,
    status: request.status,
    responseNote: request.responseNote ?? null,
    responderName: responder?.fullName ?? null,

    respondedAt: request.respondedAt ?? null,
    submittedAt: request.submittedAt,
    withdrawnAt: request.withdrawnAt ?? null,
    updatedAt: request.updatedAt ?? null,
  };
}
export async function getStaffSlotChangeComparison(input) {
  // Reuse Req 46's role and current-advisor authorization.
  const request = await getStaffSlotChangeRequest(input);

  const schedule = await Schedule.findOne({
    _id: request.scheduleId,
    studentId: request.studentId,
    scheduleType: 'ADVISING',
  }).lean();

  if (
    !schedule ||
    String(schedule.academicTermId) !== request.termId
  ) {
    throw Object.assign(
      new Error(
        'The request schedule is unavailable or its term has changed.',
      ),
      {
        status: 409,
        code: 'INVALID_SCHEDULE_REFERENCE',
      },
    );
  }

  const offeringIds = [...new Set([
    request.courseOfferingId,
    ...schedule.courseAssignments.map(
      (item) => String(item.courseOfferingId),
    ),
  ])];

  const offerings = await CourseOffering.find({
    _id: { $in: offeringIds },
    academicTermId: schedule.academicTermId,
  })
    .populate('courseId', 'courseCode name')
    .lean();

  return buildStaffSlotChangeComparison({
    request,
    schedule,
    offerings,
  });
}