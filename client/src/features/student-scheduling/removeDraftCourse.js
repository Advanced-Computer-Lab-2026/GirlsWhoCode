import { removeNonMandatoryCourseFromDraft } from '@/api/studentFeatures';
import { toast } from 'sonner';

export async function removeDraftCourse(studentId, termId, course) {
  await removeNonMandatoryCourseFromDraft(
    studentId,
    termId,
    course.courseOfferingId
  );

  toast.success(`${course.courseCode} removed from draft.`);
}

export function courseRemovalMessage(error) {
  return (
    error?.response?.data?.error?.message ??
    error?.response?.data?.message ??
    error?.message ??
    'Failed to remove course.'
  );
}
