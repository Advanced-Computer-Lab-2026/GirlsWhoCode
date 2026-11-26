import { notifyStudentEvent } from './workflowNotificationService.js';
import { Student } from '../models/Student.js';
import { Schedule } from '../models/Schedule.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { SlotChangeRequest } from '../models/SlotChangeRequest.js';
import { syncSlotChangeWorkflow } from './syncSlotChangeWorkflow.js';

import {
  staffSlotChangeDecisionSchema,
} from '../validation/staffSlotChangeRequestSchemas.js';

import {
  buildStaffSlotChangeComparison,
} from './staffSlotChangeComparisonPolicy.js';

import {
  assertOfferingTimetable,
} from './courseOfferingTimetablePolicy.js';

import {
  validateSlotGroups,
} from './advisingSlotGroupPolicy.js';

console.log('[DEBUG] Slot change decision service loaded');
const id = (value) => String(value);

function fail(status, code, message) {
  throw Object.assign(new Error(message), {
    status,
    code,
  });
}

function timestamp(value) {
  const number = value == null
    ? NaN
    : new Date(value).getTime();

  if (!Number.isFinite(number)) {
    fail(
      409,
      'INVALID_VERSION',
      'Reload the record before deciding.',
    );
  }

  return number;
}

function nextVersion(value) {
  return new Date(
    Math.max(Date.now(), timestamp(value) + 1),
  );
}

export async function decideStaffSlotChangeRequest({
  actor,
  staffUserId,
  requestId,
  input,
}) {
  console.log('[DEBUG] Decision function called', {
  requestId,
  decision: input?.decision,
});
  if (!['advisor', 'coordinator'].includes(actor)) {
    fail(
      403,
      'FORBIDDEN',
      'Advisor or Coordinator access is required.',
    );
  }

  const parsed = staffSlotChangeDecisionSchema.safeParse({
    params: { requestId },
    query: {},
    body: input,
  });

  if (!parsed.success) {
    fail(400, 'VALIDATION_ERROR', 'Check the decision fields.');
  }

  requestId = parsed.data.params.requestId;
  input = parsed.data.body;

  // Transaction retries re-run authorization and availability checks.
  return Schedule.db.transaction(async (session) => {
    const request = await SlotChangeRequest.findById(requestId)
      .session(session)
      .lean();

    if (!request) {
      fail(
        404,
        'REQUEST_NOT_FOUND',
        'No accessible slot-change request was found.',
      );
    }

    const studentScope = {
      _id: request.studentId,
      studentType: 'ADVISING',
    };

    if (actor === 'advisor') {
      studentScope.assignedAdvisorId = staffUserId;
    }

    const student = await Student.findOne(studentScope)
      .session(session)
      .lean();

    if (!student) {
      fail(
        404,
        'REQUEST_NOT_FOUND',
        'No accessible slot-change request was found.',
      );
    }

    if (request.status !== 'PENDING') {
      fail(
        409,
        'REQUEST_NOT_PENDING',
        'This request has already been resolved or withdrawn.',
      );
    }

    if (
      timestamp(request.updatedAt) !==
      timestamp(input.expectedUpdatedAt)
    ) {
      fail(
        409,
        'REQUEST_CHANGED',
        'The request changed. Reload its details before deciding.',
      );
    }

    const schedule = await Schedule.findOne({
      _id: request.scheduleId,
      studentId: request.studentId,
      scheduleType: 'ADVISING',
    })
      .session(session)
      .lean();

    if (
      !schedule ||
      schedule.state !== 'READY_FOR_STUDENT_REVIEW'
    ) {
      fail(
        409,
        'SCHEDULE_NOT_REVIEWABLE',
        'The schedule must be Ready for Student Review.',
      );
    }

    if (
      input.decision === 'APPROVED' &&
      timestamp(schedule.updatedAt) !==
        timestamp(input.expectedScheduleUpdatedAt)
    ) {
      fail(
        409,
        'SCHEDULE_CHANGED',
        'The timetable changed. Refresh the comparison before approving.',
      );
    }

    // Serialize with advisor reassignment and other student decisions.
    const studentLock = await Student.updateOne(
      {
        ...studentScope,
        assignedAdvisorId: student.assignedAdvisorId ?? null,
        updatedAt: student.updatedAt ?? { $exists: false },
      },
      {
        $set: {
          updatedAt: student.updatedAt == null
            ? new Date()
            : nextVersion(student.updatedAt),
        },
      },
      {
        session,
        timestamps: false,
      },
    );

    if (studentLock.matchedCount !== 1) {
      fail(
        409,
        'STUDENT_CHANGED',
        'The student assignment changed. Reload before deciding.',
      );
    }

    let assignments = schedule.courseAssignments;

    if (input.decision === 'APPROVED') {
      const offerings = await CourseOffering.find({
        academicTermId: schedule.academicTermId,
      })
        .session(session)
        .lean();

      const source = offerings.find(
        (item) => id(item._id) === id(request.courseOfferingId),
      );

      const comparison = buildStaffSlotChangeComparison({
        request: {
          id: id(request._id),
          studentId: id(request.studentId),
          courseOfferingId: id(request.courseOfferingId),
          componentType: request.componentType,
          currentSlot: { id: id(request.currentSlotId) },
          status: request.status,
        },
        schedule,
        offerings,
      });

      if (!comparison.requestSlotStillAssigned) {
        fail(
          409,
          'CURRENT_SLOT_CHANGED',
          'The requested original slot is no longer assigned.',
        );
      }

      const target = comparison.alternatives.find(
        (group) =>
          group.slotIds.includes(input.replacementSlotId),
      );

      if (!target) {
        fail(
          409,
          'INVALID_REPLACEMENT_SLOT',
          'Select a different group of the requested component in this offering.',
        );
      }

      if (!comparison.isPublished) {
        fail(
          409,
          'OFFERING_UNPUBLISHED',
          'This offering is unpublished.',
        );
      }

      if (target.isFull) {
        fail(
          409,
          'SLOT_FULL',
          'The selected group no longer has a free seat in every meeting.',
        );
      }

      if (target.hasClash) {
        fail(
          409,
          'TIMETABLE_CONFLICT',
          'The selected group clashes with the current timetable.',
        );
      }

      assertOfferingTimetable(source, offerings);

      const oldIds = comparison.currentGroup.slotIds;

      const assignment = schedule.courseAssignments.find(
        (item) => id(item.courseOfferingId) === id(source._id),
      );

      const nextIds = [
        ...assignment.assignedSlotIds
          .map(id)
          .filter((value) => !oldIds.includes(value)),
        ...target.slotIds,
      ];

      validateSlotGroups(source.slots, nextIds);

      const outgoing = source.slots.filter(
        (slot) => oldIds.includes(id(slot._id)),
      );

      if (
        outgoing.some(
          (slot) => slot.assignedStudentCount < 1,
        )
      ) {
        fail(
          409,
          'INCONSISTENT_CAPACITY',
          'The original group has no reserved seat to release.',
        );
      }

      // Protect clash checks against edits to other assigned offerings.
      const otherIds = new Set(
        schedule.courseAssignments.map(
          (item) => id(item.courseOfferingId),
        ),
      );

      otherIds.delete(id(source._id));

      for (const otherId of [...otherIds].sort()) {
        const other = offerings.find(
          (item) => id(item._id) === otherId,
        );

        const locked = await CourseOffering.updateOne(
          {
            _id: other._id,
            academicTermId: schedule.academicTermId,
            slots: other.slots,
            updatedAt: other.updatedAt ?? { $exists: false },
          },
          {
            $set: {
              updatedAt: other.updatedAt == null
                ? new Date()
                : nextVersion(other.updatedAt),
            },
          },
          {
            session,
            timestamps: false,
          },
        );

        if (locked.matchedCount !== 1) {
          console.log('[TIMETABLE_CHANGED DEBUG]', {
  offeringId: String(other._id),
  academicTermId: String(schedule.academicTermId),
  expectedSlots: other.slots,
  expectedUpdatedAt: other.updatedAt,
  matchedCount: locked.matchedCount,
});
          fail(
            409,
            'TIMETABLE_CHANGED',
            'An assigned offering changed. Refresh and try again.',
          );
        }
      }

      const increments = {};
      const arrayFilters = [];

      const changes = [
        ...oldIds.map((value) => [value, -1]),
        ...target.slotIds.map((value) => [value, 1]),
      ];

      changes.forEach(([value, delta], index) => {
        increments[
          `slots.$[seat${index}].assignedStudentCount`
        ] = delta;

        arrayFilters.push({
          [`seat${index}._id`]: value,
        });
      });

      const capacity = await CourseOffering.updateOne(
        {
          _id: source._id,
          academicTermId: schedule.academicTermId,
          isPublished: true,
          slots: source.slots,
        },
        { $inc: increments },
        {
          session,
          runValidators: true,
          arrayFilters,
        },
      );

      if (
        capacity.matchedCount !== 1 ||
        capacity.modifiedCount !== 1
      ) {
        fail(
          409,
          'CAPACITY_CHANGED',
          'Seats changed. Refresh the comparison and try again.',
        );
      }

      assignments = schedule.courseAssignments.map(
        (item) =>
          id(item.courseOfferingId) === id(source._id)
            ? { ...item, assignedSlotIds: nextIds }
            : item,
      );
    }

    // Serialize both decisions against processing and new requests.
    const scheduleUpdate = await Schedule.updateOne(
      {
        _id: schedule._id,
        studentId: request.studentId,
        scheduleType: 'ADVISING',
        state: 'READY_FOR_STUDENT_REVIEW',
        updatedAt: schedule.updatedAt,
        courseAssignments: schedule.courseAssignments,
      },
      {
        $set: {
          updatedAt: nextVersion(schedule.updatedAt),
          ...(input.decision === 'APPROVED'
            ? { courseAssignments: assignments }
            : {}),
        },
      },
      {
        session,
        runValidators: true,
        timestamps: false,
      },
    );

    if (
      scheduleUpdate.matchedCount !== 1 ||
      scheduleUpdate.modifiedCount !== 1
    ) {
      fail(
        409,
        'SCHEDULE_CHANGED',
        'The schedule changed. No decision was saved.',
      );
    }

    const respondedAt = new Date();

    const fields = {
      status: input.decision,
      replacementSlotId: input.decision === 'APPROVED'
        ? input.replacementSlotId
        : null,
      responseNote: input.responseNote || null,
      respondedByUserId: staffUserId,
      respondedAt,
    };

    const decision = await SlotChangeRequest.updateOne(
      {
        _id: request._id,
        status: 'PENDING',
        updatedAt: request.updatedAt,
      },
      { $set: fields },
      {
        session,
        runValidators: true,
      },
    );

    if (
      decision.matchedCount !== 1 ||
      decision.modifiedCount !== 1
    ) {
      fail(
        409,
        'REQUEST_CHANGED',
        'Another response or withdrawal won. Reload the request.',
      );
    }
    await syncSlotChangeWorkflow(request.studentId, session);
    await notifyStudentEvent({ studentId: request.studentId, type: 'SLOT_CHANGE_DECIDED',
      message: `Your slot-change request has been ${input.decision.toLowerCase()}.`,
      entityType: 'SlotChangeRequest', entityId: request._id, eventKey: `slot-change:${request._id}:decided`, session });

    const remainingPendingRequests =
      await SlotChangeRequest.countDocuments({
        scheduleId: request.scheduleId,
        status: 'PENDING',
      }).session(session);

    return {
      id: id(request._id),
      ...fields,
      scheduleId: id(schedule._id),
      scheduleState: 'READY_FOR_STUDENT_REVIEW',
      remainingPendingRequests,
    };
  });
}