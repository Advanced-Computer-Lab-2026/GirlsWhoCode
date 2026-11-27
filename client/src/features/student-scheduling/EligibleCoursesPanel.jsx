import { CourseListPagination, COURSE_PAGE_SIZE } from './CourseListPagination.jsx';
import { SchedulingEmptyState } from '@/features/student-scheduling/SchedulingEmptyState.jsx';
import { SkeletonLine, SkeletonRows } from './SchedulingContentSkeleton.jsx';
import { useEffect, useState, useImperativeHandle } from 'react';
import { BookOpen, BookOpenCheck, Plus, Info } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import TableWithoutCheckboxes from '@/components/advising/TableWithoutCheckboxes.jsx';
import MatchedTableSkeleton from '@/components/shared/MatchedTableSkeleton.jsx';

import {
  getAdvisingEligibleCourses,
  getAdvisingEligibleCoursesPreview,
  getMandatoryCourseCandidates,
  addEligibleCourseToDraft,
} from '../../api/studentFeatures.js';

import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from '@/components/ui/tooltip';

function errorMessage(error) {
  return (
    error.response?.data?.error?.message ||
    'Unable to load eligible courses.'
  );
}

export function EligibleCoursesPanel({
  studentId,
  termId,
  schedule,
  onRefresh,
  onCourseAdded,
  unified = false,
  unifiedControls,
  onUnifiedSummary,
  unifiedBusy = false,
  bachelorMode = false,
  bachelorOptions = null,
  readOnly = false,
  showReadOnlyHeader = true,
}) {
  const [state, setState] = useState({
    status: 'loading',
    courses: [],
    error: '',
  });

  const [reload, setReload] = useState(0);

  const [mandatoryState, setMandatoryState] = useState({
    status: 'loading',
    courses: [],
    error: '',
  });

  const unselectedMandatoryCourses =
    mandatoryState.courses.filter(
      course =>
        !course.selected &&
        (course.offerings ?? []).length > 0
    );

  const mandatorySelectionBlocked =
    mandatoryState.status !== 'success' ||
    unselectedMandatoryCourses.length > 0;

  const [addingId, setAddingId] = useState(null);
  const [actionError, setActionError] = useState('');

  async function addCourse(course) {
    if (mandatorySelectionBlocked || addingId !== null) {
      return;
    }

    setAddingId(course.courseOfferingId);
    setActionError('');

    try {
      await addEligibleCourseToDraft(
        studentId,
        termId,
        course.courseOfferingId
      );

      onCourseAdded?.(
        `${course.courseCode} — ${course.name}`
      );

      setReload(value => value + 1);
      onRefresh?.();
    } catch (error) {
      setActionError(
        error.response?.data?.error?.message ||
          'Unable to add this course.'
      );
    } finally {
      setAddingId(null);
    }
  }

  useEffect(() => {
    if (!studentId || !termId || (!readOnly && schedule?.state !== 'DRAFT')) {
      return undefined;
    }

    const controller = new AbortController();

    (readOnly ? getAdvisingEligibleCoursesPreview : getAdvisingEligibleCourses)(studentId, termId, {
      signal: controller.signal,
    })
      .then(data => {
        if (!controller.signal.aborted) {
          setState({
            status: 'success',
            courses: data.courses,
            error: '',
          });
        }
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          setState({
            status: 'error',
            courses: [],
            error: errorMessage(error),
          });
        }
      });

    return () => controller.abort();
  }, [
    studentId,
    termId,
    schedule?.state,
    reload,
    onRefresh,
    readOnly,
  ]);

  useEffect(() => {
    if (!studentId || !termId || (!readOnly && schedule?.state !== 'DRAFT')) {
      return undefined;
    }

    const controller = new AbortController();

    setMandatoryState({
      status: 'loading',
      courses: [],
      error: '',
    });

    getMandatoryCourseCandidates(studentId, termId, {
      signal: controller.signal,
    })
      .then(data => {
        if (!controller.signal.aborted) {
          setMandatoryState({
            status: 'success',
            courses: data.courses ?? [],
            error: '',
          });
        }
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          setMandatoryState({
            status: 'error',
            courses: [],
            error: errorMessage(error),
          });
        }
      });

    return () => controller.abort();
  }, [
    studentId,
    termId,
    schedule?.state,
    reload,
    readOnly,
    onRefresh,
  ]);

  const [checkedIds, setCheckedIds] = useState([]);

  const normalAvailable = state.courses.filter(
    course =>
      !mandatoryState.courses.some(
        c => c.courseCode === course.courseCode
      ) &&
      !(schedule?.courses ?? []).some(
        c =>
          String(c.courseOfferingId) ===
          String(course.courseOfferingId)
      )
  );

  const available = bachelorMode
    ? normalAvailable.flatMap(course => {
        const option =
          bachelorOptions?.additionalOfferings?.find(
            o =>
              !o.mandatory &&
              String(o._id) ===
                String(course.courseOfferingId)
          );

        return option
          ? [{ ...course, ...option }]
          : [];
      })
    : normalAvailable;

  const [coursePage, setCoursePage] = useState(0);
  const page = Math.min(coursePage, Math.max(0, Math.ceil(available.length / COURSE_PAGE_SIZE) - 1));
  useEffect(() => { setCoursePage(page); }, [page]);
  const pageCourses = available.slice(page * COURSE_PAGE_SIZE, (page + 1) * COURSE_PAGE_SIZE);

  const selected = available.filter(c =>
    checkedIds.includes(c.courseOfferingId)
  );

  const allowance = bachelorOptions?.allowance;

  const blocked = course =>
    bachelorMode &&
    (
      !allowance?.valid ||
      allowance.total + selected.length >= 4 ||
      (
        course.courseType === 'CORE'
          ? allowance.core +
              selected.filter(
                c => c.courseType === 'CORE'
              ).length >= 2
          : allowance.humanities +
              selected.filter(
                c => c.courseType === 'HUMA'
              ).length >= 2
      )
    );

  const selectedHours = selected.reduce(
    (sum, c) => sum + Number(c.creditHours || 0),
    0
  );

  const ready =
    state.status === 'success' &&
    mandatoryState.status === 'success' &&
    schedule?.state === 'DRAFT';

  // Tooltip content only.
  // Does not change any selection or validation logic.
  const getDisabledReason = course => {
    if (unifiedBusy) {
      return {
        title: 'Please wait',
        description:
          'The current operation is still being processed.',
      };
    }

    if (!ready) {
      return {
        title: 'Selection unavailable',
        description:
          'Course selection is temporarily unavailable.',
      };
    }

    if (
      checkedIds.includes(course.courseOfferingId) ||
      !blocked(course)
    ) {
      return null;
    }

    if (!allowance?.valid) {
      return {
        title: 'Course allowance conflict',
        description:
          'Resolve the existing Bachelor course allowance conflict before selecting additional courses.',
      };
    }

    const coreCount =
      allowance.core +
      selected.filter(
        c => c.courseType === 'CORE'
      ).length;

    const humanitiesCount =
      allowance.humanities +
      selected.filter(
        c => c.courseType === 'HUMA'
      ).length;

    if (
      course.courseType === 'CORE' &&
      coreCount >= 2
    ) {
      return {
        title: 'Core limit reached',
        description:
          'Maximum 2 Core courses allowed.',
      };
    }

    if (
      course.courseType !== 'CORE' &&
      humanitiesCount >= 2
    ) {
      return {
        title: 'Humanities limit reached',
        description:
          'Maximum 2 Humanities courses allowed.',
      };
    }

    if (allowance.total + selected.length >= 4) {
      return {
        title: 'Course limit reached',
        description:
          'Maximum 4 accompanying courses allowed.',
      };
    }

    return {
      title: 'Course unavailable',
      description:
        'This course cannot currently be selected.',
    };
  };

  useImperativeHandle(unifiedControls, () => ({
    selectAll: () => {
      if (!bachelorMode) {
        setCheckedIds(
          available.map(c => c.courseOfferingId)
        );
      }
    },

    clear: () => setCheckedIds([]),

    async save() {
      if (bachelorMode) return false;
      if (!selected.length) return true;

      setActionError('');

      try {
        const fresh =
          await getMandatoryCourseCandidates(
            studentId,
            termId
          );

        if (
          (fresh.courses ?? []).some(
            c =>
              !c.selected &&
              (c.offerings ?? []).length > 0
          )
        ) {
          setActionError(
            'Add the mandatory courses offered this term before adding other courses.'
          );

          return false;
        }

        for (const course of selected) {
          setAddingId(course.courseOfferingId);

          await addEligibleCourseToDraft(
            studentId,
            termId,
            course.courseOfferingId
          );

          setCheckedIds(ids =>
            ids.filter(
              id => id !== course.courseOfferingId
            )
          );

          onCourseAdded?.(
            `${course.courseCode} — ${course.name}`
          );
        }

        return true;
      } catch (error) {
        setActionError(
          error.response?.data?.error?.message ||
            'Unable to add this course.'
        );

        return false;
      } finally {
        setAddingId(null);
        setReload(v => v + 1);
      }
    },
  }));

  useEffect(() => {
    if (unified) {
      onUnifiedSummary?.({
        count: selected.length,
        hours: selectedHours,
        available: available.length,
        ready,
        courses: selected,
      });
    }
  }, [
    unified,
    onUnifiedSummary,
    selected.length,
    selectedHours,
    available.length,
    ready,
    checkedIds,
    bachelorOptions,
  ]);

  // Unified Course Selection layout.
  // The tooltip must be rendered HERE.
  if (unified && schedule?.state === 'DRAFT') {
    return (
      <TooltipProvider delay={150}>
        <div className="mc-guided-list">
          {state.status === 'loading' && (
            <SkeletonRows count={3} />
          )}

          {(state.status === 'error' ||
            mandatoryState.status === 'error') && (
            <div role="alert">
              {state.error || mandatoryState.error}

              <Button
                type="button"
                onClick={() =>
                  setReload(v => v + 1)
                }
              >
                Try again
              </Button>
            </div>
          )}

          {actionError && (
            <p
              role="alert"
              className="text-destructive"
            >
              {actionError}
            </p>
          )}

          {ready && available.length === 0 && (
            <div className="mc-empty-state">
              <div className="mc-empty-content">
                <div
                  className="mc-empty-icon"
                  aria-hidden="true"
                >
                  <BookOpen />

                  <span className="mc-empty-rays">
                    <i />
                    <i />
                    <i />
                  </span>
                </div>

                <h2>No Eligible Courses</h2>

                <p>
                  No additional eligible courses are
                  available to add for this term.
                </p>
              </div>
            </div>
          )}

          {mandatoryState.status === 'success' &&
            pageCourses.map(course => {
              const isChecked =
                checkedIds.includes(
                  course.courseOfferingId
                );

              // Original disabled condition preserved.
              const isDisabled =
                !ready ||
                unifiedBusy ||
                (!isChecked && blocked(course));

              const disabledReason =
                getDisabledReason(course);

              const courseRow = (
                <article
                  className="mc-guided-row"
                >
                  <input
                    type="checkbox" className="mai-course-checkbox"
                    aria-label={`Select ${course.name}`}
                    checked={isChecked}
                    disabled={isDisabled}
                    onChange={event =>
                      setCheckedIds(ids =>
                        event.target.checked
                          ? [
                              ...ids,
                              course.courseOfferingId,
                            ]
                          : ids.filter(
                              id =>
                                id !==
                                course.courseOfferingId
                            )
                      )
                    }
                  />

                  <div className="mc-guided-course">
                    <h3>{course.name}</h3>

                    <p>
                      {course.courseCode}
                      {' · '}
                      {course.creditHours} credit hours

                      {bachelorMode
                        ? ` · ${
                            course.courseType === 'CORE'
                              ? 'Core'
                              : 'Humanities'
                          }`
                        : ''}
                    </p>
                  </div>
                </article>
              );

              // Enabled courses retain their original layout.
              if (!isDisabled) {
                return (
                  <article
                    className="mc-guided-row"
                    key={course.courseOfferingId}
                  >
                    {courseRow.props.children}
                  </article>
                );
              }

              // Disabled courses receive a hoverable wrapper.
              return (
                <Tooltip
                  key={course.courseOfferingId}
                >
                  <TooltipTrigger
                    nativeButton={false}
                    render={
                      <div
                        className="mc-disabled-course-trigger"
                        tabIndex={0}
                      />
                    }
                  >
                    {courseRow}
                  </TooltipTrigger>

                  <TooltipContent
  side="top"
  align="start"
  sideOffset={6}
  className="mc-disabled-course-tooltip"
>
  <div className="mc-disabled-tooltip-body">
    <div className="mc-disabled-tooltip-heading">
      <Info aria-hidden="true" />

      <strong>
        {disabledReason?.title || 'Course unavailable'}
      </strong>
    </div>

    <p>
      {disabledReason?.description ||
        'This course cannot currently be selected.'}
    </p>
  </div>
</TooltipContent>
                </Tooltip>
              );
            })}
          {ready && <CourseListPagination count={available.length} page={page} onPageChange={setCoursePage} />}
        </div>
      </TooltipProvider>
    );
  }

  if (!readOnly && !schedule) {
    return (
      <Card className="p-5 text-sm text-muted-foreground">
        Create an advising draft to view other eligible
        courses.
      </Card>
    );
  }

  if (!readOnly && schedule.state !== 'DRAFT') {
    return null;
  }

  if (readOnly) {
    return (
      <section className="acl-mandatory-results space-y-3">
        {showReadOnlyHeader && <header className="acl-mandatory-summary-line">
          <div>
            <h3>
              <BookOpenCheck aria-hidden="true" size={22} />
              Eligible courses
            </h3>
            <p>
              Other courses the student can take in the selected term. Required courses are shown separately.
            </p>
          </div>
        </header>}

        {state.status === 'loading' && (
          <MatchedTableSkeleton
            resultsClassName="coordinator-advising-results-frame acl-mandatory-loading-frame"
            tableClassName="acl-mandatory-table"
            loadingLabel="Loading eligible courses"
            rows={5}
            pageButtons={3}
            columns={[
              { key: 'courseCode', label: 'Course Code' },
              { key: 'name', label: 'Course Name', skeletonWidth: '22ch' },
              { key: 'credits', label: 'Credit Hours', skeletonWidth: '4ch' },
              { key: 'semester', label: 'Recommended Semester', skeletonWidth: '7ch' },
            ]}
          />
        )}
        {state.status === 'error' && (
          <div role="alert" className="text-sm text-destructive">
            {state.error}
          </div>
        )}
        {state.status === 'success' && available.length === 0 && (
          <SchedulingEmptyState
            kind="eligible"
            title="No eligible courses this term"
          >
            No other published courses meet this student’s current eligibility requirements.
          </SchedulingEmptyState>
        )}
        {state.status === 'success' && available.length > 0 && (
          <>
            <TableWithoutCheckboxes
              className="acl-mandatory-table"
              columns={[
                { key: 'courseCode', label: 'Course Code', render: course => course.courseCode },
                { key: 'name', label: 'Course Name', render: course => course.name },
                { key: 'credits', label: 'Credit Hours', render: course => course.creditHours },
                { key: 'semester', label: 'Recommended Semester', render: course => `Sem ${course.recommendedSemester}` },
              ]}
              rows={pageCourses}
              getRowId={course => course.courseOfferingId}
            />
            <CourseListPagination count={available.length} page={page} onPageChange={setCoursePage} />
          </>
        )}
      </section>
    );
  }

  // Original non-unified layout.
  return (
    <Card
      className={
        unified
          ? 'unified-flat'
          : 'space-y-4 p-5'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
        <div className="flex items-center gap-2">
          <BookOpenCheck
            className="size-4 text-primary"
            aria-hidden="true"
          />

          {!unified && (
            <h2 className="text-base font-semibold">
              Other Eligible Courses
            </h2>
          )}

          {state.status === 'success' && (
            <Badge variant="outline">
              {state.courses.length} courses
            </Badge>
          )}
        </div>

        {(state.status === 'error' ||
          mandatoryState.status === 'error') && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setState({
                status: 'loading',
                courses: [],
                error: '',
              });

              setReload(value => value + 1);
            }}
          >
            Try again
          </Button>
        )}
      </div>

      {!unified && (
        <p className="text-xs text-muted-foreground">
          Courses not yet completed, with satisfied
          prerequisites and a published offering for
          this term. Required courses are shown
          separately.
        </p>
      )}

      {mandatoryState.status === 'loading' &&
        state.status !== 'loading' && (
          <SkeletonLine
            width="min(260px, 70%)"
            height={13}
          />
        )}

      {mandatoryState.status === 'error' && (
        <p
          role="alert"
          className="text-xs text-destructive"
        >
          Unable to verify mandatory courses. Other
          course selection is temporarily disabled.
          {' '}
          {mandatoryState.error}
        </p>
      )}

      {actionError && (
        <p
          role="alert"
          className="text-sm text-destructive"
        >
          {actionError}
        </p>
      )}

      {state.status === 'loading' && (
        <SkeletonRows count={3} />
      )}

      {state.status === 'error' && (
        <p
          role="alert"
          className="text-sm text-destructive"
        >
          {state.error}
        </p>
      )}

      {state.status === 'success' &&
        state.courses.length === 0 && (
          <SchedulingEmptyState
            kind="eligible"
            title="No other eligible courses this term"
          >
            Review the courses in the draft before
            continuing.
          </SchedulingEmptyState>
        )}

      {state.status === 'success' &&
        state.courses.length > 0 && (
          <div className="divide-y divide-border/60">
            {state.courses
              .filter(
                course =>
                  !unified ||
                  (
                    !mandatoryState.courses.some(
                      c =>
                        c.courseCode ===
                        course.courseCode
                    ) &&
                    !(schedule.courses ?? []).some(
                      c =>
                        c.courseOfferingId ===
                        course.courseOfferingId
                    )
                  )
              )
              .map(course => (
                <div
                  key={course.courseOfferingId}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-semibold text-foreground">
                      {course.courseCode} — {course.name}
                    </p>

                    <p className="text-xs text-muted-foreground">
                      {course.creditHours} credit hours
                      {' · '}
                      Recommended semester{' '}
                      {course.recommendedSemester}
                    </p>
                  </div>

                  {!readOnly && <Button
                    type="button"
                    size="sm"
                    disabled={
                      addingId !== null ||
                      mandatorySelectionBlocked
                    }
                    onClick={() => addCourse(course)}
                  >
                    <Plus
                      className="mr-1 size-4"
                      aria-hidden="true"
                    />

                    {addingId === course.courseOfferingId
                      ? 'Adding…'
                      : mandatoryState.status ===
                          'success' &&
                        unselectedMandatoryCourses.length > 0
                      ? 'Select Mandatory First'
                      : 'Add to Draft'}
                  </Button>}
                </div>
              ))}
          </div>
        )}
    </Card>
  );
}
