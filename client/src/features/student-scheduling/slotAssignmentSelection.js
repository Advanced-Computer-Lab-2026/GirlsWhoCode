export const meetingsOverlap = (left, right) => left.day === right.day && left.startTime < right.endTime && right.startTime < left.endTime;

export function assignmentComponents(course) {
  if (!course) return [];
  return [...new Set(course.slots.map(slot => slot.type))].map(type => {
    const slots = course.slots.filter(slot => slot.type === type);
    const assigned = slots.filter(slot => course.assignedSlotIds.includes(slot.slotId));
    return { type, assigned, locked: assigned.length > 0,
      groups: [...new Set(slots.map(slot => slot.groupNumber))].map(number => {
        const meetings = slots.filter(slot => slot.groupNumber === number);
        return { number, meetings, assigned: meetings.some(slot => course.assignedSlotIds.includes(slot.slotId)),
          remaining: Math.min(...meetings.map(slot => slot.remainingCapacity)),
          full: meetings.some(slot => slot.isFull || slot.remainingCapacity <= 0),
          conflict: meetings.some(slot => slot.conflicts) || meetings.some((slot,index)=>meetings.slice(0,index).some(other=>meetingsOverlap(slot,other))) };
      }) };
  });
}

export function canAssignSelection(course, selected) {
  if (!course?.isPublished || course.timetableWarnings?.length || !selected.length || new Set(selected).size !== selected.length) return false;
  const components = assignmentComponents(course);
  const added = course.slots.filter(slot => selected.includes(slot.slotId));
  if (added.length !== selected.length) return false;
  if (components.some(component => component.locked && component.groups.some(group => group.meetings.some(slot => selected.includes(slot.slotId))))) return false;
  if (!components.every(component => component.locked || component.groups.some(group => !group.full && !group.conflict && group.meetings.every(slot => selected.includes(slot.slotId))))) return false;
  if (components.some(component => component.groups.filter(group => group.meetings.some(slot => selected.includes(slot.slotId))).length > 1)) return false;
  return !added.some((slot,index)=>added.slice(0,index).some(other=>meetingsOverlap(slot,other)));
}
