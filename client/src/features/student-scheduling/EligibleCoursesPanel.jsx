import { SchedulingEmptyState } from '@/features/student-scheduling/SchedulingEmptyState.jsx';
import { SkeletonLine, SkeletonRows } from './SchedulingContentSkeleton.jsx';
import { useEffect, useState } from 'react';
import { BookOpenCheck, Plus } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getAdvisingEligibleCourses, getMandatoryCourseCandidates, addEligibleCourseToDraft } from '../../api/studentFeatures.js';

function errorMessage(error) {
  return error.response?.data?.error?.message || 'Unable to load eligible courses.';
}

export function EligibleCoursesPanel({ studentId, termId, schedule, onRefresh, onCourseAdded }) {
  const [state, setState] = useState({ status: 'loading', courses: [], error: '' });
  const [reload, setReload] = useState(0);
  const [mandatoryState, setMandatoryState] = useState({ status: 'loading', courses: [], error: '' });
  const unselectedMandatoryCourses = mandatoryState.courses.filter(course => !course.selected && (course.offerings ?? []).length > 0);
  const mandatorySelectionBlocked = mandatoryState.status !== 'success' || unselectedMandatoryCourses.length > 0;
  const [addingId, setAddingId] = useState(null);
  const [actionError, setActionError] = useState('');
  async function addCourse(course) {
    if (mandatorySelectionBlocked || addingId !== null) return;
    setAddingId(course.courseOfferingId);
    setActionError('');
    try {
      await addEligibleCourseToDraft(studentId, termId, course.courseOfferingId);
      onCourseAdded?.(`${course.courseCode} — ${course.name}`);
      setReload(value => value + 1);
      onRefresh?.();
    } catch (error) {
      setActionError(error.response?.data?.error?.message || 'Unable to add this course.');
    } finally {
      setAddingId(null);
    }
  }
  useEffect(() => {
    if (!studentId || !termId || schedule?.state !== 'DRAFT') return undefined;
    const controller = new AbortController();
    getAdvisingEligibleCourses(studentId, termId, { signal: controller.signal })
      .then(data => {
        if (!controller.signal.aborted) setState({ status: 'success', courses: data.courses, error: '' });
      })
      .catch(error => {
        if (!controller.signal.aborted) setState({ status: 'error', courses: [], error: errorMessage(error) });
      });
    return () => controller.abort();
  }, [studentId, termId, schedule?.state, reload, onRefresh]);

  useEffect(() => {
    if (!studentId || !termId || schedule?.state !== 'DRAFT') return undefined;
    const controller = new AbortController();
    setMandatoryState({ status: 'loading', courses: [], error: '' });
    getMandatoryCourseCandidates(studentId, termId, { signal: controller.signal })
      .then(data => {
        if (!controller.signal.aborted) {
          setMandatoryState({ status: 'success', courses: data.courses ?? [], error: '' });
        }
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          setMandatoryState({ status: 'error', courses: [], error: errorMessage(error) });
        }
      });
    return () => controller.abort();
  }, [studentId, termId, schedule?.state, reload, onRefresh]);

  if (!schedule) return <Card className="p-5 text-sm text-muted-foreground">Create an advising draft to view other eligible courses.</Card>;
  if (schedule.state !== 'DRAFT') return <Card className="p-5 text-sm text-muted-foreground">Eligible course planning is available while the advising draft is open.</Card>;

  return (
    <Card className="space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
        <div className="flex items-center gap-2">
          <BookOpenCheck className="size-4 text-primary" aria-hidden="true" />
          <h2 className="text-base font-semibold">Other Eligible Courses</h2>
          {state.status === 'success' && <Badge variant="outline">{state.courses.length} courses</Badge>}
        </div>
        {(state.status === 'error' || mandatoryState.status === 'error') && (
            <Button type="button" size="sm" variant="outline" onClick={() => { setState({status:'loading',courses:[],error:''});setReload(value=>value+1); }}>
              Try again
            </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">Courses not yet completed, with satisfied prerequisites and a published offering for this term. Mandatory candidates are shown separately.</p>
      {mandatoryState.status === 'loading' && state.status !== 'loading' && <SkeletonLine width="min(260px, 70%)" height={13} />}
      {mandatoryState.status === 'error' && <p role="alert" className="text-xs text-destructive">Unable to verify mandatory courses. Other course selection is temporarily disabled. {mandatoryState.error}</p>}
      {mandatoryState.status === 'success' && unselectedMandatoryCourses.length > 0 && (
        <p role="status" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          Add the mandatory courses offered this term before adding other courses.
        </p>
      )}
      {actionError && <p role="alert" className="text-sm text-destructive">{actionError}</p>}
      {state.status === 'loading' && <SkeletonRows count={3} />}
      {state.status === 'error' && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state.status === 'success' && state.courses.length === 0 && (
        <SchedulingEmptyState kind="eligible" title="No other eligible courses this term">
          Review the courses in the draft before continuing.
        </SchedulingEmptyState>
      )}
      {state.status === 'success' && state.courses.length > 0 && (
        <div className="divide-y divide-border/60">
          {state.courses.map(course => (
            <div key={course.courseOfferingId} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-semibold text-foreground">{course.courseCode} — {course.name}</p>
                <p className="text-xs text-muted-foreground">{course.creditHours} credit hours · Recommended semester {course.recommendedSemester}</p>
              </div>
              <Button type="button" size="sm" disabled={addingId !== null || mandatorySelectionBlocked}
                onClick={() => addCourse(course)}>
                <Plus className="mr-1 size-4" aria-hidden="true" />
                {addingId === course.courseOfferingId ? 'Adding…' : mandatoryState.status === 'success' && unselectedMandatoryCourses.length > 0 ? 'Select Mandatory First' : 'Add to Draft'}
              </Button>
            </div>
          ))}
        </div>
      )}

    </Card>
  );
}
