// Agreed Req76 rule: one complete group per offered component, including every
// meeting stored with that type/group number. Existing assignments are preserved.
export function validateSlotGroups(slots, assignedIds) {
  const selected = slots.filter(slot => assignedIds.includes(String(slot._id)));
  for (const type of new Set(slots.map(slot => slot.type))) {
    const groups = new Set(selected.filter(slot => slot.type === type).map(slot => slot.groupNumber));
    const reject = (code, message) => { throw Object.assign(new Error(message), { status: 409, code }); };
    if (!groups.size) reject('MISSING_REQUIRED_COMPONENT', `Select a ${type.toLowerCase()} group.`);
    if (groups.size !== 1) reject('DUPLICATE_COMPONENT', `Select exactly one ${type.toLowerCase()} group. Existing groups cannot be replaced here.`);
    const group = [...groups][0];
    if (slots.some(slot => slot.type === type && slot.groupNumber === group && !assignedIds.includes(String(slot._id)))) {
      reject('INCOMPLETE_GROUP', `Include every meeting of the selected ${type.toLowerCase()} group.`);
    }
  }
}
