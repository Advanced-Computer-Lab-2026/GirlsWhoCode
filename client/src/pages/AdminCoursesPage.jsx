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
              facultyOrMajor:
                placement.facultyOrMajor ?? '',

              recommendedSemester: String(
                placement.recommendedSemester ??
                  '',
              ),
            }),
          )
        : [
            {
              facultyOrMajor: '',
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

    return createdCourse;
  }

  async function handleSelectCourse(
    course,
  ) {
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
    <main className="min-h-screen bg-background px-8 py-12 text-foreground">
      <div className="mx-auto max-w-6xl">
        <h1 className="text-3xl font-semibold tracking-tight">
          Admin Management
        </h1>

        <AdminNavigation />

        <section className="mt-8">
          {mode === 'list' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-semibold tracking-tight">
                    Course Catalogue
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
                    Import CSV
                  </Button>

                  <Button
                    type="button"
                    onClick={
                      handleAddCourse
                    }
                  >
                    Add Course
                  </Button>
                </div>
              </div>

              <section className="mt-8 rounded-lg border border-border bg-background p-6">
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
                ← Back to Catalogue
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
                ← Back to Catalogue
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
                  ← Back to Course Details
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
              <p className="mt-4 text-sm text-destructive">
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
          deleting={deleting}
        />
      </div>
    </main>
  );
}