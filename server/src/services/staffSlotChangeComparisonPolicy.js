import {
  serializeAvailableSlots,
} from './advisingAvailableSlotsPolicy.js';

import {
  slotsOverlap,
} from './advisingSlotAssignmentService.js';

import {
  clockTimeToMinutes,
} from './studentFeaturePolicy.js';

const id = (value) => String(value);

function fail(code, message) {
  throw Object.assign(new Error(message), {
    status: 409,
    code,
  });
}

function validateMeeting(slot) {
  try {
    if (
      !['LECTURE', 'TUTORIAL', 'LAB'].includes(slot.type) ||
      !Number.isInteger(slot.groupNumber) ||
      slot.groupNumber < 1 ||
      !Number.isInteger(slot.day) ||
      slot.day < 1 ||
      slot.day > 7 ||
      clockTimeToMinutes(slot.startTime) >=
        clockTimeToMinutes(slot.endTime)
    ) {
      throw new Error('Invalid meeting');
    }
  } catch {
    fail(
      'INVALID_SLOT_DATA',
      'A schedule meeting has invalid day or time data.',
    );
  }
}

export function buildStaffSlotChangeComparison({
  request,
  schedule,
  offerings,
}) {
  const byId = new Map(
    offerings.map((offering) => [id(offering._id), offering]),
  );

  const source = byId.get(id(request.courseOfferingId));

  if (!source) {
    fail(
      'OFFERING_NOT_FOUND',
      'The requested offering is unavailable in this schedule term.',
    );
  }

  const saved = [];
  const seenCourses = new Set();

  // Resolve every currently assigned meeting.
  for (const assignment of schedule.courseAssignments) {
    const offeringId = id(assignment.courseOfferingId);
    const offering = byId.get(offeringId);

    if (!offering || seenCourses.has(offeringId)) {
      fail(
        'INVALID_SCHEDULE_REFERENCE',
        'A saved course offering is missing or duplicated.',
      );
    }

    seenCourses.add(offeringId);

    const seenSlots = new Set();

    for (const slotId of assignment.assignedSlotIds) {
      const slot = offering.slots.find(
        (item) => id(item._id) === id(slotId),
      );

      if (!slot || seenSlots.has(id(slotId))) {
        fail(
          'INVALID_SCHEDULE_REFERENCE',
          'A saved slot is missing or duplicated.',
        );
      }

      validateMeeting(slot);
      seenSlots.add(id(slotId));
      saved.push({ offering, slot });
    }
  }

  const current = saved.filter(({ offering, slot }) =>
    id(offering._id) === id(source._id) &&
    slot.type === request.componentType,
  );

  const currentGroups = new Set(
    current.map(({ slot }) => slot.groupNumber),
  );

  if (!current.length || currentGroups.size !== 1) {
    fail(
      'INVALID_CURRENT_GROUP',
      'The requested component must have one currently assigned group.',
    );
  }

  const currentGroupNumber = current[0].slot.groupNumber;

  const componentSlots = source.slots.filter(
    (slot) => slot.type === request.componentType,
  );

  componentSlots.forEach(validateMeeting);

  const completeCurrent = componentSlots.filter(
    (slot) => slot.groupNumber === currentGroupNumber,
  );

  if (completeCurrent.length !== current.length) {
    fail(
      'INCOMPLETE_CURRENT_GROUP',
      'The current group has missing assigned meetings.',
    );
  }

  // Exclude the outgoing group, but retain other components and courses.
  const retained = saved.filter(({ offering, slot }) =>
    !(
      id(offering._id) === id(source._id) &&
      slot.type === request.componentType
    ),
  );

  let serialized;

  try {
    serialized = serializeAvailableSlots(componentSlots);
  } catch {
    fail(
      'INCONSISTENT_CAPACITY',
      'The requested component has inconsistent capacity data.',
    );
  }

  const groups = new Map();

  for (const slot of serialized) {
    if (!groups.has(slot.groupNumber)) {
      groups.set(slot.groupNumber, []);
    }

    groups.get(slot.groupNumber).push(slot);
  }

  function compare(groupNumber, slots) {
    const clashes = [];

    for (let index = 0; index < slots.length; index++) {
      const candidate = slots[index];

      // Also check meetings inside the replacement group against each other.
      const others = [
        ...retained,
        ...slots.slice(0, index).map((slot) => ({
          offering: source,
          slot: {
            ...slot,
            _id: slot.slotId,
          },
        })),
      ];

      for (const other of others) {
        if (!slotsOverlap(candidate, other.slot)) continue;

        clashes.push({
          slotId: candidate.slotId,
          conflictingSlotId: id(other.slot._id),
          courseOfferingId: id(other.offering._id),
          courseCode: other.offering.courseId?.courseCode ?? null,
          courseName: other.offering.courseId?.name ?? null,
          componentType: other.slot.type,
          day: other.slot.day,
          startTime: other.slot.startTime,
          endTime: other.slot.endTime,
        });
      }
    }

    // Every meeting needs a seat, so the smallest count limits the group.
    const remainingCapacity = Math.min(
      ...slots.map((slot) => slot.remainingCapacity),
    );

    const isFull = remainingCapacity === 0;
    const hasClash = clashes.length > 0;

    return {
      groupNumber,
      type: request.componentType,
      slotIds: slots.map((slot) => slot.slotId),
      slots,
      remainingCapacity,
      isFull,
      hasClash,
      clashes,
      isAvailable:
        source.isPublished === true &&
        !isFull &&
        !hasClash,
    };
  }

  return {
    requestId: request.id,
    requestStatus: request.status,
    studentId: request.studentId,

    scheduleId: id(schedule._id),
    scheduleState: schedule.state,
    scheduleUpdatedAt: schedule.updatedAt ?? null,

    courseOfferingId: id(source._id),
    offeringUpdatedAt: source.updatedAt ?? null,
    isPublished: source.isPublished === true,

    courseCode: source.courseId?.courseCode ?? null,
    courseName: source.courseId?.name ?? null,
    componentType: request.componentType,

    requestSlotStillAssigned: current.some(
      ({ slot }) => id(slot._id) === request.currentSlot.id,
    ),

    currentGroup: compare(
      currentGroupNumber,
      groups.get(currentGroupNumber),
    ),

    alternatives: [...groups.entries()]
      .filter(([number]) => number !== currentGroupNumber)
      .sort(([left], [right]) => left - right)
      .map(([number, slots]) => compare(number, slots)),
  };
}