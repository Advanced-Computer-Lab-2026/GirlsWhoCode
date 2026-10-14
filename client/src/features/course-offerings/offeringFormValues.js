// Explicit allowlists keep identifiers, assigned counts and calculated capacity
// out of form payloads, even when editing a copy of the full server resource.
export const toEligibleGroups = (groups) => groups.map(({ major, semester }) => ({ major: major.trim(), semester: Number(semester) }));
export function toSlotInput(slot) {
  return { type: slot.type, groupNumber: Number(slot.groupNumber), day: Number(slot.day),
    startTime: slot.startTime, endTime: slot.endTime, room: slot.room.trim(),
    maximumCapacity: Number(slot.maximumCapacity),
    instructorIds: Array.isArray(slot.instructorIds) ? [...slot.instructorIds]
      : slot.instructorIds.split(',').map((value) => value.trim()).filter(Boolean) };
}
export function offeringChanges(offering, groups, isPublished) {
  const changes = {};
  const eligibleGroups = toEligibleGroups(groups);
  if (JSON.stringify(eligibleGroups) !== JSON.stringify(offering.eligibleGroups)) changes.eligibleGroups = eligibleGroups;
  if (isPublished !== offering.isPublished) changes.isPublished = isPublished;
  return changes;
}
export function slotChanges(existing, edited) {
  return Object.fromEntries(Object.entries(toSlotInput(edited)).filter(([field, value]) => JSON.stringify(value) !== JSON.stringify(existing[field])));
}
