import { ArrowLeft, Plus, Upload } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { AdminNavigation } from '../components/Admin/AdminNavigation.jsx';
import { CourseForm } from '../components/Courses/CourseForm.jsx';
import { CourseTable } from '../components/Courses/CourseTable.jsx';
import { CourseDetails } from '../components/Courses/CourseDetails.jsx';
import { DeleteCourseDialog } from '../components/Courses/DeleteCourseDialog.jsx';
import { CourseCsvImport } from '../components/Courses/CourseCsvImport.jsx';
import { Button } from '../components/ui/button.jsx';

import {
  createCourse,
  deleteCourse,
  getCourse,
  getCourses,
  importCoursesCsv,
  updateCourse,
} from '../services/courseService.js';

function courseToFormValues(course) {
  return {
    courseCode: course.courseCode ?? '',

    name: course.name ?? '',

    creditHours: String(
      course.creditHours ?? '',
    ),

    courseType:
      course.courseType ?? 'CORE',

    curriculumPlacements:
      course.curriculumPlacements?.length
        ? course.curriculumPlacements.map(
            (placement) => ({
              faculty: placement.faculty ?? '',
              major: placement.major ?? '',

              recommendedSemester: String(
                placement.recommendedSemester ??
                  '',
              ),
            }),
          )
        : [
            {
              faculty: '',
              major: '',
              recommendedSemester: '',
            },
          ],

    offeringSeasons:
      course.offeringSeasons ?? [],

    prerequisites:
      course.prerequisites
        ?.map((prerequisite) =>
          typeof prerequisite === 'string'
            ? prerequisite
            : prerequisite.courseCode,
        )
        .filter(Boolean)
        .join(', ') ?? '',
  };
}

export function AdminCoursesPage() {
  const [mode, setMode] =
    useState('list');

  const [feedback, setFeedback] = useState('');

  const [courses, setCourses] =
    useState([]);

  const [page, setPage] =
    useState(1);

  const [totalPages, setTotalPages] =
    useState(1);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState('');

  const [
    selectedCourse,
    setSelectedCourse,
  ] = useState(null);

  const [
    detailsLoading,
    setDetailsLoading,
  ] = useState(false);

  const [
    deleteOpen,
    setDeleteOpen,
  ] = useState(false);

  const [
    deleting,
    setDeleting,
  ] = useState(false);

  const pageSize = 10;

  const loadCourses = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const result = await getCourses(
        page,
        pageSize,
      );

      setCourses(result.data);

      setTotalPages(
        result.meta.totalPages || 1,
      );
    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    // Run the request outside the synchronous effect body.
    // Allow the cleanup to cancel requests superseded by page changes.
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) return loadCourses();
    });
    return () => { cancelled = true; };
  }, [loadCourses]);

  function handleImportCourses() {
    setFeedback('');
    setSelectedCourse(null);
    setError('');
    setMode('import');
  }

  async function handleCsvImport(file) {
    const result =
      await importCoursesCsv(file);

    if (page === 1) {
      await loadCourses();
    } else {
      setPage(1);
    }

    return result;
  }

  function handleAddCourse() {
    setFeedback('');
    setSelectedCourse(null);
    setError('');
    setMode('create');
  }

  async function handleCreate(
    courseData,
  ) {
    const createdCourse =
      await createCourse(courseData);

    await loadCourses();

    setMode('list');

    setFeedback('Course created successfully.');
    return createdCourse;
  }

  async function handleSelectCourse(
    course,
  ) {
    setFeedback('');
    setDetailsLoading(true);
    setError('');

    try {
      const fullCourse =
        await getCourse(course._id);

      setSelectedCourse(fullCourse);

      setMode('details');
    } catch (error) {
      setError(error.message);
    } finally {
      setDetailsLoading(false);
    }
  }

  function handleEdit() {
    setFeedback('');
    setMode('edit');
  }

  async function handleUpdate(
    courseData,
  ) {
    if (!selectedCourse) {
      throw new Error(
        'No course selected.',
      );
    }

    const updatedCourse =
      await updateCourse(
        selectedCourse._id,
        courseData,
      );

    setSelectedCourse(
      updatedCourse,
    );

    await loadCourses();

    setMode('details');

    setFeedback('Course updated successfully.');
    return updatedCourse;
  }

  function handleDeleteRequest() {
    setDeleteOpen(true);
  }

  async function handleDeleteConfirm() {
    if (!selectedCourse) {
      return;
    }

    setDeleting(true);
    setError('');

    try {
      await deleteCourse(
        selectedCourse._id,
      );

      setDeleteOpen(false);

      setSelectedCourse(null);

      if (
        courses.length === 1 &&
        page > 1
      ) {
        setPage(
          (current) => current - 1,
        );
      } else {
        await loadCourses();
      }

      setMode('list');
      setFeedback('Course deleted successfully.');
    } catch (error) {
      setError(error.message);
    } finally {
      setDeleting(false);
    }
  }

  function handleBackToCatalogue() {
    setSelectedCourse(null);
    setError('');
    setMode('list');
  }

  function handleBackToDetails() {
    setError('');
    setMode('details');
  }

  return (
    <main className="bg-background p-4 text-foreground sm:p-6 lg:p-8">
      <div className="mx-auto max-w-6xl">
        <h1 className="text-2xl font-semibold tracking-tight">
          Course Catalogue
        </h1>

        <p className="mt-2 text-sm text-muted-foreground">Manage course information, curriculum placements and CSV imports.</p>

        <AdminNavigation />

        {feedback && <p role="status" className="mt-4 rounded-md border border-border bg-muted/30 p-3 text-sm">{feedback}</p>}

        <section className="mt-6">
          {mode === 'list' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold tracking-tight">
                    Available courses
                  </h2>

                  <p className="mt-2 text-muted-foreground">
                    View and manage courses in
                    the catalogue.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={
                      handleImportCourses
                    }
                  >
                    <Upload aria-hidden="true" className="size-4" />
                    Import CSV
                  </Button>

                  <Button
                    type="button"
                    onClick={
                      handleAddCourse
                    }
                  >
                    <Plus aria-hidden="true" className="size-4" />
                    Add Course
                  </Button>
                </div>
              </div>

              <section className="mt-6 rounded-lg border border-border bg-card p-4 sm:p-6">
                <CourseTable
                  courses={courses}
                  loading={
                    loading ||
                    detailsLoading
                  }
                  error={error}
                  page={page}
                  totalPages={totalPages}
                  onPreviousPage={() =>
                    setPage(
                      (current) =>
                        current - 1,
                    )
                  }
                  onNextPage={() =>
                    setPage(
                      (current) =>
                        current + 1,
                    )
                  }
                  onSelectCourse={
                    handleSelectCourse
                  }
                />
              </section>
            </>
          )}

          {mode === 'import' && (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={
                  handleBackToCatalogue
                }
              >
                <ArrowLeft aria-hidden="true" className="size-4" /> Back to Catalogue
              </Button>

              <div className="mt-6">
                <CourseCsvImport
                  onImport={
                    handleCsvImport
                  }
                />
              </div>
            </>
          )}

          {mode === 'create' && (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={
                  handleBackToCatalogue
                }
              >
                <ArrowLeft aria-hidden="true" className="size-4" /> Back to Catalogue
              </Button>

              <div className="mt-6">
                <CourseForm
                  title="Add Course"
                  submitLabel="Create Course"
                  onSubmit={
                    handleCreate
                  }
                />
              </div>
            </>
          )}

          {mode === 'details' &&
            selectedCourse && (
              <CourseDetails
                course={
                  selectedCourse
                }
                onBack={
                  handleBackToCatalogue
                }
                onEdit={
                  handleEdit
                }
                onDelete={
                  handleDeleteRequest
                }
              />
            )}

          {mode === 'edit' &&
            selectedCourse && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={
                    handleBackToDetails
                  }
                >
                  <ArrowLeft aria-hidden="true" className="size-4" /> Back to Course Details
                </Button>

                <div className="mt-6">
                  <CourseForm
                    key={
                      selectedCourse._id
                    }
                    title={`Edit ${selectedCourse.courseCode}`}
                    submitLabel="Update Course"
                    onSubmit={
                      handleUpdate
                    }
                    initialValues={courseToFormValues(
                      selectedCourse,
                    )}
                  />
                </div>
              </>
            )}

          {error &&
            mode !== 'list' && (
              <p role="alert" className="mt-4 rounded-md border border-destructive p-3 text-sm text-destructive">
                {error}
              </p>
            )}
        </section>

        <DeleteCourseDialog
          course={selectedCourse}
          open={deleteOpen}
          onOpenChange={
            setDeleteOpen
          }
          onConfirm={
            handleDeleteConfirm
          }
          error={error}
          deleting={deleting}
        />
      </div>
    </main>
  );
}