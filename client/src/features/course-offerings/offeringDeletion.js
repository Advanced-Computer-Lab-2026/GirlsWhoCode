import { deleteOffering, deleteSlot } from '@/api/courseOfferingsApi';

// State changes occur only after the server acknowledges the DELETE.
export async function deleteOfferingResource(offering, slotId, options, accept) {
  if (slotId) await deleteSlot(offering._id, slotId, offering.academicTermId, options);
  else await deleteOffering(offering._id, offering.academicTermId, options);
  if (!options.signal?.aborted) accept({ slotId });
}

export function offeringAfterSlotDeletion(offering, slotId) {
  return { ...offering, slots: offering.slots.filter((slot) => slot._id !== slotId) };
}
export function listAfterOfferingDeletion(result, offeringId) {
  if (!result) return null;
  const total = Math.max(0, result.meta.total - 1);
  const totalPages = Math.ceil(total / result.meta.pageSize);
  return { ...result, data: result.data.filter((offering) => offering._id !== offeringId),
    meta: { ...result.meta, total, totalPages, page: Math.min(result.meta.page, Math.max(1, totalPages)) } };
}

// A synchronous guard also covers two clicks before React renders pending state.
export function createOfferingDeletionRequest() {
  let current;
  return {
    cancel() { current?.abort(); current = undefined; },
    async run(operation, { start, failure, finish }) {
      if (current) return;
      const controller = new AbortController(); current = controller;
      start();
      try { await operation(controller.signal); }
      catch (error) { if (!controller.signal.aborted) failure(error); }
      finally {
        if (current === controller) current = undefined;
        if (!controller.signal.aborted) finish();
      }
    },
  };
}
