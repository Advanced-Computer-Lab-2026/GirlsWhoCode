import { CourseOfferingError } from './courseOfferingsService.js';

// Option 2: every referencing schedule is protected, regardless of state.
export function assertCanUnpublish({ referencedSchedule, publishedTemplate }) {
  if (referencedSchedule || publishedTemplate) {
    throw new CourseOfferingError(409, 'OFFERING_IN_USE', 'Unpublishing would invalidate an existing schedule or published template.');
  }
}
