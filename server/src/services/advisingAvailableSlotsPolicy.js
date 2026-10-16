// Req 75: read-only serialization, deliberately never reserves seats.
export function serializeAvailableSlots(slots = []) {
  return slots.map((slot) => {
    const remainingCapacity = slot.maximumCapacity - slot.assignedStudentCount;
    if (!Number.isInteger(slot.maximumCapacity) || !Number.isInteger(slot.assignedStudentCount) ||
        slot.maximumCapacity < 0 || slot.assignedStudentCount < 0 || remainingCapacity < 0) {
      throw new Error('Offering has inconsistent slot capacity data.');
    }
    return {
      slotId: String(slot._id),
      type: slot.type,
      groupNumber: slot.groupNumber,
      day: slot.day,
      startTime: slot.startTime,
      endTime: slot.endTime,
      room: slot.room,
      maximumCapacity: slot.maximumCapacity,
      assignedStudentCount: slot.assignedStudentCount,
      remainingCapacity,
      isFull: remainingCapacity === 0,
    };
  }).sort((a, b) =>
    ['LECTURE', 'TUTORIAL', 'LAB'].indexOf(a.type) - ['LECTURE', 'TUTORIAL', 'LAB'].indexOf(b.type) ||
    a.groupNumber - b.groupNumber || a.day - b.day || a.startTime.localeCompare(b.startTime));
}
