import mongoose from 'mongoose';

import { SlotChangeRequest } from '../models/SlotChangeRequest.js';
import { Student } from '../models/Student.js';
import { User } from '../models/User.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { Course } from '../models/Course.js';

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